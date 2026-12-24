"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Pause, Pencil, Play, Plus, SkipForward, Trash2 } from "lucide-react";
import { useAccounts, useCards, useWorkspaceMembers } from "@/lib/hooks/use-finance";
import {
  expectedOccurrenceAmount,
  useCategories,
  useRecurring,
  useRecurringHistory,
  type RecurringPayment,
} from "@/lib/hooks/use-recurring";
import {
  CYCLE_LABEL,
  diffDaysISO,
  monthlyEquivalent,
  occurrencesBetween,
  recurringStatus,
  type RecurringLike,
  type RecurringStatus,
} from "@/lib/finance/recurring";
import {
  deleteRecurringAction,
  skipRecurringAction,
  toggleRecurringAction,
} from "@/lib/actions/recurring";
import { endOfMonth, formatCurrency, startOfMonth, toISODate } from "@/lib/utils/format";
import { invalidateFinanceQueries } from "@/lib/finance/invalidate";
import { Btn, DsSkeleton, EmptyState } from "@/components/design-system";
import { SwipeRow, type SwipeAction } from "@/components/design-system/swipe-row";
import { MonthSwitcher } from "@/components/shared/month-switcher";
import { Sparkline } from "@/components/charts/sparkline";
import { RecurringFormSheet } from "@/components/recurring/recurring-form-sheet";
import { PayRecurringSheet } from "@/components/recurring/pay-recurring-sheet";
import { cn } from "@/lib/utils";
import type { Subscription, WorkspaceMember } from "@/types";

type View = "month" | "all";

interface MonthRow {
  key: string;
  recurring: Subscription;
  date: string;
  amount: number;
  status: RecurringStatus;
  installment?: number;
  installmentsTotal?: number;
  payable: boolean;
}

const STATUS_ORDER: Record<RecurringStatus, number> = {
  overdue: 0,
  today: 1,
  soon: 2,
  upcoming: 3,
  paid: 4,
  inactive: 5,
};

function shortDate(iso: string) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

function relativeDue(iso: string, today: string): string {
  const d = diffDaysISO(iso, today);
  if (d < 0) return `atrasada ${-d} ${-d === 1 ? "dia" : "dias"}`;
  if (d === 0) return "vence hoje";
  if (d === 1) return "vence amanhã";
  if (d <= 45) return `em ${d} dias`;
  const months = Math.round(d / 30);
  return `em ${months} ${months === 1 ? "mês" : "meses"}`;
}

