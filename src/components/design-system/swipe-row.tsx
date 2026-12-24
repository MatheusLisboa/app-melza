"use client";

import { useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/utils/haptics";

export interface SwipeAction {
  key: string;
  label: string;
  icon?: ReactNode;
  tone?: "default" | "danger" | "success";
  onAction: () => void;
}

const TONE: Record<NonNullable<SwipeAction["tone"]>, string> = {
  default: "bg-[var(--color-graphite)] text-white",
  danger: "bg-[var(--color-expense)] text-white",
  success: "bg-[var(--color-income)] text-white",
};

const ACTION_W = 76;

/**
 * Linha com ações ao arrastar para a esquerda (padrão iOS/Android).
 * Gesto só "pega" quando é horizontal — scroll vertical continua livre.
 * Em desktop (sem touch) as ações não aparecem; use o menu da própria tela.
 */
export function SwipeRow({
  actions,
  children,
  className,
  disabled,
}: {
  actions: SwipeAction[];
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; locked: "h" | "v" | null } | null>(null);
  const max = actions.length * ACTION_W;
  const open = dx <= -max / 2;

  if (disabled || !actions.length) return <div className={className}>{children}</div>;

  return (
    <div className={cn("relative overflow-hidden", className)}>
      <div className="absolute inset-y-0 right-0 flex" aria-hidden={!open}>
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              haptic(a.tone === "danger" ? "warning" : "light");
              setDx(0);
              a.onAction();
            }}
            className={cn("flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold", TONE[a.tone ?? "default"])}
            style={{ width: ACTION_W }}
          >
            {a.icon}
            {a.label}
          </button>
        ))}
      </div>
      <div
        className={cn("relative bg-[var(--color-card)]", !dragging && "transition-transform duration-200 ease-out")}
        style={{ transform: `translateX(${dx}px)`, touchAction: "pan-y" }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current = { x: t.clientX, y: t.clientY, base: dx, locked: null };
        }}
        onTouchMove={(e) => {
          const s = start.current;
          if (!s) return;
          const t = e.touches[0];
          const mx = t.clientX - s.x;
          const my = t.clientY - s.y;
          if (!s.locked) {
            if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
            s.locked = Math.abs(mx) > Math.abs(my) ? "h" : "v";
          }
          if (s.locked !== "h") return;
          setDragging(true);
          setDx(Math.max(-max - 24, Math.min(0, s.base + mx)));
        }}
        onTouchEnd={() => {
          const s = start.current;
          start.current = null;
          setDragging(false);
          if (!s || s.locked !== "h") return;
          const willOpen = dx <= -max / 2;
          if (willOpen && !open) haptic();
          setDx(willOpen ? -max : 0);
        }}
        onClickCapture={(e) => {
          // Toque com a linha aberta só fecha (não navega)
          if (dx !== 0) {
            e.preventDefault();
            e.stopPropagation();
            setDx(0);
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
