"use client";

import type { ReactNode } from "react";
import { ArrowLeftRight, BarChart3, CalendarClock, CreditCard, FileText, History, Moon } from "lucide-react";
import { BalanceCard, BottomNav, BrandMark, TxRow } from "@/components/design-system";
import { SpendingHero } from "@/components/dashboard/spending-hero";
import { TopCategories } from "@/components/dashboard/top-categories";
import { DebtsOverviewView, type DebtCardView } from "@/components/dashboard/debts-overview";
import { categoryBreakdown, groupByDay, type SpendTx } from "@/lib/finance/spending";
import { formatCurrency } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

/* ── Dados fictícios ─────────────────────────────────────────────── */
export const C = {
  lanche: { name: "Lanches e delivery", icon: "🍔", color: "#F59E0B" },
  lazer: { name: "Lazer", icon: "🎬", color: "#8B5CF6" },
  mercado: { name: "Mercado", icon: "🛒", color: "#10B981" },
  transp: { name: "Transporte", icon: "🚗", color: "#3B82F6" },
  casa: { name: "Casa", icon: "🏠", color: "#EC4899" },
  saude: { name: "Saúde", icon: "💊", color: "#14B8A6" },
};
type K = keyof typeof C;
const tx = (k: K, amount: number): SpendTx => ({ amount, transaction_type: "expense", category_id: k, category: C[k] });
const MONTH: SpendTx[] = [
  ...[62, 48.9, 35, 71.5, 29.9, 88, 54, 41.2, 66, 39.9, 58, 47.5].map((v) => tx("lanche", v)),
  ...[120, 89.9, 210, 64].map((v) => tx("lazer", v)),
  ...[412.3, 286.7].map((v) => tx("mercado", v)),
  ...[38.5, 41.2, 120, 22].map((v) => tx("transp", v)),
  tx("casa", 189.9),
  tx("saude", 76),
];
const PREV: SpendTx[] = [
  ...[51, 44, 39, 60, 33, 47, 58].map((v) => tx("lanche", v)),
  ...[150, 95].map((v) => tx("lazer", v)),
  ...[398, 310].map((v) => tx("mercado", v)),
  ...[45, 52, 90].map((v) => tx("transp", v)),
  tx("casa", 240),
];
const CATS = categoryBreakdown(MONTH, PREV);
const TOTAL = MONTH.reduce((s, t) => s + Number(t.amount), 0);
const PREV_TOTAL = PREV.reduce((s, t) => s + Number(t.amount), 0);

const CARDS: DebtCardView[] = [
  { id: "1", name: "Nubank", bank: "Nubank", lastFour: "4821", color: "#820AD1", amount: 1842.37, closingDate: "2027-01-03", dueDate: "2027-01-10", usedPct: 46, available: 2157.63, mine: true, ownerName: null },
  { id: "2", name: "Inter Black", bank: "Inter", lastFour: "0917", color: "#FF7A00", amount: 612.8, closingDate: "2026-12-28", dueDate: "2027-01-05", usedPct: 81, available: 380, mine: true, ownerName: null },
  { id: "3", name: "Itaú da Ana", bank: "Itaú", lastFour: "3304", color: "#EC7000", amount: 1290.4, closingDate: "2027-01-02", dueDate: "2027-01-09", usedPct: 32, available: 4709.6, mine: false, ownerName: "Ana" },
];
const SHARED = { amount: 427.9, otherName: "Ana", byCard: [{ cardName: "Itaú da Ana", amount: 389.5 }, { cardName: "Pix", amount: 38.4 }] };
const ANA = { id: "ana", name: "Ana", color: "#EC4899", initials: "A" };

const TODAY = new Date(2026, 11, 24);
const RECENT = [
  { id: "a", transaction_date: "2026-12-24", amount: 47.5, displayAmount: 47.5, transaction_type: "expense", title: "iFood · Burger King", k: "lanche" as K, pay: "Nubank" },
  { id: "b", transaction_date: "2026-12-24", amount: 22, displayAmount: 22, transaction_type: "expense", title: "Uber", k: "transp" as K, pay: "Inter" },
  { id: "c", transaction_date: "2026-12-23", amount: 64, displayAmount: 64, transaction_type: "expense", title: "Cinema", k: "lazer" as K, pay: "Itaú da Ana" },
  { id: "d", transaction_date: "2026-12-23", amount: 286.7, displayAmount: 286.7, transaction_type: "expense", title: "Pão de Açúcar", k: "mercado" as K, pay: "Pix" },
  { id: "e", transaction_date: "2026-12-21", amount: 39.9, displayAmount: 39.9, transaction_type: "expense", title: "Rappi · Açaí", k: "lanche" as K, pay: "Nubank" },
];
const DAYS = groupByDay(RECENT, TODAY);

