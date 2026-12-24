"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { fetchAllRowsResult } from "@/lib/supabase/fetch-all";
import { useAccounts, useCards } from "@/lib/hooks/use-finance";
import { listInvoiceCycles } from "@/lib/utils/invoice-cycle";
import { sumCardCycleSpend, type CardCycleTx } from "@/lib/finance/card-cycle";
import {
  addMonthsISO,
  estimateFromHistory,
  occurrenceAmount,
  occurrencesBetween,
  type Occurrence,
  type RecurringLike,
} from "@/lib/finance/recurring";
import { projectMonth, type ProjectionItem } from "@/lib/finance/projection";
import { endOfMonth, toISODate } from "@/lib/utils/format";
import type { Category, Subscription } from "@/types";

export function useCategories(workspaceId: string) {
  return useQuery({
    queryKey: ["categories", workspaceId],
    staleTime: 5 * 60_000,
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("name");
      if (error) throw error;
      return data as Category[];
    },
  });
}

export function useRecurring(workspaceId: string) {
  return useQuery({
    queryKey: ["subscriptions", workspaceId],
    staleTime: 60_000,
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("subscriptions")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("next_billing_date", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return (data ?? []) as Subscription[];
    },
  });
}

export interface RecurringPayment {
  id: string;
  subscription_id: string;
  amount: number;
  transaction_date: string;
}

/** Pagamentos vinculados a contas fixas (13 meses) — histórico e estimativas. */
export function useRecurringHistory(workspaceId: string) {
  const since = useMemo(() => addMonthsISO(toISODate(new Date()), -13), []);
  return useQuery({
    queryKey: ["subscriptions", "history", workspaceId, since],
    staleTime: 60_000,
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await fetchAllRowsResult<RecurringPayment>(() =>
        supabase
          .from("transactions")
          .select("id, subscription_id, amount, transaction_date")
          .eq("workspace_id", workspaceId)
          .not("subscription_id", "is", null)
          .neq("status", "cancelled")
          .gte("transaction_date", since)
          .order("transaction_date", { ascending: false })
          .order("id")
      );
      if (error) throw new Error(error.message);
      const bySub = new Map<string, RecurringPayment[]>();
      for (const p of data ?? []) {
        const list = bySub.get(p.subscription_id) ?? [];
        list.push({ ...p, amount: Number(p.amount) });
        bySub.set(p.subscription_id, list);
      }
      return bySub; // cada lista em ordem decrescente de data
    },
  });
}

/** Valor esperado de UMA ocorrência (média p/ estimadas, parcela p/ parceladas). */
export function expectedOccurrenceAmount(
  r: Subscription,
  history?: Map<string, RecurringPayment[]>
): number {
  const paid = history?.get(r.id)?.map((p) => p.amount) ?? [];
  const estimatePerOccurrence = estimateFromHistory(r as RecurringLike, paid);
  // Histórico já é por parcela; sem histórico, divide o total do ciclo
  if (r.amount_type === "estimated" && paid.length) return estimatePerOccurrence;
  return occurrenceAmount(r as RecurringLike);
}

export function paidInMonth(
  r: Subscription,
  history: Map<string, RecurringPayment[]> | undefined,
  monthKey: string
): RecurringPayment | null {
  return history?.get(r.id)?.find((p) => p.transaction_date.slice(0, 7) === monthKey) ?? null;
}

/** Ocorrências de todas as recorrências ativas entre duas datas. */
export function useRecurringOccurrences(
  workspaceId: string,
  from: string,
  to: string
) {
  const { data: recurring = [], isLoading } = useRecurring(workspaceId);
  const { data: history } = useRecurringHistory(workspaceId);
  const occurrences = useMemo(() => {
    const all: (Occurrence & { recurring: Subscription })[] = [];
    for (const r of recurring) {
      const amount = expectedOccurrenceAmount(r, history);
      for (const o of occurrencesBetween(r as RecurringLike, from, to, () => amount)) {
        all.push({ ...o, recurring: r });
      }
    }
    return all.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }, [recurring, history, from, to]);
  return { occurrences, recurring, history, isLoading };
}

export interface CardDue {
  cardId: string;
  cardName: string;
  cycleKey: string;
  dueDate: string;
  amount: number;
}

