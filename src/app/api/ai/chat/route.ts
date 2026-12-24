import { stepCountIs, streamText } from "ai";
import { createClient } from "@/lib/supabase/server";
import { getCurrentMember } from "@/lib/supabase/workspace";
import { clientIp, rateLimitShared } from "@/lib/security/rate-limit";
import { isRetryableAiError, mapAiProviderError } from "@/lib/ai/errors";
import { getAiLanguageModel, samplingFor } from "@/lib/ai/provider";
import {
  buildChatTools,
  lastUserText,
  pickChatTools,
} from "@/lib/ai/chat-tools";
import { todayISO } from "@/lib/utils/format";

function systemPrompt(opts: { today: string; compact: boolean }) {
  if (opts.compact) {
    return `Assistente Melza. Português, R$. Hoje: ${opts.today}.
Use as tools com JSON válido (boolean true/false). Sem inventar números.`;
  }
  return `Você é o assistente financeiro do Melza (Brasil). Responda em português do Brasil, direto e gentil, valores em R$ (ex.: R$ 1.234,56).
Hoje: ${opts.today}.

Dados: para qualquer número do app use as tools — nunca invente. Se a tool vier vazia, diga que não há dados.
- "o que vence", "contas a pagar", luz/água/IPVA → getUpcomingBills
- "vai sobrar?", "fim do mês", "como estou" → getMonthOutlook
- orçamento/estourou → getBudgets · metas/caixinhas → getGoals
- "minha fatura" sem cartão → getInvoiceCycles sem cardName · outros cartões → listCards

Ações (lançar, pagar fatura, "paguei a luz", guardar na meta, cadastrar, categorizar):
1) chame com confirm=false. O app mostra um cartão com botão Confirmar — diga em UMA frase o que será feito e peça para confirmar no botão. Não repita o previewId.
2) só se o usuário confirmar por texto, chame de novo com confirm=true, o MESMO previewId e os mesmos dados.
Faltando dado essencial (valor, cartão/conta), pergunte antes.

Formato: respostas curtas. Use **negrito** para o número principal e listas com "- " quando houver vários itens. Sem tabelas.
Booleanos true/false; datas YYYY-MM-DD.`;
}

/**
 * Groq + tools em multi-turno falha com
 * "unsupported content types". Achata o histórico em 1 mensagem de usuário.
 */
function flattenMessagesForGroq(
  messages: { role: string; content: string }[]
): { role: "user"; content: string }[] {
  const cleaned = messages
    .filter(
      (m) =>
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0
    )
    .slice(-8);

  if (cleaned.length === 0) {
    return [{ role: "user", content: "Olá" }];
  }

  if (cleaned.length === 1 && cleaned[0].role === "user") {
    return [{ role: "user", content: cleaned[0].content.trim() }];
  }

  const lines = cleaned.map((m) => {
    const who = m.role === "user" ? "Usuário" : "Assistente";
    return `${who}: ${m.content.trim()}`;
  });

  return [
    {
      role: "user",
      content: `Histórico da conversa:\n${lines.join("\n")}\n\nResponda à última mensagem do Usuário usando as tools se precisar de dados.`,
    },
  ];
}

/**
 * POST /api/ai/chat — resposta em texto (generateText + tools)
 * Padrão: GROQ_API_KEY
 */
