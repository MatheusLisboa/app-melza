"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteTransactionAction } from "@/lib/actions/transactions";
import { invalidateFinanceQueries } from "@/lib/finance/invalidate";
import { SwipeRow } from "@/components/design-system/swipe-row";
import { haptic } from "@/lib/utils/haptics";
import { createClient } from "@/lib/supabase/client";
import { useCards, useWorkspaceMembers } from "@/lib/hooks/use-finance";
import type { Category, WorkspaceMember, TransactionWithRelations } from "@/types";
import {
  Fab,
  TopBar,
  TxRow,
  InputField,
  DsSkeleton,
  EmptyState,
  toDsMember,
} from "@/components/design-system";
import {
  formatCurrency,
  formatDate,
  toISODate,
} from "@/lib/utils/format";
import { workspaceAccent } from "@/lib/utils/workspace";
import { collapseInstallmentPurchases } from "@/lib/finance/collapse-installments";
import { cn } from "@/lib/utils";
import { fetchAllRowsResult } from "@/lib/supabase/fetch-all";
import { Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/design-system/form";

const TransactionFormDialog = dynamic(
  () =>
    import("@/components/transactions/transaction-form").then((m) => ({
      default: m.TransactionFormDialog,
    })),
  { ssr: false }
);
const TransactionDetailSheet = dynamic(
  () =>
    import("@/components/transactions/transaction-detail-sheet").then((m) => ({
      default: m.TransactionDetailSheet,
    })),
  { ssr: false }
);

type FilterTab = "all" | "income" | "expense";

export function TransactionsPageClient({ member }: { member: WorkspaceMember }) {
  const now = new Date();
  // Vindo do dashboard (?category=id): só o mês atual, só despesas daquela categoria
  const params = useSearchParams();
  const initialCategory = params.get("category");
  // Histórico amplo: 6 meses atrás → 12 meses à frente (parcelas da fatura)
  const [from, setFrom] = useState(() => {
    const d = initialCategory
      ? new Date(now.getFullYear(), now.getMonth(), 1)
      : new Date(now.getFullYear(), now.getMonth() - 6, 1);
    return toISODate(d);
  });
  const [to, setTo] = useState(() => {
    const d = initialCategory
      ? new Date(now.getFullYear(), now.getMonth() + 1, 0)
      : new Date(now.getFullYear(), now.getMonth() + 13, 0);
    return toISODate(d);
  });
  const [cardId, setCardId] = useState<string>("all");
  const [categoryId, setCategoryId] = useState<string>(initialCategory ?? "all");
  const [paidBy, setPaidBy] = useState<string>("all");
  const [filter, setFilter] = useState<FilterTab>(initialCategory ? "expense" : "all");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(Boolean(initialCategory));
  const [detailId, setDetailId] = useState<string | null>(null);
  const qc = useQueryClient();

  async function quickDelete(id: string, label: string) {
    if (!window.confirm(`Excluir "${label}"?`)) return;
    const res = await deleteTransactionAction(id);
    if (res?.error) return toast.error(res.error);
    haptic("success");
    toast.success("Lançamento excluído");
    invalidateFinanceQueries(qc);
  }
  const [createOpen, setCreateOpen] = useState(false);

  const { data: cards = [] } = useCards(member.workspace_id);
  const activeCards = useMemo(
    () => cards.filter((c) => c.is_active),
    [cards]
  );
  const { data: members = [] } = useWorkspaceMembers(member.workspace_id);

  const { data: categories = [] } = useQuery({
    queryKey: ["categories", member.workspace_id],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("workspace_id", member.workspace_id);
      if (error) throw error;
      return data as Category[];
    },
  });

  const txType = filter === "all" ? "all" : filter;

  const {
    data: transactions = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      "transactions",
      member.workspace_id,
      from,
      to,
      cardId,
      categoryId,
      paidBy,
      txType,
    ],
    queryFn: async () => {
      const supabase = createClient();
      // Sem embed de accounts — há 2 FKs (account_id / transfer_to_account_id)
      const build = () => {
        let query = supabase
          .from("transactions")
          .select(
            `
            *,
            category:categories(id, name, icon, color),
            card:cards(id, name, owner_member_id, bank)
          `
          )
          .eq("workspace_id", member.workspace_id)
          .gte("transaction_date", from)
          .lte("transaction_date", to)
          .neq("status", "cancelled")
          .order("transaction_date", { ascending: false })
          .order("id");

        if (cardId !== "all") query = query.eq("card_id", cardId);
        if (categoryId !== "all") query = query.eq("category_id", categoryId);
        if (paidBy !== "all") query = query.eq("paid_by_member_id", paidBy);
        if (txType !== "all") query = query.eq("transaction_type", txType);
        return query;
      };

      const { data, error: qError } = await fetchAllRowsResult(build);
      if (qError) throw new Error(qError.message);
      return data as TransactionWithRelations[];
    },
  });

  const filtered = useMemo(() => {
    const base = !search.trim()
      ? transactions
      : transactions.filter((t) => {
          const q = search.toLowerCase();
          return (
            t.description.toLowerCase().includes(q) ||
            t.category?.name?.toLowerCase().includes(q)
          );
        });
    return collapseInstallmentPurchases(base);
  }, [transactions, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, (typeof filtered)[number][]>();
    for (const tx of filtered) {
      const key = formatDate(tx.transaction_date);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(tx);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const totalExpense = useMemo(
    () =>
      filtered
        .filter(
          (t) =>
            (t.transaction_type === "expense" ||
              t.transaction_type === "loan_given") &&
            t.status !== "scheduled"
        )
        .reduce((sum, t) => sum + t.displayAmount, 0),
    [filtered]
  );

  const tabs: { id: FilterTab; label: string }[] = [
    { id: "all", label: "Tudo" },
    { id: "income", label: "Receitas" },
    { id: "expense", label: "Despesas" },
  ];
  const accent = workspaceAccent(member.workspace?.type);

  return (
    <div className="relative flex flex-col pb-2 md:pb-8">
      <TopBar
        title="Histórico"
        subtitle={`Despesas: ${formatCurrency(totalExpense)}`}
        className="md:px-6"
        rightEl={
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-(--color-chip)"
            aria-label="Filtros"
          >
            <SlidersHorizontal
              size={16}
              strokeWidth={2}
              className="text-(--color-text-2)"
            />
          </button>
        }
      />

      <div className="page-enter page-pad space-y-4 md:px-6">
        <InputField
          placeholder="Buscar transações…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          icon={<Search size={15} />}
        />

        <div className="flex gap-2">
          {tabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-footnote font-medium transition-all",
                  !active && "bg-(--color-chip) text-(--color-text-2)"
                )}
                style={
                  active
                    ? {
                        background: `${accent.color}25`,
                        color: accent.color,
                        border: `1px solid ${accent.color}45`,
                      }
                    : { border: "1px solid transparent" }
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {showFilters && (
          <div className="grid gap-3 rounded-2xl border border-(--color-fog) bg-card/40 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label>De</Label>
              <Input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Até</Label>
              <Input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Cartão</Label>
              <Select value={cardId} onValueChange={setCardId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {activeCards.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Categoria</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.icon} {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Pago por</Label>
              <Select value={paidBy} onValueChange={setPaidBy}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.display_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-3">
            <DsSkeleton h="h-14" className="rounded-xl" />
            <DsSkeleton h="h-14" className="rounded-xl" />
            <DsSkeleton h="h-14" className="rounded-xl" />
            <DsSkeleton h="h-14" className="rounded-xl" />
          </div>
        ) : isError ? (
          <div className="rounded-xl border border-(--color-line) bg-card p-4">
            <p className="text-sm text-(--color-expense)">
              Não foi possível carregar o histórico.
            </p>
            <p className="mt-1 text-xs text-(--color-text-2)">
              {error instanceof Error ? error.message : "Erro desconhecido"}
            </p>
            <button
              type="button"
              className="mt-3 text-sm text-(--color-text) underline"
              onClick={() => void refetch()}
            >
              Tentar de novo
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Nenhum lançamento neste período"
            description={`Período: ${formatDate(from)} a ${formatDate(to)}. Ajuste os filtros ou registre um novo lançamento.`}
            actionLabel="Novo lançamento"
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <div className="space-y-6">
            {grouped.map(([dateLabel, txs]) => (
              <section key={dateLabel}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-(--color-text-2)">
                  {dateLabel}
                </h3>
                <div className="overflow-hidden rounded-xl border border-(--color-line) bg-card">
                  {txs.map((tx, i) => {
                    const payerMember = members.find(
                      (m) => m.id === tx.paid_by_member_id
                    );
                    const consumerMember = members.find(
                      (m) => m.id === tx.consumer_member_id
                    );
                    const payer = payerMember
                      ? toDsMember(payerMember)
                      : null;
                    const consumer = consumerMember
                      ? toDsMember(consumerMember)
                      : payer;
                    const cardOwnerMember = members.find(
                      (m) => m.id === tx.card?.owner_member_id
                    );
                    const cardOwner = cardOwnerMember
                      ? toDsMember(cardOwnerMember)
                      : payer;
                    const isExpense =
                      tx.transaction_type === "expense" ||
                      tx.transaction_type === "loan_given";
                    const isIncome =
                      tx.transaction_type === "income" ||
                      tx.transaction_type === "loan_received";
                    const isSettlement =
                      tx.transaction_type === "settlement";

                    return (
                      <div
                        key={tx.id}
                        className={cn(
                          i > 0 && "border-t border-(--color-line-soft)"
                        )}
                      >
                        <SwipeRow
                          actions={[
                            {
                              key: "open",
                              label: "Detalhes",
                              icon: <Eye className="h-4 w-4" />,
                              onAction: () => setDetailId(tx.id),
                            },
                            // Compra parcelada agrupada / acerto: excluir só pelo detalhe
                            ...(tx.purchaseInstallments || isSettlement
                              ? []
                              : [
                                  {
                                    key: "delete",
                                    label: "Excluir",
                                    tone: "danger" as const,
                                    icon: <Trash2 className="h-4 w-4" />,
                                    onAction: () => quickDelete(tx.id, tx.displayDescription),
                                  },
                                ]),
                          ]}
                        >
                        <TxRow
                          embedded
                          emoji={
                            isSettlement ? "🤝" : tx.category?.icon
                          }
                          title={tx.displayDescription}
                          category={
                            isSettlement
                              ? "Acerto Entre Nós"
                              : tx.category?.name
                          }
                          dateLabel={formatDate(tx.transaction_date)}
                          amount={tx.displayAmount}
                          type={
                            isIncome
                              ? "income"
                              : isExpense
                                ? "expense"
                                : "other"
                          }
                          pending={tx.status === "scheduled"}
                          installments={
                            tx.purchaseInstallments
                              ? {
                                  current: tx.purchaseInstallments,
                                  total: tx.purchaseInstallments,
                                  asPurchase: true,
                                }
                              : null
                          }
                          consumer={consumer}
                          payer={payer}
                          cardOwner={cardOwner}
                          onClick={() => setDetailId(tx.id)}
                        />
                        </SwipeRow>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <TransactionFormDialog
        member={member}
        open={createOpen}
        onOpenChange={setCreateOpen}
        trigger={<Fab color={accent.color} />}
      />

      <TransactionDetailSheet
        open={Boolean(detailId)}
        onOpenChange={(o) => {
          if (!o) setDetailId(null);
        }}
        member={member}
        transactionId={detailId}
      />
    </div>
  );
}
