import { NextResponse } from "next/server";
import { generateText, Output } from "ai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentMember } from "@/lib/supabase/workspace";
import { rateLimitShared } from "@/lib/security/rate-limit";
import { getAiLanguageModel, samplingFor } from "@/lib/ai/provider";
import { mapAiProviderError } from "@/lib/ai/errors";
import { fetchAllRowsResult } from "@/lib/supabase/fetch-all";
import { addMonthsISO } from "@/lib/finance/recurring";

export const maxDuration = 60;

const bodySchema = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) });

const insightSchema = z.object({
  headline: z.string().describe("Uma frase curta resumindo o mês"),
  insights: z
    .array(
      z.object({
        emoji: z.string().describe("Um emoji"),
        text: z.string().describe("Observação objetiva com número em R$ ou %"),
        tone: z.enum(["good", "warn", "neutral"]),
      })
    )
    .min(2)
    .max(5),
});

type Tx = {
  amount: number;
  transaction_type: string;
  transaction_date: string;
  description: string;
  tags: string[] | null;
  category: { name: string } | null;
};

function lastDay(month: string) {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
}

/**
 * POST /api/ai/insights — resumo do mês.
 * Agregados calculados AQUI (números exatos); a IA só redige as observações.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const limited = await rateLimitShared({ key: `ai-insights:${user.id}`, limit: 10, windowMs: 60 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Limite de resumos por hora atingido. Tente mais tarde." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Mês inválido" }, { status: 400 });

  const ai = getAiLanguageModel("chat");
  if (!ai.ok) return NextResponse.json({ error: ai.error, code: ai.code }, { status: 503 });

  const member = await getCurrentMember();
  if (!member) return NextResponse.json({ error: "Sem workspace" }, { status: 403 });

  const month = parsed.data.month;
  const prev = addMonthsISO(`${month}-01`, -1).slice(0, 7);
  const { data, error } = await fetchAllRowsResult<Tx>(() =>
    supabase
      .from("transactions")
      .select("amount, transaction_type, transaction_date, description, tags, category:categories(name)")
      .eq("workspace_id", member.workspace_id)
      .in("transaction_type", ["expense", "income", "loan_given"])
      .neq("status", "cancelled")
      .neq("status", "scheduled")
      .gte("transaction_date", `${prev}-01`)
      .lte("transaction_date", lastDay(month))
      .order("transaction_date")
      .order("id")
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const agg = (key: string) => {
    const rows = (data ?? []).filter(
      (t) => t.transaction_date.slice(0, 7) === key && !t.tags?.includes("invoice_payment")
    );
    const exp = rows.filter((t) => t.transaction_type !== "income");
    const byCat = new Map<string, number>();
    const byDesc = new Map<string, { total: number; count: number }>();
    for (const t of exp) {
      const c = t.category?.name ?? "Sem categoria";
      byCat.set(c, (byCat.get(c) ?? 0) + Number(t.amount));
      const d = t.description.replace(/\s*\(\d+\/\d+\)\s*$/, "").trim().slice(0, 40);
      const cur = byDesc.get(d) ?? { total: 0, count: 0 };
      byDesc.set(d, { total: cur.total + Number(t.amount), count: cur.count + 1 });
    }
    const r2 = (n: number) => Math.round(n * 100) / 100;
    return {
      despesas: r2(exp.reduce((s, t) => s + Number(t.amount), 0)),
      receitas: r2(rows.filter((t) => t.transaction_type === "income").reduce((s, t) => s + Number(t.amount), 0)),
      lancamentos: rows.length,
      porCategoria: Object.fromEntries(
        Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => [k, r2(v)])
      ),
      maioresGastos: Array.from(byDesc.entries())
        .sort((a, b) => b[1].total - a[1].total)
        .slice(0, 6)
        .map(([d, v]) => ({ descricao: d, total: r2(v.total), vezes: v.count })),
    };
  };

  const current = agg(month);
  if (current.lancamentos === 0) {
    return NextResponse.json({
      headline: "Sem lançamentos neste mês ainda.",
      insights: [],
    });
  }

  try {
    const result = await generateText({
      model: ai.model,
      ...samplingFor(ai, 0.3),
      maxRetries: 1,
      output: Output.object({ schema: insightSchema }),
      system:
        "Você é um analista financeiro pessoal brasileiro. Escreva em português do Brasil, tom direto e gentil. " +
        "Use SOMENTE os números fornecidos — nunca invente valores. Valores em R$ no formato brasileiro. " +
        "Compare com o mês anterior quando fizer sentido (variação em %). Dê no máximo uma sugestão prática.",
      prompt: JSON.stringify({ mes: month, mesAtual: current, mesAnterior: agg(prev) }),
    });
    return NextResponse.json(result.output);
  } catch (err) {
    const mapped = mapAiProviderError(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
