"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Seção recolhível do dashboard. Estado lembrado por `storageKey`
 * (localStorage) para o usuário montar o "seu" dashboard.
 */
export function CollapsibleSection({
  title,
  subtitle,
  storageKey,
  defaultOpen = true,
  href,
  linkLabel = "Ver tudo",
  summary,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  storageKey: string;
  defaultOpen?: boolean;
  href?: string;
  linkLabel?: string;
  /** Resumo exibido quando recolhida (ex.: total) */
  summary?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState<boolean>(defaultOpen);

  // Lê a preferência depois de montar (evita divergência SSR × client)
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(`melza-section:${storageKey}`);
      if (v != null) setOpen(v === "1");
    } catch {
      /* noop */
    }
  }, [storageKey]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      window.localStorage.setItem(`melza-section:${storageKey}`, next ? "1" : "0");
    } catch {
      /* noop */
    }
  };

  return (
    <section className={cn("mt-6 px-5 md:px-6", className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-[var(--color-text-2)] transition-transform duration-200",
              !open && "-rotate-90"
            )}
          />
          <span className="min-w-0">
            <span className="block text-[13px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
              {title}
            </span>
            {subtitle && open ? (
              <span className="block text-xs text-[var(--color-text-2)]">{subtitle}</span>
            ) : null}
          </span>
          {!open && summary ? (
            <span className="ml-auto pl-2 text-[13px] font-medium text-[var(--color-text)]">{summary}</span>
          ) : null}
        </button>
        {href && open ? (
          <Link href={href} className="shrink-0 text-[13px] font-medium text-[var(--color-text-2)] hover:text-[var(--color-text)]">
            {linkLabel}
          </Link>
        ) : null}
      </div>
      {open ? children : null}
    </section>
  );
}
