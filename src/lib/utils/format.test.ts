import { describe, expect, it } from "vitest";
import {
  centsDigitsToNumber,
  formatCents,
  parseBRL,
  parseDayOfMonth,
} from "@/lib/utils/format";

describe("money mask helpers", () => {
  it("formata centavos em pt-BR", () => {
    expect(formatCents(1)).toBe("0,01");
    expect(formatCents(150)).toBe("1,50");
    expect(formatCents(123456)).toBe("1.234,56");
  });

  it("converte dígitos digitados em reais", () => {
    expect(centsDigitsToNumber("1")).toBe(0.01);
    expect(centsDigitsToNumber("150")).toBe(1.5);
    expect(centsDigitsToNumber("123456")).toBe(1234.56);
    expect(centsDigitsToNumber("")).toBe(0);
  });

  it("parseBRL aceita formatado e dígitos", () => {
    expect(parseBRL("1.234,56")).toBe(1234.56);
    expect(parseBRL("123456")).toBe(1234.56);
  });

  it("parseDayOfMonth limita 1–31", () => {
    expect(parseDayOfMonth("")).toBeNull();
    expect(parseDayOfMonth("0")).toBeNull();
    expect(parseDayOfMonth("15")).toBe(15);
    expect(parseDayOfMonth("99")).toBe(31);
  });
});

describe("todayISO (fuso America/Sao_Paulo)", () => {
  it("às 22h BRT (01h UTC do dia seguinte) ainda é o mesmo dia", async () => {
    const { todayISO } = await import("./format");
    // 2026-03-10 22:30 BRT = 2026-03-11 01:30 UTC
    expect(todayISO(new Date("2026-03-11T01:30:00Z"))).toBe("2026-03-10");
  });

  it("vira o dia à meia-noite BRT", async () => {
    const { todayISO } = await import("./format");
    expect(todayISO(new Date("2026-03-11T03:00:00Z"))).toBe("2026-03-11");
  });

  it("appToday devolve meio-dia local do dia BRT", async () => {
    const { appToday } = await import("./format");
    const d = appToday(new Date("2026-01-01T02:00:00Z"));
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2025, 11, 31]);
  });
});
