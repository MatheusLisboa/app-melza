"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useCategories } from "@/lib/hooks/use-recurring";
import { budgetStatus } from "@/lib/finance/projection";
import { formatCurrency } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { WorkspaceMember } from "@/types";

/** Orçamentos em alerta (≥ 80%) no dashboard. Some se nada estiver perto do limite. */
export function BudgetAlerts({
  member,
  spent,
}: {
  member: WorkspaceMember;
  spent: Map<string, number>;
}) {
  const { data: categories = [] } = useCategories(member.workspace_id);
  const alerts = useMemo(
    () =>
      categories
        .filter((c) => c.monthly_budget && c.type === "expense")
        .map((c) => {
          const s = spent.get(c.id) ?? 0;
          return { c, s, st: budgetStatus(s, c.monthly_budget)! };
        })
        .filter((a) => a.st.level !== "ok")
        .sort((a, b) => b.st.pct - a.st.pct)
        .slice(0, 3),
    [categories, spent]
  );

  if (!alerts.length) return null;

  return (
    <div className="mt-6 px-5 md:px-6">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[13px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">Orçamentos</p>
        <Link href="/budgets" className="text-[13px] font-medium text-[var(--color-text-2)] hover:text-[var(--color-text)]">
          Ver todos
        </Link>
      </div>
      <div className="space-y-2">
        {alerts.map(({ c, s, st }) => (
          <Link
            key={c.id}
            href="/budgets"
            className="block rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)] px-4 py-3"
          >
            <div className="flex items-center gap-2.5">
              <span className="text-base">{c.icon}</span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-[var(--color-text)]">{c.name}</span>
              <span
                className={cn(
                  "text-[12px] font-semibold",
                  st.level === "over" ? "text-[var(--color-expense)]" : "text-[var(--color-warning)]"
                )}
              >
                {st.pct}%
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--color-chip)]">
              <div
                className={cn(
                  "h-full rounded-full",
                  st.level === "over" ? "bg-[var(--color-expense)]" : "bg-[var(--color-warning)]"
                )}
                style={{ width: `${Math.min(100, st.pct)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[12px] text-[var(--color-text-2)]">
              {formatCurrency(s)} de {formatCurrency(Number(c.monthly_budget))}
              {st.remaining < 0
                ? ` · estourou ${formatCurrency(-st.remaining)}`
                : ` · restam ${formatCurrency(st.remaining)}`}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
