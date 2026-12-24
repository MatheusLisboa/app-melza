import { notFound } from "next/navigation";
import { Showcase } from "./showcase";

export const metadata = { title: "Melza · Design system", robots: { index: false } };

/** Vitrine dos componentes (dev, ou produção com DS_SHOWCASE=1). Sem dados reais. */
export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production" && process.env.DS_SHOWCASE !== "1") notFound();
  return <Showcase />;
}
