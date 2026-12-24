import { notFound } from "next/navigation";
import { DashboardPreview } from "./preview";

export const metadata = { title: "Melza · Prévia do dashboard", robots: { index: false } };

/** Prévia do dashboard com dados fictícios (dev, ou produção com DS_SHOWCASE=1). */
export default function DashboardPreviewPage() {
  if (process.env.NODE_ENV === "production" && process.env.DS_SHOWCASE !== "1") notFound();
  return <DashboardPreview />;
}
