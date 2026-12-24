"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type SegmentedOption<T extends string> = { id: T; label: string };

/**
 * Controle segmentado com pílula que desliza até a opção ativa (mola).
 * Trilho em vidro fino; respeita "reduzir movimento".
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
  ariaLabel,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  ariaLabel?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => {
      const el = track.querySelector<HTMLButtonElement>(`[data-seg="${CSS.escape(value)}"]`);
      if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    return () => ro.disconnect();
  }, [value, options.length]);

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "relative flex w-full items-stretch rounded-full border border-(--color-line) bg-(--color-chip) p-1",
        className
      )}
    >
      {pill ? (
        <span
          aria-hidden
          className="glass-edge absolute bottom-1 top-1 rounded-full bg-card shadow-card transition-[left,width] duration-500 ease-(--ease-spring) motion-reduce:transition-none dark:bg-(--color-graphite)"
          style={{ left: pill.left, width: pill.width }}
        />
      ) : null}
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-seg={o.id}
            onClick={() => onChange(o.id)}
            className={cn(
              "relative z-10 min-h-9 flex-1 rounded-full px-3 text-footnote font-semibold transition-colors duration-200",
              active ? "text-(--color-text)" : "text-(--color-text-2)"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
