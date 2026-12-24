import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn com a escala Melza", () => {
  it("mantém tamanho e cor juntos", () => {
    expect(cn("text-footnote", "text-(--color-text-2)")).toBe("text-footnote text-(--color-text-2)");
    expect(cn("text-tiny font-semibold", "text-[var(--color-income)]")).toContain("text-tiny");
  });
  it("tamanho posterior substitui o anterior", () => {
    expect(cn("text-footnote", "text-callout")).toBe("text-callout");
    expect(cn("text-sm", "text-headline")).toBe("text-headline");
  });
  it("glass substitui o fundo anterior", () => {
    expect(cn("bg-background p-6", "glass")).toBe("p-6 glass");
  });
  it("conhece rounded-4xl", () => {
    expect(cn("rounded-xl", "rounded-4xl")).toBe("rounded-4xl");
  });
});
