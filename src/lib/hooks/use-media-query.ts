"use client";

import { useSyncExternalStore } from "react";

/** `true` quando a media query bate. SSR = false (mobile-first). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

export const useIsDesktop = () => useMediaQuery("(min-width: 768px)");
