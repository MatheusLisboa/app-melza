"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ResponsiveSheet } from "@/components/design-system/responsive-sheet";
import { Btn } from "@/components/design-system";
import { MoneyInput } from "@/components/transactions/money-input";
import { CardSelector } from "@/components/transactions/card-selector";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { payRecurringAction, skipRecurringAction } from "@/lib/actions/recurring";
import { encodePaymentMethod } from "@/lib/utils/payment-method";
import { formatCurrency, formatDate, toISODate } from "@/lib/utils/format";
import { haptic } from "@/lib/utils/haptics";
import type { Account, Card, Subscription } from "@/types";

/**
 * "Paguei" / "Recebi": confirma o valor REAL (contas variáveis), a data e a
 * forma de pagamento. Cria o lançamento e avança o vencimento.
 */
export function PayRecurringSheet({
  recurring,
  expectedAmount,
  open,
  onOpenChange,
  cards,
  accounts,
  onDone,
}: {
  recurring: Subscription | null;
  expectedAmount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: Card[];
  accounts: Account[];
  onDone: () => void | Promise<void>;
}) {
  const [amount, setAmount] = useState(expectedAmount);
  const [date, setDate] = useState(toISODate(new Date()));
  const [method, setMethod] = useState<string | undefined>();
  const [busy, setBusy] = useState<"pay" | "skip" | null>(null);

  useEffect(() => {
    if (!open || !recurring) return;
    setAmount(expectedAmount);
    setDate(toISODate(new Date()));
    setMethod(
      recurring.card_id
        ? encodePaymentMethod("card", recurring.card_id)
        : recurring.account_id
          ? encodePaymentMethod("account", recurring.account_id)
          : undefined
    );
  }, [open, recurring, expectedAmount]);

  if (!recurring) return null;
  const isIncome = recurring.flow === "income";
  const total = recurring.installments_total ?? 1;
  const current = recurring.installment_current ?? 1;

  async function pay() {
    if (!recurring) return;
    if (!method) {
      toast.error(isIncome ? "Escolha a conta que recebeu" : "Escolha como pagou");
      return;
    }
    setBusy("pay");
    const res = await payRecurringAction({ id: recurring.id, amount, date, payment_method: method });
    setBusy(null);
    if ("error" in res) {
      toast.error(res.error);
      return;
    }
    haptic("success");
    toast.success(`${recurring.name} ${isIncome ? "recebido" : "pago"}`, {
      description: `Próximo: ${formatDate(res.next_billing_date)}`,
    });
    await onDone();
    onOpenChange(false);
  }

  async function skip() {
    if (!recurring) return;
    setBusy("skip");
    const res = await skipRecurringAction(recurring.id);
    setBusy(null);
    if ("error" in res) {
      toast.error(res.error);
      return;
    }
    toast.success("Vencimento pulado");
    await onDone();
    onOpenChange(false);
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        <span className="flex items-center gap-2">
          <span className="text-xl">{recurring.icon ?? "🧾"}</span>
          {isIncome ? `Recebi ${recurring.name}` : `Paguei ${recurring.name}`}
        </span>
      }
      description={
        [
          total > 1 ? `Parcela ${current}/${total}` : null,
          recurring.next_billing_date ? `Vence ${formatDate(recurring.next_billing_date)}` : null,
          recurring.amount_type === "estimated" ? `Previsto ${formatCurrency(expectedAmount)}` : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined
      }
      footer={
        <>
          <Btn fullWidth size="lg" onClick={pay} disabled={busy !== null || amount <= 0}>
            {busy === "pay" ? "Salvando…" : isIncome ? "Confirmar recebimento" : "Confirmar pagamento"}
          </Btn>
          <Btn variant="ghost" fullWidth onClick={skip} disabled={busy !== null}>
            {busy === "skip" ? "Pulando…" : "Pular este vencimento"}
          </Btn>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <Label className="mb-1.5 block">
            {recurring.amount_type === "estimated" ? "Valor que veio" : "Valor"}
          </Label>
          <MoneyInput hero autoFocus value={amount} onValueChange={setAmount} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="mb-1.5 block">Data</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">{isIncome ? "Conta" : "Pagou com"}</Label>
            <CardSelector
              cards={cards}
              accounts={accounts}
              accountsOnly={isIncome}
              value={method}
              onChange={setMethod}
              placeholder="Escolher"
            />
          </div>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
