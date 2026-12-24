"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  CalendarDays,
  CreditCard,
  HandCoins,
  History,
  Home,
  MessageCircle,
  PiggyBank,
  Plus,
  Receipt,
  Search,
  Target,
  User,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { createClient } from "@/lib/supabase/client";
import { useCards } from "@/lib/hooks/use-finance";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { WorkspaceMember } from "@/types";

type Item = {
  key: string;
  group: "Ir para" | "Lançamentos" | "Cartões";
  label: string;
  hint?: string;
  icon?: LucideIcon;
  emoji?: string | null;
  href: string;
  right?: string;
};

const SCREENS: { href: string; label: string; icon: LucideIcon; keywords: string; sharedOnly?: boolean }[] = [
  { href: "/dashboard", label: "Início", icon: Home, keywords: "dashboard resumo gastos" },
  { href: "/transactions", label: "Histórico", icon: History, keywords: "lançamentos transações extrato" },
  { href: "/transactions?new=1", label: "Novo lançamento", icon: Plus, keywords: "adicionar gasto despesa registrar" },
  { href: "/cards", label: "Cartões", icon: CreditCard, keywords: "limite crédito" },
  { href: "/invoices", label: "Faturas", icon: Receipt, keywords: "fatura pagar cartão" },
  { href: "/entre-nos", label: "Entre Nós", icon: ArrowLeftRight, keywords: "acerto dívida esposa casal compartilhado", sharedOnly: true },
  { href: "/subscriptions", label: "Contas fixas", icon: CalendarClock, keywords: "luz água energia ipva assinatura recorrente" },
  { href: "/calendar", label: "Calendário", icon: CalendarDays, keywords: "vencimentos datas" },
  { href: "/budgets", label: "Orçamentos", icon: Target, keywords: "limite categoria" },
  { href: "/goals", label: "Metas", icon: PiggyBank, keywords: "guardar economia objetivo" },
  { href: "/reports", label: "Relatórios", icon: BarChart3, keywords: "gráficos categorias análise" },
  { href: "/accounts", label: "Contas", icon: Wallet, keywords: "saldo banco conta corrente" },
  { href: "/loans", label: "Empréstimos", icon: HandCoins, keywords: "emprestado dívida" },
  { href: "/chat", label: "Assistente IA", icon: MessageCircle, keywords: "chat perguntar" },
  { href: "/settings", label: "Perfil e ajustes", icon: User, keywords: "configurações conta tema" },
];

