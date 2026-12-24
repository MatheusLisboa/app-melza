"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft } from "lucide-react";
import { ResponsiveSheet } from "@/components/design-system/responsive-sheet";
import { Btn } from "@/components/design-system";
import { MoneyInput } from "@/components/transactions/money-input";
import { CardSelector } from "@/components/transactions/card-selector";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createRecurringAction, updateRecurringAction } from "@/lib/actions/recurring";
import { recurringSchema, type RecurringInput } from "@/lib/validations/recurring";
import { CYCLE_LABEL } from "@/lib/finance/recurring";
import { encodePaymentMethod } from "@/lib/utils/payment-method";
import { toISODate } from "@/lib/utils/format";
import { haptic } from "@/lib/utils/haptics";
import { cn } from "@/lib/utils";
import type { Account, BillingCycle, Card, Category, RecurringKind, Subscription, WorkspaceMember } from "@/types";
import { RECURRING_TEMPLATES, defaultIcon, type RecurringTemplate } from "./templates";

const CYCLES: BillingCycle[] = ["monthly", "bimonthly", "quarterly", "semiannual", "yearly", "weekly"];

function emptyForm(kind: RecurringKind = "bill"): RecurringInput {
  return {
    name: "",
    icon: defaultIcon(kind),
    kind,
    amount: 0,
    amount_type: kind === "subscription" ? "fixed" : "estimated",
    billing_cycle: "monthly",
    next_billing_date: toISODate(new Date()),
    installments_total: 1,
    payment_method: null,
    category_id: null,
    paid_by_member_id: null,
    consumer_share_percent: 100,
    notes: "",
  };
}

function fromRecurring(r: Subscription): RecurringInput {
  return {
    name: r.name,
    icon: r.icon ?? defaultIcon(r.kind ?? "subscription"),
    kind: r.kind ?? "subscription",
    amount: Number(r.amount),
    amount_type: r.amount_type ?? "fixed",
    billing_cycle: r.billing_cycle,
    next_billing_date: r.next_billing_date ?? toISODate(new Date()),
    installments_total: r.installments_total ?? 1,
    payment_method: r.card_id
      ? encodePaymentMethod("card", r.card_id)
      : r.account_id
        ? encodePaymentMethod("account", r.account_id)
        : null,
    category_id: r.category_id,
    paid_by_member_id: r.paid_by_member_id ?? null,
    consumer_share_percent: r.consumer_share_percent ?? 100,
    notes: r.notes ?? "",
  };
}

