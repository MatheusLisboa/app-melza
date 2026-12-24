"use client";

import { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { haptic } from "@/lib/utils/haptics";
import { cn } from "@/lib/utils";

export interface ScannedBill {
  kind: string;
  description: string;
  amount: number | null;
  date: string | null;
  due_date: string | null;
  category_hint: string | null;
  barcode: string | null;
  confidence: number;
}

const MAX_SIDE = 1600;

/** Redimensiona e recomprime no navegador: fotos de celular têm 3–8 MB. */
async function toJpegDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("Formato de imagem não suportado");
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

export function ScanBillButton({
  onResult,
  className,
}: {
  onResult: (r: ScannedBill) => void;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  async function handleFile(file: File) {
    setLoading(true);
    try {
      const image = await toJpegDataUrl(file);
      const res = await fetch("/api/ai/scan-bill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image, mediaType: "image/jpeg" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Não consegui ler a imagem");
      const r = json as ScannedBill;
      if (!r.amount && !r.description) throw new Error("Não encontrei valor nem descrição na foto");
      haptic("success");
      onResult(r);
      toast.success(
        r.confidence < 0.6 ? "Li a foto — confira os campos, a imagem estava difícil" : "Campos preenchidos pela foto"
      );
    } catch (e) {
      haptic("warning");
      toast.error(e instanceof Error ? e.message : "Erro ao ler a foto");
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={loading}
        className={cn(
          "pressable inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--color-line)] bg-[var(--color-card)] px-3 text-[13px] font-medium text-[var(--color-text)] disabled:opacity-60",
          className
        )}
        aria-label="Escanear boleto, conta ou nota fiscal"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        {loading ? "Lendo…" : "Escanear"}
      </button>
    </>
  );
}
