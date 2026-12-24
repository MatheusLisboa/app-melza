"use client";

import { useState } from "react";
import { Check, CheckCircle2, ChevronDown, CreditCard, History, Plus, Receipt, Search, X } from "lucide-react";
import { Segmented } from "@/components/design-system/segmented";
import { DsSkeleton } from "@/components/design-system";
import { MoneyInput } from "@/components/transactions/money-input";
import { After, Phone, C } from "../dashboard/preview";
import { cn } from "@/lib/utils";

/* Mesmas classes dos componentes reais (drawer, select, toast, busca), em modo estático. */
function Backdrop() {
  return <div className="absolute inset-0 z-40 bg-black/35 backdrop-blur-[3px]" />;
}

function FloatingSheet() {
  const [v, setV] = useState(47.5);
  const [t, setT] = useState<"expense" | "income" | "transfer">("expense");
  return (
    <>
      <Backdrop />
      <div className="glass-edge absolute inset-x-2 bottom-2 z-50 flex flex-col rounded-5xl border border-(--glass-border) bg-(--color-modal) shadow-(--glass-shadow)">
        <div className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-(--color-text-3)/35" />
        <div className="space-y-4 px-5 pb-6 pt-3">
          <p className="text-headline font-bold">Novo lançamento</p>
          <Segmented
            options={[
              { id: "expense", label: "Despesa" },
              { id: "income", label: "Receita" },
              { id: "transfer", label: "Transferência" },
            ]}
            value={t}
            onChange={setT}
          />
          <MoneyInput hero value={v} onValueChange={setV} />
          <div className="grid grid-cols-4 gap-2">
            {(["lanche", "lazer", "mercado", "transp"] as const).map((k, i) => (
              <span
                key={k}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl border p-2 text-tiny",
                  i === 0 ? "border-(--color-text) bg-(--color-chip)" : "border-(--color-line)"
                )}
              >
                <span className="text-xl">{C[k].icon}</span>
                <span className="truncate">{C[k].name.split(" ")[0]}</span>
              </span>
            ))}
          </div>
          <div className="flex h-12 items-center justify-between rounded-xl border border-(--color-line) bg-input px-3.5 text-base">
            <span className="flex items-center gap-2"><CreditCard className="h-4 w-4" /> Nubank ••4821</span>
            <ChevronDown className="h-4 w-4 text-(--color-text-3)" />
          </div>
          <button className="h-[52px] w-full rounded-xl bg-(--color-ink) text-callout font-semibold text-white dark:bg-(--color-pearl) dark:text-(--color-ink)">
            Salvar
          </button>
        </div>
      </div>
    </>
  );
}

function MenuAndToast() {
  return (
    <>
      {/* toast */}
      <div className="glass-menu absolute inset-x-4 top-[70px] z-50 flex items-center gap-3 rounded-2xl border px-4 py-3 animate-pop-in">
        <CheckCircle2 className="h-5 w-5 text-(--color-income)" />
        <div className="min-w-0 flex-1">
          <p className="text-footnote font-semibold">Lançamento salvo</p>
          <p className="text-tiny text-(--color-text-2)">iFood · R$ 47,50 no Nubank</p>
        </div>
        <X className="h-4 w-4 text-(--color-text-3)" />
      </div>
      {/* menu de opções (select) */}
      <div className="glass-menu absolute left-6 right-6 top-[380px] z-50 rounded-2xl border p-1">
        <p className="px-2.5 py-1.5 text-tiny font-semibold uppercase tracking-wide text-(--color-text-3)">Pagar com</p>
        {["Nubank ••4821", "Inter Black ••0917", "Pix · Conta Inter", "Dinheiro"].map((l, i) => (
          <div key={l} className={cn("relative flex min-h-11 items-center rounded-lg py-2 pl-2.5 pr-8 text-callout", i === 0 && "bg-(--color-chip)")}>
            {l}
            {i === 0 ? <Check className="absolute right-2.5 h-4 w-4" /> : null}
          </div>
        ))}
      </div>
      {/* FAB */}
      <span className="glass-edge absolute bottom-[104px] right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-(--color-ink) text-white shadow-fab dark:bg-(--color-pearl) dark:text-(--color-ink)">
        <Plus className="h-6 w-6" />
      </span>
    </>
  );
}

function SearchSheet() {
  return (
    <>
      <Backdrop />
      <div className="glass-edge absolute inset-x-2 top-2 z-50 flex flex-col overflow-hidden rounded-5xl border border-(--glass-border) bg-(--color-modal) shadow-(--glass-shadow)">
        <div className="flex items-center gap-2.5 border-b border-(--color-line) px-4 py-3">
          <Search className="h-4 w-4 text-(--color-text-3)" />
          <span className="flex-1 text-base">ifood</span>
        </div>
        <div className="p-2">
          <p className="px-3 pb-1 pt-2 text-tiny font-semibold uppercase tracking-wide text-(--color-text-3)">Ir para</p>
          {[
            [History, "Histórico"],
            [Receipt, "Faturas"],
          ].map(([I, l], i) => {
            const Icon = I as typeof History;
            return (
              <div key={l as string} className={cn("flex min-h-12 items-center gap-3 rounded-xl px-3 py-2", i === 0 && "bg-(--color-chip)")}>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-(--color-chip)"><Icon className="h-4 w-4" /></span>
                <span className="text-callout font-medium">{l as string}</span>
              </div>
            );
          })}
          <p className="px-3 pb-1 pt-3 text-tiny font-semibold uppercase tracking-wide text-(--color-text-3)">Lançamentos</p>
          {[
            ["iFood · Burger King", "Lanches e delivery · 24/12/2026", "−R$ 47,50"],
            ["iFood · Pizza Hut", "Lanches e delivery · 19/12/2026", "−R$ 88,00"],
            ["iFood · Açaí", "Lanches e delivery · 12/12/2026", "−R$ 29,90"],
          ].map(([l, h, r]) => (
            <div key={l} className="flex min-h-12 items-center gap-3 rounded-xl px-3 py-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-(--color-chip)">🍔</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-callout font-medium">{l}</span>
                <span className="block truncate text-tiny text-(--color-text-2)">{h}</span>
              </span>
              <span className="font-mono text-footnote text-(--color-text-2)">{r}</span>
            </div>
          ))}
          <div className="space-y-2 px-3 py-3">
            <DsSkeleton h="h-3.5" w="w-40" />
            <DsSkeleton h="h-3" w="w-24" />
          </div>
        </div>
      </div>
    </>
  );
}

export function GlassPreview() {
  return (
    <div className="min-h-screen bg-neutral-200 p-8">
      <div className="flex flex-wrap items-start gap-8">
        <Phone overlay={<FloatingSheet />} dark={false} label="Painel suspenso + abas">
          <After />
        </Phone>
        <Phone overlay={<MenuAndToast />} dark={false} label="Menu, aviso e + de vidro" scroll={520}>
          <After />
        </Phone>
        <Phone overlay={<SearchSheet />} dark={false} label="Busca rápida">
          <After />
        </Phone>
        <Phone overlay={<FloatingSheet />} dark label="Escuro · painel">
          <After />
        </Phone>
        <Phone overlay={<MenuAndToast />} dark label="Escuro · menu e aviso" scroll={520}>
          <After />
        </Phone>
      </div>
    </div>
  );
}
