"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/supabase/workspace";
import {
  goalContributionSchema,
  goalSchema,
  payRecurringSchema,
  recurringSchema,
  type GoalInput,
  type PayRecurringInput,
  type RecurringInput,
} from "@/lib/validations/recurring";
import { parsePaymentMethod } from "@/lib/utils/payment-method";
import { advanceRecurring, type RecurringLike } from "@/lib/finance/recurring";
import {
  accountBalanceDelta,
  adjustAccountBalance,
} from "@/lib/finance/account-balance";

type Result<T = object> = ({ success: true } & T) | { error: string };

function revalidateRecurring() {
  for (const p of ["/subscriptions", "/dashboard", "/transactions", "/calendar", "/reports"]) {
    revalidatePath(p);
  }
}

function firstIssue(err: { issues: { message: string }[] }) {
  return err.issues[0]?.message ?? "Dados inválidos";
}

function rowFromInput(input: RecurringInput) {
  const payment = input.payment_method ? parsePaymentMethod(input.payment_method) : null;
  return {
    name: input.name.trim(),
    icon: input.icon || null,
    kind: input.kind,
    flow: input.kind === "income" ? "income" : "expense",
    amount: input.amount,
    amount_type: input.amount_type,
    billing_cycle: input.billing_cycle,
    next_billing_date: input.next_billing_date,
    due_day: Number(input.next_billing_date.slice(8, 10)),
    installments_total: input.installments_total,
    installment_current: 1,
    card_id: payment?.kind === "card" ? payment.id : null,
    account_id: payment?.kind === "account" ? payment.id : null,
    category_id: input.category_id || null,
    paid_by_member_id: input.paid_by_member_id || null,
    consumer_share_percent: input.consumer_share_percent ?? 100,
    notes: input.notes?.trim() || null,
  };
}

export async function createRecurringAction(raw: RecurringInput): Promise<Result> {
  const parsed = recurringSchema.safeParse(raw);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const member = await requireMember();
  const supabase = await createClient();

  const { error } = await supabase.from("subscriptions").insert({
    workspace_id: member.workspace_id,
    is_active: true,
    ...rowFromInput(parsed.data),
  });
  if (error) return { error: friendly(error.message) };
  revalidateRecurring();
  return { success: true };
}

export async function updateRecurringAction(
  id: string,
  raw: RecurringInput
): Promise<Result> {
  const parsed = recurringSchema.safeParse(raw);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const member = await requireMember();
  const supabase = await createClient();

  const row = rowFromInput(parsed.data);
  // Editar não reinicia a parcela em andamento, a menos que o total mude
  const { data: current } = await supabase
    .from("subscriptions")
    .select("installments_total, installment_current")
    .eq("id", id)
    .eq("workspace_id", member.workspace_id)
    .maybeSingle();
  if (current && current.installments_total === row.installments_total) {
    row.installment_current = Math.min(
      current.installment_current ?? 1,
      row.installments_total
    );
  }

  const { error } = await supabase
    .from("subscriptions")
    .update(row)
    .eq("id", id)
    .eq("workspace_id", member.workspace_id);
  if (error) return { error: friendly(error.message) };
  revalidateRecurring();
  return { success: true };
}

export async function toggleRecurringAction(id: string, isActive: boolean): Promise<Result> {
  const member = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("subscriptions")
    .update({ is_active: isActive })
    .eq("id", id)
    .eq("workspace_id", member.workspace_id);
  if (error) return { error: error.message };
  revalidateRecurring();
  return { success: true };
}

export async function deleteRecurringAction(id: string): Promise<Result> {
  const member = await requireMember();
  const supabase = await createClient();
  // Lançamentos já pagos ficam no histórico (FK subscription_id vira null)
  const { error } = await supabase
    .from("subscriptions")
    .delete()
    .eq("id", id)
    .eq("workspace_id", member.workspace_id);
  if (error) return { error: error.message };
  revalidateRecurring();
  return { success: true };
}

async function loadRecurring(id: string) {
  const member = await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("id", id)
    .eq("workspace_id", member.workspace_id)
    .single();
  return { member, supabase, sub: data, error };
}

/** Pula este vencimento (ex.: conta não veio) sem gerar lançamento. */
export async function skipRecurringAction(id: string): Promise<Result> {
  const { member, supabase, sub, error } = await loadRecurring(id);
  if (error || !sub) return { error: error?.message ?? "Conta não encontrada" };
  if (!sub.next_billing_date) return { error: "Defina o próximo vencimento" };

  const adv = advanceRecurring(sub as RecurringLike);
  const { error: updError } = await supabase
    .from("subscriptions")
    .update(adv)
    .eq("id", id)
    .eq("workspace_id", member.workspace_id);
  if (updError) return { error: updError.message };
  revalidateRecurring();
  return { success: true };
}

/**
 * "Paguei" / "Recebi": cria o lançamento com o valor REAL (contas variáveis),
 * ajusta o saldo da conta e avança o vencimento (parcela seguinte ou próximo ciclo).
 */
