"use client";

import { Suspense } from "react";
import { useAppShell } from "@/components/shared/app-shell";
import { TransactionsPageClient } from "@/components/transactions/transaction-list";

export default function TransactionsPage() {
  const { member } = useAppShell();
  return (
    <Suspense>
      <TransactionsPageClient member={member} />
    </Suspense>
  );
}