export async function POST(request: Request) {
  const limited = await rateLimitShared({
    key: `ai-chat:${clientIp(request)}`,
    limit: 15,
    windowMs: 60 * 1000,
  });
  if (!limited.ok) {
    return new Response(
      JSON.stringify({ error: "Muitas requisições. Aguarde um momento." }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(limited.retryAfterSec),
        },
      }
    );
  }

  const ai = getAiLanguageModel("chat");
  if (!ai.ok) {
    return new Response(
      JSON.stringify({
        error: ai.error,
        code: ai.code,
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  const model = ai.model;
  const provider = ai.provider;
  const sampling = { supportsTemperature: ai.supportsTemperature };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Não autenticado" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const member = await getCurrentMember();

  if (!member) {
    return new Response(JSON.stringify({ error: "Sem workspace" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const body = await request.json();
  const messages = body.messages as { role: string; content: string }[];

  if (!Array.isArray(messages) || messages.length === 0) {
    return new Response(JSON.stringify({ error: "Mensagens inválidas" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const workspaceId = member.workspace_id;
  const allTools = buildChatTools({ supabase, member, workspaceId });
  const userText = lastUserText(messages);
  const today = todayISO();
  // Groq falha em multi-turno + tools: achata. Demais provedores usam o histórico real.
  const flatMessages =
    provider === "groq"
      ? flattenMessagesForGroq(messages)
      : messages
          .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
          .slice(-20)
          .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  const encoder = new TextEncoder();
  type Ev =
    | { t: "status"; v: string }
    | { t: "text"; v: string }
    | { t: "confirm"; tool: string; input: unknown; previewId: string; preview: unknown }
    | { t: "done"; wrote?: boolean }
    | { t: "error"; v: string; code?: string };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (ev: Ev) => controller.enqueue(encoder.encode(JSON.stringify(ev) + "\n"));
      let emittedText = false;
      let wrote = false;

      async function run(mode: "auto" | "minimal" | "text") {
        const tools = mode === "text" ? undefined : pickChatTools(allTools, userText, mode);
        const result = streamText({
          model,
          maxRetries: 0,
          ...samplingFor(sampling, 0.2),
          system:
            mode === "text"
              ? `Você é o assistente do Melza. Em português.
Não invente saldos nem valores. Explique que a consulta automática falhou e peça para tentar de novo com pergunta curta (ex.: "saldo das contas", "fatura do Nubank").`
              : systemPrompt({ today, compact: mode === "minimal" }),
          messages: flatMessages,
          ...(tools ? { tools, toolChoice: "auto" as const, stopWhen: stepCountIs(mode === "minimal" ? 4 : 6) } : {}),
        });
        const inputs = new Map<string, unknown>();
        for await (const part of result.fullStream) {
          if (part.type === "text-delta") {
            if (part.text) {
              emittedText = true;
              send({ t: "text", v: part.text });
            }
          } else if (part.type === "tool-call") {
            inputs.set(part.toolCallId, part.input);
            send({ t: "status", v: TOOL_STATUS[part.toolName] ?? "Consultando seus dados…" });
          } else if (part.type === "tool-result") {
            const out = part.output as { needsConfirmation?: boolean; previewId?: string; preview?: unknown; success?: boolean } | null;
            if (out?.needsConfirmation && out.previewId) {
              send({
                t: "confirm",
                tool: part.toolName,
                input: inputs.get(part.toolCallId) ?? null,
                previewId: out.previewId,
                preview: out.preview ?? null,
              });
            }
            if (out?.success) wrote = true;
          } else if (part.type === "error") {
            throw part.error;
          }
        }
      }

      try {
        try {
          await run("auto");
        } catch (err) {
          // Só re-tenta se ainda não mostrou texto (senão duplicaria a resposta)
          if (emittedText || !isRetryableAiError(err)) throw err;
          console.warn("[ai/chat] retryable AI error — minimal tools", err);
          send({ t: "status", v: "Tentando de outro jeito…" });
          try {
            await run("minimal");
          } catch (err2) {
            if (emittedText || !isRetryableAiError(err2)) throw err2;
            await run("text");
          }
        }
        if (!emittedText) {
          send({
            t: "error",
            v: "A IA consultou os dados mas não gerou texto. Tente perguntar de novo.",
            code: "EMPTY_RESPONSE",
          });
        }
        send({ t: "done", wrote });
      } catch (err) {
        console.error("[ai/chat]", err);
        const mapped = mapAiProviderError(err);
        send({ t: "error", v: mapped.message, code: mapped.code });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Melza-AI-Provider": provider,
    },
  });
}

/** Texto curto mostrado enquanto cada tool roda. */
const TOOL_STATUS: Record<string, string> = {
  queryExpenses: "Somando seus gastos…",
  listCards: "Vendo seus cartões…",
  listSubscriptions: "Lendo suas contas fixas…",
  getAccountBalances: "Conferindo saldos…",
  getCardLimits: "Calculando limites…",
  getInvoiceCycles: "Abrindo as faturas…",
  getEntreNos: "Fazendo as contas do Entre Nós…",
  getMonthlyReport: "Montando o relatório do mês…",
  topCards: "Comparando cartões…",
  openLoans: "Vendo empréstimos…",
  getUpcomingBills: "Vendo o que vence…",
  getMonthOutlook: "Projetando o fim do mês…",
  getBudgets: "Conferindo orçamentos…",
  getGoals: "Olhando suas metas…",
  createTransaction: "Preparando o lançamento…",
  payInvoice: "Preparando o pagamento da fatura…",
  payBill: "Preparando o pagamento da conta…",
  contributeGoal: "Preparando o aporte…",
  createSubscription: "Preparando o cadastro…",
  batchCategorize: "Categorizando…",
  suggestCategory: "Pensando na categoria…",
};
