"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

export interface BarDatum {
  key: string;
  label: string;
  /** Série principal (ex.: despesas) */
  value: number;
  /** Série secundária opcional (ex.: receitas) */
  value2?: number;
  highlight?: boolean;
}

/**
 * Barras verticais (meses). Toque numa coluna mostra os valores.
 * Mobile-first: rola na horizontal se houver muitas colunas.
 */
export function BarChart({
  data,
  height = 148,
  seriesLabel = "Despesas",
  series2Label = "Receitas",
  className,
}: {
  data: BarDatum[];
  height?: number;
  seriesLabel?: string;
  series2Label?: string;
  className?: string;
}) {
  const [active, setActive] = useState<string | null>(
    data.find((d) => d.highlight)?.key ?? data[data.length - 1]?.key ?? null
  );
  const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.value2 ?? 0)));
  const hasSeries2 = data.some((d) => (d.value2 ?? 0) > 0);
  const focused = data.find((d) => d.key === active);

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex min-h-[38px] items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
            {focused?.label ?? "—"}
          </p>
          <p className="font-money text-[17px] text-[var(--color-text)]">
            {formatCurrency(focused?.value ?? 0)}
          </p>
        </div>
        {hasSeries2 && focused ? (
          <div className="text-right">
            <p className="text-[11px] text-[var(--color-text-2)]">{series2Label}</p>
            <p className="font-money text-[14px] text-[var(--color-income)]">
              {formatCurrency(focused.value2 ?? 0)}
            </p>
          </div>
        ) : null}
      </div>

      <div className="-mx-1 overflow-x-auto px-1">
        <div
          className="flex min-w-full items-end gap-1.5"
          style={{ height, minWidth: data.length * 34 }}
          role="img"
          aria-label={`${seriesLabel} por mês`}
        >
          {data.map((d) => {
            const isActive = d.key === active;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => setActive(d.key)}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                aria-label={`${d.label}: ${formatCurrency(d.value)}`}
              >
                <div className="flex w-full flex-1 items-end justify-center gap-0.5">
                  <div
                    className={cn(
                      "w-full max-w-[22px] rounded-t-md transition-all duration-300",
                      isActive ? "bg-[var(--color-text)]" : "bg-[var(--color-text)]/25 group-hover:bg-[var(--color-text)]/40"
                    )}
                    style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }}
                  />
                  {hasSeries2 ? (
                    <div
                      className={cn(
                        "w-full max-w-[10px] rounded-t-md transition-all duration-300",
                        isActive ? "bg-[var(--color-income)]" : "bg-[var(--color-income)]/35"
                      )}
                      style={{ height: `${Math.max(2, ((d.value2 ?? 0) / max) * 100)}%` }}
                    />
                  ) : null}
                </div>
                <span
                  className={cn(
                    "text-[10px] capitalize",
                    isActive ? "font-semibold text-[var(--color-text)]" : "text-[var(--color-text-2)]"
                  )}
                >
                  {d.label.slice(0, 3)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
