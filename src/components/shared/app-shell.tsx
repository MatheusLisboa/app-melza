"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AppSidebar,
  MobileHeader,
  MobileNav,
} from "@/components/shared/app-nav";
import type { MembershipOption } from "@/components/shared/workspace-switcher";
import type { WorkspaceMember } from "@/types";
import { workspaceAccent, isSharedWorkspace } from "@/lib/utils/workspace";
import { WorkspaceRealtime } from "@/components/shared/workspace-realtime";
import { useEntreNosDebt } from "@/lib/hooks/use-entre-nos";
import { formatCurrency } from "@/lib/utils/format";
import Link from "next/link";
import { PullToRefresh } from "@/components/shared/pull-to-refresh";

type ShellData = {
  member: WorkspaceMember;
  memberships: MembershipOption[];
};

type ShellContextValue = ShellData & {
  refreshShell: () => Promise<void>;
};

const AppShellContext = createContext<ShellContextValue | null>(null);

async function fetchShell(): Promise<ShellData> {
  const res = await fetch("/api/shell", { credentials: "same-origin" });
  if (res.status === 401) {
    window.location.assign("/login");
    throw new Error("unauthenticated");
  }
  if (!res.ok) throw new Error("Falha ao carregar workspace");
  const body = (await res.json()) as ShellData;
  if (!body.member) {
    window.location.assign("/onboarding");
    throw new Error("no-member");
  }
  return body;
}

export function AppShellProvider({
  children,
  initialData,
}: {
  children: ReactNode;
  /** Seed do layout server — first paint sem esperar /api/shell */
  initialData?: ShellData;
}) {
  const qc = useQueryClient();
  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ["app-shell"],
    queryFn: fetchShell,
    initialData,
    // PWA na home screen fica aberto por dias — precisa refrescar membros/workspace
    staleTime: 30_000,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

  const refreshShell = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ["app-shell"] });
    await qc.invalidateQueries({ queryKey: ["workspace-members"] });
  }, [qc]);

  // iOS PWA: ao voltar do background, atualiza membros (ex.: convite aceito)
  useEffect(() => {
    let hiddenAt = 0;
    const refreshLiveData = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      // Evita refetch em trocas rápidas de aba / resume PWA (<15s)
      if (hiddenAt && Date.now() - hiddenAt < 15_000) return;
      void qc.invalidateQueries({ queryKey: ["app-shell"] });
      void qc.invalidateQueries({ queryKey: ["workspace-members"] });
      void qc.invalidateQueries({ queryKey: ["entre-nos"] });
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        void qc.invalidateQueries({ queryKey: ["app-shell"] });
        void qc.invalidateQueries({ queryKey: ["workspace-members"] });
      }
    };
    document.addEventListener("visibilitychange", refreshLiveData);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", refreshLiveData);
    return () => {
      document.removeEventListener("visibilitychange", refreshLiveData);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", refreshLiveData);
    };
  }, [qc]);

  const value = useMemo<ShellContextValue | null>(() => {
    if (!data) return null;
    return { ...data, refreshShell };
  }, [data, refreshShell]);

  // Só bloqueia tela cheia se não veio seed do servidor
  if (isLoading && !initialData) {
    return (
      <div className="flex h-dvh items-center justify-center bg-(--color-page)">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-pulse rounded-2xl bg-(--color-chip)" />
          <p className="text-sm text-(--color-text-3)">Carregando…</p>
        </div>
      </div>
    );
  }

  if ((isError && !data) || !value) {
    return (
      <div className="flex h-dvh items-center justify-center bg-(--color-page) px-6 text-center text-sm text-(--color-expense)">
        Não foi possível carregar o app. Recarregue a página.
      </div>
    );
  }

  const wsColor = workspaceAccent(value.member.workspace?.type).color;
  const showEntreNos = isSharedWorkspace(value.member.workspace?.type);

  return (
    <AppShellContext.Provider value={value}>
      <WorkspaceRealtime workspaceId={value.member.workspace_id} />
      <ShellChrome
        member={value.member}
        memberships={value.memberships}
        wsColor={wsColor}
        showEntreNos={showEntreNos}
        isFetching={isFetching && !isLoading}
      >
        {children}
      </ShellChrome>
    </AppShellContext.Provider>
  );
}

function ShellChrome({
  children,
  member,
  memberships,
  wsColor,
  showEntreNos,
  isFetching,
}: {
  children: ReactNode;
  member: WorkspaceMember;
  memberships: MembershipOption[];
  wsColor: string;
  showEntreNos: boolean;
  isFetching: boolean;
}) {
  const debt = useEntreNosDebt(showEntreNos ? member : null);

  return (
    <div className="flex h-dvh overflow-hidden bg-(--color-page)">
      <AppSidebar
        member={member}
        memberships={memberships}
        entreNosBadge={debt.hasDebt}
      />
      <div className="relative mx-auto flex h-full min-h-0 w-full max-w-lg flex-1 flex-col overflow-hidden md:max-w-2xl lg:mx-0 lg:max-w-none">
        <MobileHeader member={member} memberships={memberships} />
        <PullToRefresh className="app-main min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          {/* Espaço do cabeçalho flutuante (o conteúdo rola por baixo do vidro) */}
          <div className="h-(--mobile-header-h,56px) shrink-0 lg:hidden" aria-hidden />
          {isFetching ? (
            <div
              className="h-0.5 w-full animate-pulse bg-(--color-chip)"
              aria-hidden
            />
          ) : null}
          {debt.showReminder ? (
            <Link
              href="/entre-nos"
              className="flex items-center justify-between gap-3 border-b border-(--color-line) bg-card px-4 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-footnote font-medium text-(--color-text)">
                  Lembrete Entre Nós
                </p>
                <p className="truncate text-xs text-(--color-text-2)">
                  Saldo de {formatCurrency(debt.netAmount)} há {debt.daysOpen}{" "}
                  dias
                </p>
              </div>
              <span className="shrink-0 text-xs font-medium text-(--color-text)">
                Ver →
              </span>
            </Link>
          ) : null}
          {children}
        </PullToRefresh>
        <MobileNav
          wsColor={wsColor}
          showEntreNos={showEntreNos}
          entreNosBadge={debt.hasDebt}
        />
      </div>
    </div>
  );
}

export function useAppShell(): ShellContextValue {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error("useAppShell fora do AppShellProvider");
  }
  return ctx;
}
