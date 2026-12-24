"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  CreditCard,
  ArrowUpDown,
  MessageCircle,
  LayoutGrid,
  Wallet,
  Receipt,
  CalendarClock,
  CalendarDays,
  PiggyBank,
  Target,
  HandCoins,
  Users,
  BarChart3,
  User,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export type BottomNavId =
  | "dashboard"
  | "transactions"
  | "chat"
  | "cards"
  | "more";

const PRIMARY: {
  id: BottomNavId;
  href: string;
  icon: LucideIcon;
  label: string;
}[] = [
  { id: "dashboard", href: "/dashboard", icon: Home, label: "Início" },
  {
    id: "transactions",
    href: "/transactions",
    icon: ArrowUpDown,
    label: "Histórico",
  },
  { id: "chat", href: "/chat", icon: MessageCircle, label: "IA" },
  { id: "cards", href: "/cards", icon: CreditCard, label: "Cartões" },
];

const MORE_PATHS = [
  "/accounts",
  "/invoices",
  "/subscriptions",
  "/calendar",
  "/goals",
  "/budgets",
  "/loans",
  "/reports",
  "/entre-nos",
  "/settings",
] as const;

type MoreLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  sharedOnly?: boolean;
};

const MORE_LINKS: MoreLink[] = [
  { href: "/accounts", label: "Contas", icon: Wallet },
  { href: "/invoices", label: "Faturas", icon: Receipt },
  { href: "/subscriptions", label: "Contas fixas", icon: CalendarClock },
  { href: "/calendar", label: "Calendário", icon: CalendarDays },
  { href: "/budgets", label: "Orçamentos", icon: Target },
  { href: "/goals", label: "Metas", icon: PiggyBank },
  { href: "/loans", label: "Empréstimos", icon: HandCoins },
  { href: "/reports", label: "Relatórios", icon: BarChart3 },
  { href: "/entre-nos", label: "Entre Nós", icon: Users, sharedOnly: true },
  { href: "/settings", label: "Perfil", icon: User },
];

function resolveActive(pathname: string): BottomNavId | null {
  if (pathname === "/chat" || pathname.startsWith("/chat/")) return "chat";
  if (pathname === "/cards" || pathname.startsWith("/cards/")) return "cards";
  if (
    pathname === "/transactions" ||
    pathname.startsWith("/transactions/")
  ) {
    return "transactions";
  }
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    return "dashboard";
  }
  if (MORE_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return "more";
  }
  return null;
}

export function BottomNav({
  className,
  showEntreNos = true,
  entreNosBadge = false,
}: {
  /** Aceito por compatibilidade; ícones usam tokens Melza. */
  wsColor?: string;
  className?: string;
  showEntreNos?: boolean;
  entreNosBadge?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const moreLinks = useMemo(
    () => MORE_LINKS.filter((l) => (l.sharedOnly ? showEntreNos : true)),
    [showEntreNos]
  );

  const showMoreBadge =
    entreNosBadge && moreLinks.some((l) => l.href === "/entre-nos");

  useEffect(() => {
    setPendingHref(null);
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    for (const item of PRIMARY) {
      router.prefetch(item.href);
    }
    for (const link of moreLinks) {
      router.prefetch(link.href);
    }
  }, [router, moreLinks]);

  const activePath = pendingHref ?? pathname;
  const active = resolveActive(activePath);

  return (
    <>
      <nav
        className={cn(
          "pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center lg:hidden",
          "px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
          className
        )}
        aria-label="Navegação principal"
      >
        <ul
          className={cn(
            "pointer-events-auto flex h-[64px] w-full max-w-md items-stretch justify-around gap-0.5",
            "rounded-[24px] border border-[var(--color-line)] px-1.5 py-1",
            "bg-[var(--color-card)]/92 shadow-lg backdrop-blur-xl transition-all duration-200",
            "dark:border-[var(--color-graphite)] dark:bg-[var(--color-night)]/92 dark:shadow-lg"
          )}
        >
          {PRIMARY.map(({ id, href, icon: Icon, label }) => {
            const isActive = active === id;
            return (
              <li key={id} className="flex min-w-0 flex-1">
                <Link
                  href={href}
                  prefetch
                  onClick={() => {
                    if (pathname !== href) setPendingHref(href);
                  }}
                  onTouchStart={() => router.prefetch(href)}
                  className="relative flex h-full min-h-[44px] w-full flex-col items-center justify-center gap-0.5 px-0.5 active:opacity-80"
                  aria-current={isActive ? "page" : undefined}
                >
                  <span
                    className={cn(
                      "inline-flex max-w-full items-center gap-1 rounded-full px-3.5 py-1 transition-colors",
                      isActive
                        ? "bg-[var(--color-ink)] text-white dark:bg-[var(--color-pearl)] dark:text-[var(--color-ink)]"
                        : "text-[var(--color-text-2)]"
                    )}
                  >
                    <Icon size={18} strokeWidth={isActive ? 2.25 : 1.75} />
                  </span>
                  <span
                    className={cn(
                      "max-w-full truncate text-[10.5px] leading-none",
                      isActive
                        ? "font-semibold text-[var(--color-text)]"
                        : "font-medium text-[var(--color-text-2)]"
                    )}
                  >
                    {label}
                  </span>
                </Link>
              </li>
            );
          })}

          <li className="flex min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="relative flex h-full min-h-[44px] w-full flex-col items-center justify-center gap-0.5 px-0.5 active:opacity-80"
              aria-label="Mais módulos"
              aria-expanded={moreOpen}
            >
              {showMoreBadge ? (
                <span className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full bg-[var(--color-expense)]" />
              ) : null}
              <span
                className={cn(
                  "inline-flex max-w-full items-center gap-1 rounded-full px-3.5 py-1 transition-colors",
                  active === "more"
                    ? "bg-[var(--color-ink)] text-white dark:bg-[var(--color-pearl)] dark:text-[var(--color-ink)]"
                    : "text-[var(--color-text-2)]"
                )}
              >
                <LayoutGrid
                  size={18}
                  strokeWidth={active === "more" ? 2.25 : 1.75}
                />
              </span>
              <span
                className={cn(
                  "max-w-full truncate text-[10.5px] leading-none",
                  active === "more"
                    ? "font-semibold text-[var(--color-text)]"
                    : "font-medium text-[var(--color-text-2)]"
                )}
              >
                Mais
              </span>
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-2xl border-[var(--color-line)] bg-[var(--color-card)] pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:hidden"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="text-[var(--color-text)]">
              Mais
            </SheetTitle>
          </SheetHeader>
          <ul className="mt-4 grid grid-cols-2 gap-2">
            {moreLinks.map(({ href, label, icon: Icon }) => {
              const isHere =
                pathname === href || pathname.startsWith(href + "/");
              return (
                <li key={href}>
                  <Link
                    href={href}
                    prefetch
                    onClick={() => {
                      setPendingHref(href);
                      setMoreOpen(false);
                    }}
                    className={cn(
                      "relative flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors",
                      isHere
                        ? "bg-[var(--color-chip)] font-semibold text-[var(--color-text)]"
                        : "text-[var(--color-text-2)] hover:bg-[var(--color-chip)]"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1 truncate">{label}</span>
                    {href === "/entre-nos" && entreNosBadge ? (
                      <span className="h-2 w-2 rounded-full bg-[var(--color-expense)]" />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </SheetContent>
      </Sheet>
    </>
  );
}
