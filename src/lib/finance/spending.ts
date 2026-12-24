/**
 * Cálculos do dashboard focados em "onde estou gastando" e "quanto devo".
 * Funções puras (sem Supabase) para poderem ser testadas.
 */

export type SpendTx = {
  amount: number | string;
  transaction_type: string;
  status?: string | null;
  category_id: string | null;
  category?: { name?: string | null; icon?: string | null; color?: string | null } | null;
};

export const FALLBACK_CATEGORY_COLOR = "#8e8e93";

export function isSpend(t: Pick<SpendTx, "transaction_type">): boolean {
  return t.transaction_type === "expense" || t.transaction_type === "loan_given";
}

export type CategorySpend = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  total: number;
  count: number;
  /** Fatia do total gasto no mês, 0–1 */
  share: number;
  prevTotal: number;
  /** Variação contra o mesmo período do mês anterior; null sem base de comparação */
  deltaPct: number | null;
};

/** Variação percentual arredondada; null quando não há base. */
export function deltaPercent(current: number, previous: number): number | null {
  if (!(previous > 0)) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Gastos por categoria no mês, do maior para o menor, com a comparação ao
 * mesmo período do mês anterior (prev já deve vir filtrado até o mesmo dia).
 */
export function categoryBreakdown(txs: SpendTx[], prev: SpendTx[] = []): CategorySpend[] {
  const map = new Map<string, CategorySpend>();
  let grand = 0;
  for (const t of txs) {
    if (!isSpend(t) || t.status === "scheduled") continue;
    const amount = Number(t.amount) || 0;
    const id = t.category_id ?? "none";
    const row =
      map.get(id) ??
      ({
        id,
        name: t.category?.name ?? "Sem categoria",
        emoji: t.category?.icon ?? "💸",
        color: t.category?.color || FALLBACK_CATEGORY_COLOR,
        total: 0,
        count: 0,
        share: 0,
        prevTotal: 0,
        deltaPct: null,
      } satisfies CategorySpend);
    row.total += amount;
    row.count += 1;
    grand += amount;
    map.set(id, row);
  }
  const prevBy = new Map<string, number>();
  for (const t of prev) {
    if (!isSpend(t) || t.status === "scheduled") continue;
    const id = t.category_id ?? "none";
    prevBy.set(id, (prevBy.get(id) ?? 0) + (Number(t.amount) || 0));
  }
  return Array.from(map.values())
    .map((r) => {
      const prevTotal = prevBy.get(r.id) ?? 0;
      return {
        ...r,
        total: round2(r.total),
        share: grand > 0 ? r.total / grand : 0,
        prevTotal: round2(prevTotal),
        deltaPct: deltaPercent(r.total, prevTotal),
      };
    })
    .sort((a, b) => b.total - a.total);
}

export function totalSpend(txs: SpendTx[]): number {
  return round2(
    txs.reduce((s, t) => (isSpend(t) && t.status !== "scheduled" ? s + (Number(t.amount) || 0) : s), 0)
  );
}

/**
 * Até que dia do mês anterior comparar: o mesmo dia de hoje, limitado ao
 * último dia daquele mês (31/mar compara com 28/fev ou 29/fev).
 */
export function previousPeriodRange(today: Date): { from: string; to: string } {
  const y = today.getFullYear();
  const m = today.getMonth();
  const prevStart = new Date(y, m - 1, 1);
  const prevLastDay = new Date(y, m, 0).getDate();
  const day = Math.min(today.getDate(), prevLastDay);
  const prevEnd = new Date(prevStart.getFullYear(), prevStart.getMonth(), day);
  return { from: iso(prevStart), to: iso(prevEnd) };
}

export type DayGroup<T> = { key: string; label: string; total: number; items: T[] };

/** Agrupa lançamentos por data (já ordenados do mais novo) com rótulos Hoje/Ontem/"22 dez". */
export function groupByDay<T extends { transaction_date: string; displayAmount?: number; amount?: number | string; transaction_type: string }>(
  txs: T[],
  today: Date
): DayGroup<T>[] {
  const todayKey = iso(today);
  const y = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const yesterdayKey = iso(y);
  const groups: DayGroup<T>[] = [];
  for (const t of txs) {
    const key = t.transaction_date.slice(0, 10);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      g = { key, label: dayLabel(key, todayKey, yesterdayKey, today.getFullYear()), total: 0, items: [] };
      groups.push(g);
    }
    g.items.push(t);
    if (isSpend(t)) g.total += Number(t.displayAmount ?? t.amount ?? 0) || 0;
  }
  return groups.map((g) => ({ ...g, total: round2(g.total) }));
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function dayLabel(key: string, todayKey: string, yesterdayKey: string, year: number): string {
  if (key === todayKey) return "Hoje";
  if (key === yesterdayKey) return "Ontem";
  const [yy, mm, dd] = key.split("-").map(Number);
  const base = `${dd} ${MONTHS[mm - 1]}`;
  return yy === year ? base : `${base} ${yy}`;
}

export type CardDebt = {
  cardId: string;
  name: string;
  amount: number;
  dueDate: string | null;
  mine: boolean;
};

export type SharedDebt = {
  /** Positivo: você deve; negativo: te devem */
  amount: number;
  otherName: string | null;
  byCard: { cardName: string; amount: number }[];
};

/**
 * Quanto você deve: faturas abertas dos seus cartões + o acerto do Entre Nós.
 * Cartões de outra pessoa ficam fora do total (quem paga o banco é a dona),
 * mas o que você gastou neles entra pelo Entre Nós.
 */
export function debtSummary(
  cards: CardDebt[],
  shared: SharedDebt | null
): { total: number; cardsTotal: number; sharedOwed: number } {
  const cardsTotal = round2(cards.filter((c) => c.mine).reduce((s, c) => s + Math.max(0, c.amount), 0));
  const sharedOwed = shared && shared.amount > 0 ? round2(shared.amount) : 0;
  return { total: round2(cardsTotal + sharedOwed), cardsTotal, sharedOwed };
}

/**
 * Converte o acerto do Entre Nós no ponto de vista de quem está logado.
 * byCard: em quais cartões a dívida nasceu (só os que envolvem você).
 */
export function sharedDebtFor(
  meId: string,
  settlement: {
    balanced: boolean;
    netAmount: number;
    debtor: { id: string; name: string } | null;
    creditor: { id: string; name: string } | null;
    byCard?: {
      cardName: string;
      netAmount: number;
      debtor: { id: string } | null;
      creditor: { id: string } | null;
    }[];
  } | null
): SharedDebt | null {
  if (!settlement || settlement.balanced || !(settlement.netAmount >= 1)) return null;
  const { debtor, creditor } = settlement;
  if (!debtor || !creditor) return null;
  if (debtor.id !== meId && creditor.id !== meId) return null;
  const iOwe = debtor.id === meId;
  const byCard = (settlement.byCard ?? [])
    .filter((c) => c.netAmount >= 1 && c.debtor && c.creditor)
    .filter((c) => (iOwe ? c.debtor!.id === meId : c.creditor!.id === meId))
    .map((c) => ({ cardName: c.cardName, amount: round2(c.netAmount) }))
    .sort((a, b) => b.amount - a.amount);
  return {
    amount: round2(iOwe ? settlement.netAmount : -settlement.netAmount),
    otherName: iOwe ? creditor.name : debtor.name,
    byCard,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
