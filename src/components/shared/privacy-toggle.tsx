"use client";

import { Eye, EyeOff } from "lucide-react";
import { useUiStore } from "@/lib/stores/ui-store";
import { haptic } from "@/lib/utils/haptics";
import { cn } from "@/lib/utils";

/** Liga/desliga o modo discreto (esconde valores). */
export function PrivacyToggle({ className }: { className?: string }) {
  const hidden = useUiStore((s) => s.hideValues);
  const toggle = useUiStore((s) => s.toggleHideValues);
  return (
    <button
      type="button"
      onClick={() => {
        haptic();
        toggle();
      }}
      aria-pressed={hidden}
      aria-label={hidden ? "Mostrar valores" : "Esconder valores"}
      title={hidden ? "Mostrar valores" : "Esconder valores"}
      className={cn(
        "touch-target pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--color-text-2)] hover:bg-[var(--color-chip)] hover:text-[var(--color-text)]",
        className
      )}
    >
      {hidden ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
    </button>
  );
}
