-- Melza 016 — Contas fixas, receitas recorrentes, orçamento por categoria, metas
--
-- 1) `subscriptions` vira "Contas fixas": assinaturas (Netflix), contas da casa
--    (energia, água — valor estimado), anuais parceláveis (IPVA 3x, IPTU 10x)
--    e receitas recorrentes (salário).
-- 2) `categories.monthly_budget` — orçamento mensal por categoria.
-- 3) `goals` + `goal_contributions` — metas / caixinhas.

-- ── 1) Contas fixas ───────────────────────────────────────────────────────
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'subscription',
  ADD COLUMN IF NOT EXISTS flow TEXT NOT NULL DEFAULT 'expense',
  ADD COLUMN IF NOT EXISTS amount_type TEXT NOT NULL DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS icon TEXT,
  ADD COLUMN IF NOT EXISTS installments_total INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS installment_current INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS paid_by_member_id UUID
    REFERENCES public.workspace_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS consumer_share_percent INTEGER NOT NULL DEFAULT 100,
  -- Dia de vencimento "desejado" (31 = último dia em meses curtos, sem deslizar)
  ADD COLUMN IF NOT EXISTS due_day SMALLINT CHECK (due_day IS NULL OR due_day BETWEEN 1 AND 31);

UPDATE public.subscriptions
SET due_day = EXTRACT(DAY FROM next_billing_date)::SMALLINT
WHERE due_day IS NULL AND next_billing_date IS NOT NULL;

DO $$
BEGIN
  ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_billing_cycle_check;
  ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_billing_cycle_check
    CHECK (billing_cycle IN ('weekly', 'monthly', 'bimonthly', 'quarterly', 'semiannual', 'yearly'));

  ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_kind_check;
  ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_kind_check
    CHECK (kind IN ('subscription', 'bill', 'income'));

  ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_flow_check;
  ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_flow_check
    CHECK (flow IN ('expense', 'income'));

  ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_amount_type_check;
  ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_amount_type_check
    CHECK (amount_type IN ('fixed', 'estimated'));

  ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_installments_check;
  ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_installments_check
    CHECK (installments_total BETWEEN 1 AND 12
           AND installment_current BETWEEN 1 AND installments_total);

  ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_share_check;
  ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_share_check
    CHECK (consumer_share_percent BETWEEN 1 AND 100);
END $$;

COMMENT ON COLUMN public.subscriptions.kind IS
  'subscription = assinatura; bill = conta da casa/imposto; income = receita recorrente';
COMMENT ON COLUMN public.subscriptions.amount_type IS
  'fixed = valor certo; estimated = varia (energia, água) — amount é a estimativa';
COMMENT ON COLUMN public.subscriptions.installments_total IS
  'Parcelas por ciclo (IPVA 3x, IPTU 10x). Parcelas vencem mês a mês a partir do 1º vencimento.';

CREATE INDEX IF NOT EXISTS idx_transactions_subscription
  ON public.transactions(subscription_id, transaction_date DESC)
  WHERE subscription_id IS NOT NULL;

-- ── 2) Orçamento por categoria ────────────────────────────────────────────
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS monthly_budget DECIMAL(12, 2)
  CHECK (monthly_budget IS NULL OR monthly_budget > 0);

-- ── 3) Metas / caixinhas ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  icon TEXT,
  target_amount DECIMAL(12, 2) NOT NULL CHECK (target_amount > 0),
  saved_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  target_date DATE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_member_id UUID REFERENCES public.workspace_members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.goal_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  member_id UUID REFERENCES public.workspace_members(id) ON DELETE SET NULL,
  amount DECIMAL(12, 2) NOT NULL CHECK (amount <> 0),
  note TEXT,
  contributed_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_goals_workspace ON public.goals(workspace_id);
CREATE INDEX IF NOT EXISTS idx_goal_contributions_goal
  ON public.goal_contributions(goal_id, contributed_at DESC);

ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_contributions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS goals_all ON public.goals;
CREATE POLICY goals_all ON public.goals FOR ALL
  USING (is_workspace_member(workspace_id))
  WITH CHECK (is_workspace_member(workspace_id));

DROP POLICY IF EXISTS goal_contributions_all ON public.goal_contributions;
CREATE POLICY goal_contributions_all ON public.goal_contributions FOR ALL
  USING (is_workspace_member(workspace_id))
  WITH CHECK (
    is_workspace_member(workspace_id)
    AND EXISTS (
      SELECT 1 FROM public.goals g
      WHERE g.id = goal_id AND g.workspace_id = goal_contributions.workspace_id
    )
  );

-- saved_amount = soma dos aportes (mantido pelo banco, não pelo client)
CREATE OR REPLACE FUNCTION public.sync_goal_saved_amount()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Recalcula a(s) meta(s) afetada(s); o BEFORE UPDATE em goals faz a soma.
  UPDATE goals SET saved_amount = 0
  WHERE id IN (
    SELECT g FROM unnest(ARRAY[
      CASE WHEN TG_OP <> 'INSERT' THEN OLD.goal_id END,
      CASE WHEN TG_OP <> 'DELETE' THEN NEW.goal_id END
    ]) AS g WHERE g IS NOT NULL
  );
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_goal_saved_amount ON public.goal_contributions;
CREATE TRIGGER trg_sync_goal_saved_amount
  AFTER INSERT OR UPDATE OR DELETE ON public.goal_contributions
  FOR EACH ROW EXECUTE FUNCTION public.sync_goal_saved_amount();

-- saved_amount é sempre derivado dos aportes: ignora qualquer valor enviado.
CREATE OR REPLACE FUNCTION public.goals_derive_saved_amount()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.saved_amount := 0;
  ELSE
    NEW.saved_amount := COALESCE(
      (SELECT SUM(amount) FROM goal_contributions WHERE goal_id = NEW.id), 0);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_goals_derive_saved_amount ON public.goals;
CREATE TRIGGER trg_goals_derive_saved_amount
  BEFORE INSERT OR UPDATE ON public.goals
  FOR EACH ROW EXECUTE FUNCTION public.goals_derive_saved_amount();

-- due_day preenchido automaticamente (chat da IA e código antigo não enviam).
CREATE OR REPLACE FUNCTION public.subscriptions_fill_due_day()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.due_day IS NULL AND NEW.next_billing_date IS NOT NULL THEN
    NEW.due_day := EXTRACT(DAY FROM NEW.next_billing_date)::SMALLINT;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_subscriptions_fill_due_day ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_fill_due_day
  BEFORE INSERT ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.subscriptions_fill_due_day();

GRANT ALL ON public.goals TO authenticated;
GRANT ALL ON public.goal_contributions TO authenticated;
