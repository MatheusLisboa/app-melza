"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Btn } from "@/components/design-system";
import { cn } from "@/lib/utils";

type Insight = { emoji: string; text: string; tone: "good" | "warn" | "neutral" };
type Result = { headline: string; insights: Insight[] };

/** Resumo do mês gerado sob demanda (custa uma chamada de IA, então não é automático). */
export function AiInsightsCard({ month }: { month: string }) {
  const [state, setState] = useState<{ month: string; data?: Result; error?: string; loading: boolean }>({
    month,
    loading: false,
  });
  // Trocar de mês descarta o resumo anterior
  const current = state.month === month ? state : { month, loading: false };

  async function run() {
    setState({ month, loading: true });
    try {
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Não foi possível gerar o resumo");
      setState({ month, loading: false, data: json as Result });
    } catch (e) {
      setState({ month, loading: false, error: e instanceof Error ? e.message : "Erro" });
    }
  }

  return (
    <section className="rounded-[14px] border border-[var(--color-line)] bg-[var(--color-card)] p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="inline-flex items-center gap-2 text-[13px] font-medium uppercase tracking-wider text-[var(--color-text-2)]">
          <Sparkles className="h-4 w-4" /> Resumo do mês
        </h2>
        {!current.loading ? (
          <Btn size="sm" variant={current.data ? "ghost" : "secondary"} onClick={run}>
            {current.data ? "Gerar de novo" : "Gerar com IA"}
          </Btn>
        ) : null}
      </div>

      {current.loading ? (
        <div className="mt-3 space-y-2" aria-busy>
          <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--color-chip)]" />
          <div className="h-4 w-full animate-pulse rounded bg-[var(--color-chip)]" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-[var(--color-chip)]" />
        </div>
      ) : current.error ? (
        <p className="mt-3 text-sm text-[var(--color-expense)]">{current.error}</p>
      ) : current.data ? (
        <div className="mt-3">
          <p className="text-[15px] font-semibold text-[var(--color-text)]">{current.data.headline}</p>
          <ul className="mt-2 space-y-2">
            {current.data.insights.map((i, idx) => (
              <li key={idx} className="flex gap-2.5 text-[14px] leading-snug text-[var(--color-text)]">
                <span className="text-base leading-5">{i.emoji}</span>
                <span
                  className={cn(
                    i.tone === "warn" && "text-[var(--color-warning)]",
                    i.tone === "good" && "text-[var(--color-income)]"
                  )}
                >
                  {i.text}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-[var(--color-text-3)]">
            Números calculados pelo app; o texto é escrito por IA e pode ter imprecisões.
          </p>
        </div>
      ) : (
        <p className="mt-2 text-sm text-[var(--color-text-2)]">
          A IA compara este mês com o anterior e aponta o que mudou.
        </p>
      )}
    </section>
  );
}
