"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  archiveGoalAction,
  contributeGoalAction,
  createGoalAction,
  deleteGoalAction,
  updateGoalAction,
} from "@/lib/actions/recurring";
import { goalSchema, type GoalInput } from "@/lib/validations/recurring";
import { diffDaysISO } from "@/lib/finance/recurring";
import { formatCurrency, formatDate, toISODate } from "@/lib/utils/format";
import { haptic } from "@/lib/utils/haptics";
import { ResponsiveSheet } from "@/components/design-system/responsive-sheet";
import { SwipeRow } from "@/components/design-system/swipe-row";
import { Btn, DsSkeleton, EmptyState } from "@/components/design-system";
import { MoneyInput } from "@/components/transactions/money-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { Goal, WorkspaceMember } from "@/types";

const GOAL_ICONS = ["🛟", "✈️", "🏠", "🚗", "🎓", "💍", "👶", "🏖️", "💻", "🎁"];

/** Quanto guardar por mês para chegar na meta até a data. */
function monthlyNeeded(g: Goal): number | null {
  if (!g.target_date) return null;
  const remaining = Number(g.target_amount) - Number(g.saved_amount);
  if (remaining <= 0) return 0;
  const days = diffDaysISO(g.target_date, toISODate(new Date()));
  const months = Math.max(1, Math.ceil(days / 30.4));
  return Math.ceil((remaining / months) * 100) / 100;
}

