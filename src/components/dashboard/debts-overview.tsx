"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowLeftRight, ChevronRight, CreditCard, Plus } from "lucide-react";
import { Avatar, toDsMember, type DsMember } from "@/components/design-system";
import { useCardCycleRows } from "@/lib/hooks/use-card-cycles";
import { useEntreNosDebt } from "@/lib/hooks/use-entre-nos";
import { debtSummary, sharedDebtFor, type CardDebt, type SharedDebt } from "@/lib/finance/spending";
import { getBankName } from "@/lib/utils/banks";
import { formatCurrency } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { WorkspaceMember } from "@/types";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function shortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const [, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/**
 * "Quanto você deve": fatura aberta de cada cartão + acerto do Entre Nós
 * (o que você gastou no cartão da outra pessoa, ou ela no seu).
 */
export function DebtsOverview({ member, className }: { member: WorkspaceMember; className?: string }) {
  const isShared = member.workspace?.type !== "PERSONAL";
  const { rows, cardsLoading, txLoading } = useCardCycleRows(member);
  const entreNos = useEntreNosDebt(isShared ? member : null);

  const cards: (CardDebt & { row: (typeof rows)[number]; ownerName: string | null })[] = useMemo(
    () =>
      rows.map((row) => {
        const ownerId = row.card.owner_member_id;
        const mine = !isShared || !ownerId || ownerId === member.id;
        const owner = ownerId ? entreNos.members.find((m) => m.id === ownerId) : null;
        return {
          cardId: row.card.id,
          name: row.card.name,
          amount: row.cycleSpend,
          dueDate: row.cycle?.dueDate ?? null,
          mine,
          row,
          ownerName: mine ? null : (owner?.display_name?.split(" ")[0] ?? "outra pessoa"),
        };
      }),
    [rows, isShared, member.id, entreNos.members]
  );

  const shared = useMemo(
    () => (isShared ? sharedDebtFor(member.id, entreNos.settlement) : null),
    [isShared, member.id, entreNos.settlement]
  );
  const summary = debtSummary(cards, shared);
  const other = shared?.otherName
    ? entreNos.members.find((m) => m.display_name === shared.otherName) ?? null
    : null;

  const loading = cardsLoading || (txLoading && rows.length > 0);

  return (
    <DebtsOverviewView
      className={className}
      isShared={isShared}
      loading={loading}
      cardsLoading={cardsLoading}
      txLoading={txLoading}
      total={summary.total}
      shared={shared}
      other={other ? toDsMember(other) : null}
      cards={cards.map((c) => ({
        id: c.cardId,
        name: c.row.card.name,
        bank: getBankName(c.row.card.bank),
        lastFour: c.row.card.last_four,
        color: c.row.card.color,
        amount: c.amount,
        closingDate: c.row.cycle?.closingDate ?? null,
        dueDate: c.dueDate,
        usedPct: c.row.usedPct,
        available: c.row.available,
        mine: c.mine,
        ownerName: c.ownerName,
      }))}
    />
  );
}

export type DebtCardView = {
  id: string;
  name: string;
  bank: string;
  lastFour: string | null;
  color: string | null;
  amount: number;
  closingDate: string | null;
  dueDate: string | null;
  usedPct: number | null;
  available: number | null;
  mine: boolean;
  ownerName: string | null;
};

/** Parte visual (sem dados): usada pelo dashboard e pela vitrine. */
export function DebtsOverviewView({
  className,
  isShared,
  loading,
  cardsLoading,
  txLoading,
  total,
  shared,
  other,
  cards,
}: {
  className?: string;
  isShared: boolean;
  loading: boolean;
  cardsLoading: boolean;
  txLoading: boolean;
  total: number;
  shared: SharedDebt | null;
  other: DsMember | null;
  cards: DebtCardView[];
}) {
  const ordered = [...cards].sort((a, b) => Number(b.mine) - Number(a.mine) || b.amount - a.amount);
  return (
    <section className={cn("px-5 md:px-6", className)}>
      <div className="mb-3 flex items-end justify-between gap-2">
        <div>
          <h2 className="text-headline font-bold tracking-tight text-(--color-text)">Quanto você deve</h2>
          <p className="mt-0.5 text-xs text-(--color-text-2)">
            {isShared ? "Suas faturas abertas + acerto do Entre Nós" : "Faturas abertas dos seus cartões"}
          </p>
        </div>
        {loading ? (
          <div className="h-7 w-28 animate-pulse rounded-lg bg-(--color-chip)" />
        ) : (
          <p className="font-mono text-2xl font-extrabold tracking-tight text-(--color-text)">
            {formatCurrency(total)}
          </p>
        )}
      </div>

      {/* Entre Nós: quem deve a quem */}
      {shared ? (
        <Link
          href="/entre-nos"
          className={cn(
            "pressable-subtle mb-3 flex items-center gap-3 rounded-2xl border p-4",
            shared.amount > 0
              ? "border-(--color-expense)/25 bg-(--color-expense)/6"
              : "border-(--color-income)/25 bg-(--color-income)/6"
          )}
        >
          {other ? (
            <Avatar member={other} size={40} />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-(--color-chip)">
              <ArrowLeftRight className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-footnote font-medium text-(--color-text-2)">
              {shared.amount > 0 ? `Você deve para ${shared.otherName}` : `${shared.otherName} te deve`}
            </p>
            <p
              className={cn(
                "font-mono text-xl font-extrabold tracking-tight",
                shared.amount > 0 ? "text-(--color-expense)" : "text-(--color-income)"
              )}
            >
              {formatCurrency(Math.abs(shared.amount))}
            </p>
            {shared.byCard.length > 0 ? (
              <p className="mt-0.5 truncate text-tiny text-(--color-text-2)">
                {shared.byCard
                  .slice(0, 2)
                  .map((c) => `${c.cardName} ${formatCurrency(c.amount)}`)
                  .join(" · ")}
              </p>
            ) : null}
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-(--color-text-3)" aria-hidden />
        </Link>
      ) : null}

      {/* Faturas: carrossel lateral no celular */}
      {cardsLoading ? (
        <div className="h-36 animate-pulse rounded-2xl bg-(--color-chip)" />
      ) : ordered.length === 0 ? (
        <Link
          href="/cards"
          className="flex items-center gap-3 rounded-2xl border border-dashed border-(--color-line) bg-card px-4 py-5"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-(--color-chip)">
            <Plus className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-(--color-text)">Adicionar cartão</p>
            <p className="text-xs text-(--color-text-2)">Para acompanhar fatura e limite aqui</p>
          </div>
        </Link>
      ) : (
        <div className="scroll-fade-x -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 md:-mx-6 md:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ordered.map((c) => {
            const { usedPct, mine, ownerName, amount } = c;
            const closing = shortDate(c.closingDate);
            const due = shortDate(c.dueDate);
            return (
              <Link
                key={c.id}
                href={`/cards/${c.id}`}
                className={cn(
                  "pressable-subtle relative flex w-[78%] max-w-[300px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-(--color-line) bg-card p-4 shadow-card dark:shadow-card-dark",
                  ordered.length === 1 && "w-full max-w-none"
                )}
              >
                <span
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ background: c.color || "var(--color-text)" }}
                  aria-hidden
                />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-callout font-semibold text-(--color-text)">{c.name}</p>
                    <p className="truncate text-tiny text-(--color-text-2)">
                      {c.bank}
                      {c.lastFour ? ` · ••${c.lastFour}` : ""}
                    </p>
                  </div>
                  {mine ? (
                    <CreditCard className="h-4 w-4 shrink-0 text-(--color-text-3)" aria-hidden />
                  ) : (
                    <span className="shrink-0 rounded-full bg-(--color-chip) px-2 py-0.5 text-micro font-semibold text-(--color-text-2)">
                      de {ownerName}
                    </span>
                  )}
                </div>

                <p className="mt-4 text-tiny uppercase tracking-wide text-(--color-text-3)">Fatura atual</p>
                <p
                  className={cn(
                    "font-mono text-display font-extrabold leading-tight tracking-tight",
                    txLoading ? "text-(--color-text-3)" : "text-(--color-text)"
                  )}
                >
                  {formatCurrency(amount)}
                </p>
                <p className="mt-0.5 text-tiny text-(--color-text-2)">
                  {[closing && `fecha ${closing}`, due && `vence ${due}`].filter(Boolean).join(" · ") || "sem datas"}
                </p>

                {usedPct != null ? (
                  <div className="mt-3">
                    <div className="h-1.5 overflow-hidden rounded-full bg-(--color-chip)">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          usedPct >= 90 ? "bg-(--color-expense)" : usedPct >= 70 ? "bg-(--color-warning)" : "bg-(--color-text)"
                        )}
                        style={{ width: `${usedPct}%` }}
                      />
                    </div>
                    <p className="mt-1 flex justify-between text-micro text-(--color-text-2)">
                      <span>{usedPct}% do limite</span>
                      {c.available != null ? <span className="font-mono">livre {formatCurrency(c.available)}</span> : null}
                    </p>
                  </div>
                ) : null}

                {!mine ? (
                  <p className="mt-2 text-micro text-(--color-text-3)">Fora do total: o que é seu aqui entra no Entre Nós</p>
                ) : null}
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
