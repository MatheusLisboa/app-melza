import type { BillingCycle, RecurringKind } from "@/types";

export interface RecurringTemplate {
  name: string;
  icon: string;
  kind: RecurringKind;
  billing_cycle: BillingCycle;
  amount_type: "fixed" | "estimated";
  installments_total?: number;
  /** Nome de categoria padrão para casar com as categorias do workspace */
  category?: string;
}

/** Modelos para cadastro em 2 toques. */
export const RECURRING_TEMPLATES: { group: string; items: RecurringTemplate[] }[] = [
  {
    group: "Casa",
    items: [
      { name: "Energia", icon: "⚡", kind: "bill", billing_cycle: "monthly", amount_type: "estimated", category: "Contas & Utilities" },
      { name: "Água", icon: "💧", kind: "bill", billing_cycle: "monthly", amount_type: "estimated", category: "Contas & Utilities" },
      { name: "Gás", icon: "🔥", kind: "bill", billing_cycle: "monthly", amount_type: "estimated", category: "Contas & Utilities" },
      { name: "Internet", icon: "📶", kind: "bill", billing_cycle: "monthly", amount_type: "fixed", category: "Contas & Utilities" },
      { name: "Celular", icon: "📱", kind: "bill", billing_cycle: "monthly", amount_type: "fixed", category: "Contas & Utilities" },
      { name: "Aluguel", icon: "🏠", kind: "bill", billing_cycle: "monthly", amount_type: "fixed", category: "Moradia" },
      { name: "Condomínio", icon: "🏢", kind: "bill", billing_cycle: "monthly", amount_type: "estimated", category: "Moradia" },
      { name: "Diarista", icon: "🧹", kind: "bill", billing_cycle: "monthly", amount_type: "fixed", category: "Moradia" },
    ],
  },
  {
    group: "Impostos e anuais",
    items: [
      { name: "IPVA", icon: "🚗", kind: "bill", billing_cycle: "yearly", amount_type: "fixed", installments_total: 3, category: "Transporte" },
      { name: "IPTU", icon: "🏛️", kind: "bill", billing_cycle: "yearly", amount_type: "fixed", installments_total: 10, category: "Moradia" },
      { name: "Licenciamento", icon: "📄", kind: "bill", billing_cycle: "yearly", amount_type: "fixed", category: "Transporte" },
      { name: "Seguro do carro", icon: "🛡️", kind: "bill", billing_cycle: "yearly", amount_type: "fixed", installments_total: 12, category: "Transporte" },
      { name: "Material escolar", icon: "🎒", kind: "bill", billing_cycle: "yearly", amount_type: "estimated", category: "Educação" },
    ],
  },
  {
    group: "Saúde e educação",
    items: [
      { name: "Plano de saúde", icon: "🏥", kind: "bill", billing_cycle: "monthly", amount_type: "fixed", category: "Saúde" },
      { name: "Academia", icon: "🏋️", kind: "subscription", billing_cycle: "monthly", amount_type: "fixed", category: "Saúde" },
      { name: "Escola / faculdade", icon: "🎓", kind: "bill", billing_cycle: "monthly", amount_type: "fixed", category: "Educação" },
    ],
  },
  {
    group: "Assinaturas",
    items: [
      { name: "Netflix", icon: "🎬", kind: "subscription", billing_cycle: "monthly", amount_type: "fixed", category: "Assinaturas" },
      { name: "Spotify", icon: "🎧", kind: "subscription", billing_cycle: "monthly", amount_type: "fixed", category: "Assinaturas" },
      { name: "Prime Video", icon: "📺", kind: "subscription", billing_cycle: "monthly", amount_type: "fixed", category: "Assinaturas" },
      { name: "iCloud / Google One", icon: "☁️", kind: "subscription", billing_cycle: "monthly", amount_type: "fixed", category: "Assinaturas" },
    ],
  },
  {
    group: "Receitas",
    items: [
      { name: "Salário", icon: "💰", kind: "income", billing_cycle: "monthly", amount_type: "fixed", category: "Salário" },
      { name: "Vale-alimentação", icon: "🍽️", kind: "income", billing_cycle: "monthly", amount_type: "fixed", category: "Salário" },
      { name: "Freela fixo", icon: "💼", kind: "income", billing_cycle: "monthly", amount_type: "estimated", category: "Freelance" },
      { name: "Aluguel recebido", icon: "🔑", kind: "income", billing_cycle: "monthly", amount_type: "fixed", category: "Investimentos" },
    ],
  },
];

export const KIND_LABEL: Record<RecurringKind, string> = {
  bill: "Conta",
  subscription: "Assinatura",
  income: "Receita",
};

export function defaultIcon(kind: RecurringKind): string {
  return kind === "income" ? "💰" : kind === "subscription" ? "🔁" : "🧾";
}