export function GoalsClient({ member }: { member: WorkspaceMember }) {
  const ws = member.workspace_id;
  const qc = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [moving, setMoving] = useState<{ goal: Goal; dir: 1 | -1 } | null>(null);

  const { data: goals = [], isLoading, error } = useQuery({
    queryKey: ["goals", ws],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("goals")
        .select("*")
        .eq("workspace_id", ws)
        .order("created_at");
      if (error) throw new Error(error.message);
      return (data ?? []) as Goal[];
    },
  });

  const visible = goals.filter((g) => g.is_archived === showArchived);
  const totals = useMemo(() => {
    const active = goals.filter((g) => !g.is_archived);
    return {
      saved: active.reduce((s, g) => s + Number(g.saved_amount), 0),
      target: active.reduce((s, g) => s + Number(g.target_amount), 0),
    };
  }, [goals]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["goals"] });
  const missingTable = error && /goals|schema cache|does not exist/i.test(String(error));

  return (
    <div className="page-enter page-pad pb-28 md:px-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-page-title">Metas</h1>
          <p className="mt-0.5 text-sm text-[var(--color-text-2)]">Caixinhas para viagem, reserva, carro…</p>
        </div>
        <Btn
          size="sm"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          Nova
        </Btn>
      </div>

      {missingTable ? (
        <p className="mt-6 rounded-2xl border border-dashed border-[var(--color-line)] p-4 text-sm text-[var(--color-text-2)]">
          Rode a migration <code>016_contas_fixas_budgets_goals.sql</code> no Supabase para usar metas.
        </p>
      ) : isLoading ? (
        <div className="mt-5 space-y-3">
          <DsSkeleton h="h-24" className="rounded-2xl" />
          <DsSkeleton h="h-32" className="rounded-2xl" />
        </div>
      ) : goals.length === 0 ? (
        <EmptyState
          className="mt-6"
          title="Nenhuma meta ainda"
          description="Crie uma caixinha — reserva de emergência, viagem, entrada do apê — e registre quanto guardou."
          actionLabel="Criar meta"
          onAction={() => setFormOpen(true)}
        />
      ) : (
        <>
          {totals.target > 0 ? (
            <div className="mt-4 rounded-2xl bg-[var(--color-hero)] p-4 text-[var(--color-hero-fg)]">
              <p className="text-[11px] font-medium uppercase tracking-wider text-white/60">Guardado nas metas</p>
              <p className="font-money text-[26px]">{formatCurrency(totals.saved)}</p>
              <p className="text-[12px] text-white/70">
                {Math.round((totals.saved / totals.target) * 100)}% de {formatCurrency(totals.target)}
              </p>
            </div>
          ) : null}

          <div className="mt-4 flex gap-2">
            {[false, true].map((arch) => (
              <button
                key={String(arch)}
                type="button"
                onClick={() => setShowArchived(arch)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-[13px] font-medium",
                  showArchived === arch
                    ? "border-[var(--color-text)] bg-[var(--color-chip)] text-[var(--color-text)]"
                    : "border-[var(--color-line)] text-[var(--color-text-2)]"
                )}
              >
                {arch ? "Concluídas / arquivadas" : "Ativas"}
              </button>
            ))}
          </div>

          <ul className="mt-4 space-y-3">
            {visible.map((g) => {
              const pct = Math.min(100, Math.round((Number(g.saved_amount) / Number(g.target_amount)) * 100));
              const need = monthlyNeeded(g);
              const done = pct >= 100;
              return (
                <li key={g.id} className="overflow-hidden rounded-2xl border border-[var(--color-line)]">
                  <SwipeRow
                    actions={[
                      {
                        key: "edit",
                        label: "Editar",
                        icon: <Pencil className="h-4 w-4" />,
                        onAction: () => {
                          setEditing(g);
                          setFormOpen(true);
                        },
                      },
                      {
                        key: "archive",
                        label: g.is_archived ? "Reativar" : "Arquivar",
                        icon: g.is_archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />,
                        onAction: async () => {
                          const res = await archiveGoalAction(g.id, !g.is_archived);
                          if ("error" in res) return toast.error(res.error);
                          await refresh();
                        },
                      },
                      {
                        key: "delete",
                        label: "Excluir",
                        tone: "danger",
                        icon: <Trash2 className="h-4 w-4" />,
                        onAction: async () => {
                          if (!window.confirm(`Excluir a meta "${g.name}" e o histórico de aportes?`)) return;
                          const res = await deleteGoalAction(g.id);
                          if ("error" in res) return toast.error(res.error);
                          await refresh();
                        },
                      },
                    ]}
                  >
                    <div className="p-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-chip)] text-xl">
                          {g.icon ?? "🎯"}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold text-[var(--color-text)]">{g.name}</p>
                          <p className="text-[12px] text-[var(--color-text-2)]">
                            {g.target_date ? `até ${formatDate(g.target_date)}` : "sem prazo"}
                            {need && !done ? ` · guarde ${formatCurrency(need)}/mês` : ""}
                          </p>
                        </div>
                        <span className={cn("text-[13px] font-semibold", done ? "text-[var(--color-income)]" : "text-[var(--color-text)]")}>
                          {done ? "🎉" : `${pct}%`}
                        </span>
                      </div>
                      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--color-chip)]">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-700",
                            done ? "bg-[var(--color-income)]" : "bg-[var(--color-text)]"
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="font-money text-[16px] text-[var(--color-text)]">
                          {formatCurrency(Number(g.saved_amount))}
                        </span>
                        <span className="text-[12px] text-[var(--color-text-2)]">
                          de {formatCurrency(Number(g.target_amount))}
                        </span>
                      </div>
                      {!g.is_archived ? (
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <Btn
                            size="sm"
                            variant="secondary"
                            icon={<Minus className="h-4 w-4" />}
                            onClick={() => setMoving({ goal: g, dir: -1 })}
                            disabled={Number(g.saved_amount) <= 0}
                          >
                            Retirar
                          </Btn>
                          <Btn size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setMoving({ goal: g, dir: 1 })}>
                            Guardar
                          </Btn>
                        </div>
                      ) : null}
                    </div>
                  </SwipeRow>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-center text-[11px] text-[var(--color-text-3)] lg:hidden">
            Arraste uma meta para a esquerda para editar ou arquivar.
          </p>
        </>
      )}

      <GoalFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        onSaved={refresh}
      />
      <ContributionSheet
        state={moving}
        onClose={() => setMoving(null)}
        onSaved={refresh}
      />
    </div>
  );
}

