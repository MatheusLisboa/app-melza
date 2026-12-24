"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Mic, RotateCcw, Sparkles, Square, SquarePen } from "lucide-react";
import { useAppShell } from "@/components/shared/app-shell";
import { MarkdownLite } from "@/components/chat/markdown-lite";
import { ConfirmCard, type ChatConfirm } from "@/components/chat/confirm-card";
import { invalidateFinanceQueries } from "@/lib/finance/invalidate";
import { haptic } from "@/lib/utils/haptics";
import { cn } from "@/lib/utils";

type Msg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: string;
  confirms?: ChatConfirm[];
  error?: string;
  streaming?: boolean;
};

type Ev =
  | { t: "status"; v: string }
  | { t: "text"; v: string }
  | { t: "confirm"; tool: string; input: unknown; previewId: string; preview: unknown }
  | { t: "done"; wrote?: boolean }
  | { t: "error"; v: string; code?: string };

const STORAGE_VERSION = "v1";
const MAX_STORED = 40;
const uid = () => Math.random().toString(36).slice(2, 10);

function starters(): string[] {
  const day = new Date().getDate();
  const early = day <= 10;
  return [
    "Como estou este mês?",
    early ? "O que vence esta semana?" : "Vai sobrar dinheiro até o fim do mês?",
    "Quanto gastei com delivery este mês?",
    "Algum orçamento estourando?",
    "Lança R$ 45 no iFood no cartão",
    "Paguei a conta de luz",
  ];
}

const ACTION_NOTE: Record<string, string> = { done: "confirmada e gravada", cancelled: "cancelada pelo usuário", pending: "aguardando confirmação", error: "falhou" };

/** Conta à IA o que aconteceu com os cartões de confirmação dessa resposta. */
function withActionNotes(m: Msg): string {
  if (m.role !== "assistant" || !m.confirms?.length) return m.content;
  const notes = m.confirms.map((c) => `[Ação ${c.tool}: ${ACTION_NOTE[c.state] ?? c.state}]`).join(" ");
  return `${m.content}\n${notes}`.trim();
}

const FOLLOW_UPS = ["E no mês passado?", "O que vence esta semana?", "Como estão minhas metas?"];

function errorText(code: string | undefined, fallback: string): string {
  if (code === "MISSING_API_KEY" || code === "MISSING_CONFIG") {
    return "A IA não está configurada. Defina GROQ_API_KEY ou o proxy (AI_PROVIDER=proxy) na Vercel.";
  }
  return fallback;
}

// Web Speech API (Chrome/Android, Safari iOS) — opcional
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};
function getRecognition(): Recognition | null {
  if (typeof window === "undefined") return null;
  const W = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  return C ? new C() : null;
}

