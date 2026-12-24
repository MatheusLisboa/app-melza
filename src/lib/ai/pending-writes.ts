/**
 * Prévia confirmável para ações de escrita da IA.
 * O modelo recebe `previewId` no confirm=false e deve reenviá-lo
 * com confirm=true — não basta inventar confirm=true.
 *
 * Persistido em `ai_pending_writes` (migration 015) para funcionar entre
 * instâncias serverless: o "confirmar" pode cair em outra instância.
 * Se a tabela ainda não existir, cai no Map em memória (comportamento antigo).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

type PendingWrite = {
  memberId: string;
  workspaceId: string;
  kind: string;
  signature: string;
  expiresAt: number;
};

const memoryStore = new Map<string, PendingWrite>();
const TTL_MS = 10 * 60 * 1000;
const TABLE = "ai_pending_writes";

type Result = { ok: true } | { ok: false; error: string };

function pruneMemory() {
  const now = Date.now();
  for (const id of Array.from(memoryStore.keys())) {
    const row = memoryStore.get(id);
    if (row && row.expiresAt <= now) memoryStore.delete(id);
  }
}

/** Tabela ausente (migration 015 não aplicada). */
function isMissingTable(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /ai_pending_writes/.test(error.message ?? "")
  );
}

/** JSON estável (chaves ordenadas) — evita falso "dados mudaram". */
export function signatureOf(payload: unknown): string {
  return JSON.stringify(payload, (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
            a < b ? -1 : a > b ? 1 : 0
          )
        )
      : value
  );
}

function checkRow(
  row: PendingWrite | null,
  input: { memberId: string; workspaceId: string; kind: string; payload: unknown }
): Result {
  if (!row || row.expiresAt <= Date.now()) {
    return {
      ok: false,
      error: "Prévia expirada ou inválida. Peça confirmação de novo (confirm=false).",
    };
  }
  if (
    row.memberId !== input.memberId ||
    row.workspaceId !== input.workspaceId ||
    row.kind !== input.kind
  ) {
    return { ok: false, error: "Prévia não corresponde a esta ação." };
  }
  if (row.signature !== signatureOf(input.payload)) {
    return {
      ok: false,
      error: "Dados mudaram desde a prévia. Gere de novo com confirm=false.",
    };
  }
  return { ok: true };
}

export async function stashAiWritePreview(
  supabase: SupabaseClient,
  input: {
    memberId: string;
    workspaceId: string;
    kind: string;
    payload: unknown;
  }
): Promise<string> {
  const row: PendingWrite = {
    memberId: input.memberId,
    workspaceId: input.workspaceId,
    kind: input.kind,
    signature: signatureOf(input.payload),
    expiresAt: Date.now() + TTL_MS,
  };

  const { data, error } = await supabase
    .from(TABLE)
    .insert({
      member_id: row.memberId,
      workspace_id: row.workspaceId,
      kind: row.kind,
      signature: row.signature,
      expires_at: new Date(row.expiresAt).toISOString(),
    })
    .select("id")
    .single();

  if (!error && data?.id) return data.id as string;
  if (error && !isMissingTable(error)) {
    console.warn("[ai/pending-writes] insert falhou — usando memória", error);
  }

  pruneMemory();
  const id = crypto.randomUUID();
  memoryStore.set(id, row);
  return id;
}

export async function consumeAiWritePreview(
  supabase: SupabaseClient,
  input: {
    previewId: string | undefined | null;
    memberId: string;
    workspaceId: string;
    kind: string;
    payload: unknown;
  }
): Promise<Result> {
  const previewId = input.previewId?.trim();
  if (!previewId) {
    return {
      ok: false,
      error:
        "Falta previewId. Chame antes com confirm=false, mostre o preview e use o previewId retornado.",
    };
  }

  // Memória primeiro (fallback sem migration / mesma instância)
  pruneMemory();
  const mem = memoryStore.get(previewId);
  if (mem) {
    const res = checkRow(mem, input);
    if (res.ok) memoryStore.delete(previewId);
    return res;
  }

  // UUID inválido quebraria a query — trata como prévia inexistente
  if (!/^[0-9a-f-]{36}$/i.test(previewId)) return checkRow(null, input);

  const { data, error } = await supabase
    .from(TABLE)
    .select("member_id, workspace_id, kind, signature, expires_at")
    .eq("id", previewId)
    .maybeSingle();

  if (error && !isMissingTable(error)) {
    console.warn("[ai/pending-writes] select falhou", error);
  }

  const row: PendingWrite | null = data
    ? {
        memberId: data.member_id,
        workspaceId: data.workspace_id,
        kind: data.kind,
        signature: data.signature,
        expiresAt: new Date(data.expires_at).getTime(),
      }
    : null;

  const res = checkRow(row, input);
  if (!res.ok) return res;

  // Consumo atômico: só um "confirmar" grava (delete devolve a linha uma vez)
  const { data: deleted } = await supabase
    .from(TABLE)
    .delete()
    .eq("id", previewId)
    .select("id");
  if (!deleted?.length) {
    return { ok: false, error: "Prévia já utilizada. Gere de novo com confirm=false." };
  }
  return { ok: true };
}
