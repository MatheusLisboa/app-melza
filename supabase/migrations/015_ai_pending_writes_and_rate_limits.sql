-- Melza 015 — estado compartilhado entre instâncias serverless
--
-- Antes, prévias do chat IA e rate limit ficavam em memória de cada instância.
-- Na Vercel, o "confirmar" podia cair em outra instância → "Prévia expirada",
-- e o rate limit praticamente não limitava.

-- ── Prévias confirmáveis do chat IA ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.ai_pending_writes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  member_id UUID NOT NULL,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  signature TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_pending_writes_expires
  ON public.ai_pending_writes(expires_at);

ALTER TABLE public.ai_pending_writes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_pending_writes_select ON public.ai_pending_writes;
CREATE POLICY ai_pending_writes_select ON public.ai_pending_writes
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS ai_pending_writes_insert ON public.ai_pending_writes;
CREATE POLICY ai_pending_writes_insert ON public.ai_pending_writes
  FOR INSERT WITH CHECK (
    user_id = auth.uid() AND is_workspace_member(workspace_id)
  );

DROP POLICY IF EXISTS ai_pending_writes_delete ON public.ai_pending_writes;
CREATE POLICY ai_pending_writes_delete ON public.ai_pending_writes
  FOR DELETE USING (user_id = auth.uid());

-- ── Rate limit (janela fixa) ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
-- Sem policies: só service_role (via RPC abaixo) acessa.

/**
 * Registra um hit. Retorna 0 se permitido, ou os segundos até liberar.
 * Atômico (INSERT … ON CONFLICT), seguro entre instâncias.
 */
CREATE OR REPLACE FUNCTION public.rate_limit_hit(
  p_key TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
  v_reset TIMESTAMPTZ;
BEGIN
  INSERT INTO rate_limits AS r (key, count, reset_at)
  VALUES (p_key, 1, NOW() + make_interval(secs => p_window_seconds))
  ON CONFLICT (key) DO UPDATE SET
    count = CASE WHEN r.reset_at <= NOW() THEN 1 ELSE r.count + 1 END,
    reset_at = CASE
      WHEN r.reset_at <= NOW() THEN NOW() + make_interval(secs => p_window_seconds)
      ELSE r.reset_at
    END
  RETURNING count, reset_at INTO v_count, v_reset;

  -- Limpeza oportunista (barata, ~1% das chamadas)
  IF random() < 0.01 THEN
    DELETE FROM rate_limits WHERE reset_at < NOW() - INTERVAL '1 day';
    DELETE FROM ai_pending_writes WHERE expires_at < NOW();
  END IF;

  IF v_count > p_limit THEN
    RETURN GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_reset - NOW())))::INTEGER);
  END IF;
  RETURN 0;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.rate_limit_hit(TEXT, INTEGER, INTEGER) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rate_limit_hit(TEXT, INTEGER, INTEGER) FROM anon;
REVOKE EXECUTE ON FUNCTION public.rate_limit_hit(TEXT, INTEGER, INTEGER) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(TEXT, INTEGER, INTEGER) TO service_role;