export function ChatClient() {
  const { member } = useAppShell();
  const qc = useQueryClient();
  const storageKey = `melza-chat:${STORAGE_VERSION}:${member.workspace_id}`;

  const [messages, setMessages] = useState<Msg[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recRef = useRef<Recognition | null>(null);

  // Carrega a conversa salva (por workspace)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as Msg[];
        setMessages(
          saved.map((m) => ({
            ...m,
            streaming: false,
            status: undefined,
            confirms: m.confirms?.map((c) => (c.state === "loading" ? { ...c, state: "pending" } : c)),
          }))
        );
      }
    } catch {
      /* conversa corrompida: começa do zero */
    }
    setHydrated(true);
    setCanListen(Boolean(getRecognition()));
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-MAX_STORED)));
    } catch {
      /* quota cheia: ignora */
    }
  }, [messages, hydrated, storageKey]);

  // Rola para o fim quando chega conteúdo
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const patchLast = useCallback((fn: (m: Msg) => Msg) => {
    setMessages((prev) => {
      if (!prev.length) return prev;
      const copy = [...prev];
      copy[copy.length - 1] = fn(copy[copy.length - 1]);
      return copy;
    });
  }, []);

  async function send(textArg?: string) {
    const text = (textArg ?? input).trim();
    if (!text || loading) return;
    setInput("");
    haptic("light");

    // "sim" / "não" com uma confirmação pendente: age no cartão, sem chamar a IA
    const lastMsg = messages[messages.length - 1];
    const pending = lastMsg?.role === "assistant" ? (lastMsg.confirms ?? []).flatMap((c, i) => (c.state === "pending" || c.state === "error" ? [i] : [])) : [];
    if (pending.length === 1) {
      const yes = /^(sim|s|confirm(o|a|ar|ado)?|pode( sim)?|ok|isso|manda|fechou|beleza|bora)\b[.!]*$/i.test(text);
      const no = /^(n[aã]o|cancela(r)?|deixa|esquece|nada)\b[.!]*$/i.test(text);
      if (yes || no) {
        setMessages((prev) => [...prev, { id: uid(), role: "user", content: text }]);
        if (yes) void confirmAction(lastMsg.id, pending[0]);
        else cancelAction(lastMsg.id, pending[0]);
        return;
      }
    }

    const history = [...messages, { id: uid(), role: "user" as const, content: text }];
    const assistant: Msg = { id: uid(), role: "assistant", content: "", streaming: true, status: "Pensando…" };
    setMessages([...history, assistant]);
    setLoading(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          messages: history
            .map((m) => ({ role: m.role, content: withActionNotes(m) }))
            .filter((m) => m.content.trim()),
        }),
      });

      if (!res.ok || !res.body || (res.headers.get("content-type") ?? "").includes("application/json")) {
        const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
        patchLast((m) => ({ ...m, streaming: false, status: undefined, error: errorText(data.code, data.error ?? "Falha ao falar com a IA") }));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let wrote = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          let ev: Ev;
          try {
            ev = JSON.parse(line) as Ev;
          } catch {
            continue;
          }
          if (ev.t === "text") patchLast((m) => ({ ...m, content: m.content + ev.v, status: undefined }));
          else if (ev.t === "status") patchLast((m) => ({ ...m, status: ev.v }));
          else if (ev.t === "confirm")
            patchLast((m) => ({
              ...m,
              confirms: [...(m.confirms ?? []), { tool: ev.tool, input: ev.input, previewId: ev.previewId, preview: ev.preview, state: "pending" }],
            }));
          else if (ev.t === "error") patchLast((m) => ({ ...m, error: errorText(ev.code, ev.v) }));
          else if (ev.t === "done") wrote = Boolean(ev.wrote);
        }
      }
      if (wrote) {
        invalidateFinanceQueries(qc);
        haptic("success");
      }
    } catch (e) {
      const aborted = e instanceof DOMException && e.name === "AbortError";
      patchLast((m) => ({ ...m, error: aborted ? undefined : "Erro de rede ao chamar a IA", content: m.content || (aborted ? "_(interrompido)_" : "") }));
    } finally {
      patchLast((m) => ({ ...m, streaming: false, status: undefined }));
      setLoading(false);
      abortRef.current = null;
    }
  }

  async function confirmAction(msgId: string, idx: number) {
    const msg = messages.find((m) => m.id === msgId);
    const c = msg?.confirms?.[idx];
    if (!c) return;
    const setState = (patch: Partial<ChatConfirm>) =>
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId ? { ...m, confirms: m.confirms?.map((x, i) => (i === idx ? { ...x, ...patch } : x)) } : m
        )
      );
    setState({ state: "loading", error: undefined });
    try {
      const res = await fetch("/api/ai/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: c.tool, input: c.input, previewId: c.previewId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        haptic("warning");
        return setState({ state: "error", error: data.error ?? "Não foi possível confirmar" });
      }
      setState({ state: "done" });
      haptic("success");
      invalidateFinanceQueries(qc);
    } catch {
      setState({ state: "error", error: "Erro de rede" });
    }
  }

  function cancelAction(msgId: string, idx: number) {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, confirms: m.confirms?.map((x, i) => (i === idx ? { ...x, state: "cancelled" } : x)) } : m
      )
    );
  }

  function retryLast() {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    // remove a última pergunta + resposta com erro e reenvia
    const cut = messages.lastIndexOf(lastUser);
    setMessages(messages.slice(0, cut));
    setTimeout(() => void send(lastUser.content), 0);
  }

  function newChat() {
    abortRef.current?.abort();
    setMessages([]);
    inputRef.current?.focus();
  }

  function toggleVoice() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = getRecognition();
    if (!rec) return;
    rec.lang = "pt-BR";
    rec.interimResults = true;
    rec.continuous = false;
    const base = input ? `${input.trim()} ` : "";
    rec.onresult = (e) => {
      const t = Array.from(e.results)
        .map((r) => r[0]?.transcript ?? "")
        .join("");
      setInput(base + t);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    haptic("light");
    rec.start();
  }

  // Textarea cresce com o conteúdo (até ~5 linhas)
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [input]);

  const last = messages[messages.length - 1];
  const showFollowUps = !loading && last?.role === "assistant" && !last.error && !last.confirms?.some((c) => c.state === "pending");

  return (
    <div className="page-enter flex h-[calc(100dvh-8.5rem)] flex-col md:h-[calc(100vh-2rem)] md:px-6">
      <div className="flex items-center justify-between gap-3 px-5 pt-4 md:px-0">
        <div className="min-w-0">
          <h1 className="text-page-title">Assistente</h1>
          <p className="truncate text-[13px] text-[var(--color-text-2)]">Pergunte, lance gastos e pague contas conversando</p>
        </div>
        {messages.length ? (
          <button
            type="button"
            onClick={newChat}
            className="pressable inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--color-line)] px-3 text-[13px] font-medium text-[var(--color-text)]"
            aria-label="Nova conversa"
          >
            <SquarePen className="h-4 w-4" /> Nova
          </button>
        ) : null}
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 md:px-0" aria-live="polite">
        {hydrated && messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-chip)]">
              <Sparkles className="h-6 w-6 text-[var(--color-text)]" />
            </span>
            <p className="mt-3 text-[17px] font-semibold text-[var(--color-text)]">Como posso ajudar?</p>
            <p className="mt-1 max-w-[280px] text-[13px] text-[var(--color-text-2)]">
              Uso seus dados reais. Antes de gravar qualquer coisa, eu mostro um resumo para você confirmar.
            </p>
            <div className="mt-5 grid w-full max-w-md grid-cols-1 gap-2 sm:grid-cols-2">
              {starters().map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="pressable rounded-2xl border border-[var(--color-line)] bg-[var(--color-card)] px-4 py-3 text-left text-[14px] text-[var(--color-text)] hover:bg-[var(--color-chip)]"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-4">
            {messages.map((m) =>
              m.role === "user" ? (
                <div
                  key={m.id}
                  className="ml-10 self-end whitespace-pre-wrap rounded-[20px] rounded-br-md bg-[var(--color-ink)] px-4 py-2.5 text-[15px] text-white dark:bg-[var(--color-pearl)] dark:text-[var(--color-ink)]"
                >
                  {m.content}
                </div>
              ) : (
                <div key={m.id} className="mr-6 flex flex-col gap-2.5">
                  {m.content ? (
                    <div className="text-[15px] text-[var(--color-text)]">
                      <MarkdownLite text={m.content} />
                    </div>
                  ) : null}
                  {m.status || (m.streaming && !m.content) ? (
                    <p className="inline-flex items-center gap-2 text-[13px] text-[var(--color-text-2)]">
                      <span className="flex gap-1" aria-hidden>
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--color-text-3)] [animation-delay:-0.2s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--color-text-3)] [animation-delay:-0.1s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--color-text-3)]" />
                      </span>
                      {m.status ?? "Pensando…"}
                    </p>
                  ) : null}
                  {m.confirms?.map((c, i) => (
                    <ConfirmCard
                      key={c.previewId}
                      confirm={c}
                      onConfirm={() => void confirmAction(m.id, i)}
                      onCancel={() => cancelAction(m.id, i)}
                    />
                  ))}
                  {m.error ? (
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-expense)]/30 px-4 py-3">
                      <p className="text-[13px] text-[var(--color-expense)]">{m.error}</p>
                      {m === last ? (
                        <button
                          type="button"
                          onClick={retryLast}
                          className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-[var(--color-text)]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Tentar de novo
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )
            )}
          </div>
        )}
      </div>

      <div className="border-t border-[var(--color-line)] bg-[var(--color-page)] px-3 pb-3 pt-2 md:rounded-b-2xl md:px-0">
        {showFollowUps ? (
          <div className="-mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FOLLOW_UPS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void send(s)}
                className="pressable shrink-0 rounded-full border border-[var(--color-line)] bg-[var(--color-card)] px-3 py-1.5 text-[13px] text-[var(--color-text)]"
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}
        <div className="flex items-end gap-2 rounded-[22px] border border-[var(--color-line)] bg-[var(--color-card)] p-1.5 pl-4 focus-within:border-[var(--color-text-3)]">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={listening ? "Ouvindo…" : "Pergunte ou diga um gasto…"}
            rows={1}
            enterKeyHint="send"
            className="max-h-[132px] min-h-[36px] flex-1 resize-none bg-transparent py-2 text-[15px] text-[var(--color-text)] outline-none placeholder:text-[var(--color-text-3)]"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
          />
          {canListen && !loading ? (
            <button
              type="button"
              onClick={toggleVoice}
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                listening ? "animate-pulse bg-[var(--color-expense)] text-white" : "text-[var(--color-text-2)] hover:bg-[var(--color-chip)]"
              )}
              aria-label={listening ? "Parar de ouvir" : "Falar"}
            >
              <Mic className="h-[18px] w-[18px]" />
            </button>
          ) : null}
          {loading ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-chip)] text-[var(--color-text)]"
              aria-label="Parar resposta"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void send()}
              disabled={!input.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] text-white transition-opacity disabled:opacity-30 dark:bg-[var(--color-pearl)] dark:text-[var(--color-ink)]"
              aria-label="Enviar"
            >
              <ArrowUp className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>
        <p className="mt-1.5 text-center text-[11px] text-[var(--color-text-3)]">
          A IA pode errar. Nada é gravado sem a sua confirmação.
        </p>
      </div>
    </div>
  );
}
