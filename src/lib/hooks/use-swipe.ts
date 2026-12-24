"use client";

import { useRef } from "react";

/**
 * Detecta swipe horizontal (troca de mês etc.) sem atrapalhar o scroll
 * vertical: só dispara se o gesto for claramente horizontal.
 */
export function useHorizontalSwipe(opts: {
  onLeft?: () => void;
  onRight?: () => void;
  threshold?: number;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const threshold = opts.threshold ?? 56;
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      start.current = { x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0) opts.onLeft?.();
      else opts.onRight?.();
    },
  };
}
