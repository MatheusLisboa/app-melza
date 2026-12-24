import { describe, expect, it } from "vitest";
import { fetchAllRows } from "./fetch-all";

function fakeTable(total: number, serverMaxRows = 1000) {
  const rows = Array.from({ length: total }, (_, i) => ({ id: i }));
  const calls: [number, number][] = [];
  const makeQuery = () => ({
    range(from: number, to: number) {
      calls.push([from, to]);
      const end = Math.min(to + 1, from + serverMaxRows);
      return Promise.resolve({ data: rows.slice(from, end), error: null });
    },
  });
  return { makeQuery, calls };
}

describe("fetchAllRows", () => {
  it("traz tudo acima de 1000 linhas", async () => {
    const { makeQuery } = fakeTable(2345);
    const out = await fetchAllRows<{ id: number }>(makeQuery);
    expect(out).toHaveLength(2345);
    expect(out[2344].id).toBe(2344);
  });

  it("funciona quando o servidor limita abaixo do pageSize", async () => {
    const { makeQuery } = fakeTable(1200, 500);
    const out = await fetchAllRows(makeQuery);
    expect(out).toHaveLength(1200);
  });

  it("respeita o teto maxRows", async () => {
    const { makeQuery } = fakeTable(5000);
    const out = await fetchAllRows(makeQuery, { maxRows: 1500 });
    expect(out).toHaveLength(1500);
  });

  it("propaga erro", async () => {
    await expect(
      fetchAllRows(() => ({
        range: () => Promise.resolve({ data: null, error: { message: "boom" } }),
      }))
    ).rejects.toThrow("boom");
  });
});
