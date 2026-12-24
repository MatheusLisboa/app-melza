/**
 * Projeção do mês: "vou fechar no azul?"
 *
 * saldo hoje (contas) + receitas previstas − contas fixas previstas − faturas
 * de cartão que vencem até o fim do mês. Lógica pura; o hook monta as entradas.
 */

export interface ProjectionItem {
  date: string; // YYYY-MM-DD
  amount: number; // sempre positivo
  flow: "income" | "expense";
  label: string;
  source: "recurring" | "card" | "budget";
}

export interface MonthProjection {
  startBalance: number;
  expectedIn: number;
  expectedOut: number;
  projectedBalance: number;
  /** Menor saldo do mês (pode ficar negativo antes do salário cair) */
  lowestBalance: number;
  lowestDate: string | null;
  items: ProjectionItem[];
}

export function projectMonth(input: {
  balance: number;
  today: string;
  monthEnd: string;
  items: ProjectionItem[];
}): MonthProjection {
  const items = input.items
    .filter((i) => i.date >= input.today && i.date <= input.monthEnd && i.amount > 0)
    .sort((a, b) =>
      a.date === b.date
        ? // no mesmo dia, entra dinheiro antes de sair (visão otimista do dia)
          (a.flow === "income" ? -1 : 1) - (b.flow === "income" ? -1 : 1)
        : a.date < b.date
          ? -1
          : 1
    );

  let running = input.balance;
  let lowest = input.balance;
  let lowestDate: string | null = null;
  let expectedIn = 0;
  let expectedOut = 0;

  for (const item of items) {
    if (item.flow === "income") {
      running += item.amount;
      expectedIn += item.amount;
    } else {
      running -= item.amount;
      expectedOut += item.amount;
    }
    if (running < lowest) {
      lowest = running;
      lowestDate = item.date;
    }
  }

  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    startBalance: round(input.balance),
    expectedIn: round(expectedIn),
    expectedOut: round(expectedOut),
    projectedBalance: round(running),
    lowestBalance: round(lowest),
    lowestDate,
    items,
  };
}

/** Status do orçamento de uma categoria no mês. */
export function budgetStatus(spent: number, budget: number | null | undefined) {
  if (!budget || budget <= 0) return null;
  const pct = Math.round((spent / budget) * 100);
  return {
    pct,
    remaining: Math.round((budget - spent) * 100) / 100,
    level: pct >= 100 ? ("over" as const) : pct >= 80 ? ("warn" as const) : ("ok" as const),
  };
}

/** Gasto por categoria no período (ignora pagamento de fatura, que não é consumo). */
export function spentByCategory(
  txs: {
    amount: number | string;
    transaction_type: string;
    category_id: string | null;
    status?: string | null;
    tags?: string[] | null;
  }[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of txs) {
    if (t.transaction_type !== "expense" && t.transaction_type !== "loan_given") continue;
    if (t.status === "cancelled" || t.status === "scheduled") continue;
    if (t.tags?.includes("invoice_payment")) continue;
    if (!t.category_id) continue;
    map.set(t.category_id, (map.get(t.category_id) ?? 0) + Number(t.amount));
  }
  return map;
}
