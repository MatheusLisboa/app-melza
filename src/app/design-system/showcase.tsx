"use client";

import { useState, type ReactNode } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import {
  Badge,
  BalanceCard,
  BottomNav,
  BrandLockup,
  Btn,
  DsSkeleton,
  EmptyState,
  InputField,
  MoneyDisplay,
  TxRow,
} from "@/components/design-system";
import { CollapsibleSection } from "@/components/design-system/collapsible-section";
import { SwipeRow } from "@/components/design-system/swipe-row";
import { MonthSwitcher } from "@/components/shared/month-switcher";
import { MoneyInput } from "@/components/transactions/money-input";
import { DonutChart } from "@/components/charts/donut-chart";
import { BarChart } from "@/components/charts/bar-chart";
import { Sparkline } from "@/components/charts/sparkline";
import { ConfirmCard } from "@/components/chat/confirm-card";
import { MarkdownLite } from "@/components/chat/markdown-lite";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const DONUT = [
  { key: "a", label: "Alimentação", value: 1240, color: "#3B82F6", emoji: "🍔" },
  { key: "b", label: "Moradia", value: 2100, color: "#8B5CF6", emoji: "🏠" },
  { key: "c", label: "Transporte", value: 480, color: "#F59E0B", emoji: "🚗" },
  { key: "d", label: "Lazer", value: 320, color: "#10B981", emoji: "🎉" },
];
const BARS = ["jul", "ago", "set", "out", "nov", "dez"].map((m, i) => ({
  key: m,
  label: m,
  value: [3200, 4100, 3600, 3900, 4400, 3700][i],
  value2: [5000, 5000, 5200, 5000, 5000, 6100][i],
  highlight: i === 5,
}));

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-label text-[var(--color-text-2)]">{title}</h2>
      {children}
    </section>
  );
}

