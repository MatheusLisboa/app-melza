"use client";

import { useAppShell } from "@/components/shared/app-shell";
import { GoalsClient } from "./goals-client";

export default function Page() {
  const { member } = useAppShell();
  return <GoalsClient member={member} />;
}
