"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useIsDesktop } from "@/lib/hooks/use-media-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

/**
 * Mesma API do Dialog do Radix, mas vira bottom sheet (vaul) no mobile.
 * Troca direta: Dialog → AdaptiveDialog, DialogContent → AdaptiveDialogContent…
 */
const DesktopCtx = createContext(true);

export function AdaptiveDialog({
  open,
  onOpenChange,
  children,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const desktop = useIsDesktop();
  return (
    <DesktopCtx.Provider value={desktop}>
      {desktop ? (
        <Dialog open={open} onOpenChange={onOpenChange}>
          {children}
        </Dialog>
      ) : (
        <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
          {children}
        </Drawer>
      )}
    </DesktopCtx.Provider>
  );
}

export function AdaptiveDialogTrigger({ children }: { children: ReactNode }) {
  const desktop = useContext(DesktopCtx);
  return desktop ? (
    <DialogTrigger asChild>{children}</DialogTrigger>
  ) : (
    <DrawerTrigger asChild>{children}</DrawerTrigger>
  );
}

export function AdaptiveDialogContent({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const desktop = useContext(DesktopCtx);
  return desktop ? (
    <DialogContent className={className}>{children}</DialogContent>
  ) : (
    // No mobile o próprio drawer limita a altura; filhos rolam internamente.
    <DrawerContent className="[&_form]:max-h-none [&_form]:min-h-0 [&_form]:flex-1 [&_form]:pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
      {children}
    </DrawerContent>
  );
}

export function AdaptiveDialogHeader({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const desktop = useContext(DesktopCtx);
  return desktop ? (
    <DialogHeader className={className}>{children}</DialogHeader>
  ) : (
    <DrawerHeader className={cn("border-b border-[var(--color-line)]", className, "pt-2")}>{children}</DrawerHeader>
  );
}

export function AdaptiveDialogTitle({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const desktop = useContext(DesktopCtx);
  return desktop ? (
    <DialogTitle className={className}>{children}</DialogTitle>
  ) : (
    <DrawerTitle className={className}>{children}</DrawerTitle>
  );
}
