"use client";

import { useAppShell } from "@/components/shared/app-shell";
import { BudgetsClient } from "./budgets-client";

export default function Page() {
  const { member } = useAppShell();
  return <BudgetsClient member={member} />;
}
