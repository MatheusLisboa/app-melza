"use client";

import { useAppShell } from "@/components/shared/app-shell";
import { CalendarClient } from "./calendar-client";

export default function Page() {
  const { member } = useAppShell();
  return <CalendarClient member={member} />;
}
