import { describe, expect, it } from "vitest";
import { pickChatTools, type ChatTools } from "./chat-tools";

const ALL = Object.fromEntries(
  [
    "queryExpenses", "listCards", "listSubscriptions", "getAccountBalances", "getCardLimits", "getInvoiceCycles",
    "getEntreNos", "getMonthlyReport", "topCards", "openLoans", "getUpcomingBills", "getMonthOutlook", "getBudgets",
    "getGoals", "createTransaction", "payInvoice", "payBill", "contributeGoal", "createSubscription", "batchCategorize",
    "suggestCategory",
  ].map((k) => [k, {}])
) as unknown as ChatTools;

const keys = (text: string) => Object.keys(pickChatTools(ALL, text));

describe("pickChatTools", () => {
  it("contas fixas e previsão por palavra-chave", () => {
    expect(keys("o que vence essa semana?")).toContain("getUpcomingBills");
    expect(keys("vai sobrar dinheiro até o fim do mês?")).toContain("getMonthOutlook");
    expect(keys("algum orçamento estourando?")).toContain("getBudgets");
    expect(keys("como estão minhas metas")).toContain("getGoals");
  });
  it("ações de escrita só quando pedidas", () => {
    expect(keys("paguei a conta de luz")).toEqual(expect.arrayContaining(["payBill", "getUpcomingBills"]));
    expect(keys("quanto gastei com mercado?")).not.toContain("payBill");
    expect(keys("quanto gastei com mercado?")).not.toContain("createTransaction");
  });
  it("pergunta aberta inclui visão do mês", () => {
    expect(keys("como estou este mês?")).toEqual(expect.arrayContaining(["getMonthOutlook", "getUpcomingBills"]));
  });
});