/** Faturas (abertas ou fechadas, não pagas) com vencimento em [from, to]. */
export function useCardDues(workspaceId: string, from: string, to: string) {
  const { data: cards = [] } = useCards(workspaceId);
  const active = useMemo(() => cards.filter((c) => c.is_active), [cards]);

  const cycles = useMemo(() => {
    return active.flatMap((card) =>
      listInvoiceCycles(card.closing_day, card.due_day, { past: 2, future: 2 })
        .filter((c) => c.dueDate && c.dueDate >= from && c.dueDate <= to)
        .map((c) => ({ card, cycle: c }))
    );
  }, [active, from, to]);

  const range = useMemo(() => {
    if (!cycles.length) return null;
    return {
      from: cycles.reduce((m, c) => (c.cycle.from < m ? c.cycle.from : m), cycles[0].cycle.from),
      to: cycles.reduce((m, c) => (c.cycle.to > m ? c.cycle.to : m), cycles[0].cycle.to),
    };
  }, [cycles]);

  return useQuery({
    queryKey: ["card-dues", workspaceId, from, to, cycles.map((c) => `${c.card.id}:${c.cycle.key}`).join(",")],
    enabled: Boolean(range),
    staleTime: 60_000,
    queryFn: async (): Promise<CardDue[]> => {
      const supabase = createClient();
      const cardIds = Array.from(new Set(cycles.map((c) => c.card.id)));
      const [txRes, paidRes] = await Promise.all([
        fetchAllRowsResult<CardCycleTx>(() =>
          supabase
            .from("transactions")
            .select("id, amount, transaction_type, status, card_id, description, transaction_date")
            .eq("workspace_id", workspaceId)
            .in("card_id", cardIds)
            .gte("transaction_date", range!.from)
            .lte("transaction_date", range!.to)
            .neq("status", "cancelled")
            .order("transaction_date")
            .order("id")
        ),
        supabase
          .from("transactions")
          .select("tags")
          .eq("workspace_id", workspaceId)
          .contains("tags", ["invoice_payment"])
          .gte("transaction_date", addMonthsISO(from, -3)),
      ]);
      if (txRes.error) throw new Error(txRes.error.message);
      const paid = new Set(
        (paidRes.data ?? []).flatMap((r: { tags: string[] | null }) => {
          const tags = r.tags ?? [];
          const card = tags.find((t) => t.startsWith("invoice_card:"))?.slice(13);
          const cycle = tags.find((t) => t.startsWith("invoice_cycle:"))?.slice(14);
          return card && cycle ? [`${card}:${cycle}`] : [];
        })
      );
      const txs = (txRes.data ?? []).map((t) => ({ ...t, amount: Number(t.amount) }));
      return cycles
        .filter(({ card, cycle }) => !paid.has(`${card.id}:${cycle.key}`))
        .map(({ card, cycle }) => ({
          cardId: card.id,
          cardName: card.name,
          cycleKey: cycle.key,
          dueDate: cycle.dueDate!,
          amount: Math.round(
            sumCardCycleSpend(txs.filter((t) => t.card_id === card.id), cycle) * 100
          ) / 100,
        }))
        .filter((d) => d.amount > 0);
    },
  });
}

/** "Vou fechar o mês no azul?" — saldo hoje + previstos até o fim do mês. */
export function useMonthProjection(workspaceId: string) {
  const today = toISODate(new Date());
  const monthEnd = toISODate(endOfMonth(new Date()));
  const { data: accounts = [], isLoading: accLoading } = useAccounts(workspaceId);
  const { occurrences, isLoading: recLoading } = useRecurringOccurrences(workspaceId, today, monthEnd);
  const { data: cardDues = [] } = useCardDues(workspaceId, today, monthEnd);

  const balance = useMemo(
    () =>
      accounts
        .filter((a) => a.is_active)
        .reduce((s, a) => s + Number(a.current_balance ?? 0), 0),
    [accounts]
  );

  const projection = useMemo(() => {
    const items: ProjectionItem[] = [
      ...occurrences.map((o) => ({
        date: o.date,
        amount: o.amount,
        flow: o.flow,
        // Contas no cartão entram na fatura — não contar duas vezes
        label: o.installmentsTotal > 1 ? `${o.name} (${o.installment}/${o.installmentsTotal})` : o.name,
        source: "recurring" as const,
        skip: o.flow === "expense" && Boolean(o.recurring.card_id),
      }))
        .filter((i) => !i.skip)
        .map(({ skip: _skip, ...i }) => i),
      ...cardDues.map((d) => ({
        date: d.dueDate,
        amount: d.amount,
        flow: "expense" as const,
        label: `Fatura ${d.cardName}`,
        source: "card" as const,
      })),
    ];
    return projectMonth({ balance, today, monthEnd, items });
  }, [balance, occurrences, cardDues, today, monthEnd]);

  return {
    projection,
    hasAccounts: accounts.some((a) => a.is_active),
    isLoading: accLoading || recLoading,
  };
}