function GoalFormSheet({
  open,
  onOpenChange,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editing: Goal | null;
  onSaved: () => unknown;
}) {
  const [form, setForm] = useState<GoalInput>({ name: "", icon: "🛟", target_amount: 0, target_date: null });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      editing
        ? {
            name: editing.name,
            icon: editing.icon ?? "🎯",
            target_amount: Number(editing.target_amount),
            target_date: editing.target_date,
          }
        : { name: "", icon: "🛟", target_amount: 0, target_date: null }
    );
  }, [open, editing]);

  async function submit() {
    const parsed = goalSchema.safeParse(form);
    if (!parsed.success) return toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos");
    setSaving(true);
    const res = editing ? await updateGoalAction(editing.id, parsed.data) : await createGoalAction(parsed.data);
    setSaving(false);
    if ("error" in res) return toast.error(res.error);
    haptic("success");
    toast.success(editing ? "Meta atualizada" : "Meta criada");
    await onSaved();
    onOpenChange(false);
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Editar meta" : "Nova meta"}
      footer={
        <Btn fullWidth size="lg" onClick={submit} disabled={saving}>
          {saving ? "Salvando…" : "Salvar"}
        </Btn>
      }
    >
      <div className="space-y-4">
        <div>
          <Label className="mb-1.5 block">Quanto quer juntar</Label>
          <MoneyInput hero value={form.target_amount} onValueChange={(v) => setForm((f) => ({ ...f, target_amount: v }))} />
        </div>
        <div>
          <Label className="mb-1.5 block">Nome</Label>
          <Input
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Reserva de emergência, Viagem…"
          />
        </div>
        <div>
          <Label className="mb-1.5 block">Ícone</Label>
          <div className="flex flex-wrap gap-1.5">
            {GOAL_ICONS.map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => setForm((f) => ({ ...f, icon: i }))}
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-xl border text-lg",
                  form.icon === i ? "border-[var(--color-text)] bg-[var(--color-chip)]" : "border-[var(--color-line)]"
                )}
              >
                {i}
              </button>
            ))}
          </div>
        </div>
        <div>
          <Label className="mb-1.5 block">Prazo (opcional)</Label>
          <Input
            type="date"
            value={form.target_date ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, target_date: e.target.value || null }))}
          />
        </div>
      </div>
    </ResponsiveSheet>
  );
}

function ContributionSheet({
  state,
  onClose,
  onSaved,
}: {
  state: { goal: Goal; dir: 1 | -1 } | null;
  onClose: () => void;
  onSaved: () => unknown;
}) {
  const [amount, setAmount] = useState(0);
  const [saving, setSaving] = useState(false);
  useEffect(() => setAmount(0), [state]);
  if (!state) return null;
  const { goal, dir } = state;

  async function submit() {
    if (dir < 0 && amount > Number(goal.saved_amount)) {
      return toast.error("Valor maior que o guardado");
    }
    setSaving(true);
    const res = await contributeGoalAction({ goal_id: goal.id, amount: amount * dir });
    setSaving(false);
    if ("error" in res) return toast.error(res.error);
    haptic("success");
    const reached = dir > 0 && Number(goal.saved_amount) + amount >= Number(goal.target_amount);
    toast.success(reached ? `Meta "${goal.name}" atingida! 🎉` : dir > 0 ? "Guardado" : "Retirada registrada");
    await onSaved();
    onClose();
  }

  return (
    <ResponsiveSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${dir > 0 ? "Guardar em" : "Retirar de"} ${goal.name}`}
      description={`Guardado: ${formatCurrency(Number(goal.saved_amount))} de ${formatCurrency(Number(goal.target_amount))}. Isto não move dinheiro entre contas — só registra.`}
      footer={
        <Btn fullWidth size="lg" onClick={submit} disabled={saving || amount <= 0}>
          {saving ? "Salvando…" : dir > 0 ? "Guardar" : "Retirar"}
        </Btn>
      }
    >
      <MoneyInput hero autoFocus value={amount} onValueChange={setAmount} />
    </ResponsiveSheet>
  );
}
