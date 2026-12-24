import { describe, expect, it } from "vitest";
import {
  addMonthsISO,
  advanceRecurring,
  estimateFromHistory,
  monthlyEquivalent,
  occurrenceAmount,
  occurrencesBetween,
  recurringStatus,
  type RecurringLike,
} from "./recurring";
import { budgetStatus, projectMonth } from "./projection";

const base: RecurringLike = {
  id: "r1",
  name: "Energia",
  amount: 200,
  billing_cycle: "monthly",
  next_billing_date: "2026-01-31",
  due_day: 31,
};

describe("addMonthsISO", () => {
  it("dia 31 não desliza em fevereiro", () => {
    expect(addMonthsISO("2026-01-31", 1, 31)).toBe("2026-02-28");
    expect(addMonthsISO("2026-02-28", 1, 31)).toBe("2026-03-31");
  });
  it("vira o ano", () => {
    expect(addMonthsISO("2026-11-10", 3)).toBe("2027-02-10");
  });
});

describe("advanceRecurring", () => {
  it("mensal com due_day 31", () => {
    const a = advanceRecurring(base);
    expect(a.next_billing_date).toBe("2026-02-28");
    const b = advanceRecurring({ ...base, ...a });
    expect(b.next_billing_date).toBe("2026-03-31");
  });

  it("IPVA anual em 3x: jan, fev, mar → jan do ano seguinte", () => {
    let r: RecurringLike = {
      ...base,
      name: "IPVA",
      amount: 3000,
      billing_cycle: "yearly",
      next_billing_date: "2026-01-20",
      due_day: 20,
      installments_total: 3,
      installment_current: 1,
    };
    const dates: string[] = [];
    for (let i = 0; i < 4; i++) {
      const adv = advanceRecurring(r);
      r = { ...r, ...adv };
      dates.push(`${adv.next_billing_date}#${adv.installment_current}`);
    }
    expect(dates).toEqual([
      "2026-02-20#2",
      "2026-03-20#3",
      "2027-01-20#1",
      "2027-02-20#2",
    ]);
  });

  it("semanal soma 7 dias", () => {
    expect(
      advanceRecurring({ ...base, billing_cycle: "weekly", next_billing_date: "2026-12-29" })
        .next_billing_date
    ).toBe("2027-01-05");
  });

  it("bimestral", () => {
    expect(
      advanceRecurring({ ...base, billing_cycle: "bimonthly", next_billing_date: "2026-01-10", due_day: 10 })
        .next_billing_date
    ).toBe("2026-03-10");
  });
});

describe("occurrencesBetween", () => {
  it("lista parcelas do IPVA dentro do trimestre com valor dividido", () => {
    const occ = occurrencesBetween(
      {
        ...base,
        amount: 3000,
        billing_cycle: "yearly",
        next_billing_date: "2026-01-20",
        due_day: 20,
        installments_total: 3,
        installment_current: 1,
      },
      "2026-01-01",
      "2026-12-31"
    );
    expect(occ.map((o) => [o.date, o.amount, o.installment])).toEqual([
      ["2026-01-20", 1000, 1],
      ["2026-02-20", 1000, 2],
      ["2026-03-20", 1000, 3],
    ]);
  });

  it("ignora inativas", () => {
    expect(occurrencesBetween({ ...base, is_active: false }, "2026-01-01", "2026-12-31")).toEqual([]);
  });

  it("receita recorrente sai com flow income", () => {
    const [o] = occurrencesBetween(
      { ...base, name: "Salário", flow: "income", next_billing_date: "2026-01-05", due_day: 5 },
      "2026-01-01",
      "2026-01-31"
    );
    expect(o.flow).toBe("income");
  });
});

describe("valores", () => {
  it("equivalente mensal", () => {
    expect(monthlyEquivalent({ ...base, billing_cycle: "yearly", amount: 1200 })).toBe(100);
    expect(monthlyEquivalent({ ...base, billing_cycle: "quarterly", amount: 300 })).toBe(100);
  });

  it("estimativa = média dos últimos 3 só para contas estimadas", () => {
    expect(estimateFromHistory({ ...base, amount_type: "estimated" }, [180, 220, 200, 999])).toBe(200);
    expect(estimateFromHistory({ ...base, amount_type: "fixed" }, [180, 220])).toBe(200);
    expect(estimateFromHistory({ ...base, amount_type: "estimated" }, [])).toBe(200);
  });

  it("parcela arredonda em centavos", () => {
    expect(occurrenceAmount({ ...base, amount: 100, installments_total: 3 })).toBe(33.33);
  });
});

describe("recurringStatus", () => {
  it("atrasada, hoje, em breve, paga", () => {
    expect(recurringStatus({ ...base, next_billing_date: "2026-01-10" }, "2026-01-12")).toBe("overdue");
    expect(recurringStatus({ ...base, next_billing_date: "2026-01-12" }, "2026-01-12")).toBe("today");
    expect(recurringStatus({ ...base, next_billing_date: "2026-01-15" }, "2026-01-12")).toBe("soon");
    expect(
      recurringStatus({ ...base, next_billing_date: "2026-02-10" }, "2026-01-12", { paidThisMonth: true })
    ).toBe("paid");
  });
});

describe("projectMonth", () => {
  it("acompanha o menor saldo antes do salário", () => {
    const p = projectMonth({
      balance: 500,
      today: "2026-01-02",
      monthEnd: "2026-01-31",
      items: [
        { date: "2026-01-03", amount: 800, flow: "expense", label: "Aluguel", source: "recurring" },
        { date: "2026-01-05", amount: 3000, flow: "income", label: "Salário", source: "recurring" },
        { date: "2026-01-10", amount: 1200, flow: "expense", label: "Fatura", source: "card" },
        { date: "2025-12-30", amount: 999, flow: "expense", label: "passado", source: "card" },
      ],
    });
    expect(p.lowestBalance).toBe(-300);
    expect(p.lowestDate).toBe("2026-01-03");
    expect(p.projectedBalance).toBe(1500);
    expect(p.expectedOut).toBe(2000);
  });

  it("budgetStatus", () => {
    expect(budgetStatus(850, 1000)?.level).toBe("warn");
    expect(budgetStatus(1200, 1000)?.level).toBe("over");
    expect(budgetStatus(100, null)).toBeNull();
  });
});
