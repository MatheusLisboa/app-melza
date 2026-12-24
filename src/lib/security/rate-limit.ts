/**
 * Rate limit em memória (por instância).
 * Suficiente para abusos burros em serverless; em multi-região use Redis/Upstash.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function rateLimit({
  key,
  limit,
  windowMs,
}: {
  key: string;
  limit: number;
  windowMs: number;
}): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const current = buckets.get(key);

  if (!current || now >= current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }

  if (current.count >= limit) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  return { ok: true };
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };

let sharedDisabled = false;

/**
 * Rate limit compartilhado entre instâncias (Postgres, RPC `rate_limit_hit`
 * da migration 015, via service role). Sem service role / sem migration,
 * cai no limitador em memória acima.
 */
export async function rateLimitShared(opts: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> {
  if (!sharedDisabled && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const { data, error } = await createAdminClient().rpc("rate_limit_hit", {
        p_key: opts.key,
        p_limit: opts.limit,
        p_window_seconds: Math.max(1, Math.round(opts.windowMs / 1000)),
      });
      if (!error && typeof data === "number") {
        return data > 0 ? { ok: false, retryAfterSec: data } : { ok: true };
      }
      if (error?.code === "PGRST202" || error?.code === "42883") {
        // Função não existe: não tenta de novo nesta instância
        sharedDisabled = true;
      }
      if (error) console.warn("[rate-limit] RPC falhou — usando memória", error.message);
    } catch (err) {
      console.warn("[rate-limit] erro — usando memória", err);
    }
  }
  return rateLimit(opts);
}
