"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatMonthYear, addMonths, startOfMonth } from "@/lib/utils/format";
import { useHorizontalSwipe } from "@/lib/hooks/use-swipe";
import { haptic } from "@/lib/utils/haptics";
import { cn } from "@/lib/utils";

/**
 * Seletor de mês fixo no topo da página (sticky). Setas ou arrastar para o
 * lado trocam o mês. Toque no rótulo volta para o mês atual.
 */
export function MonthSwitcher({
  month,
  onChange,
  className,
  sticky = true,
  maxMonth,
}: {
  month: Date;
  onChange: (month: Date) => void;
  className?: string;
  sticky?: boolean;
  /** Não deixa avançar além deste mês */
  maxMonth?: Date;
}) {
  const current = startOfMonth(new Date());
  const isCurrent =
    month.getFullYear() === current.getFullYear() && month.getMonth() === current.getMonth();
  const canNext =
    !maxMonth ||
    month.getFullYear() * 12 + month.getMonth() < maxMonth.getFullYear() * 12 + maxMonth.getMonth();

  const go = (delta: number) => {
    if (delta > 0 && !canNext) return;
    haptic();
    onChange(startOfMonth(addMonths(month, delta)));
  };
  const swipe = useHorizontalSwipe({ onLeft: () => go(1), onRight: () => go(-1) });

  return (
    <div
      {...swipe}
      className={cn(
        "z-20 -mx-5 flex items-center justify-between gap-2 border-b border-[var(--color-line)] bg-[var(--color-page)]/90 px-3 py-2 backdrop-blur-md md:-mx-6 md:px-4",
        sticky && "sticky top-0",
        className
      )}
    >
      <button
        type="button"
        onClick={() => go(-1)}
        aria-label="Mês anterior"
        className="touch-target pressable inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--color-text-2)] hover:bg-[var(--color-chip)]"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={() => !isCurrent && onChange(current)}
        className="min-w-0 flex-1 text-center"
        aria-live="polite"
      >
        <span className="block truncate text-[15px] font-semibold capitalize text-[var(--color-text)]">
          {formatMonthYear(month)}
        </span>
        {!isCurrent ? (
          <span className="block text-[11px] text-[var(--color-text-2)]">Toque para voltar a hoje</span>
        ) : null}
      </button>
      <button
        type="button"
        onClick={() => go(1)}
        disabled={!canNext}
        aria-label="Próximo mês"
        className="touch-target pressable inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--color-text-2)] hover:bg-[var(--color-chip)] disabled:opacity-30"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}
