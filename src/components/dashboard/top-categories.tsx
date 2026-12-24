"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatCurrency } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { CategorySpend } from "@/lib/finance/spending";

/** "Onde você está gastando": categorias do mês, com a variação contra o mês anterior. */
export function TopCategories({
  rows,
  limit = 5,
  budgets,
  prevMonth = "mês ant.",
  className,
}: {
  rows: CategorySpend[];
  limit?: number;
  /** Orçamento mensal por categoria (opcional) */
  budgets?: Map<string, number>;
  /** Mês de comparação, ex.: "nov" */
  prevMonth?: string;
  className?: string;
}) {
  const shown = rows.slice(0, limit);
  const others = rows.slice(limit);
  const othersTotal = others.reduce((s, r) => s + r.total, 0);
  const max = shown[0]?.total || 1;

  return (
    <section className={cn("px-5 md:px-6", className)}>
      <div className="mb-3 flex items-end justify-between gap-2">
        <div>
          <h2 className="text-headline font-bold tracking-tight text-(--color-text)">
            Onde você está gastando
          </h2>
          <p className="mt-0.5 text-xs text-(--color-text-2)">Categorias do mês · toque para ver as compras</p>
        </div>
        <Link
          href="/reports"
          className="shrink-0 text-footnote font-medium text-(--color-text-2) hover:text-(--color-text)"
        >
          Relatório
        </Link>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-(--color-line) bg-card px-4 py-6 text-center">
          <p className="text-sm text-(--color-text-2)">Nenhum gasto neste mês ainda.</p>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-(--color-line) bg-card shadow-card dark:shadow-card-dark">
          {shown.map((c, i) => {
            const budget = budgets?.get(c.id);
            const over = budget != null && budget > 0 && c.total > budget;
            return (
              <li key={c.id} className={cn(i > 0 && "border-t border-(--color-line-soft)")}>
                <Link
                  href={c.id === "none" ? "/transactions" : `/transactions?category=${encodeURIComponent(c.id)}`}
                  className="pressable-subtle flex items-center gap-3 px-4 py-3.5"
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl"
                    style={{ background: `color-mix(in srgb, ${c.color} 16%, transparent)` }}
                    aria-hidden
                  >
                    {c.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-callout font-semibold text-(--color-text)">{c.name}</p>
                      <p className="shrink-0 font-mono text-callout font-bold text-(--color-text)">
                        {formatCurrency(c.total)}
                      </p>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-(--color-chip)">
                      <div
                        className="h-full rounded-full transition-[width] duration-500"
                        style={{ width: `${Math.max(3, (c.total / max) * 100)}%`, background: c.color }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 whitespace-nowrap text-tiny text-(--color-text-2)">
                      <span className="min-w-0 truncate">
                        {c.count} {c.count === 1 ? "compra" : "compras"} · {Math.round(c.share * 100)}%
                        {budget ? (
                          <span className={cn(over && "font-semibold text-(--color-expense)")}>
                            {" "}
                            · orçamento {formatCurrency(budget)}
                          </span>
                        ) : null}
                      </span>
                      <Delta pct={c.deltaPct} prevMonth={prevMonth} />
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-(--color-text-3)" aria-hidden />
                </Link>
              </li>
            );
          })}
          {others.length > 0 ? (
            <li className="border-t border-(--color-line-soft)">
              <Link
                href="/reports"
                className="flex items-center justify-between px-4 py-3 text-footnote text-(--color-text-2)"
              >
                <span>
                  + {others.length} {others.length === 1 ? "categoria" : "categorias"}
                </span>
                <span className="font-mono">{formatCurrency(othersTotal)}</span>
              </Link>
            </li>
          ) : null}
        </ul>
      )}
    </section>
  );
}

function Delta({ pct, prevMonth }: { pct: number | null; prevMonth: string }) {
  if (pct == null) return <span className="text-(--color-text-3)">novo</span>;
  if (Math.abs(pct) < 3) return <span>estável</span>;
  return (
    <span
      className={cn("shrink-0 font-semibold", pct > 0 ? "text-(--color-expense)" : "text-(--color-income)")}
      aria-label={`${pct > 0 ? "mais" : "menos"} ${Math.abs(pct)}% que no mês passado`}
    >
      {pct > 0 ? "↑" : "↓"}
      {Math.abs(pct)}% vs {prevMonth}
    </span>
  );
}