export async function payRecurringAction(
  raw: PayRecurringInput
): Promise<Result<{ next_billing_date: string }>> {
  const parsed = payRecurringSchema.safeParse(raw);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const input = parsed.data;

  const { member, supabase, sub, error } = await loadRecurring(input.id);
  if (error || !sub) return { error: error?.message ?? "Conta não encontrada" };
  if (!sub.is_active) return { error: "Esta conta está desativada" };
  if (!sub.next_billing_date) return { error: "Defina o próximo vencimento" };

  const isIncome = sub.flow === "income";
  const payment = input.payment_method
    ? parsePaymentMethod(input.payment_method)
    : sub.card_id
      ? { kind: "card" as const, id: sub.card_id as string }
      : sub.account_id
        ? { kind: "account" as const, id: sub.account_id as string }
        : null;

  if (!payment) {
    return { error: isIncome ? "Escolha a conta que recebeu" : "Escolha como pagou" };
  }
  if (isIncome && payment.kind === "card") {
    return { error: "Receita precisa entrar numa conta" };
  }

  const total = Math.max(1, sub.installments_total ?? 1);
  const current = Math.min(total, Math.max(1, sub.installment_current ?? 1));
  const description = total > 1 ? `${sub.name} (${current}/${total})` : sub.name;
  const transactionType = isIncome ? "income" : "expense";
  const payer = sub.paid_by_member_id || member.id;

  const { error: txError } = await supabase.from("transactions").insert({
    workspace_id: member.workspace_id,
    created_by_member_id: member.id,
    paid_by_member_id: payer,
    consumer_member_id: payer,
    consumer_share_percent: sub.consumer_share_percent ?? 100,
    amount: input.amount,
    currency: sub.currency || "BRL",
    transaction_type: transactionType,
    description,
    notes: sub.notes,
    category_id: sub.category_id,
    card_id: payment.kind === "card" ? payment.id : null,
    account_id: payment.kind === "account" ? payment.id : null,
    subscription_id: sub.id,
    is_recurring: true,
    transaction_date: input.date,
    status: "confirmed",
    paid_at: new Date().toISOString(),
  });
  if (txError) return { error: txError.message };

  if (payment.kind === "account") {
    await adjustAccountBalance(
      supabase,
      payment.id,
      accountBalanceDelta(transactionType, input.amount)
    );
  }

  const adv = advanceRecurring(sub as RecurringLike);
  const { error: updError } = await supabase
    .from("subscriptions")
    .update(adv)
    .eq("id", sub.id)
    .eq("workspace_id", member.workspace_id);
  if (updError) return { error: updError.message };

  revalidateRecurring();
  revalidatePath("/invoices");
  revalidatePath("/accounts");
  return { success: true, next_billing_date: adv.next_billing_date };
}

// ── Orçamento por categoria ─────────────────────────────────────────────────

export async function setCategoryBudgetAction(
  categoryId: string,
  budget: number | null
): Promise<Result> {
  if (budget != null && (!Number.isFinite(budget) || budget < 0)) {
    return { error: "Valor inválido" };
  }
  const member = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("categories")
    .update({ monthly_budget: budget && budget > 0 ? budget : null })
    .eq("id", categoryId)
    .eq("workspace_id", member.workspace_id);
  if (error) return { error: friendly(error.message) };
  revalidatePath("/reports");
  revalidatePath("/dashboard");
  return { success: true };
}

// ── Metas / caixinhas ───────────────────────────────────────────────────────

export async function createGoalAction(raw: GoalInput): Promise<Result> {
  const parsed = goalSchema.safeParse(raw);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const member = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("goals").insert({
    workspace_id: member.workspace_id,
    created_by_member_id: member.id,
    name: parsed.data.name,
    icon: parsed.data.icon || null,
    target_amount: parsed.data.target_amount,
    target_date: parsed.data.target_date || null,
  });
  if (error) return { error: friendly(error.message) };
  revalidatePath("/goals");
  return { success: true };
}

export async function updateGoalAction(id: string, raw: GoalInput): Promise<Result> {
  const parsed = goalSchema.safeParse(raw);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const member = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("goals")
    .update({
      name: parsed.data.name,
      icon: parsed.data.icon || null,
      target_amount: parsed.data.target_amount,
      target_date: parsed.data.target_date || null,
    })
    .eq("id", id)
    .eq("workspace_id", member.workspace_id);
  if (error) return { error: error.message };
  revalidatePath("/goals");
  return { success: true };
}

export async function archiveGoalAction(id: string, archived: boolean): Promise<Result> {
  const member = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("goals")
    .update({ is_archived: archived })
    .eq("id", id)
    .eq("workspace_id", member.workspace_id);
  if (error) return { error: error.message };
  revalidatePath("/goals");
  return { success: true };
}

export async function deleteGoalAction(id: string): Promise<Result> {
  const member = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("goals")
    .delete()
    .eq("id", id)
    .eq("workspace_id", member.workspace_id);
  if (error) return { error: error.message };
  revalidatePath("/goals");
  return { success: true };
}

/** Aporte (positivo) ou retirada (negativo). saved_amount é recalculado no banco. */
export async function contributeGoalAction(raw: {
  goal_id: string;
  amount: number;
  note?: string | null;
}): Promise<Result> {
  const parsed = goalContributionSchema.safeParse(raw);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const member = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("goal_contributions").insert({
    goal_id: parsed.data.goal_id,
    workspace_id: member.workspace_id,
    member_id: member.id,
    amount: parsed.data.amount,
    note: parsed.data.note || null,
  });
  if (error) return { error: friendly(error.message) };
  revalidatePath("/goals");
  return { success: true };
}

/** Erros de schema antigo → instrução clara. */
function friendly(message: string): string {
  if (/column .* does not exist|could not find the .* column|relation .* does not exist|schema cache/i.test(message)) {
    return "Banco desatualizado: rode a migration 016_contas_fixas_budgets_goals.sql no Supabase.";
  }
  return message;
}
