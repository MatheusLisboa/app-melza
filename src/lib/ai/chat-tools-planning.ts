import { tool } from "ai";
import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";
import type { WorkspaceMember } from "@/types";
import { asBool, toolBool } from "@/lib/ai/loose-bool";
import { consumeAiWritePreview, stashAiWritePreview } from "@/lib/ai/pending-writes";
import { fetchAllRowsResult } from "@/lib/supabase/fetch-all";
import {
  CYCLE_LABEL,
  diffDaysISO,
  estimateFromHistory,
  monthlyEquivalent,
  occurrencesBetween,
  type RecurringLike,
} from "@/lib/finance/recurring";
import { budgetStatus, projectMonth, spentByCategory, type ProjectionItem } from "@/lib/finance/projection";
import { listInvoiceCycles } from "@/lib/utils/invoice-cycle";
import { appToday, todayISO } from "@/lib/utils/format";
import { contributeGoalAction, payRecurringAction } from "@/lib/actions/recurring";

type Supabase = Awaited<ReturnType<typeof createClient>>;

type SubRow = RecurringLike & {
  card_id: string | null;
  account_id: string | null;
  icon: string | null;
  cards: { name?: string } | null;
  accounts: { name?: string } | null;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

function endOfMonthISO(today: string) {
  const [y, m] = today.split("-").map(Number);
  return `${today.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
}

function matchName<T extends { name: string }>(rows: T[], needle: string) {
  const n = needle.trim().toLowerCase();
  const exact = rows.filter((r) => r.name.toLowerCase() === n);
  if (exact.length === 1) return { match: exact[0], ambiguous: [] as string[] };
  const partial = rows.filter((r) => r.name.toLowerCase().includes(n) || n.includes(r.name.toLowerCase()));
  if (partial.length === 1) return { match: partial[0], ambiguous: [] as string[] };
  return { match: null, ambiguous: partial.map((p) => p.name) };
}

/** Contas fixas ativas + histórico de pagamentos (para estimativas e "pago no mês"). */
async function loadRecurring(supabase: Supabase, workspaceId: string) {
  const since = new Date();
  since.setMonth(since.getMonth() - 7);
  const [{ data: subs, error }, { data: pays }] = await Promise.all([
    supabase
      .from("subscriptions")
      .select(
        "id, name, amount, billing_cycle, next_billing_date, due_day, installments_total, installment_current, is_active, flow, kind, amount_type, icon, card_id, account_id, cards(name), accounts(name)"
      )
      .eq("workspace_id", workspaceId)
      .eq("is_active", true),
    supabase
      .from("transactions")
      .select("subscription_id, amount, transaction_date")
      .eq("workspace_id", workspaceId)
      .not("subscription_id", "is", null)
      .neq("status", "cancelled")
      .gte("transaction_date", since.toISOString().slice(0, 10))
      .order("transaction_date", { ascending: false }),
  ]);
  const history = new Map<string, { amount: number; date: string }[]>();
  for (const p of pays ?? []) {
    const list = history.get(p.subscription_id as string) ?? [];
    list.push({ amount: Number(p.amount), date: p.transaction_date as string });
    history.set(p.subscription_id as string, list);
  }
  const rows = ((subs ?? []) as unknown as SubRow[]).map((s) => ({ ...s, amount: Number(s.amount) }));
  const estimate = (r: RecurringLike) =>
    estimateFromHistory(r, (history.get(r.id) ?? []).map((h) => h.amount)) /
    Math.max(1, r.installments_total ?? 1);
  return { rows, history, estimate, error: error?.message ?? null };
}

export function buildPlanningTools(opts: { supabase: Supabase; member: WorkspaceMember; workspaceId: string }) {
  const { supabase, member, workspaceId } = opts;

  return {
    getUpcomingBills: tool({
      description:
        "Contas fixas (luz, água, IPVA, aluguel, assinaturas) e receitas fixas: o que está atrasado, o que vence nos próximos dias e o que já foi pago neste mês.",
      inputSchema: z.object({
        days: z.number().int().min(1).max(120).optional().describe("Janela em dias a partir de hoje (padrão 30)"),
      }),
      execute: async ({ days }) => {
        const today = todayISO();
        const to = new Date(appToday());
        to.setDate(to.getDate() + (days ?? 30));
        const toISO = to.toISOString().slice(0, 10);
        const { rows, history, estimate, error } = await loadRecurring(supabase, workspaceId);
        if (error) return { error };

        const overdue = rows
          .filter((r) => r.next_billing_date && r.next_billing_date < today)
          .map((r) => ({
            name: r.name,
            dueDate: r.next_billing_date,
            daysLate: -diffDaysISO(r.next_billing_date!, today),
            amount: r2(estimate(r)),
            estimated: r.amount_type === "estimated",
          }));
        const upcoming = rows
          .flatMap((r) => occurrencesBetween(r, today, toISO, estimate))
          .sort((a, b) => (a.date < b.date ? -1 : 1))
          .map((o) => ({
            name: o.installmentsTotal > 1 ? `${o.name} (${o.installment}/${o.installmentsTotal})` : o.name,
            date: o.date,
            amount: r2(o.amount),
            type: o.flow === "income" ? "receita" : "conta",
          }));
        const month = today.slice(0, 7);
        const paidThisMonth = rows.flatMap((r) =>
          (history.get(r.id) ?? [])
            .filter((h) => h.date.slice(0, 7) === month)
            .map((h) => ({ name: r.name, date: h.date, amount: r2(h.amount) }))
        );
        return {
          today,
          until: toISO,
          overdue,
          upcoming,
          paidThisMonth,
          totals: {
            toPay: r2(upcoming.filter((u) => u.type === "conta").reduce((s, u) => s + u.amount, 0)),
            toReceive: r2(upcoming.filter((u) => u.type === "receita").reduce((s, u) => s + u.amount, 0)),
            overdue: r2(overdue.reduce((s, o) => s + o.amount, 0)),
          },
          fixedMonthlyCost: r2(
            rows.filter((r) => r.flow !== "income").reduce((s, r) => s + monthlyEquivalent(r, estimate(r) * (r.installments_total ?? 1)), 0)
          ),
        };
      },
    }),

    getMonthOutlook: tool({
      description:
        "Previsão do saldo até o fim do mês: saldo atual das contas, contas fixas e receitas a vencer, faturas de cartão a vencer, saldo previsto e o dia de menor saldo.",
      inputSchema: z.object({}),
      execute: async () => {
        const today = todayISO();
        const monthEnd = endOfMonthISO(today);
        const [{ data: accounts }, { data: cards }, recurring] = await Promise.all([
          supabase.from("accounts").select("current_balance").eq("workspace_id", workspaceId).eq("is_active", true),
          supabase.from("cards").select("id, name, closing_day, due_day").eq("workspace_id", workspaceId).eq("is_active", true),
          loadRecurring(supabase, workspaceId),
        ]);
        const balance = (accounts ?? []).reduce((s, a) => s + Number(a.current_balance ?? 0), 0);
        const items: ProjectionItem[] = [];

        for (const r of recurring.rows) {
          // Conta paga no cartão entra pela fatura — não contar duas vezes
          if (r.flow !== "income" && r.card_id) continue;
          for (const o of occurrencesBetween(r, today, monthEnd, recurring.estimate)) {
            items.push({ date: o.date, amount: o.amount, flow: o.flow, label: o.name, source: "recurring" });
          }
        }

        const dues: { card: string; dueDate: string; remaining: number }[] = [];
        if (cards?.length) {
          const cycles = cards.flatMap((c) =>
            listInvoiceCycles(c.closing_day, c.due_day, { past: 2, future: 1 }, appToday())
              .filter((cy) => cy.dueDate && cy.dueDate >= today && cy.dueDate <= monthEnd)
              .map((cy) => ({ card: c, cy }))
          );
          if (cycles.length) {
            const from = cycles.reduce((m, x) => (x.cy.from < m ? x.cy.from : m), cycles[0].cy.from);
            const to = cycles.reduce((m, x) => (x.cy.to > m ? x.cy.to : m), cycles[0].cy.to);
            const [{ data: txs }, { data: payments }] = await Promise.all([
              fetchAllRowsResult<{ amount: number; card_id: string; transaction_date: string; transaction_type: string }>(() =>
                supabase
                  .from("transactions")
                  .select("amount, card_id, transaction_date, transaction_type")
                  .eq("workspace_id", workspaceId)
                  .in("card_id", cards.map((c) => c.id))
                  .gte("transaction_date", from)
                  .lte("transaction_date", to)
                  .neq("status", "cancelled")
                  .order("transaction_date")
                  .order("id")
              ),
              supabase
                .from("transactions")
                .select("amount, tags")
                .eq("workspace_id", workspaceId)
                .contains("tags", ["invoice_payment"])
                .neq("status", "cancelled"),
            ]);
            for (const { card, cy } of cycles) {
              const total = (txs ?? [])
                .filter((t) => t.card_id === card.id && t.transaction_date >= cy.from && t.transaction_date <= cy.to && t.transaction_type !== "income")
                .reduce((s, t) => s + Number(t.amount), 0);
              const paid = (payments ?? [])
                .filter((p) => {
                  const tags = (p.tags as string[] | null) ?? [];
                  return tags.includes(`invoice_card:${card.id}`) && tags.includes(`invoice_cycle:${cy.key}`);
                })
                .reduce((s, p) => s + Number(p.amount), 0);
              const remaining = Math.max(0, total - paid);
              if (remaining > 0) {
                dues.push({ card: card.name, dueDate: cy.dueDate!, remaining: r2(remaining) });
                items.push({ date: cy.dueDate!, amount: remaining, flow: "expense", label: `Fatura ${card.name}`, source: "card" });
              }
            }
          }
        }

        const p = projectMonth({ balance, today, monthEnd, items });
        return {
          today,
          monthEnd,
          currentBalance: r2(p.startBalance),
          expectedIncome: r2(p.expectedIn),
          expectedExpenses: r2(p.expectedOut),
          projectedEndBalance: r2(p.projectedBalance),
          lowestBalance: r2(p.lowestBalance),
          lowestDate: p.lowestDate,
          cardInvoicesDue: dues,
          items: p.items.map((i) => ({ date: i.date, label: i.label, amount: r2(i.amount), flow: i.flow })),
          note: "Não inclui gastos variáveis do dia a dia que ainda não foram lançados.",
        };
      },
    }),

    getBudgets: tool({
      description: "Orçamento mensal por categoria: quanto já gastou, limite, % usado e categorias estouradas no mês atual.",
      inputSchema: z.object({}),
      execute: async () => {
        const today = todayISO();
        const monthStart = `${today.slice(0, 7)}-01`;
        const [{ data: cats, error }, { data: txs }] = await Promise.all([
          supabase.from("categories").select("id, name, icon, monthly_budget").eq("workspace_id", workspaceId).eq("type", "expense"),
          fetchAllRowsResult<{ amount: number; transaction_type: string; category_id: string | null; status: string; tags: string[] | null }>(() =>
            supabase
              .from("transactions")
              .select("amount, transaction_type, category_id, status, tags")
              .eq("workspace_id", workspaceId)
              .gte("transaction_date", monthStart)
              .lte("transaction_date", today)
              .order("transaction_date")
              .order("id")
          ),
        ]);
        if (error) return { error: /monthly_budget/.test(error.message) ? "Orçamentos indisponíveis: rode a migration 016." : error.message };
        const spent = spentByCategory(txs ?? []);
        const [y, m, d] = today.split("-").map(Number);
        const monthProgress = Math.round((d / new Date(y, m, 0).getDate()) * 100);
        const budgets = (cats ?? [])
          .filter((c) => c.monthly_budget)
          .map((c) => {
            const s = spent.get(c.id) ?? 0;
            const st = budgetStatus(s, Number(c.monthly_budget))!;
            return { category: `${c.icon ?? ""} ${c.name}`.trim(), spent: r2(s), budget: Number(c.monthly_budget), pctUsed: st.pct, remaining: st.remaining, status: st.level };
          })
          .sort((a, b) => b.pctUsed - a.pctUsed);
        const topWithoutBudget = (cats ?? [])
          .filter((c) => !c.monthly_budget && (spent.get(c.id) ?? 0) > 0)
          .map((c) => ({ category: c.name, spent: r2(spent.get(c.id) ?? 0) }))
          .sort((a, b) => b.spent - a.spent)
          .slice(0, 5);
        return {
          monthProgressPct: monthProgress,
          budgets,
          topWithoutBudget,
          message: budgets.length ? undefined : "Nenhum orçamento definido. Sugira criar em Orçamentos.",
        };
      },
    }),

    getGoals: tool({
      description: "Metas / caixinhas: quanto foi guardado, alvo, prazo e quanto guardar por mês para chegar no prazo.",
      inputSchema: z.object({}),
      execute: async () => {
        const { data, error } = await supabase
          .from("goals")
          .select("name, icon, target_amount, saved_amount, target_date, is_archived")
          .eq("workspace_id", workspaceId)
          .eq("is_archived", false)
          .order("created_at");
        if (error) return { error: /goals/.test(error.message) ? "Metas indisponíveis: rode a migration 016." : error.message };
        const today = todayISO();
        return {
          goals: (data ?? []).map((g) => {
            const target = Number(g.target_amount);
            const saved = Number(g.saved_amount);
            const remaining = Math.max(0, target - saved);
            const months = g.target_date ? Math.max(1, Math.ceil(diffDaysISO(g.target_date, today) / 30.4)) : null;
            return {
              name: `${g.icon ?? ""} ${g.name}`.trim(),
              saved: r2(saved),
              target,
              pct: Math.min(100, Math.round((saved / target) * 100)),
              targetDate: g.target_date,
              monthlyNeeded: months && remaining > 0 ? r2(remaining / months) : null,
            };
          }),
        };
      },
    }),

    payBill: tool({
      description:
        "Marca uma conta fixa como paga (ex.: 'paguei a luz, 187 reais'): cria o lançamento, ajusta o saldo e avança o vencimento. 1) confirm=false → preview + previewId; 2) confirm=true + MESMO previewId.",
      inputSchema: z.object({
        billName: z.string().describe("Nome da conta fixa, ex.: Energia, IPVA, Netflix"),
        amount: z.number().positive().optional().describe("Valor pago; omitir = valor previsto"),
        date: z.string().optional().describe("YYYY-MM-DD; padrão hoje"),
        confirm: toolBool.describe("false = preview; true = gravar"),
        previewId: z.string().optional(),
      }),
      execute: async ({ billName, amount, date, confirm, previewId }) => {
        const { rows, estimate, error } = await loadRecurring(supabase, workspaceId);
        if (error) return { error };
        const { match, ambiguous } = matchName(rows, billName);
        if (ambiguous.length) return { error: `Várias contas: ${ambiguous.join(", ")}` };
        if (!match) return { error: `Conta fixa "${billName}" não encontrada. Contas: ${rows.map((r) => r.name).join(", ") || "nenhuma"}` };
        if (!match.card_id && !match.account_id) {
          return { error: `"${match.name}" não tem cartão/conta de pagamento. Pague pela tela Contas fixas.` };
        }
        const payload = {
          id: match.id,
          name: match.name,
          amount: r2(amount ?? estimate(match)),
          date: date || todayISO(),
          paidWith: match.cards?.name ?? match.accounts?.name ?? null,
          dueDate: match.next_billing_date,
        };
        if (!asBool(confirm, false)) {
          const id = await stashAiWritePreview(supabase, { memberId: member.id, workspaceId, kind: "payBill", payload });
          return { needsConfirmation: true, previewId: id, preview: payload, message: "Mostre o resumo e aguarde a confirmação." };
        }
        const gate = await consumeAiWritePreview(supabase, { previewId, memberId: member.id, workspaceId, kind: "payBill", payload });
        if (!gate.ok) return { error: gate.error };
        const res = await payRecurringAction({ id: payload.id, amount: payload.amount, date: payload.date });
        if ("error" in res && res.error) return { error: res.error };
        return { success: true, paid: payload, nextDueDate: "next_billing_date" in res ? res.next_billing_date : undefined };
      },
    }),

    contributeGoal: tool({
      description:
        "Guarda (valor positivo) ou retira (negativo) dinheiro de uma meta/caixinha. Só registra, não move dinheiro entre contas. 1) confirm=false → preview + previewId; 2) confirm=true + MESMO previewId.",
      inputSchema: z.object({
        goalName: z.string(),
        amount: z.number().describe("Positivo = guardar; negativo = retirar"),
        confirm: toolBool.describe("false = preview; true = gravar"),
        previewId: z.string().optional(),
      }),
      execute: async ({ goalName, amount, confirm, previewId }) => {
        if (!amount) return { error: "Valor inválido" };
        const { data: goals, error } = await supabase
          .from("goals")
          .select("id, name, saved_amount, target_amount")
          .eq("workspace_id", workspaceId)
          .eq("is_archived", false);
        if (error) return { error: error.message };
        const { match, ambiguous } = matchName(goals ?? [], goalName);
        if (ambiguous.length) return { error: `Várias metas: ${ambiguous.join(", ")}` };
        if (!match) return { error: `Meta "${goalName}" não encontrada` };
        if (amount < 0 && -amount > Number(match.saved_amount)) return { error: "Retirada maior que o valor guardado" };
        const payload = { goal_id: match.id, goal: match.name, amount: r2(amount) };
        if (!asBool(confirm, false)) {
          const id = await stashAiWritePreview(supabase, { memberId: member.id, workspaceId, kind: "contributeGoal", payload });
          return {
            needsConfirmation: true,
            previewId: id,
            preview: { ...payload, savedAfter: r2(Number(match.saved_amount) + amount), target: Number(match.target_amount) },
          };
        }
        const gate = await consumeAiWritePreview(supabase, { previewId, memberId: member.id, workspaceId, kind: "contributeGoal", payload });
        if (!gate.ok) return { error: gate.error };
        const res = await contributeGoalAction({ goal_id: payload.goal_id, amount: payload.amount, note: "Via Chat IA" });
        if ("error" in res && res.error) return { error: res.error };
        return { success: true, goal: payload.goal, amount: payload.amount };
      },
    }),
  };
}

export { CYCLE_LABEL };
