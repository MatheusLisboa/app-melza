/**
 * Busca todas as linhas de uma query PostgREST, paginando com `.range()`.
 *
 * Por quê: totais (dashboard, relatórios, faturas, Entre Nós) eram somados no
 * client a partir de queries com `.limit(N)` — e o Supabase ainda corta em
 * 1000 linhas por request (max-rows). Acima disso o total ficava menor que o
 * real, sem aviso.
 *
 * `makeQuery` deve devolver uma query NOVA a cada chamada, com ordenação
 * determinística (inclua `.order("id")` como desempate) para não pular nem
 * repetir linhas entre páginas.
 */
type PageResult = {
  data: unknown[] | null;
  error: { message: string } | null;
};

type RangeableQuery = {
  range(from: number, to: number): PromiseLike<PageResult>;
};

export const FETCH_ALL_PAGE_SIZE = 1000;
/** Teto de segurança: evita baixar o banco inteiro por engano. */
export const FETCH_ALL_MAX_ROWS = 20_000;

export async function fetchAllRows<T>(
  makeQuery: () => RangeableQuery,
  opts: { pageSize?: number; maxRows?: number } = {}
): Promise<T[]> {
  const pageSize = opts.pageSize ?? FETCH_ALL_PAGE_SIZE;
  const maxRows = opts.maxRows ?? FETCH_ALL_MAX_ROWS;
  const rows: T[] = [];

  let from = 0;
  while (from < maxRows) {
    const to = Math.min(from + pageSize, maxRows) - 1;
    const { data, error } = await makeQuery().range(from, to);
    if (error) throw new Error(error.message);
    const page = (data ?? []) as T[];
    if (page.length === 0) break;
    rows.push(...page);
    // Avança pelo que veio (o servidor pode limitar abaixo de pageSize)
    from += page.length;
  }

  return rows;
}

/** Igual a fetchAllRows, mas no formato `{ data, error }` do supabase-js. */
export async function fetchAllRowsResult<T = unknown>(
  makeQuery: () => RangeableQuery,
  opts?: { pageSize?: number; maxRows?: number }
): Promise<{ data: T[] | null; error: { message: string } | null }> {
  try {
    return { data: await fetchAllRows<T>(makeQuery, opts), error: null };
  } catch (err) {
    return { data: null, error: { message: (err as Error).message } };
  }
}
