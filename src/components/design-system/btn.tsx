"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type BtnVariant = "primary" | "secondary" | "ghost" | "destructive";
type BtnSize = "sm" | "md" | "lg";

const SIZES: Record<BtnSize, string> = {
  sm: "min-h-[36px] px-3.5 py-1.5 text-[13px]",
  md: "min-h-[44px] px-4 py-2 text-[14px]",
  lg: "min-h-[52px] px-5 py-2.5 text-[15px]",
};

const VARIANTS: Record<BtnVariant, string> = {
  primary:
    "bg-(--color-ink) text-white hover:bg-(--color-onyx) hover:shadow-card-hover dark:bg-(--color-pearl) dark:text-(--color-ink) dark:hover:bg-(--color-fog) dark:hover:shadow-card-hover-dark transition-all duration-200",
  secondary:
    "bg-card text-(--color-text) border border-(--color-line) hover:bg-(--color-chip) hover:shadow-card dark:hover:shadow-card-dark transition-all duration-200",
  ghost:
    "bg-transparent text-(--color-text-2) hover:text-(--color-text) hover:bg-(--color-chip) transition-all duration-200",
  destructive:
    "bg-transparent border border-(--color-expense)/15 text-(--color-expense) hover:bg-(--color-expense)/8 dark:border-(--color-expense)/20 dark:hover:bg-(--color-expense)/15 transition-all duration-200",
};

type BtnProps = {
  children: React.ReactNode;
  variant?: BtnVariant;
  size?: BtnSize;
  /** Aceito por compatibilidade; variantes usam tokens Melza. */
  wsColor?: string;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  className?: string;
} & Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "className"
>;

export const Btn = forwardRef<HTMLButtonElement, BtnProps>(function Btn(
  {
    children,
    variant = "primary",
    size = "md",
    fullWidth,
    icon,
    disabled,
    type = "button",
    className,
    wsColor: _wsColor,
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      className={cn(
        "inline-flex cursor-pointer select-none items-center justify-center gap-1.5 rounded-lg font-medium transition-colors duration-150",
        SIZES[size],
        VARIANTS[variant],
        fullWidth && "w-full",
        disabled && "pointer-events-none opacity-40",
        className
      )}
      {...rest}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      {children}
    </button>
  );
});
