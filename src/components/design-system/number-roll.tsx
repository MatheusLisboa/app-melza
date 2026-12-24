"use client";

import { useMemo } from "react";
import { formatCurrency } from "@/lib/utils/format";
import { cn } from "@/lib/utils";

/**
 * Valor em dinheiro cujos dígitos que mudam entram rolando de baixo.
 * Cada caractere tem chave posição+valor (contada da direita, para os
 * centavos ficarem estáveis), então só os que mudaram são remontados e animam.
 * Leitores de tela recebem o valor inteiro via aria-label.
 */
export function NumberRoll({ value, className }: { value: number; className?: string }) {
  const text = formatCurrency(value);
  const chars = useMemo(() => Array.from(text), [text]);
  return (
    <span className={cn("inline-flex overflow-hidden tabular-nums", className)} aria-label={text} role="text">
      {chars.map((ch, i) => {
        const fromRight = chars.length - i;
        const isDigit = /\d/.test(ch);
        return (
          <span
            key={`${fromRight}-${ch}`}
            aria-hidden
            className={cn(
              "inline-block whitespace-pre",
              isDigit && "animate-[digit-in_420ms_var(--ease-spring)_both] motion-reduce:animate-none"
            )}
            style={isDigit ? { animationDelay: `${Math.min(fromRight, 8) * 18}ms` } : undefined}
          >
            {ch}
          </span>
        );
      })}
    </span>
  );
}
