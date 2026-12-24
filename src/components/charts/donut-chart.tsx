"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  color: string;
  emoji?: string | null;
}

/**
 * Rosca em SVG (sem dependências). Toque numa fatia/legenda destaca o valor
 * no centro. Fatias < 3% viram "Outros" para não ficarem ilegíveis.
 */
export function DonutChart({
  data,
  size = 176,
  thickness = 22,
  centerLabel = "Total",
  className,
}: {
  data: DonutSlice[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  className?: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const total = data.reduce((s, d) => s + Math.max(0, d.value), 0);

  const slices = (() => {
    if (!total) return [];
    const big = data.filter((d) => d.value / total >= 0.03);
    const small = data.filter((d) => d.value / total < 0.03);
    const rest = small.reduce((s, d) => s + d.value, 0);
    return rest > 0
      ? [...big, { key: "__others", label: "Outros", value: rest, color: "var(--color-mist)" }]
      : big;
  })();

  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const focused = slices.find((s) => s.key === active);

  return (
    <div className={cn("flex flex-col items-center gap-4 sm:flex-row sm:items-center", className)}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label="Distribuição por categoria"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--color-chip)"
            strokeWidth={thickness}
          />
          {slices.map((s) => {
            const len = (s.value / total) * c;
            const gap = slices.length > 1 ? Math.min(2, len / 4) : 0;
            const el = (
              <circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={active === s.key ? thickness + 4 : thickness}
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                strokeDashoffset={-offset}
                opacity={active && active !== s.key ? 0.35 : 1}
                className="cursor-pointer transition-all duration-200"
                onClick={() => setActive(active === s.key ? null : s.key)}
              />
            );
            offset += len;
            return el;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span className="truncate text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
            {focused ? focused.label : centerLabel}
          </span>
          <span className="font-money text-[17px] text-[var(--color-text)]">
            {formatCurrency(focused ? focused.value : total)}
          </span>
          {focused ? (
            <span className="text-[11px] text-[var(--color-text-2)]">
              {Math.round((focused.value / total) * 100)}%
            </span>
          ) : null}
        </div>
      </div>

      <ul className="grid w-full grid-cols-1 gap-1.5">
        {slices.slice(0, 7).map((s) => (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => setActive(active === s.key ? null : s.key)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors",
                active === s.key ? "bg-[var(--color-chip)]" : "hover:bg-[var(--color-chip)]"
              )}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--color-text)]">
                {"emoji" in s && s.emoji ? `${s.emoji} ` : ""}
                {s.label}
              </span>
              <span className="text-[12px] tabular-nums text-[var(--color-text-2)]">
                {Math.round((s.value / total) * 100)}%
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
