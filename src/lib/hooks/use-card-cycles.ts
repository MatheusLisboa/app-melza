"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useCards } from "@/lib/hooks/use-finance";
import type { WorkspaceMember } from "@/types";
import {
  cardAvailableLimit,
  getCurrentInvoiceCycle,
  sumCardCommittedLimit,
  type CardCycleTx,
} from "@/lib/finance/card-cycle";
import { fetchAllRowsResult } from "@/lib/supabase/fetch-all";

/** Ciclo atual de cada cartão ativo: gasto no ciclo, parcelas futuras, limite. */
export function useCardCycleRows(member: WorkspaceMember) {
  const { data: cards = [], isLoading: cardsLoading } = useCards(
    member.workspace_id
  );

  const activeCards = useMemo(
    () => cards.filter((c) => c.is_active),
    [cards]
  );

  const cyclesByCard = useMemo(() => {
    const map = new Map<
      string,
      NonNullable<ReturnType<typeof getCurrentInvoiceCycle>>
    >();
    for (const card of activeCards) {
      const cycle = getCurrentInvoiceCycle(card);
      if (cycle) map.set(card.id, cycle);
    }
    return map;
  }, [activeCards]);

  const range = useMemo(() => {
    let from = "";
    let to = "";
    for (const cycle of Array.from(cyclesByCard.values())) {
      if (!from || cycle.from < from) from = cycle.from;
      if (!to || cycle.to > to) to = cycle.to;
    }
    return { from, to };
  }, [cyclesByCard]);

  const { data: cardTx = [], isLoading: txLoading } = useQuery({
    queryKey: [
      "dashboard",
      "card-cycles",
      member.workspace_id,
      range.from,
      range.to,
    ],
    enabled: activeCards.length > 0 && Boolean(range.from && range.to),
    staleTime: 30_000,
    queryFn: async () => {
      const supabase = createClient();
      const cardIds = activeCards.map((c) => c.id);
      const { data, error } = await fetchAllRowsResult(() =>
        supabase
          .from("transactions")
          .select(
            `
            id, amount, transaction_type, status, card_id, description,
            transaction_date, is_installment, installment_number,
            total_installments, installment_group_id
          `
          )
          .eq("workspace_id", member.workspace_id)
          .in("card_id", cardIds)
          .neq("status", "cancelled")
          .or(
            `status.eq.scheduled,and(transaction_date.gte.${range.from},transaction_date.lte.${range.to})`
          )
          .order("transaction_date", { ascending: false })
          .order("id")
      );
      if (error) throw error;
      return (data ?? []) as CardCycleTx[];
    },
  });

  const rows = useMemo(() => {
    return activeCards.map((card) => {
      const cycle = cyclesByCard.get(card.id) ?? null;
      const txs = cardTx.filter((t) => t.card_id === card.id);
      const { cycleSpend, futureCommitted, committed } = sumCardCommittedLimit(
        txs,
        cycle
      );
      const limit =
        card.credit_limit != null ? Number(card.credit_limit) : null;
      const available = cardAvailableLimit(limit, committed);
      const usedPct =
        limit != null && limit > 0
          ? Math.min(100, Math.round((committed / limit) * 100))
          : null;
      const recent = cycle
        ? txs
            .filter(
              (t) =>
                t.transaction_date >= cycle.from &&
                t.transaction_date <= cycle.to &&
                t.transaction_type !== "income"
            )
            .slice(0, 3)
        : [];
      return {
        card,
        cycle,
        cycleSpend,
        futureCommitted,
        committed,
        limit,
        available,
        usedPct,
        recent,
      };
    });
  }, [activeCards, cardTx, cyclesByCard]);

  return { rows, cardsLoading, txLoading, activeCards };
}
