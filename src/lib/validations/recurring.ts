import { z } from "zod";

export const billingCycleSchema = z.enum([
  "weekly",
  "monthly",
  "bimonthly",
  "quarterly",
  "semiannual",
  "yearly",
]);

export const recurringSchema = z
  .object({
    name: z.string().trim().min(1, "Nome obrigatório").max(80),
    icon: z.string().max(8).optional().nullable(),
    kind: z.enum(["subscription", "bill", "income"]),
    amount: z.number().positive("Valor inválido"),
    amount_type: z.enum(["fixed", "estimated"]),
    billing_cycle: billingCycleSchema,
    next_billing_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe o vencimento"),
    installments_total: z.number().int().min(1).max(12),
    /** "card:<id>" | "account:<id>" | null */
    payment_method: z.string().optional().nullable(),
    category_id: z.string().uuid().optional().nullable(),
    paid_by_member_id: z.string().uuid().optional().nullable(),
    consumer_share_percent: z.number().int().min(1).max(100).optional(),
    notes: z.string().max(500).optional().nullable(),
  })
  .superRefine((d, ctx) => {
    if (d.installments_total > 1 && d.billing_cycle === "weekly") {
      ctx.addIssue({
        code: "custom",
        message: "Parcelamento não se aplica a cobranças semanais",
        path: ["installments_total"],
      });
    }
    if (d.kind === "income" && d.installments_total > 1) {
      ctx.addIssue({
        code: "custom",
        message: "Receitas não são parceladas",
        path: ["installments_total"],
      });
    }
  });

export type RecurringInput = z.infer<typeof recurringSchema>;

export const payRecurringSchema = z.object({
  id: z.string().uuid(),
  amount: z.number().positive("Valor inválido"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  payment_method: z.string().optional().nullable(),
});

export type PayRecurringInput = z.infer<typeof payRecurringSchema>;

export const goalSchema = z.object({
  name: z.string().trim().min(1, "Nome obrigatório").max(60),
  icon: z.string().max(8).optional().nullable(),
  target_amount: z.number().positive("Valor inválido"),
  target_date: z.string().optional().nullable(),
});

export type GoalInput = z.infer<typeof goalSchema>;

export const goalContributionSchema = z.object({
  goal_id: z.string().uuid(),
  amount: z
    .number()
    .refine((n) => Number.isFinite(n) && n !== 0, "Valor inválido"),
  note: z.string().max(200).optional().nullable(),
});