function Column({ dark }: { dark: boolean }) {
  const [month, setMonth] = useState(() => new Date(2026, 11, 1));
  const [amount, setAmount] = useState(187.43);
  return (
    <div className={cn(dark && "dark")} data-theme={dark ? "dark" : "light"}>
      <div className="min-h-full w-[390px] space-y-8 bg-[var(--color-page)] px-5 pb-28 pt-6 text-[var(--color-text)]">
        <div className="flex items-center justify-between">
          <BrandLockup />
          <span className="text-caption text-[var(--color-text-2)]">{dark ? "Escuro" : "Claro"}</span>
        </div>

        <Section title="Tipografia">
          <p className="text-hero">R$ 12.480</p>
          <p className="text-page-title">Título da página</p>
          <p className="text-title">Título de seção</p>
          <p className="text-subtitle">Subtítulo</p>
          <p className="text-body">Corpo de texto para descrições e listas.</p>
          <p className="text-caption text-[var(--color-text-2)]">Legenda secundária</p>
          <p className="text-label text-[var(--color-text-2)]">Rótulo</p>
        </Section>

        <Section title="Hero e valores">
          <BalanceCard balance={8420.55} income={12000} expenses={3579.45} title="DISPONÍVEL · DEZ" />
          <div className="flex items-baseline gap-4">
            <MoneyDisplay amount={-187.43} size="xl" />
            <MoneyDisplay amount={5000} size="sm" />
          </div>
        </Section>

        <Section title="Botões">
          <div className="flex flex-wrap gap-2">
            <Btn icon={<Plus className="h-4 w-4" />}>Primário</Btn>
            <Btn variant="secondary">Secundário</Btn>
            <Btn variant="ghost">Ghost</Btn>
            <Btn variant="destructive">Excluir</Btn>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn size="sm">Pequeno</Btn>
            <Btn size="lg" fullWidth>
              Grande, largura total
            </Btn>
          </div>
        </Section>

        <Section title="Badges">
          <div className="flex flex-wrap gap-2">
            <Badge status="paid" label="Pago" />
            <Badge status="pending" label="Pendente" />
            <Badge status="overdue" label="Atrasado" />
            <Badge status="fixed" label="Fixo" />
            <Badge status="installment" label="3/10" />
          </div>
        </Section>

        <Section title="Campos">
          <InputField label="Descrição (InputField)" placeholder="Ex.: iFood" />
          <div className="space-y-1.5">
            <Label>Nome (ui/input)</Label>
            <Input placeholder="Texto" />
          </div>
          <div className="space-y-1.5">
            <Label>Categoria (ui/select)</Label>
            <Select defaultValue="a">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="a">🍔 Alimentação</SelectItem>
                <SelectItem value="b">🏠 Moradia</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Observações (ui/textarea)</Label>
            <Textarea placeholder="Opcional" />
          </div>
          <MoneyInput hero value={amount} onValueChange={setAmount} />
        </Section>

        <Section title="Troca de mês">
          <MonthSwitcher month={month} onChange={setMonth} sticky={false} />
        </Section>

        <Section title="Lista de lançamentos">
          <div className="overflow-hidden rounded-[14px] border border-[var(--color-line)] bg-[var(--color-card)]">
            <SwipeRow
              actions={[
                { key: "e", label: "Editar", icon: <Pencil className="h-4 w-4" />, onAction: () => {} },
                { key: "d", label: "Excluir", tone: "danger", icon: <Trash2 className="h-4 w-4" />, onAction: () => {} },
              ]}
            >
              <TxRow embedded emoji="🍔" title="iFood" category="Alimentação" dateLabel="23 dez" amount={45.9} type="expense" />
            </SwipeRow>
            <div className="border-t border-[var(--color-line-soft)]">
              <TxRow embedded emoji="💰" title="Salário" category="Renda" dateLabel="05 dez" amount={6100} type="income" />
            </div>
            <div className="border-t border-[var(--color-line-soft)]">
              <TxRow
                embedded
                emoji="📺"
                title="Notebook"
                category="Eletrônicos"
                dateLabel="02 dez"
                amount={420}
                type="expense"
                installments={{ current: 3, total: 10 }}
                pending
              />
            </div>
          </div>
        </Section>

        <Section title="Seção recolhível">
          <CollapsibleSection title="Categorias" subtitle="Maiores gastos · dez" storageKey={`ds-${dark}`} summary="🏠 Moradia">
            <p className="text-body text-[var(--color-text-2)]">Conteúdo da seção.</p>
          </CollapsibleSection>
        </Section>

        <Section title="Gráficos">
          <div className="rounded-[14px] border border-[var(--color-line)] bg-[var(--color-card)] p-4">
            <DonutChart data={DONUT} centerLabel="Despesas" />
          </div>
          <div className="rounded-[14px] border border-[var(--color-line)] bg-[var(--color-card)] p-4">
            <BarChart data={BARS} />
          </div>
          <Sparkline values={[180, 165, 210, 190, 187, 175]} />
        </Section>

        <Section title="Chat">
          <div className="ml-10 self-end rounded-[20px] rounded-br-md bg-[var(--color-ink)] px-4 py-2.5 text-[15px] text-white dark:bg-[var(--color-pearl)] dark:text-[var(--color-ink)]">
            Paguei a luz, 187 reais
          </div>
          <div className="text-[15px]">
            <MarkdownLite text={"Vou registrar o pagamento da **Energia**:\n- Valor: **R$ 187,43**\n- Conta: Nubank"} />
          </div>
          <ConfirmCard
            confirm={{
              tool: "payBill",
              input: {},
              previewId: "x",
              state: "pending",
              preview: { name: "Energia", amount: 187.43, date: "2026-12-23", paidWith: "Nubank", dueDate: "2026-12-22" },
            }}
            onConfirm={() => {}}
            onCancel={() => {}}
          />
        </Section>

        <Section title="Estados">
          <EmptyState title="Nenhum lançamento" description="Cadastre o primeiro gasto do mês." actionLabel="Novo lançamento" onAction={() => {}} />
          <DsSkeleton h="h-14" className="rounded-xl" />
        </Section>
      </div>
      <div className="sticky bottom-0 w-[390px]">
        <BottomNav className="!static" />
      </div>
    </div>
  );
}

export function Showcase() {
  return (
    <div className="flex min-h-screen gap-6 bg-neutral-300 p-6">
      <Column dark={false} />
      <Column dark />
    </div>
  );
}
