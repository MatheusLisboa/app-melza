"use client";

import { Fragment, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Toaster } from "sonner";
import { useUiStore } from "@/lib/stores/ui-store";
import { PwaRegister } from "@/components/shared/pwa-register";
import { setHideValues } from "@/lib/utils/format";

function ThemeSync({ children }: { children: React.ReactNode }) {
  const theme = useUiStore((s) => s.theme);
  const hideValues = useUiStore((s) => s.hideValues);
  // Aplica antes dos filhos renderizarem (formatCurrency lê a flag)
  setHideValues(hideValues);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("privacy", hideValues);
    // Script de boot (layout) blur-a até a hidratação — já pode tirar
    root.classList.remove("privacy-boot");
  }, [hideValues]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    root.style.colorScheme = theme;
  }, [theme]);

  // key: remonta a árvore ao ligar/desligar o modo discreto (cache do
  // React Query fica, pois o provider está acima)
  return <Fragment key={hideValues ? "hidden" : "visible"}>{children}</Fragment>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 10 * 60_000,
            refetchOnWindowFocus: true,
            refetchOnReconnect: true,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <ThemeSync>
          <PwaRegister />
          {children}
          <Toaster
            position="top-center"
            richColors
            closeButton
            toastOptions={{
              className:
                "glass-menu! rounded-2xl! border! border-(--glass-border)! text-(--color-text)! shadow-(--glass-shadow)!",
            }}
          />
        </ThemeSync>
      </NuqsAdapter>
    </QueryClientProvider>
  );
}
