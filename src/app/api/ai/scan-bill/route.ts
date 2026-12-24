import { NextResponse } from "next/server";
import { generateText, Output } from "ai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rateLimitShared } from "@/lib/security/rate-limit";
import { getAiLanguageModel, samplingFor } from "@/lib/ai/provider";
import { mapAiProviderError } from "@/lib/ai/errors";

export const maxDuration = 60;

const MAX_BYTES = 3 * 1024 * 1024; // corpo da função tem limite ~4,5 MB

const bodySchema = z.object({
  /** data URL ou base64 puro (JPEG/PNG/WebP) */
  image: z.string().min(100),
  mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]).default("image/jpeg"),
});

const resultSchema = z.object({
  kind: z.enum(["boleto", "conta_consumo", "nota_fiscal", "recibo", "outro"]),
  description: z.string().describe("Nome curto do estabelecimento ou da conta, ex.: 'Enel Energia', 'Mercado Extra'"),
  amount: z.number().nullable().describe("Valor total a pagar em reais, ex.: 187.43"),
  date: z
    .string()
    .nullable()
    .describe("Data da compra (nota/recibo) ou vencimento (boleto/conta) no formato YYYY-MM-DD"),
  due_date: z.string().nullable().describe("Vencimento YYYY-MM-DD, se houver"),
  category_hint: z
    .string()
    .nullable()
    .describe("Categoria provável em português: Alimentação, Moradia, Transporte, Saúde, Contas & Utilities…"),
  barcode: z.string().nullable().describe("Linha digitável do boleto, só dígitos, se legível"),
  confidence: z.number().min(0).max(1),
});

export type ScanBillResult = z.infer<typeof resultSchema>;

/**
 * POST /api/ai/scan-bill — lê foto de boleto, conta de luz/água, nota ou recibo
 * e devolve os campos para pré-preencher o lançamento. A imagem não é salva.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const limited = await rateLimitShared({ key: `ai-scan:${user.id}`, limit: 20, windowMs: 60 * 60 * 1000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Muitas leituras em pouco tempo. Tente mais tarde." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Imagem inválida" }, { status: 400 });

  const base64 = parsed.data.image.replace(/^data:image\/[a-z]+;base64,/, "");
  if ((base64.length * 3) / 4 > MAX_BYTES) {
    return NextResponse.json({ error: "Imagem muito grande (máx. 3 MB)" }, { status: 413 });
  }

  const ai = getAiLanguageModel("vision");
  if (!ai.ok) return NextResponse.json({ error: ai.error, code: ai.code }, { status: 503 });

  try {
    const result = await generateText({
      model: ai.model,
      ...samplingFor(ai, 0),
      maxRetries: 1,
      output: Output.object({ schema: resultSchema }),
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                "Extraia os dados deste documento financeiro brasileiro (boleto, conta de consumo, nota fiscal ou recibo). " +
                "Valor = total a pagar. Se algo não estiver legível, use null. Não invente.",
            },
            { type: "file", mediaType: parsed.data.mediaType, data: { type: "data", data: base64 } },
          ],
        },
      ],
    });
    return NextResponse.json(result.output);
  } catch (err) {
    const mapped = mapAiProviderError(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
