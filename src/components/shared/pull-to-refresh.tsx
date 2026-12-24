"use client";

import { useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, Loader2 } from "lucide-react";
import { haptic } from "@/lib/utils/haptics";
import { cn } from "@/lib/utils";

const TRIGGER = 72;

/**
 * Puxar para atualizar no container rolável do app (mobile).
 * Recarrega todas as queries ativas do React Query.
 */
export function PullToRefresh({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const qc = useQueryClient();
  const ref = useRef<HTMLElement>(null);
  const start = useRef<{ y: number; x: number } | null>(null);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const armed = useRef(false);

  return (
    <main
      ref={ref}
      className={cn("relative", className)}
      onTouchStart={(e) => {
        if (refreshing || (ref.current?.scrollTop ?? 0) > 0) return;
        start.current = { y: e.touches[0].clientY, x: e.touches[0].clientX };
      }}
      onTouchMove={(e) => {
        const s = start.current;
        if (!s) return;
        const dy = e.touches[0].clientY - s.y;
        const dx = Math.abs(e.touches[0].clientX - s.x);
        if (dy <= 0 || dx > dy || (ref.current?.scrollTop ?? 0) > 0) {
          if (pull) setPull(0);
          return;
        }
        const eased = Math.min(110, dy * 0.5);
        if (eased >= TRIGGER && !armed.current) {
          armed.current = true;
          haptic();
        } else if (eased < TRIGGER) {
          armed.current = false;
        }
        setPull(eased);
      }}
      onTouchEnd={async () => {
        start.current = null;
        const go = pull >= TRIGGER;
        armed.current = false;
        if (!go) {
          setPull(0);
          return;
        }
        setRefreshing(true);
        setPull(48);
        try {
          await qc.refetchQueries({ type: "active" });
        } finally {
          setRefreshing(false);
          setPull(0);
        }
      }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center lg:hidden"
        style={{
          transform: `translateY(${pull - 40}px)`,
          opacity: Math.min(1, pull / TRIGGER),
          transition: start.current ? "none" : "transform 200ms, opacity 200ms",
        }}
        aria-hidden={!refreshing}
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--color-line)] bg-[var(--color-card)] shadow-card">
          {refreshing ? (
            <Loader2 className="h-4 w-4 animate-spin text-[var(--color-text)]" />
          ) : (
            <ArrowDown
              className="h-4 w-4 text-[var(--color-text)] transition-transform"
              style={{ transform: pull >= TRIGGER ? "rotate(180deg)" : undefined }}
            />
          )}
        </div>
      </div>
      <div
        style={{
          transform: pull ? `translateY(${pull * 0.6}px)` : undefined,
          transition: start.current ? "none" : "transform 200ms",
        }}
      >
        {children}
      </div>
    </main>
  );
}
