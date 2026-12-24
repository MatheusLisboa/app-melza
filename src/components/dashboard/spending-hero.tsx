"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { formatCurrency } from "@/lib/utils/format";
import { NumberRoll } from "@/components/design-system/number-roll";
import { cn } from "@/lib/utils";
import type { CategorySpend } from "@/lib/finance/spending";

/**
 * Hero do dashboard: quanto já saiu no mês e para onde foi.
 * O saldo fica como linha secundária: o foco é o gasto.
 */
export function SpendingHero({
  monthName,
  total,
  prevTotal,
  prevLabel,
  categories,
  balance,
  income,
  loading = false,
  className,
}: {
  monthName: string;
  total: number;
  prevTotal: number | null;
  /** ex.: "nov até dia 24" */
  prevLabel: string;
  categories: CategorySpend[];
  balance: number;
  income: number;
  loading?: boolean;
  className?: string;
}) {
  const delta =
    prevTotal != null && prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;
  const top = categories.slice(0, 5);
  const rest = Math.max(0, 1 - top.reduce((s, c) => s + c.share, 0));

  return (
    <section
      className={cn(
        "hero-glow glass-edge relative overflow-hidden rounded-3xl bg-(--color-hero) px-5 pb-5 pt-5 text-(--color-hero-fg) shadow-card dark:shadow-card-dark",
        className
      )}
      aria-label={`Gastos de ${monthName}`}
      style={{ ["--glow" as string]: top[0]?.color ?? "var(--color-silver)" }}
    >
      <div
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full opacity-[0.06]"
        style={{ background: "var(--color-hero-fg)" }}
        aria-hidden
      />

      <div className="relative flex items-center justify-between gap-2">
        <p className="text-tiny font-semibold uppercase tracking-[0.08em] text-(--color-silver)">
          Gastos de {monthName}
        </p>
        {delta != null && !loading ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-tiny font-semibold",
              delta > 0 ? "bg-white/10 text-(--color-expense)" : "bg-white/10 text-(--color-income)"
            )}
            title={`Comparado a ${prevLabel}`}
          >
            {delta > 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {Math.abs(delta)}%
          </span>
        ) : null}
      </div>

      {loading ? (
        <div className="relative mt-3 h-10 w-52 animate-pulse rounded-lg bg-white/10" />
      ) : (
        <p className="relative mt-2 font-mono text-display-lg font-extrabold leading-none tracking-tight">
          <NumberRoll value={total} />
        </p>
      )}
      <p className="relative mt-1.5 text-footnote text-(--color-silver)">
        {prevTotal != null && prevTotal > 0
          ? `${formatCurrency(prevTotal)} em ${prevLabel}`
          : "Primeiro mês com dados para comparar"}
      </p>

      {/* Para onde foi: barra empilhada por categoria */}
      {top.length > 0 ? (
        <div className="relative mt-5">
          <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
            {top.map((c) => (
              <span
                key={c.id}
                className="h-full first:rounded-l-full"
                style={{ width: `${Math.max(2, c.share * 100)}%`, background: c.color }}
              />
            ))}
            {rest > 0.01 ? <span className="h-full flex-1 bg-white/25" /> : null}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">
            {top.slice(0, 3).map((c) => (
              <li key={c.id} className="flex items-center gap-1.5 text-footnote">
                <span className="h-2 w-2 rounded-full" style={{ background: c.color }} aria-hidden />
                <span className="text-(--color-hero-fg)/90">{c.name}</span>
                <span className="font-mono text-tiny text-(--color-silver)">{Math.round(c.share * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="relative mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
        <div>
          <p className="text-tiny uppercase tracking-wide text-(--color-silver)">Nas contas</p>
          <p className="mt-0.5 font-mono text-callout font-semibold">{formatCurrency(balance)}</p>
        </div>
        <div className="text-right">
          <p className="text-tiny uppercase tracking-wide text-(--color-silver)">Entradas</p>
          <p className="mt-0.5 font-mono text-callout font-semibold text-(--color-income)">
            {formatCurrency(income)}
          </p>
        </div>
      </div>
    </section>
  );
}