/* ── Moldura de celular ──────────────────────────────────────────── */
export function Phone({ dark, label, scroll = 0, children, overlay }: { dark: boolean; label: string; scroll?: number; children: ReactNode; overlay?: ReactNode }) {
  return (
    <figure className="flex flex-col items-center gap-2">
      <figcaption className="text-sm font-semibold text-neutral-700">{label}</figcaption>
      <div className={cn(dark && "dark")}>
        <div className="relative h-[844px] w-[390px] overflow-hidden rounded-[44px] border-[6px] border-neutral-900 bg-(--color-page) text-(--color-text) shadow-2xl">
          {/* conteúdo (deslocado para simular rolagem) */}
          <div className="absolute inset-x-0 top-0" style={{ transform: `translateY(${-scroll}px)` }}>
            <div className="h-[60px]" />
            {children}
            <div className="h-28" />
          </div>
          {/* cabeçalho de vidro */}
          <div className="glass-thin absolute inset-x-0 top-0 z-30 flex h-[60px] items-center justify-between gap-2 border-b border-(--glass-border) px-3 pt-2">
            <div className="flex items-center gap-2">
              <BrandMark size="sm" className="h-8! w-8! rounded-[9px]!" />
              <div className="leading-tight">
                <p className="text-footnote font-semibold">Casa · Matheus & Ana</p>
                <p className="text-micro text-(--color-text-2)">compartilhado</p>
              </div>
            </div>
            <Moon className="h-4 w-4 text-(--color-text-2)" />
          </div>
          <div className="absolute inset-x-0 bottom-0 z-40 [&_nav]:absolute! [&_nav]:flex!">
            <BottomNav />
          </div>
          {overlay}
        </div>
      </div>
    </figure>
  );
}

function Before() {
  return (
    <div className="space-y-6">
      <div className="px-5 pt-3">
        <h1 className="text-xl font-semibold tracking-tight">Boa tarde, Matheus</h1>
        <p className="mt-2 text-xs text-(--color-text-2)">Casa · compartilhado</p>
      </div>
      <div className="px-5">
        <BalanceCard balance={8420.55} income={12000} expenses={TOTAL} title="DISPONÍVEL · DEZ" />
      </div>
      <div className="px-5">
        <p className="mb-3 text-headline font-semibold">Timeline</p>
        <div className="overflow-hidden rounded-xl border border-(--color-line) bg-card">
          {RECENT.slice(0, 4).map((r, i) => (
            <div key={r.id} className={cn(i > 0 && "border-t border-(--color-line)")}>
              <TxRow embedded emoji={C[r.k].icon} title={r.title} category={C[r.k].name} dateLabel={r.transaction_date.slice(8) + " dez"} amount={r.amount} type="expense" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 px-5">
        {[
          ["Faturas", FileText],
          ["Cartões", CreditCard],
          ["Histórico", History],
          ["Relatórios", BarChart3],
        ].map(([l, I]) => {
          const Icon = I as typeof FileText;
          return (
            <div key={l as string} className="flex flex-col items-center gap-2.5 rounded-2xl border border-(--color-line) bg-card px-4 py-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-(--color-chip)">
                <Icon size={20} />
              </span>
              <span className="text-footnote font-semibold">{l as string}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function After() {
  const shortcuts = [
    ["Faturas", FileText],
    ["Entre Nós", ArrowLeftRight],
    ["Contas fixas", CalendarClock],
    ["Relatórios", BarChart3],
  ] as const;
  return (
    <div className="pb-4">
      <div className="flex items-baseline justify-between px-5 pt-3">
        <h1 className="text-xl font-semibold tracking-tight">Boa tarde, Matheus</h1>
        <p className="text-xs text-(--color-text-2)">quinta, 24 dez</p>
      </div>
      <div className="px-5 pt-4">
        <SpendingHero
          monthName="dezembro"
          total={TOTAL}
          prevTotal={PREV_TOTAL}
          prevLabel="nov até dia 24"
          categories={CATS}
          balance={8420.55}
          income={12000}
        />
      </div>
      <nav className="mt-5 grid grid-cols-4 gap-2 px-5">
        {shortcuts.map(([label, Icon]) => (
          <span key={label} className="flex flex-col items-center gap-1.5">
            <span className="flex h-14 w-14 items-center justify-center rounded-full border border-(--color-line) bg-card shadow-card dark:shadow-card-dark">
              <Icon size={20} strokeWidth={1.75} />
            </span>
            <span className="text-tiny font-medium text-(--color-text-2)">{label}</span>
          </span>
        ))}
      </nav>
      <TopCategories rows={CATS} prevMonth="nov" className="mt-7" />
      <DebtsOverviewView
        className="mt-7"
        isShared
        loading={false}
        cardsLoading={false}
        txLoading={false}
        total={CARDS.filter((c) => c.mine).reduce((s, c) => s + c.amount, 0) + SHARED.amount}
        shared={SHARED}
        other={ANA}
        cards={CARDS}
      />
      <section className="mt-7 px-5">
        <p className="mb-3 text-headline font-semibold">Timeline</p>
        <div className="flex flex-col gap-4">
          {DAYS.map((d) => (
            <div key={d.key}>
              <div className="mb-1.5 flex items-baseline justify-between px-1">
                <p className="text-footnote font-semibold">{d.label}</p>
                <p className="font-mono text-tiny text-(--color-text-2)">−{formatCurrency(d.total)}</p>
              </div>
              <div className="overflow-hidden rounded-2xl border border-(--color-line) bg-card">
                {d.items.map((r, i) => (
                  <div key={r.id} className={cn(i > 0 && "border-t border-(--color-line-soft)")}>
                    <TxRow embedded emoji={C[r.k].icon} title={r.title} category={C[r.k].name} paymentLabel={r.pay} amount={r.amount} type="expense" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function DashboardPreview() {
  return (
    <div className="min-h-screen bg-neutral-200 p-8">
      <div className="flex flex-wrap items-start gap-8">
        <Phone dark={false} label="Antes">
          <Before />
        </Phone>
        <Phone dark={false} label="Depois · topo">
          <After />
        </Phone>
        <Phone dark={false} label="Depois · rolado (vidro)" scroll={640}>
          <After />
        </Phone>
        <Phone dark label="Depois · escuro">
          <After />
        </Phone>
        <Phone dark label="Escuro · rolado" scroll={1180}>
          <After />
        </Phone>
      </div>
    </div>
  );
}
