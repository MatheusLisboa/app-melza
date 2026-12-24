"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useCards } from "@/lib/hooks/use-finance";
import {
  useCardDues,
  useMonthProjection,
  useRecurringHistory,
  useRecurringOccurrences,
} from "@/lib/hooks/use-recurring";
import { listInvoiceCycles } from "@/lib/utils/invoice-cycle";
import { endOfMonth, formatCurrency, startOfMonth, toISODate } from "@/lib/utils/format";
import { MonthSwitcher } from "@/components/shared/month-switcher";
import { useHorizontalSwipe } from "@/lib/hooks/use-swipe";
import { addMonths } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { WorkspaceMember } from "@/types";

type EventKind = "bill" | "income" | "card_due" | "card_close" | "paid";

interface CalEvent {
  key: string;
  date: string;
  kind: EventKind;
  label: string;
  icon: string;
  amount?: number;
  href: string;
}

const DOT: Record<EventKind, string> = {
  bill: "bg-[var(--color-text)]",
  income: "bg-[var(--color-income)]",
  card_due: "bg-[var(--color-expense)]",
  card_close: "bg-[var(--color-text-3)]",
  paid: "bg-[var(--color-income)]/50",
};

const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];

export function CalendarClient({ member }: { member: WorkspaceMember }) {
  const ws = member.workspace_id;
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const today = toISODate(new Date());
  const from = toISODate(month);
  const to = toISODate(endOfMonth(month));
  const [selected, setSelected] = useState<string>(today.slice(0, 7) === from.slice(0, 7) ? today : from);

  const { occurrences, recurring } = useRecurringOccurrences(ws, from < today ? today : from, to);
  const { data: history } = useRecurringHistory(ws);
  const { data: cards = [] } = useCards(ws);
  const { data: dues = [] } = useCardDues(ws, from, to);
  const { projection } = useMonthProjection(ws);
  const isCurrent = from.slice(0, 7) === today.slice(0, 7);

  const events = useMemo(() => {
    const list: CalEvent[] = [];
    for (const o of occurrences) {
      list.push({
        key: `o:${o.recurringId}:${o.date}`,
        date: o.date,
        kind: o.flow === "income" ? "income" : "bill",
        label: o.installmentsTotal > 1 ? `${o.name} ${o.installment}/${o.installmentsTotal}` : o.name,
        icon: o.recurring.icon ?? (o.flow === "income" ? "💰" : "🧾"),
        amount: o.amount,
        href: "/subscriptions",
      });
    }
    // Pagamentos já feitos no mês
    for (const [, payments] of history ?? []) {
      for (const p of payments) {
        if (p.transaction_date < from || p.transaction_date > to) continue;
        const r = recurring.find((x) => x.id === p.subscription_id);
        list.push({
          key: `p:${p.id}`,
          date: p.transaction_date,
          kind: "paid",
          label: `${r?.name ?? "Conta"} ${r?.flow === "income" ? "recebida" : "paga"}`,
          icon: "✓",
          amount: p.amount,
          href: `/transactions/${p.id}`,
        });
      }
    }
    for (const card of cards.filter((c) => c.is_active)) {
      for (const c of listInvoiceCycles(card.closing_day, card.due_day, { past: 2, future: 2 }, month)) {
        if (c.closingDate >= from && c.closingDate <= to) {
          list.push({
            key: `cc:${card.id}:${c.key}`,
            date: c.closingDate,
            kind: "card_close",
            label: `Fecha fatura ${card.name}`,
            icon: "💳",
            href: `/cards/${card.id}`,
          });
        }
        if (c.dueDate && c.dueDate >= from && c.dueDate <= to) {
          const due = dues.find((d) => d.cardId === card.id && d.cycleKey === c.key);
          list.push({
            key: `cd:${card.id}:${c.key}`,
            date: c.dueDate,
            kind: "card_due",
            label: `Vence fatura ${card.name}`,
            icon: "💳",
            amount: due?.amount,
            href: "/invoices",
          });
        }
      }
    }
    return list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }, [occurrences, recurring, history, cards, dues, from, to, month]);

  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events]);

  const grid = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const lead = first.getDay();
    const days = endOfMonth(month).getDate();
    const cells: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= days; d++) cells.push(toISODate(new Date(month.getFullYear(), month.getMonth(), d)));
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [month]);

  // Saldo projetado por dia (só mês atual)
  const balanceByDay = useMemo(() => {
    if (!isCurrent) return null;
    const m = new Map<string, number>();
    let running = projection.startBalance;
    for (const it of projection.items) {
      running += it.flow === "income" ? it.amount : -it.amount;
      m.set(it.date, running);
    }
    return m;
  }, [isCurrent, projection]);

  const changeMonth = (next: Date) => {
    setMonth(next);
    const key = toISODate(next).slice(0, 7);
    setSelected(key === today.slice(0, 7) ? today : `${key}-01`);
  };
  const swipe = useHorizontalSwipe({
    onLeft: () => changeMonth(startOfMonth(addMonths(month, 1))),
    onRight: () => changeMonth(startOfMonth(addMonths(month, -1))),
  });

  const dayEvents = byDay.get(selected) ?? [];
  const monthOut = events
    .filter((e) => e.kind === "bill" || e.kind === "card_due")
    .reduce((s, e) => s + (e.amount ?? 0), 0);
  const monthIn = events.filter((e) => e.kind === "income").reduce((s, e) => s + (e.amount ?? 0), 0);

  return (
    <div className="page-enter page-pad pb-28 md:px-6">
      <h1 className="text-page-title">Calendário</h1>
      <p className="mt-0.5 text-sm text-[var(--color-text-2)]">
        Vencimentos, faturas e receitas num lugar só.
      </p>

      <MonthSwitcher month={month} onChange={changeMonth} className="mt-4" />

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)] p-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
            {isCurrent ? "A pagar até o fim" : "Previsto a pagar"}
          </p>
          <p className="mt-0.5 font-money text-[16px] text-[var(--color-text)]">{formatCurrency(monthOut)}</p>
        </div>
        <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)] p-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
            {isCurrent ? "Fim do mês" : "A receber"}
          </p>
          <p
            className={cn(
              "mt-0.5 font-money text-[16px]",
              isCurrent && projection.projectedBalance < 0 ? "text-[var(--color-expense)]" : isCurrent ? "text-[var(--color-text)]" : "text-[var(--color-income)]"
            )}
          >
            {formatCurrency(isCurrent ? projection.projectedBalance : monthIn)}
          </p>
        </div>
      </div>

      <div
        {...swipe}
        className="mt-3 rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)] p-2"
      >
        <div className="grid grid-cols-7 pb-1">
          {WEEKDAYS.map((d, i) => (
            <span key={i} className="py-1 text-center text-[11px] font-medium text-[var(--color-text-3)]">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {grid.map((iso, i) => {
            if (!iso) return <span key={i} />;
            const evs = byDay.get(iso) ?? [];
            const kinds = Array.from(new Set(evs.map((e) => e.kind))).slice(0, 3);
            const isToday = iso === today;
            const isSel = iso === selected;
            const negative = balanceByDay?.get(iso) != null && balanceByDay.get(iso)! < 0;
            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSelected(iso)}
                className={cn(
                  "flex aspect-square flex-col items-center justify-center gap-1 rounded-xl text-[14px] transition-colors",
                  isSel
                    ? "bg-[var(--color-ink)] text-white dark:bg-[var(--color-pearl)] dark:text-[var(--color-ink)]"
                    : isToday
                      ? "bg-[var(--color-chip)] font-semibold text-[var(--color-text)]"
                      : iso < today
                        ? "text-[var(--color-text-3)]"
                        : "text-[var(--color-text)] hover:bg-[var(--color-chip)]",
                  negative && !isSel && "ring-1 ring-inset ring-[var(--color-expense)]/40"
                )}
                aria-label={`${Number(iso.slice(8))}, ${evs.length} eventos`}
              >
                <span className="leading-none">{Number(iso.slice(8))}</span>
                <span className="flex h-1.5 gap-0.5">
                  {kinds.map((k) => (
                    <span key={k} className={cn("h-1.5 w-1.5 rounded-full", isSel ? "bg-current" : DOT[k])} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 border-t border-[var(--color-line)] pt-2 text-[11px] text-[var(--color-text-2)]">
          <Legend className={DOT.bill} label="Conta" />
          <Legend className={DOT.income} label="Receita" />
          <Legend className={DOT.card_due} label="Vence fatura" />
          <Legend className={DOT.card_close} label="Fecha fatura" />
        </div>
      </div>

      <section className="mt-5">
        <h2 className="mb-2 text-[13px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
          {new Date(selected + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
        </h2>
        {dayEvents.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[var(--color-line)] px-4 py-5 text-sm text-[var(--color-text-2)]">
            Nada neste dia.
          </p>
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)]">
            {dayEvents.map((e, i) => (
              <li key={e.key} className={cn(i > 0 && "border-t border-[var(--color-line)]")}>
                <Link href={e.href} className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--color-chip)]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-chip)] text-base">
                    {e.icon}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-[var(--color-text)]">{e.label}</span>
                  {e.amount != null ? (
                    <span
                      className={cn(
                        "font-money text-[14px]",
                        e.kind === "income" ? "text-[var(--color-income)]" : e.kind === "paid" ? "text-[var(--color-text-2)]" : "text-[var(--color-text)]"
                      )}
                    >
                      {e.kind === "income" ? "+" : ""}
                      {formatCurrency(e.amount)}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {balanceByDay?.get(selected) != null ? (
          <p className="mt-2 text-center text-[12px] text-[var(--color-text-2)]">
            Saldo previsto ao fim do dia:{" "}
            <span className={cn("font-medium", balanceByDay.get(selected)! < 0 ? "text-[var(--color-expense)]" : "text-[var(--color-text)]")}>
              {formatCurrency(balanceByDay.get(selected)!)}
            </span>
          </p>
        ) : null}
      </section>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn("h-1.5 w-1.5 rounded-full", className)} />
      {label}
    </span>
  );
}
