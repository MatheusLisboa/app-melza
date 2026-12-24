/**
 * Feedback tátil leve (Android/Chrome). iOS Safari ignora `vibrate` —
 * sem efeito colateral. Respeita "reduzir movimento".
 */
export function haptic(kind: "light" | "success" | "warning" = "light") {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const pattern = kind === "success" ? [12, 40, 18] : kind === "warning" ? [30, 50, 30] : 10;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* noop */
  }
}
