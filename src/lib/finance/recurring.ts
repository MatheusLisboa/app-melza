/**
 * Contas fixas / recorrências — lógica pura (sem I/O), testada em recurring.test.ts.
 *
 * Modelo: cada recorrência tem `next_billing_date` (próximo vencimento em
 * aberto), `billing_cycle`, `due_day` (dia desejado — 31 vira último dia do
 * mês sem "deslizar") e, para anuais parceladas (IPVA 3x), `installments_total`
 * + `installment_current` (qual parcela vence em next_billing_date).
 * Parcelas de um ciclo vencem mês a mês.
 */

export type BillingCycle =
  | "weekly"
  | "monthly"
  | "bimonthly"
  | "quarterly"
  | "semiannual"
  | "yearly";

export type RecurringKind = "subscription" | "bill" | "income";
export type RecurringFlow = "expense" | "income";
export type AmountType = "fixed" | "estimated";

export interface RecurringLike {
  id: string;
  name: string;
  amount: number;
  billing_cycle: BillingCycle;
  next_billing_date: string | null;
  due_day?: number | null;
  installments_total?: number | null;
  installment_current?: number | null;
  is_active?: boolean;
  flow?: RecurringFlow | null;
  kind?: RecurringKind | null;
  amount_type?: AmountType | null;
}

export const CYCLE_MONTHS: Record<Exclude<BillingCycle, "weekly">, number> = {
  monthly: 1,
  bimonthly: 2,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
};

export const CYCLE_LABEL: Record<BillingCycle, string> = {
  weekly: "Semanal",
  monthly: "Mensal",
  bimonthly: "Bimestral",
  quarterly: "Trimestral",
  semiannual: "Semestral",
  yearly: "Anual",
};

// ── datas ISO (YYYY-MM-DD) sem fuso ─────────────────────────────────────────

function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return [y, m, d];
}

function iso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}

/** Soma meses mantendo o dia desejado (clamp no fim do mês, sem deslizar). */
export function addMonthsISO(date: string, months: number, dueDay?: number | null): string {
  const [y, m, d] = parts(date);
  const idx = y * 12 + (m - 1) + months;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  const want = dueDay ?? d;
  return iso(ny, nm, Math.min(want, daysInMonth(ny, nm)));
}

export function addDaysISO(date: string, days: number): string {
  const [y, m, d] = parts(date);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDaysISO(a: string, b: string): number {
  const [ay, am, ad] = parts(a);
  const [by, bm, bd] = parts(b);
  return Math.round(
    (Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86_400_000
  );
}

// ── regras ─────────────────────────────────────────────────────────────────

function installments(r: RecurringLike) {
  const total = Math.max(1, Math.min(12, r.installments_total ?? 1));
  const current = Math.max(1, Math.min(total, r.installment_current ?? 1));
  return { total, current };
}

/**
 * Próximo vencimento depois de pagar/pular o atual.
 * Retorna também qual parcela fica em aberto.
 */
export function advanceRecurring(r: RecurringLike): {
  next_billing_date: string;
  installment_current: number;
} {
  const base = r.next_billing_date;
  if (!base) throw new Error("Recorrência sem próximo vencimento");

  if (r.billing_cycle === "weekly") {
    return { next_billing_date: addDaysISO(base, 7), installment_current: 1 };
  }

  const cycle = CYCLE_MONTHS[r.billing_cycle];
  const { total, current } = installments(r);
  const dueDay = r.due_day ?? null;

  if (total > 1 && current < total) {
    return {
      next_billing_date: addMonthsISO(base, 1, dueDay),
      installment_current: current + 1,
    };
  }
  // Volta para a 1ª parcela do próximo ciclo
  return {
    next_billing_date: addMonthsISO(base, cycle - (total - 1), dueDay),
    installment_current: 1,
  };
}

/** Valor de UMA ocorrência (parcela, se parcelado). */
export function occurrenceAmount(r: RecurringLike, estimate?: number | null): number {
  const base = estimate ?? Number(r.amount) ?? 0;
  const { total } = installments(r);
  return Math.round((base / total) * 100) / 100;
}

export interface Occurrence {
  recurringId: string;
  name: string;
  date: string;
  amount: number;
  flow: RecurringFlow;
  installment: number;
  installmentsTotal: number;
}

/**
 * Vencimentos em [from, to] (inclusive), a partir do próximo em aberto.
 * `amountFor` permite usar a estimativa (média) em contas variáveis.
 */
export function occurrencesBetween(
  r: RecurringLike,
  from: string,
  to: string,
  amountFor?: (r: RecurringLike) => number,
  maxItems = 60
): Occurrence[] {
  if (!r.next_billing_date || r.is_active === false) return [];
  const out: Occurrence[] = [];
  const flow: RecurringFlow = r.flow === "income" ? "income" : "expense";
  const amount = amountFor ? amountFor(r) : occurrenceAmount(r);

  let cursor: RecurringLike = { ...r };
  for (let i = 0; i < maxItems; i++) {
    const date = cursor.next_billing_date!;
    if (date > to) break;
    if (date >= from) {
      const { total, current } = installments(cursor);
      out.push({
        recurringId: r.id,
        name: r.name,
        date,
        amount,
        flow,
        installment: current,
        installmentsTotal: total,
      });
    }
    const adv = advanceRecurring(cursor);
    cursor = { ...cursor, ...adv };
  }
  return out;
}

/** Custo mensal equivalente (para "total mensal"). */
export function monthlyEquivalent(r: RecurringLike, estimate?: number | null): number {
  const amount = estimate ?? Number(r.amount) ?? 0;
  if (r.billing_cycle === "weekly") return (amount * 52) / 12;
  return amount / CYCLE_MONTHS[r.billing_cycle];
}

/** Estimativa para contas variáveis: média dos últimos 3 pagamentos. */
export function estimateFromHistory(
  r: RecurringLike,
  paidAmounts: number[]
): number {
  if (r.amount_type !== "estimated") return Number(r.amount);
  const recent = paidAmounts.filter((n) => n > 0).slice(0, 3);
  if (!recent.length) return Number(r.amount);
  const avg = recent.reduce((s, n) => s + n, 0) / recent.length;
  return Math.round(avg * 100) / 100;
}

export type RecurringStatus = "overdue" | "today" | "soon" | "upcoming" | "paid" | "inactive";

/**
 * Status para a lista do mês.
 * `paidThisMonth`: houve lançamento vinculado no mês corrente e o próximo
 * vencimento já foi empurrado para frente.
 */
export function recurringStatus(
  r: RecurringLike,
  today: string,
  opts: { paidThisMonth?: boolean; soonDays?: number } = {}
): RecurringStatus {
  if (r.is_active === false) return "inactive";
  if (!r.next_billing_date) return "upcoming";
  const days = diffDaysISO(r.next_billing_date, today);
  if (days < 0) return "overdue";
  if (opts.paidThisMonth && r.next_billing_date.slice(0, 7) !== today.slice(0, 7)) {
    return "paid";
  }
  if (days === 0) return "today";
  if (days <= (opts.soonDays ?? 7)) return "soon";
  return "upcoming";
}