export function RecurringFormSheet({
  open,
  onOpenChange,
  editing,
  cards,
  accounts,
  categories,
  members,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing?: Subscription | null;
  cards: Card[];
  accounts: Account[];
  categories: Category[];
  members: WorkspaceMember[];
  onSaved: () => void | Promise<void>;
}) {
  const [step, setStep] = useState<"template" | "form">(editing ? "form" : "template");
  const [form, setForm] = useState<RecurringInput>(() => (editing ? fromRecurring(editing) : emptyForm()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setForm(fromRecurring(editing));
      setStep("form");
    } else {
      setForm(emptyForm());
      setStep("template");
    }
  }, [open, editing]);

  const set = <K extends keyof RecurringInput>(k: K, v: RecurringInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const isIncome = form.kind === "income";
  const catType = isIncome ? "income" : "expense";
  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === catType),
    [categories, catType]
  );

  function applyTemplate(t: RecurringTemplate) {
    haptic();
    const cat = categories.find(
      (c) => c.name.toLowerCase() === t.category?.toLowerCase() && c.type === (t.kind === "income" ? "income" : "expense")
    );
    setForm({
      ...emptyForm(t.kind),
      name: t.name,
      icon: t.icon,
      billing_cycle: t.billing_cycle,
      amount_type: t.amount_type,
      installments_total: t.installments_total ?? 1,
      category_id: cat?.id ?? null,
    });
    setStep("form");
  }

  async function submit() {
    setError(null);
    const parsed = recurringSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }
    setSaving(true);
    const res = editing
      ? await updateRecurringAction(editing.id, parsed.data)
      : await createRecurringAction(parsed.data);
    setSaving(false);
    if ("error" in res) {
      setError(res.error);
      toast.error(res.error);
      return;
    }
    haptic("success");
    toast.success(editing ? "Conta atualizada" : `${form.name} cadastrada`);
    await onSaved();
    onOpenChange(false);
  }

  const installmentHint =
    form.installments_total > 1 && form.amount > 0
      ? `${form.installments_total}x de ${(form.amount / form.installments_total).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`
      : null;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        step === "template" ? (
          "Nova conta fixa"
        ) : (
          <span className="flex items-center gap-1">
            {!editing ? (
              <button
                type="button"
                onClick={() => setStep("template")}
                aria-label="Voltar aos modelos"
                className="-ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--color-chip)]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            ) : null}
            {editing ? `Editar ${editing.name}` : form.name || "Conta personalizada"}
          </span>
        )
      }
      description={step === "template" ? "Escolha um modelo ou crie do zero." : undefined}
      footer={
        step === "form" ? (
          <>
            {error ? <p className="text-sm text-[var(--color-expense)]">{error}</p> : null}
            <Btn fullWidth size="lg" onClick={submit} disabled={saving}>
              {saving ? "Salvando…" : editing ? "Salvar alterações" : "Cadastrar"}
            </Btn>
          </>
        ) : undefined
      }
    >
      {step === "template" ? (
        <div className="space-y-5">
          {RECURRING_TEMPLATES.map((g) => (
            <div key={g.group}>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
                {g.group}
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {g.items.map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => applyTemplate(t)}
                    className="pressable flex flex-col items-center gap-1.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-card)] px-2 py-3 text-center hover:bg-[var(--color-chip)]"
                  >
                    <span className="text-xl leading-none">{t.icon}</span>
                    <span className="line-clamp-2 text-[12px] font-medium leading-tight text-[var(--color-text)]">
                      {t.name}
                    </span>
                    {t.installments_total ? (
                      <span className="text-[10px] text-[var(--color-text-2)]">até {t.installments_total}x</span>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <Btn variant="secondary" fullWidth onClick={() => { setForm(emptyForm()); setStep("form"); }}>
            Criar do zero
          </Btn>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Tipo */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--color-chip)] p-1">
            {(["bill", "subscription", "income"] as RecurringKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    kind: k,
                    installments_total: k === "income" ? 1 : f.installments_total,
                    icon: f.icon && f.icon !== defaultIcon(f.kind) ? f.icon : defaultIcon(k),
                    category_id: null,
                  }))
                }
                className={cn(
                  "rounded-lg py-2 text-[13px] font-medium transition-colors",
                  form.kind === k
                    ? "bg-[var(--color-card)] text-[var(--color-text)] shadow-sm"
                    : "text-[var(--color-text-2)]"
                )}
              >
                {k === "bill" ? "Conta" : k === "subscription" ? "Assinatura" : "Receita"}
              </button>
            ))}
          </div>

          <div>
            <Label className="mb-1.5 block">
              {form.installments_total > 1 ? "Valor total do ciclo" : "Valor"}
              {form.amount_type === "estimated" ? " (estimado)" : ""}
            </Label>
            <MoneyInput hero value={form.amount} onValueChange={(v) => set("amount", v)} />
            {installmentHint ? (
              <p className="mt-1.5 text-xs text-[var(--color-text-2)]">{installmentHint}</p>
            ) : null}
          </div>

          <div className="flex gap-2">
            <div className="w-16 shrink-0">
              <Label className="mb-1.5 block">Ícone</Label>
              <Input
                value={form.icon ?? ""}
                onChange={(e) => set("icon", e.target.value.slice(0, 4))}
                className="text-center text-lg"
                aria-label="Emoji"
              />
            </div>
            <div className="min-w-0 flex-1">
              <Label className="mb-1.5 block">Nome</Label>
              <Input
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder={isIncome ? "Salário, freela…" : "Energia, IPVA…"}
                autoCapitalize="sentences"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--color-chip)] p-1">
              {(["fixed", "estimated"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => set("amount_type", t)}
                  className={cn(
                    "rounded-lg py-2 text-[13px] font-medium transition-colors",
                    form.amount_type === t
                      ? "bg-[var(--color-card)] text-[var(--color-text)] shadow-sm"
                      : "text-[var(--color-text-2)]"
                  )}
                >
                  {t === "fixed" ? "Valor fixo" : "Varia todo mês"}
                </button>
              ))}
          </div>
          {form.amount_type === "estimated" ? (
            <p className="-mt-2 text-xs text-[var(--color-text-2)]">
              Depois de 1 pagamento, a previsão passa a ser a média dos últimos 3.
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Frequência</Label>
              <Select
                value={form.billing_cycle}
                onValueChange={(v) => {
                  const cycle = v as BillingCycle;
                  setForm((f) => ({
                    ...f,
                    billing_cycle: cycle,
                    installments_total: cycle === "weekly" ? 1 : f.installments_total,
                  }));
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CYCLES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {CYCLE_LABEL[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block">
                {form.installments_total > 1 ? "1ª parcela vence" : "Próximo vencimento"}
              </Label>
              <Input
                type="date"
                value={form.next_billing_date}
                onChange={(e) => set("next_billing_date", e.target.value)}
              />
            </div>
          </div>

          {!isIncome && form.billing_cycle !== "weekly" && form.billing_cycle !== "monthly" ? (
            <div>
              <Label className="mb-1.5 block">Parcelas</Label>
              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 4, 5, 6, 10, 12].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => set("installments_total", n)}
                    className={cn(
                      "min-w-[44px] rounded-lg border px-3 py-2 text-[13px] font-medium",
                      form.installments_total === n
                        ? "border-[var(--color-text)] bg-[var(--color-chip)] text-[var(--color-text)]"
                        : "border-[var(--color-line)] text-[var(--color-text-2)]"
                    )}
                  >
                    {n === 1 ? "À vista" : `${n}x`}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-[var(--color-text-2)]">
                Parcelas vencem mês a mês a partir do 1º vencimento.
              </p>
            </div>
          ) : null}

          <div>
            <Label className="mb-1.5 block">
              {isIncome ? "Cai na conta" : "Forma de pagamento padrão"}
            </Label>
            <CardSelector
              cards={cards}
              accounts={accounts}
              accountsOnly={isIncome}
              value={form.payment_method ?? undefined}
              onChange={(v) => set("payment_method", v)}
              placeholder="Escolher (pode deixar para depois)"
            />
            {form.payment_method?.startsWith("card:") ? (
              <p className="mt-1.5 text-xs text-[var(--color-text-2)]">
                No cartão, a conta entra na fatura — a projeção não conta duas vezes.
              </p>
            ) : null}
          </div>

          <div>
            <Label className="mb-1.5 block">Categoria</Label>
            <Select
              value={form.category_id ?? "none"}
              onValueChange={(v) => set("category_id", v === "none" ? null : v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem categoria</SelectItem>
                {filteredCategories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {members.length > 1 ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">{isIncome ? "Quem recebe" : "Quem paga"}</Label>
                <Select
                  value={form.paid_by_member_id ?? "me"}
                  onValueChange={(v) => set("paid_by_member_id", v === "me" ? null : v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="me">Quem marcar como pago</SelectItem>
                    {members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.display_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!isIncome ? (
                <div>
                  <Label className="mb-1.5 block">Divisão</Label>
                  <Select
                    value={String(form.consumer_share_percent ?? 100)}
                    onValueChange={(v) => set("consumer_share_percent", Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="100">Só de quem paga</SelectItem>
                      <SelectItem value="50">Meio a meio</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>
          ) : null}

          <div>
            <Label className="mb-1.5 block">Observações</Label>
            <Textarea
              rows={2}
              value={form.notes ?? ""}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="Nº de instalação, placa do carro…"
            />
          </div>
        </div>
      )}
    </ResponsiveSheet>
  );
}
