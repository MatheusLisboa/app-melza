import { createGroq } from "@ai-sdk/groq";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";

export type AiProviderId = "groq" | "openai" | "proxy";
export type AiPurpose = "chat" | "categorize" | "vision";

type Result =
  | {
      ok: true;
      provider: AiProviderId;
      model: LanguageModel;
      modelId: string;
      /** Envie temperature só quando o modelo aceita (Claude atual rejeita). */
      supportsTemperature: boolean;
    }
  | { ok: false; code: "MISSING_API_KEY" | "MISSING_CONFIG"; error: string };

const env = (k: string) => process.env[k]?.trim() || undefined;

/**
 * Normaliza AI_BASE_URL para a raiz da API (…/v1). Aceita enganos comuns:
 * colar a URL de /models ou de /chat/completions.
 */
export function normalizeBaseUrl(url: string): string {
  let u = url.trim().replace(/\/+$/, "");
  u = u.replace(/\/(chat\/completions|completions|models|responses)$/i, "");
  return u.replace(/\/+$/, "");
}

/**
 * Modelo por finalidade. Sobrescreva com:
 * - AI_MODEL_CHAT   — chat, resumo do mês, leitura de fatura PDF
 * - AI_MODEL_FAST   — categorização (barata e rápida)
 * - AI_MODEL_VISION — foto de boleto/nota (precisa aceitar imagem); cai no FAST
 */
function modelFor(purpose: AiPurpose, defaults: Record<AiPurpose, string>): string {
  if (purpose === "chat") return env("AI_MODEL_CHAT") ?? defaults.chat;
  if (purpose === "vision")
    return env("AI_MODEL_VISION") ?? env("AI_VISION_MODEL") ?? env("AI_MODEL_FAST") ?? defaults.vision;
  return env("AI_MODEL_FAST") ?? defaults.categorize;
}

/** Modelos Claude e família "o"/gpt-5 da OpenAI recusam temperature. */
function acceptsTemperature(modelId: string): boolean {
  const id = modelId.toLowerCase();
  if (env("AI_TEMPERATURE") === "off") return false;
  return !/claude|anthropic|(^|\/)o\d|gpt-5/.test(id);
}

/**
 * Provider de IA (AI_PROVIDER):
 * - `groq` (padrão) — Groq nativo
 * - `openai` — OpenAI
 * - `proxy` — qualquer endpoint compatível com OpenAI (LiteLLM, OpenRouter,
 *   Ollama, vLLM…): AI_BASE_URL + AI_API_KEY + AI_MODEL_CHAT
 * - `auto` — proxy se configurado, senão Groq, senão OpenAI
 */
export function getAiLanguageModel(purpose: AiPurpose = "chat"): Result {
  const mode = (env("AI_PROVIDER") ?? "groq").toLowerCase();
  const groqKey = env("GROQ_API_KEY");
  const openaiKey = env("OPENAI_API_KEY");
  const proxyUrl = env("AI_BASE_URL");

  const groqModel = (): Result => {
    const modelId = modelFor(purpose, {
      chat: "llama-3.3-70b-versatile",
      categorize: "llama-3.1-8b-instant",
      vision: "meta-llama/llama-4-scout-17b-16e-instruct",
    });
    return {
      ok: true,
      provider: "groq",
      modelId,
      model: createGroq({ apiKey: groqKey! })(modelId) as LanguageModel,
      supportsTemperature: acceptsTemperature(modelId),
    };
  };

  const openaiModel = (): Result => {
    const modelId = modelFor(purpose, { chat: "gpt-4o-mini", categorize: "gpt-4o-mini", vision: "gpt-4o-mini" });
    return {
      ok: true,
      provider: "openai",
      modelId,
      model: createOpenAI({ apiKey: openaiKey! })(modelId) as LanguageModel,
      supportsTemperature: acceptsTemperature(modelId),
    };
  };

  const proxyModel = (): Result => {
    const chat = env("AI_MODEL_CHAT");
    if (!proxyUrl || !chat) {
      return {
        ok: false,
        code: "MISSING_CONFIG",
        error: "AI_PROVIDER=proxy exige AI_BASE_URL e AI_MODEL_CHAT (e AI_API_KEY se o proxy pedir).",
      };
    }
    const modelId = modelFor(purpose, { chat, categorize: chat, vision: chat });
    const provider = createOpenAICompatible({
      name: "proxy",
      baseURL: normalizeBaseUrl(proxyUrl),
      apiKey: env("AI_API_KEY"),
      includeUsage: true,
      // json_schema nativo só se o proxy/modelo suportar; senão usa JSON mode
      supportsStructuredOutputs: env("AI_STRUCTURED_OUTPUTS") === "true",
    });
    return {
      ok: true,
      provider: "proxy",
      modelId,
      model: provider.chatModel(modelId) as LanguageModel,
      supportsTemperature: acceptsTemperature(modelId),
    };
  };

  if (mode === "proxy") return proxyModel();

  if (mode === "openai") {
    if (!openaiKey) {
      return { ok: false, code: "MISSING_API_KEY", error: "AI_PROVIDER=openai, mas OPENAI_API_KEY não está configurada." };
    }
    return openaiModel();
  }

  if (mode === "auto") {
    if (proxyUrl && env("AI_MODEL_CHAT")) return proxyModel();
    if (groqKey) return groqModel();
    if (openaiKey) return openaiModel();
    return {
      ok: false,
      code: "MISSING_API_KEY",
      error: "Configure AI_BASE_URL + AI_MODEL_CHAT (proxy), GROQ_API_KEY ou OPENAI_API_KEY.",
    };
  }

  if (!groqKey) {
    return {
      ok: false,
      code: "MISSING_API_KEY",
      error:
        "Configure GROQ_API_KEY no .env.local e na Vercel (Settings → Environment Variables), ou use AI_PROVIDER=proxy.",
    };
  }
  return groqModel();
}

/** Spread em generateText: `...samplingFor(ai, 0.2)`. */
export function samplingFor(
  ai: { supportsTemperature: boolean },
  temperature: number
): { temperature?: number } {
  return ai.supportsTemperature ? { temperature } : {};
}
