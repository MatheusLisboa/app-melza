"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import { useMonthProjection, useRecurringOccurrences } from "@/lib/hooks/use-recurring";
import { diffDaysISO } from "@/lib/finance/recurring";
import { endOfMonth, formatCurrency, toISODate } from "@/lib/utils/format";
import { DsSkeleton } from "@/components/design-system";
import { cn } from "@/lib/utils";
import type { WorkspaceMember } from "@/types";

function dueLabel(date: string, today: string) {
  const d = diffDaysISO(date, today);
  if (d < 0) return { text: `atrasada ${-d}d`, tone: "text-[var(--color-expense)]" };
  if (d === 0) return { text: "hoje", tone: "text-[var(--color-warning)]" };
  if (d === 1) return { text: "amanhã", tone: "text-[var(--color-text)]" };
  return { text: `${date.slice(8, 10)}/${date.slice(5, 7)}`, tone: "text-[var(--color-text-2)]" };
}

/**
 * "Vou fechar o mês no azul?" + próximas contas fixas.
 * Saldo das contas + receitas previstas − contas fixas − faturas até o fim do mês.
 */
export function MonthOutlook({ member }: { member: WorkspaceMember }) {
  const ws = member.workspace_id;
  const today = toISODate(new Date());
  const monthEnd = toISODate(endOfMonth(new Date()));
  const { projection, hasAccounts, isLoading } = useMonthProjection(ws);
  // Inclui atrasadas (vencimento antes de hoje ainda em aberto)
  const { occurrences, recurring } = useRecurringOccurrences(ws, "2000-01-01", monthEnd);

  const upcoming = useMemo(
    () =>
      occurrences
        .filter((o) => o.flow === "expense" && o.date === o.recurring.next_billing_date)
        .slice(0, 4),
    [occurrences]
  );

  if (isLoading) {
    return (
      <div className="mt-4 px-5 md:px-6">
        <DsSkeleton h="h-32" className="rounded-2xl" />
      </div>
    );
  }

  const noRecurring = recurring.length === 0;
  const positive = projection.projectedBalance >= 0;
  const dipsNegative = projection.lowestBalance < 0 && projection.lowestDate;

  return (
    <div className="mt-4 px-5 md:px-6">
      <div className="overflow-hidden rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)] shadow-card dark:shadow-card-dark">
        {hasAccounts ? (
          <Link href="/calendar" className="block px-4 pb-3 pt-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
                Previsão para o fim do mês
              </p>
              <ChevronRight className="h-4 w-4 text-[var(--color-text-3)]" />
            </div>
            <div className="mt-1 flex items-center gap-2">
              {positive ? (
                <TrendingUp className="h-5 w-5 text-[var(--color-income)]" />
              ) : (
                <TrendingDown className="h-5 w-5 text-[var(--color-expense)]" />
              )}
              <span
                className={cn(
                  "font-money text-[24px] leading-tight",
                  positive ? "text-[var(--color-text)]" : "text-[var(--color-expense)]"
                )}
              >
                {formatCurrency(projection.projectedBalance)}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--color-text-2)]">
              <span>Hoje {formatCurrency(projection.startBalance)}</span>
              {projection.expectedIn > 0 ? (
                <span className="text-[var(--color-income)]">+ {formatCurrency(projection.expectedIn)}</span>
              ) : null}
              {projection.expectedOut > 0 ? (
                <span>− {formatCurrency(projection.expectedOut)} a pagar</span>
              ) : null}
            </div>
            {dipsNegative ? (
              <p className="mt-2 rounded-lg bg-[var(--color-expense)]/10 px-2.5 py-1.5 text-[12px] font-medium text-[var(--color-expense)]">
                Saldo fica negativo em {projection.lowestDate!.slice(8, 10)}/{projection.lowestDate!.slice(5, 7)} (
                {formatCurrency(projection.lowestBalance)}) — antes de a receita entrar.
              </p>
            ) : null}
          </Link>
        ) : null}

        <div className={cn(hasAccounts && "border-t border-[var(--color-line)]")}>
          <div className="flex items-center justify-between px-4 pb-1 pt-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
              Contas a pagar
            </p>
            <Link href="/subscriptions" className="text-[12px] font-medium text-[var(--color-text-2)] hover:text-[var(--color-text)]">
              {noRecurring ? "Cadastrar" : "Ver todas"}
            </Link>
          </div>
          {noRecurring ? (
            <Link href="/subscriptions" className="block px-4 pb-4 pt-1 text-[13px] text-[var(--color-text-2)]">
              Cadastre energia, água, IPVA e salário para ver a previsão do mês.
            </Link>
          ) : upcoming.length === 0 ? (
            <p className="px-4 pb-4 pt-1 text-[13px] text-[var(--color-text-2)]">
              Tudo pago até o fim do mês. 🎉
            </p>
          ) : (
            <ul className="pb-1">
              {upcoming.map((o) => {
                const due = dueLabel(o.date, today);
                return (
                  <li key={`${o.recurringId}:${o.date}`}>
                    <Link
                      href="/subscriptions"
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-[var(--color-chip)]"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-chip)] text-base">
                        {o.recurring.icon ?? "🧾"}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-[var(--color-text)]">
                        {o.name}
                        {o.installmentsTotal > 1 ? (
                          <span className="ml-1 text-[12px] font-normal text-[var(--color-text-2)]">
                            {o.installment}/{o.installmentsTotal}
                          </span>
                        ) : null}
                      </span>
                      <span className={cn("text-[12px]", due.tone)}>{due.text}</span>
                      <span className="w-[88px] text-right font-money text-[13px] text-[var(--color-text)]">
                        {o.recurring.amount_type === "estimated" ? "~" : ""}
                        {formatCurrency(o.amount)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
