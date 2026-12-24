/**
 * Apaga dados locais da sessão (client only): Cache Storage do service worker
 * — que guarda o HTML das páginas logadas, com valores financeiros — e o
 * sessionStorage. Chamar no logout / exclusão de conta, para o próximo
 * usuário do aparelho não ver as telas do anterior em modo offline.
 */
export async function clearPrivateClientData() {
  try {
    if (typeof window === "undefined") return;
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    sessionStorage.clear();
  } catch {
    // best-effort: nunca bloquear o logout
  }
}
