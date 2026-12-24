import { notFound } from "next/navigation";
import { GlassPreview } from "./preview";

export const metadata = { title: "Melza · Prévia vidro e movimento", robots: { index: false } };

export default function GlassPreviewPage() {
  if (process.env.NODE_ENV === "production" && process.env.DS_SHOWCASE !== "1") notFound();
  return <GlassPreview />;
}
