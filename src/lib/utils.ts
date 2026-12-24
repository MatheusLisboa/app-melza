import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/**
 * Escala tipográfica Melza (ver @theme em globals.css). Sem isso o
 * tailwind-merge acha que `text-footnote` é cor e o descarta ao lado de
 * `text-(--color-text-2)`.
 */
export const MELZA_TEXT_SIZES = [
  "micro",
  "tiny",
  "footnote",
  "callout",
  "headline",
  "heading",
  "display",
  "display-lg",
] as const

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [...MELZA_TEXT_SIZES],
      radius: ["4xl", "5xl"],
    },
    classGroups: {
      // glass/glass-thin definem o fundo: substituem bg-* anteriores
      "bg-color": ["glass", "glass-thin", "glass-menu"],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
