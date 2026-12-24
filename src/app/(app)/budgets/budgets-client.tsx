"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fetchAllRowsResult } from "@/lib/supabase/fetch-all";
import { useCategories } from "@/lib/hooks/use-recurring";
import { budgetStatus, spentByCategory } from "@/lib/finance/projection";
import { setCategoryBudgetAction } from "@/lib/actions/recurring";
import { endOfMonth, formatCurrency, startOfMonth, toISODate, addMonths } from "@/lib/utils/format";
import { haptic } from "@/lib/utils/haptics";
import { MonthSwitcher } from "@/components/shared/month-switcher";
import { ResponsiveSheet } from "@/components/design-system/responsive-sheet";
import { Btn, DsSkeleton } from "@/components/design-system";
import { MoneyInput } from "@/components/transactions/money-input";
import { cn } from "@/lib/utils";
import type { Category, WorkspaceMember } from "@/types";

type Tx = {
  amount: number;
  transaction_type: string;
  category_id: string | null;
  status: string;
  tags: string[] | null;
  transaction_date: string;
};

export function BudgetsClient({ member }: { member: WorkspaceMember }) {
  const ws = member.workspace_id;
  const qc = useQueryClient();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [editing, setEditing] = useState<Category | null>(null);
  const [value, setValue] = useState(0);
  const [saving, setSaving] = useState(false);

  const from = toISODate(month);
  const to = toISODate(endOfMonth(month));
  // 3 meses antes: média para sugerir orçamento
  const histFrom = toISODate(startOfMonth(addMonths(month, -3)));

  const { data: categories = [], isLoading: catLoading } = useCategories(ws);
  const { data: txs = [], isLoading } = useQuery({
    queryKey: ["budgets", ws, histFrom, to],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await fetchAllRowsResult<Tx>(() =>
        supabase
          .from("transactions")
          .select("amount, transaction_type, category_id, status, tags, transaction_date")
          .eq("workspace_id", ws)
          .in("transaction_type", ["expense", "loan_given"])
          .gte("transaction_date", histFrom)
          .lte("transaction_date", to)
          .order("transaction_date")
          .order("id")
      );
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const spent = useMemo(
    () => spentByCategory(txs.filter((t) => t.transaction_date >= from && t.transaction_date <= to)),
    [txs, from, to]
  );
  const avg3 = useMemo(() => {
    const prev = spentByCategory(txs.filter((t) => t.transaction_date < from));
    const out = new Map<string, number>();
    for (const [k, v] of prev) out.set(k, v / 3);
    return out;
  }, [txs, from]);

  const expenseCats = categories.filter((c) => c.type === "expense");
  const withBudget = expenseCats
    .filter((c) => c.monthly_budget)
    .map((c) => ({ c, s: spent.get(c.id) ?? 0, st: budgetStatus(spent.get(c.id) ?? 0, c.monthly_budget)! }))
    .sort((a, b) => b.st.pct - a.st.pct);
  const withoutBudget = expenseCats
    .filter((c) => !c.monthly_budget)
    .sort((a, b) => (spent.get(b.id) ?? 0) - (spent.get(a.id) ?? 0));

  const totalBudget = withBudget.reduce((s, x) => s + Number(x.c.monthly_budget), 0);
  const totalSpent = withBudget.reduce((s, x) => s + x.s, 0);

  // Ritmo: no mês atual, quanto do mês já passou
  const now = new Date();
  const isCurrent = from.slice(0, 7) === toISODate(now).slice(0, 7);
  const monthProgress = isCurrent ? now.getDate() / endOfMonth(now).getDate() : 1;

  function openEdit(c: Category) {
    setEditing(c);
    setValue(Number(c.monthly_budget ?? 0) || Math.ceil((avg3.get(c.id) ?? 0) / 10) * 10);
  }

  async function save(budget: number | null) {
    if (!editing) return;
    setSaving(true);
    const res = await setCategoryBudgetAction(editing.id, budget);
    setSaving(false);
    if ("error" in res) return toast.error(res.error);
    haptic("success");
    toast.success(budget ? `Orçamento de ${editing.name} salvo` : `Orçamento de ${editing.name} removido`);
    await qc.invalidateQueries({ queryKey: ["categories"] });
    setEditing(null);
  }

  const loading = catLoading || isLoading;

  return (
    <div className="page-enter page-pad pb-28 md:px-6">
      <h1 className="text-page-title">Orçamentos</h1>
      <p className="mt-0.5 text-sm text-[var(--color-text-2)]">
        Defina um teto por categoria e acompanhe ao longo do mês.
      </p>

      <MonthSwitcher month={month} onChange={setMonth} className="mt-4" />

      {loading ? (
        <div className="mt-4 space-y-3">
          <DsSkeleton h="h-28" className="rounded-2xl" />
          <DsSkeleton h="h-20" className="rounded-2xl" />
        </div>
      ) : (
        <>
          {withBudget.length > 0 ? (
            <div className="mt-4 rounded-2xl bg-[var(--color-hero)] p-4 text-[var(--color-hero-fg)]">
              <p className="text-[11px] font-medium uppercase tracking-wider text-white/60">Total orçado</p>
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-money text-[26px]">{formatCurrency(totalSpent)}</p>
                <p className="text-[13px] text-white/70">de {formatCurrency(totalBudget)}</p>
              </div>
              <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-white/15">
                <div
                  className={cn("h-full rounded-full", totalSpent > totalBudget ? "bg-[var(--color-expense)]" : "bg-white")}
                  style={{ width: `${Math.min(100, (totalSpent / totalBudget) * 100)}%` }}
                />
                {isCurrent ? (
                  <span
                    className="absolute top-0 h-full w-0.5 bg-white/60"
                    style={{ left: `${monthProgress * 100}%` }}
                    title="Hoje"
                  />
                ) : null}
              </div>
              {isCurrent ? (
                <p className="mt-2 text-[12px] text-white/70">
                  {Math.round(monthProgress * 100)}% do mês passou ·{" "}
                  {totalSpent / totalBudget > monthProgress + 0.1
                    ? "gastando acima do ritmo"
                    : "dentro do ritmo"}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-[var(--color-line)] p-4 text-sm text-[var(--color-text-2)]">
              Nenhum orçamento ainda. Toque numa categoria abaixo — sugerimos um valor com base na média dos
              últimos 3 meses.
            </div>
          )}

          {withBudget.length > 0 ? (
            <section className="mt-6">
              <h2 className="mb-2 text-[13px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
                Com orçamento
              </h2>
              <ul className="space-y-2">
                {withBudget.map(({ c, s, st }) => {
                  const aheadOfPace = isCurrent && st.pct / 100 > monthProgress + 0.1 && st.level === "ok";
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="pressable block w-full rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)] px-4 py-3 text-left"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg">{c.icon}</span>
                          <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-[var(--color-text)]">
                            {c.name}
                          </span>
                          <span
                            className={cn(
                              "text-[13px] font-semibold",
                              st.level === "over"
                                ? "text-[var(--color-expense)]"
                                : st.level === "warn"
                                  ? "text-[var(--color-warning)]"
                                  : "text-[var(--color-text-2)]"
                            )}
                          >
                            {st.pct}%
                          </span>
                        </div>
                        <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-[var(--color-chip)]">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-500",
                              st.level === "over"
                                ? "bg-[var(--color-expense)]"
                                : st.level === "warn"
                                  ? "bg-[var(--color-warning)]"
                                  : "bg-[var(--color-text)]"
                            )}
                            style={{ width: `${Math.min(100, st.pct)}%` }}
                          />
                          {isCurrent ? (
                            <span
                              className="absolute top-0 h-full w-0.5 bg-[var(--color-text-3)]"
                              style={{ left: `${monthProgress * 100}%` }}
                            />
                          ) : null}
                        </div>
                        <div className="mt-1.5 flex justify-between text-[12px] text-[var(--color-text-2)]">
                          <span>
                            {formatCurrency(s)} de {formatCurrency(Number(c.monthly_budget))}
                          </span>
                          <span className={cn(st.remaining < 0 && "text-[var(--color-expense)]")}>
                            {st.remaining < 0 ? `+${formatCurrency(-st.remaining)}` : `restam ${formatCurrency(st.remaining)}`}
                          </span>
                        </div>
                        {aheadOfPace ? (
                          <p className="mt-1 text-[11px] text-[var(--color-warning)]">Acima do ritmo do mês</p>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          <section className="mt-6">
            <h2 className="mb-2 text-[13px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
              Sem orçamento
            </h2>
            <ul className="overflow-hidden rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)]">
              {withoutBudget.map((c, i) => (
                <li key={c.id} className={cn(i > 0 && "border-t border-[var(--color-line)]")}>
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--color-chip)]"
                  >
                    <span className="text-lg">{c.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-[var(--color-text)]">{c.name}</span>
                      {avg3.get(c.id) ? (
                        <span className="block text-[12px] text-[var(--color-text-2)]">
                          média {formatCurrency(avg3.get(c.id)!)}/mês
                        </span>
                      ) : null}
                    </span>
                    <span className="font-money text-[13px] text-[var(--color-text-2)]">
                      {formatCurrency(spent.get(c.id) ?? 0)}
                    </span>
                    <span className="text-[13px] font-medium text-[var(--color-text)]">Definir</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <ResponsiveSheet
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        title={
          <span className="flex items-center gap-2">
            <span className="text-xl">{editing?.icon}</span>
            Orçamento · {editing?.name}
          </span>
        }
        description={
          editing && avg3.get(editing.id)
            ? `Você gastou em média ${formatCurrency(avg3.get(editing.id)!)}/mês nos últimos 3 meses.`
            : "Quanto você quer gastar, no máximo, por mês?"
        }
        footer={
          <>
            <Btn fullWidth size="lg" onClick={() => save(value)} disabled={saving || value <= 0}>
              {saving ? "Salvando…" : "Salvar orçamento"}
            </Btn>
            {editing?.monthly_budget ? (
              <Btn variant="destructive" fullWidth onClick={() => save(null)} disabled={saving}>
                Remover orçamento
              </Btn>
            ) : null}
          </>
        }
      >
        <MoneyInput hero autoFocus value={value} onValueChange={setValue} />
      </ResponsiveSheet>
    </div>
  );
}
