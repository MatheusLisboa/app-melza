"use client";

import { Check, Loader2, X } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

export type ConfirmState = "pending" | "loading" | "done" | "cancelled" | "error";

export interface ChatConfirm {
  tool: string;
  input: unknown;
  previewId: string;
  preview: unknown;
  state: ConfirmState;
  error?: string;
}

type Row = [label: string, value: string];
type P = Record<string, unknown>;

const money = (v: unknown) => (typeof v === "number" ? formatCurrency(v) : "—");
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? formatDate(v) : "—");
const str = (v: unknown) => (v == null || v === "" ? "—" : String(v));

const CHANNEL: Record<string, string> = { card: "Cartão", pix: "PIX", cash: "Dinheiro", account: "Conta" };

function describe(tool: string, preview: unknown): { title: string; icon: string; rows: Row[]; list?: string[] } {
  const p = (preview ?? {}) as P;
  switch (tool) {
    case "createTransaction":
      return {
        title: p.type === "income" ? "Nova receita" : "Nova despesa",
        icon: p.type === "income" ? "💰" : "🧾",
        rows: [
          ["Descrição", str(p.description)],
          ["Valor", money(p.amount)],
          ["Data", date(p.date)],
          ["Pagamento", `${CHANNEL[str(p.channel)] ?? str(p.channel)} · ${str(p.payment)}`],
          ...(p.categoryName ? ([["Categoria", str(p.categoryName)]] as Row[]) : []),
        ],
      };
    case "payInvoice":
      return {
        title: `Pagar fatura ${str(p.card)}`,
        icon: "💳",
        rows: [
          ["Valor", money(p.payAmount)],
          ["Restante da fatura", money(p.remaining)],
          ["Pagar com", str(p.account)],
          ["Ciclo", str(p.cycleKey)],
        ],
      };
    case "payBill":
      return {
        title: `Pagar ${str(p.name)}`,
        icon: "✅",
        rows: [
          ["Valor", money(p.amount)],
          ["Data", date(p.date)],
          ["Pago com", str(p.paidWith)],
          ["Vencimento", date(p.dueDate)],
        ],
      };
    case "contributeGoal": {
      const amount = typeof p.amount === "number" ? p.amount : 0;
      return {
        title: `${amount >= 0 ? "Guardar em" : "Retirar de"} ${str(p.goal)}`,
        icon: "🐷",
        rows: [
          ["Valor", money(Math.abs(amount))],
          ["Fica guardado", money(p.savedAfter)],
          ["Meta", money(p.target)],
        ],
      };
    }
    case "createSubscription":
      return {
        title: `Cadastrar ${str(p.name)}`,
        icon: "🔁",
        rows: [
          ["Valor", money(p.amount)],
          ["Frequência", str(p.billingCycle)],
          ["Pago com", str(p.paidWith)],
          ["Próximo vencimento", date(p.nextBillingDate)],
        ],
      };
    case "batchCategorize": {
      const items = Array.isArray(preview) ? (preview as P[]) : [];
      return {
        title: `Categorizar ${items.length} lançamento(s) com IA`,
        icon: "🏷️",
        rows: [],
        list: items.slice(0, 6).map((i) => `${str(i.description)} · ${money(i.amount)}`),
      };
    }
    default:
      return { title: "Confirmar ação", icon: "⚙️", rows: [] };
  }
}

export function ConfirmCard({
  confirm,
  onConfirm,
  onCancel,
}: {
  confirm: ChatConfirm;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const d = describe(confirm.tool, confirm.preview);
  const busy = confirm.state === "loading";
  const closed = confirm.state === "done" || confirm.state === "cancelled";

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border bg-[var(--color-card)] transition-opacity",
        confirm.state === "done" ? "border-[var(--color-income)]/50" : "border-[var(--color-line)]",
        confirm.state === "cancelled" && "opacity-60"
      )}
    >
      <div className="flex items-center gap-2.5 px-4 pt-3">
        <span className="text-lg">{d.icon}</span>
        <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[var(--color-text)]">{d.title}</p>
        {confirm.state === "done" ? (
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--color-income)]">
            <Check className="h-3.5 w-3.5" /> Feito
          </span>
        ) : confirm.state === "cancelled" ? (
          <span className="text-[12px] text-[var(--color-text-2)]">Cancelado</span>
        ) : null}
      </div>

      {d.rows.length ? (
        <dl className="mt-2 space-y-1 px-4 text-[13px]">
          {d.rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-[var(--color-text-2)]">{k}</dt>
              <dd className="truncate text-right font-medium text-[var(--color-text)]">{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {d.list?.length ? (
        <ul className="mt-2 space-y-0.5 px-4 text-[13px] text-[var(--color-text-2)]">
          {d.list.map((l, i) => (
            <li key={i} className="truncate">
              {l}
            </li>
          ))}
        </ul>
      ) : null}

      {confirm.error ? <p className="mt-2 px-4 text-[12px] text-[var(--color-expense)]">{confirm.error}</p> : null}

      {!closed ? (
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--color-line)] p-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="pressable inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-[14px] font-medium text-[var(--color-text-2)] hover:bg-[var(--color-chip)] disabled:opacity-50"
          >
            <X className="h-4 w-4" /> Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="pressable inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--color-ink)] text-[14px] font-semibold text-white disabled:opacity-60 dark:bg-[var(--color-pearl)] dark:text-[var(--color-ink)]"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {confirm.state === "error" ? "Tentar de novo" : "Confirmar"}
          </button>
        </div>
      ) : (
        <div className="h-3" />
      )}
    </div>
  );
}
