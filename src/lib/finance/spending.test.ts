import { describe, expect, it } from "vitest";
import {
  categoryBreakdown,
  debtSummary,
  deltaPercent,
  groupByDay,
  previousPeriodRange,
  sharedDebtFor,
  totalSpend,
} from "./spending";

const lanche = { name: "Lanches", icon: "🍔", color: "#f59e0b" };
const lazer = { name: "Lazer", icon: "🎉", color: "#10b981" };

describe("categoryBreakdown", () => {
  const cur = [
    { amount: 50, transaction_type: "expense", category_id: "l", category: lanche },
    { amount: "30.5", transaction_type: "expense", category_id: "l", category: lanche },
    { amount: 100, transaction_type: "expense", category_id: "z", category: lazer },
    { amount: 999, transaction_type: "income", category_id: "r", category: null },
    { amount: 70, transaction_type: "expense", status: "scheduled", category_id: "z", category: lazer },
  ];
  const prev = [{ amount: 40, transaction_type: "expense", category_id: "l", category: lanche }];

  it("soma por categoria, ignora receita e agendado, ordena do maior", () => {
    const rows = categoryBreakdown(cur, prev);
    expect(rows.map((r) => [r.name, r.total, r.count])).toEqual([
      ["Lazer", 100, 1],
      ["Lanches", 80.5, 2],
    ]);
    expect(rows[0].share).toBeCloseTo(100 / 180.5);
  });

  it("compara com o mês anterior", () => {
    const rows = categoryBreakdown(cur, prev);
    expect(rows.find((r) => r.name === "Lanches")!.deltaPct).toBe(101);
    expect(rows.find((r) => r.name === "Lazer")!.deltaPct).toBeNull();
  });

  it("totalSpend e deltaPercent", () => {
    expect(totalSpend(cur)).toBe(180.5);
    expect(deltaPercent(110, 100)).toBe(10);
    expect(deltaPercent(5, 0)).toBeNull();
  });
});

describe("previousPeriodRange", () => {
  it("mesmo dia do mês anterior", () => {
    expect(previousPeriodRange(new Date(2026, 11, 24))).toEqual({ from: "2026-11-01", to: "2026-11-24" });
  });
  it("limita ao fim do mês anterior", () => {
    expect(previousPeriodRange(new Date(2026, 2, 31))).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(previousPeriodRange(new Date(2026, 0, 15))).toEqual({ from: "2025-12-01", to: "2025-12-15" });
  });
});

describe("groupByDay", () => {
  it("rotula Hoje/Ontem/data e soma só gastos", () => {
    const today = new Date(2026, 11, 24);
    const g = groupByDay(
      [
        { transaction_date: "2026-12-24", amount: 10, transaction_type: "expense" },
        { transaction_date: "2026-12-24", amount: 500, transaction_type: "income" },
        { transaction_date: "2026-12-23", displayAmount: 20, amount: 200, transaction_type: "expense" },
        { transaction_date: "2026-12-02", amount: 5, transaction_type: "expense" },
        { transaction_date: "2025-12-30", amount: 1, transaction_type: "expense" },
      ],
      today
    );
    expect(g.map((x) => [x.label, x.total, x.items.length])).toEqual([
      ["Hoje", 10, 2],
      ["Ontem", 20, 1],
      ["2 dez", 5, 1],
      ["30 dez 2025", 1, 1],
    ]);
  });
});

describe("dívidas", () => {
  const settlement = {
    balanced: false,
    netAmount: 312.4,
    debtor: { id: "me", name: "Matheus" },
    creditor: { id: "wife", name: "Ana" },
    byCard: [
      { cardName: "Nubank Ana", netAmount: 280, debtor: { id: "me" }, creditor: { id: "wife" } },
      { cardName: "Inter", netAmount: 32.4, debtor: { id: "me" }, creditor: { id: "wife" } },
      { cardName: "Outro", netAmount: 50, debtor: { id: "wife" }, creditor: { id: "me" } },
    ],
  };

  it("eu devo à outra pessoa", () => {
    const s = sharedDebtFor("me", settlement)!;
    expect(s.amount).toBe(312.4);
    expect(s.otherName).toBe("Ana");
    expect(s.byCard.map((c) => c.cardName)).toEqual(["Nubank Ana", "Inter"]);
  });

  it("a outra pessoa me deve: valor negativo", () => {
    const s = sharedDebtFor("wife", settlement)!;
    expect(s.amount).toBe(-312.4);
    expect(s.otherName).toBe("Matheus");
  });

  it("nada quando equilibrado ou sem participação", () => {
    expect(sharedDebtFor("me", { ...settlement, balanced: true })).toBeNull();
    expect(sharedDebtFor("x", settlement)).toBeNull();
    expect(sharedDebtFor("me", null)).toBeNull();
  });

  it("total = minhas faturas + o que devo no compartilhado", () => {
    const sum = debtSummary(
      [
        { cardId: "1", name: "Meu", amount: 1200.5, dueDate: null, mine: true },
        { cardId: "2", name: "Dela", amount: 900, dueDate: null, mine: false },
      ],
      { amount: 312.4, otherName: "Ana", byCard: [] }
    );
    expect(sum).toEqual({ total: 1512.9, cardsTotal: 1200.5, sharedOwed: 312.4 });
    expect(debtSummary([], { amount: -50, otherName: "Ana", byCard: [] }).sharedOwed).toBe(0);
  });
});
