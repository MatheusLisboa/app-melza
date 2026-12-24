import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentMember } from "@/lib/supabase/workspace";
import { rateLimitShared } from "@/lib/security/rate-limit";
import { buildChatTools, WRITE_KEYS } from "@/lib/ai/chat-tools";

const bodySchema = z.object({
  tool: z.enum(WRITE_KEYS),
  input: z.record(z.string(), z.unknown()),
  previewId: z.string().min(8).max(100),
});

/**
 * POST /api/ai/confirm — botão "Confirmar" do chat.
 * Executa a mesma tool com confirm=true e o previewId da prévia. A tool só
 * grava se a prévia existir, for deste membro/workspace, não tiver expirado e
 * os dados forem idênticos (assinatura) — o cliente não consegue gravar nada
 * que a IA não tenha mostrado antes.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const limited = await rateLimitShared({ key: `ai-confirm:${user.id}`, limit: 20, windowMs: 60 * 1000 });
  if (!limited.ok) return NextResponse.json({ error: "Muitas confirmações seguidas. Aguarde." }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Confirmação inválida" }, { status: 400 });

  const member = await getCurrentMember();
  if (!member) return NextResponse.json({ error: "Sem workspace" }, { status: 403 });

  const tools = buildChatTools({ supabase, member, workspaceId: member.workspace_id });
  const t = tools[parsed.data.tool] as unknown as {
    execute: (input: Record<string, unknown>, opts: { toolCallId: string; messages: [] }) => Promise<unknown>;
  };

  try {
    const result = (await t.execute(
      { ...parsed.data.input, confirm: true, previewId: parsed.data.previewId },
      { toolCallId: `ui-confirm-${parsed.data.previewId}`, messages: [] }
    )) as { error?: string; success?: boolean } & Record<string, unknown>;
    if (result?.error) return NextResponse.json({ error: result.error }, { status: 409 });
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    console.error("[ai/confirm]", err);
    return NextResponse.json({ error: "Não foi possível concluir a ação." }, { status: 500 });
  }
}