function norm(s: string) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Busca rápida: telas, lançamentos e cartões. Abre com o botão do topo ou ⌘K / Ctrl+K. */
export function QuickSearch({ member, className }: { member: WorkspaceMember; className?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const shared = member.workspace?.type !== "PERSONAL";
  const { data: cards = [] } = useCards(member.workspace_id);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);

  const { data: txs = [], isFetching } = useQuery({
    queryKey: ["quick-search", member.workspace_id, debounced],
    enabled: open && debounced.length >= 2,
    staleTime: 30_000,
    queryFn: async () => {
      const supabase = createClient();
      const safe = debounced.replace(/[%_,()]/g, " ");
      const { data, error } = await supabase
        .from("transactions")
        .select("id, description, amount, transaction_type, transaction_date, category:categories(name, icon)")
        .eq("workspace_id", member.workspace_id)
        .neq("status", "cancelled")
        .ilike("description", `%${safe}%`)
        .order("transaction_date", { ascending: false })
        .limit(8);
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as {
        id: string;
        description: string;
        amount: number;
        transaction_type: string;
        transaction_date: string;
        category: { name: string; icon: string | null } | null;
      }[];
    },
  });

  const items: Item[] = useMemo(() => {
    const n = norm(q.trim());
    const screens = SCREENS.filter((s) => (s.sharedOnly ? shared : true))
      .filter((s) => !n || norm(`${s.label} ${s.keywords}`).includes(n))
      .slice(0, n ? 5 : 8)
      .map<Item>((s) => ({ key: `s:${s.href}`, group: "Ir para", label: s.label, icon: s.icon, href: s.href }));
    const cardItems = n
      ? cards
          .filter((c) => c.is_active && norm(`${c.name} ${c.bank ?? ""} ${c.last_four ?? ""}`).includes(n))
          .slice(0, 3)
          .map<Item>((c) => ({
            key: `c:${c.id}`,
            group: "Cartões",
            label: c.name,
            hint: c.last_four ? `••${c.last_four}` : undefined,
            icon: CreditCard,
            href: `/cards/${c.id}`,
          }))
      : [];
    const txItems =
      debounced.length >= 2
        ? txs.map<Item>((t) => ({
            key: `t:${t.id}`,
            group: "Lançamentos",
            label: t.description,
            hint: [t.category?.name, formatDate(t.transaction_date)].filter(Boolean).join(" · "),
            emoji: t.category?.icon ?? "💸",
            href: `/transactions/${t.id}`,
            right: `${t.transaction_type === "income" ? "+" : "−"}${formatCurrency(Number(t.amount))}`,
          }))
        : [];
    return [...screens, ...cardItems, ...txItems];
  }, [q, debounced, txs, cards, shared]);

  useEffect(() => setActive(0), [q]);

  const go = (it: Item | undefined) => {
    if (!it) return;
    setOpen(false);
    setQ("");
    router.push(it.href);
  };

  const groups = (["Ir para", "Cartões", "Lançamentos"] as const)
    .map((g) => ({ g, list: items.filter((i) => i.group === g) }))
    .filter((x) => x.list.length > 0);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buscar"
        className={cn(
          "pressable flex h-9 w-9 items-center justify-center rounded-full text-(--color-text-2) transition-colors hover:bg-(--color-chip) hover:text-(--color-text)",
          className
        )}
      >
        <Search className="h-[18px] w-[18px]" />
      </button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setQ("");
        }}
      >
        <DialogContent
          hideClose
          className="top-[max(0.5rem,env(safe-area-inset-top))] bottom-auto max-h-[min(80dvh,640px)] sm:top-[12vh] sm:translate-y-0"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
          }}
        >
          <DialogTitle className="sr-only">Buscar</DialogTitle>
          <div className="flex items-center gap-2.5 border-b border-(--color-line) px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-(--color-text-3)" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(items.length - 1, a + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(0, a - 1));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  go(items[active]);
                }
              }}
              placeholder="Buscar telas, lançamentos, cartões…"
              className="h-9 min-w-0 flex-1 bg-transparent text-base text-(--color-text) outline-hidden placeholder:text-(--color-text-3)"
              enterKeyHint="go"
              autoComplete="off"
              aria-label="Buscar"
            />
            {isFetching ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-(--color-line) border-t-(--color-text-2)" /> : null}
            <kbd className="hidden rounded-md border border-(--color-line) px-1.5 py-0.5 text-micro text-(--color-text-3) sm:block">esc</kbd>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {groups.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-(--color-text-2)">
                {debounced.length >= 2 && !isFetching ? `Nada encontrado para “${q}”` : "Digite para buscar"}
              </p>
            ) : (
              groups.map(({ g, list }) => (
                <div key={g} className="mb-2">
                  <p className="px-3 pb-1 pt-2 text-tiny font-semibold uppercase tracking-wide text-(--color-text-3)">{g}</p>
                  <ul>
                    {list.map((it) => {
                      const idx = items.indexOf(it);
                      const Icon = it.icon;
                      return (
                        <li key={it.key}>
                          <button
                            type="button"
                            onMouseEnter={() => setActive(idx)}
                            onClick={() => go(it)}
                            className={cn(
                              "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors",
                              idx === active ? "bg-(--color-chip)" : "hover:bg-(--color-chip)/60"
                            )}
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-(--color-chip) text-base">
                              {Icon ? <Icon className="h-4 w-4 text-(--color-text)" /> : it.emoji}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-callout font-medium text-(--color-text)">{it.label}</span>
                              {it.hint ? <span className="block truncate text-tiny text-(--color-text-2)">{it.hint}</span> : null}
                            </span>
                            {it.right ? <span className="shrink-0 font-mono text-footnote text-(--color-text-2)">{it.right}</span> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