export function SubscriptionsClient({ member }: { member: WorkspaceMember }) {
  const ws = member.workspace_id;
  const qc = useQueryClient();
  const { data: recurring = [], isLoading } = useRecurring(ws);
  const { data: history } = useRecurringHistory(ws);
  const { data: cards = [] } = useCards(ws);
  const { data: accounts = [] } = useAccounts(ws);
  const { data: categories = [] } = useCategories(ws);
  const { data: members = [] } = useWorkspaceMembers(ws);

  const [view, setView] = useState<View>("month");
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [paying, setPaying] = useState<Subscription | null>(null);

  const today = toISODate(new Date());
  const monthKey = toISODate(month).slice(0, 7);
  const isCurrentMonth = monthKey === today.slice(0, 7);
  const isPastMonth = monthKey < today.slice(0, 7);

  const refresh = async () => {
    invalidateFinanceQueries(qc);
    await qc.invalidateQueries({ queryKey: ["subscriptions"] });
    await qc.invalidateQueries({ queryKey: ["card-dues"] });
  };

  // ── visão do mês ─────────────────────────────────────────────────────────
  const monthRows = useMemo(() => {
    const from = toISODate(month);
    const to = toISODate(endOfMonth(month));
    const rows: MonthRow[] = [];

    for (const r of recurring) {
      const payments: RecurringPayment[] =
        history?.get(r.id)?.filter((p) => p.transaction_date.slice(0, 7) === monthKey) ?? [];
      for (const p of payments) {
        rows.push({
          key: `paid:${p.id}`,
          recurring: r,
          date: p.transaction_date,
          amount: p.amount,
          status: "paid",
          payable: false,
        });
      }
      if (isPastMonth || r.is_active === false || !r.next_billing_date) continue;

      const expected = expectedOccurrenceAmount(r, history);
      // Atrasadas aparecem no mês atual
      const fromForOcc = isCurrentMonth && r.next_billing_date < from ? r.next_billing_date : from;
      for (const o of occurrencesBetween(r as RecurringLike, fromForOcc, to, () => expected)) {
        rows.push({
          key: `occ:${r.id}:${o.date}`,
          recurring: r,
          date: o.date,
          amount: o.amount,
          status: recurringStatus({ ...(r as RecurringLike), next_billing_date: o.date }, today),
          installment: o.installment,
          installmentsTotal: o.installmentsTotal,
          payable: o.date === r.next_billing_date,
        });
      }
    }

    return rows.sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)
    );
  }, [recurring, history, month, monthKey, isCurrentMonth, isPastMonth, today]);

  const expenseRows = monthRows.filter((r) => r.recurring.flow !== "income");
  const incomeRows = monthRows.filter((r) => r.recurring.flow === "income");

  const summary = useMemo(() => {
    const sum = (rows: MonthRow[]) => rows.reduce((s, r) => s + r.amount, 0);
    const paid = sum(expenseRows.filter((r) => r.status === "paid"));
    const pending = sum(expenseRows.filter((r) => r.status !== "paid"));
    const overdue = expenseRows.filter((r) => r.status === "overdue").length;
    return {
      paid,
      pending,
      total: paid + pending,
      overdue,
      income: sum(incomeRows),
      incomeReceived: sum(incomeRows.filter((r) => r.status === "paid")),
    };
  }, [expenseRows, incomeRows]);

  // ── visão "todas" ───────────────────────────────────────────────────────
  const groups = useMemo(() => {
    const active = recurring.filter((r) => r.is_active);
    const isAnnual = (r: Subscription) =>
      ["quarterly", "semiannual", "yearly"].includes(r.billing_cycle);
    return [
      { key: "home", title: "Contas da casa", items: active.filter((r) => (r.kind ?? "subscription") === "bill" && !isAnnual(r)) },
      { key: "annual", title: "Anuais e impostos", items: active.filter((r) => r.kind !== "income" && isAnnual(r)) },
      { key: "subs", title: "Assinaturas", items: active.filter((r) => (r.kind ?? "subscription") === "subscription" && !isAnnual(r)) },
      { key: "income", title: "Receitas", items: active.filter((r) => r.kind === "income") },
      { key: "paused", title: "Pausadas", items: recurring.filter((r) => !r.is_active) },
    ].filter((g) => g.items.length);
  }, [recurring]);

  const fixedMonthly = useMemo(() => {
    let out = 0;
    let inc = 0;
    for (const r of recurring) {
      if (!r.is_active) continue;
      const paid = history?.get(r.id)?.map((p) => p.amount) ?? [];
      const est =
        r.amount_type === "estimated" && paid.length
          ? (paid.slice(0, 3).reduce((s, n) => s + n, 0) / Math.min(3, paid.length)) * (r.installments_total ?? 1)
          : Number(r.amount);
      const m = monthlyEquivalent(r as RecurringLike, est);
      if (r.flow === "income") inc += m;
      else out += m;
    }
    return { out, inc };
  }, [recurring, history]);

  function openNew() {
    setEditing(null);
    setFormOpen(true);
  }

  function actionsFor(r: Subscription, payable: boolean): SwipeAction[] {
    const list: SwipeAction[] = [
      {
        key: "edit",
        label: "Editar",
        icon: <Pencil className="h-4 w-4" />,
        onAction: () => {
          setEditing(r);
          setFormOpen(true);
        },
      },
    ];
    if (payable) {
      list.push({
        key: "skip",
        label: "Pular",
        icon: <SkipForward className="h-4 w-4" />,
        onAction: async () => {
          const res = await skipRecurringAction(r.id);
          if ("error" in res) return toast.error(res.error);
          toast.success(`${r.name}: vencimento pulado`);
          await refresh();
        },
      });
    }
    return list;
  }

  function manageActions(r: Subscription): SwipeAction[] {
    return [
      {
        key: "edit",
        label: "Editar",
        icon: <Pencil className="h-4 w-4" />,
        onAction: () => {
          setEditing(r);
          setFormOpen(true);
        },
      },
      {
        key: "toggle",
        label: r.is_active ? "Pausar" : "Reativar",
        icon: r.is_active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />,
        onAction: async () => {
          const res = await toggleRecurringAction(r.id, !r.is_active);
          if ("error" in res) return toast.error(res.error);
          toast.success(r.is_active ? `${r.name} pausada` : `${r.name} reativada`);
          await refresh();
        },
      },
      {
        key: "delete",
        label: "Excluir",
        tone: "danger",
        icon: <Trash2 className="h-4 w-4" />,
        onAction: async () => {
          if (!window.confirm(`Excluir "${r.name}"? Pagamentos já lançados continuam no histórico.`)) return;
          const res = await deleteRecurringAction(r.id);
          if ("error" in res) return toast.error(res.error);
          toast.success(`${r.name} excluída`);
          await refresh();
        },
      },
    ];
  }

  const payingExpected = paying ? expectedOccurrenceAmount(paying, history) : 0;

  return (
    <div className="page-enter page-pad pb-28 md:px-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-page-title">Contas fixas</h1>
          <p className="mt-0.5 text-sm text-[var(--color-text-2)]">
            Energia, água, IPVA, assinaturas e receitas que se repetem.
          </p>
        </div>
        <Btn size="sm" icon={<Plus className="h-4 w-4" />} onClick={openNew}>
          Nova
        </Btn>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-[var(--color-chip)] p-1">
        {(
          [
            ["month", "Por mês"],
            ["all", "Todas"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className={cn(
              "rounded-lg py-2 text-[13px] font-medium transition-colors",
              view === v ? "bg-[var(--color-card)] text-[var(--color-text)] shadow-sm" : "text-[var(--color-text-2)]"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="mt-5 space-y-3">
          <DsSkeleton h="h-28" className="rounded-2xl" />
          <DsSkeleton h="h-16" className="rounded-xl" />
          <DsSkeleton h="h-16" className="rounded-xl" />
        </div>
      ) : recurring.length === 0 ? (
        <EmptyState
          className="mt-6"
          title="Nenhuma conta fixa ainda"
          description="Cadastre energia, água, internet, IPVA, IPTU, assinaturas e seu salário para ver quanto já está comprometido no mês."
          actionLabel="Cadastrar a primeira"
          onAction={openNew}
        />
      ) : view === "month" ? (
        <>
          <MonthSwitcher month={month} onChange={setMonth} className="mt-4" />

          {/* Resumo do mês */}
          <div className="mt-4 rounded-2xl bg-[var(--color-hero)] p-4 text-[var(--color-hero-fg)]">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-white/60">
                  {isPastMonth ? "Pago no mês" : "Falta pagar"}
                </p>
                <p className="font-money text-[28px] leading-tight">
                  {formatCurrency(isPastMonth ? summary.paid : summary.pending)}
                </p>
              </div>
              {summary.overdue > 0 ? (
                <span className="rounded-full bg-[var(--color-expense)] px-2.5 py-1 text-[11px] font-semibold text-white">
                  {summary.overdue} atrasada{summary.overdue > 1 ? "s" : ""}
                </span>
              ) : null}
            </div>
            {!isPastMonth && summary.total > 0 ? (
              <>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-500"
                    style={{ width: `${Math.min(100, (summary.paid / summary.total) * 100)}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-[12px] text-white/70">
                  <span>Pago {formatCurrency(summary.paid)}</span>
                  <span>Previsto {formatCurrency(summary.total)}</span>
                </div>
              </>
            ) : null}
            {summary.income > 0 ? (
              <p className="mt-2 border-t border-white/10 pt-2 text-[12px] text-white/70">
                Receitas: {formatCurrency(summary.incomeReceived)} de {formatCurrency(summary.income)}
              </p>
            ) : null}
          </div>

          <RowList
            title="Contas"
            rows={expenseRows}
            today={today}
            onPay={setPaying}
            actionsFor={actionsFor}
            emptyText={isPastMonth ? "Nenhum pagamento registrado neste mês." : "Nada a pagar neste mês."}
          />
          {incomeRows.length ? (
            <RowList
              title="Receitas"
              rows={incomeRows}
              today={today}
              onPay={setPaying}
              actionsFor={actionsFor}
            />
          ) : null}
          <p className="mt-4 text-center text-[11px] text-[var(--color-text-3)] lg:hidden">
            Dica: arraste uma linha para a esquerda para editar ou pular.
          </p>
        </>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)] p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">Custo fixo / mês</p>
              <p className="mt-1 font-money text-[18px] text-[var(--color-text)]">≈ {formatCurrency(fixedMonthly.out)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)] p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">Receita fixa / mês</p>
              <p className="mt-1 font-money text-[18px] text-[var(--color-income)]">≈ {formatCurrency(fixedMonthly.inc)}</p>
            </div>
          </div>

          {groups.map((g) => (
            <section key={g.key} className="mt-6">
              <h2 className="mb-2 text-[13px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
                {g.title}
              </h2>
              <ul className="overflow-hidden rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)]">
                {g.items.map((r, i) => {
                  const paid = history?.get(r.id) ?? [];
                  const spark = paid.slice(0, 12).map((p) => p.amount).reverse();
                  const expected = expectedOccurrenceAmount(r, history);
                  const total = r.installments_total ?? 1;
                  return (
                    <li key={r.id} className={cn(i > 0 && "border-t border-[var(--color-line)]")}>
                      <SwipeRow actions={manageActions(r)}>
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(r);
                            setFormOpen(true);
                          }}
                          className={cn("flex w-full items-center gap-3 px-4 py-3.5 text-left", !r.is_active && "opacity-60")}
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-chip)] text-lg">
                            {r.icon ?? "🧾"}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-medium text-[var(--color-text)]">{r.name}</span>
                            <span className="block truncate text-[12px] text-[var(--color-text-2)]">
                              {CYCLE_LABEL[r.billing_cycle]}
                              {total > 1 ? ` · ${total}x` : ""}
                              {r.amount_type === "estimated" ? " · varia" : ""}
                              {r.next_billing_date && r.is_active ? ` · ${relativeDue(r.next_billing_date, today)}` : ""}
                            </span>
                          </span>
                          <span className="flex shrink-0 flex-col items-end gap-1">
                            <span
                              className={cn(
                                "font-money text-[15px]",
                                r.flow === "income" ? "text-[var(--color-income)]" : "text-[var(--color-text)]"
                              )}
                            >
                              {formatCurrency(expected)}
                            </span>
                            {spark.length >= 2 ? <Sparkline values={spark} width={64} height={18} /> : null}
                          </span>
                        </button>
                      </SwipeRow>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          <p className="mt-4 text-center text-[11px] text-[var(--color-text-3)] lg:hidden">
            Arraste para a esquerda para pausar ou excluir.
          </p>
        </>
      )}

      <RecurringFormSheet
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
        editing={editing}
        cards={cards}
        accounts={accounts}
        categories={categories}
        members={members}
        onSaved={refresh}
      />
      <PayRecurringSheet
        recurring={paying}
        expectedAmount={payingExpected}
        open={Boolean(paying)}
        onOpenChange={(o) => !o && setPaying(null)}
        cards={cards}
        accounts={accounts}
        onDone={refresh}
      />
    </div>
  );
}

const STATUS_STYLE: Record<RecurringStatus, { label: (r: MonthRow, today: string) => string; className: string }> = {
  overdue: {
    label: (r, t) => relativeDue(r.date, t),
    className: "text-[var(--color-expense)] font-medium",
  },
  today: { label: () => "vence hoje", className: "text-[var(--color-warning)] font-medium" },
  soon: { label: (r, t) => relativeDue(r.date, t), className: "text-[var(--color-text)]" },
  upcoming: { label: (r) => `vence ${shortDate(r.date)}`, className: "text-[var(--color-text-2)]" },
  paid: { label: (r) => `pago ${shortDate(r.date)}`, className: "text-[var(--color-income)]" },
  inactive: { label: () => "pausada", className: "text-[var(--color-text-3)]" },
};

function RowList({
  title,
  rows,
  today,
  onPay,
  actionsFor,
  emptyText,
}: {
  title: string;
  rows: MonthRow[];
  today: string;
  onPay: (r: Subscription) => void;
  actionsFor: (r: Subscription, payable: boolean) => SwipeAction[];
  emptyText?: string;
}) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-[13px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">{title}</h2>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--color-line)] px-4 py-5 text-sm text-[var(--color-text-2)]">
          {emptyText}
        </p>
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)]">
          {rows.map((row, i) => {
            const r = row.recurring;
            const isIncome = r.flow === "income";
            const st = STATUS_STYLE[row.status];
            return (
              <li key={row.key} className={cn(i > 0 && "border-t border-[var(--color-line)]")}>
                <SwipeRow actions={actionsFor(r, row.payable)} disabled={row.status === "paid"}>
                  <div className="flex items-center gap-3 px-4 py-3">
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg",
                        row.status === "paid" ? "bg-[var(--color-income)]/12" : "bg-[var(--color-chip)]"
                      )}
                    >
                      {row.status === "paid" ? <Check className="h-5 w-5 text-[var(--color-income)]" /> : r.icon ?? "🧾"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium text-[var(--color-text)]">
                        {r.name}
                        {row.installmentsTotal && row.installmentsTotal > 1 ? (
                          <span className="ml-1.5 text-[12px] font-normal text-[var(--color-text-2)]">
                            {row.installment}/{row.installmentsTotal}
                          </span>
                        ) : null}
                      </p>
                      <p className={cn("truncate text-[12px]", st.className)}>
                        {st.label(row, today)}
                        {row.status !== "paid" && r.amount_type === "estimated" ? (
                          <span className="text-[var(--color-text-2)]"> · estimado</span>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={cn(
                          "font-money text-[15px]",
                          isIncome ? "text-[var(--color-income)]" : "text-[var(--color-text)]",
                          row.status === "paid" && "opacity-70"
                        )}
                      >
                        {r.amount_type === "estimated" && row.status !== "paid" ? "~" : ""}
                        {formatCurrency(row.amount)}
                      </span>
                      {row.payable ? (
                        <button
                          type="button"
                          onClick={() => onPay(r)}
                          className="pressable touch-target inline-flex h-9 items-center rounded-full bg-[var(--color-ink)] px-3.5 text-[13px] font-semibold text-white dark:bg-[var(--color-pearl)] dark:text-[var(--color-ink)]"
                        >
                          {isIncome ? "Recebi" : "Paguei"}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </SwipeRow>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
