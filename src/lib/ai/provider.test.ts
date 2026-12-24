import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { generateText } from "ai";
import { getAiLanguageModel, normalizeBaseUrl, samplingFor } from "./provider";

let server: Server;
let port = 0;
const seen: { url?: string; auth?: string; body?: Record<string, unknown> }[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(raw || "{}") });
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          id: "x",
          object: "chat.completion",
          created: 0,
          model: "m",
          choices: [{ index: 0, message: { role: "assistant", content: "olá" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        })
      );
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  port = (server.address() as { port: number }).port;
});
afterAll(() => server.close());

const KEYS = ["AI_PROVIDER", "AI_BASE_URL", "AI_API_KEY", "AI_MODEL_CHAT", "AI_MODEL_FAST", "AI_MODEL_VISION", "GROQ_API_KEY"];
afterEach(() => {
  for (const k of KEYS) delete process.env[k];
  seen.length = 0;
});

describe("AI provider proxy", () => {
  it("exige base URL e modelo", () => {
    process.env.AI_PROVIDER = "proxy";
    const ai = getAiLanguageModel("chat");
    expect(ai.ok).toBe(false);
  });

  it("chama o proxy com chave, modelo por finalidade e sem temperature para Claude", async () => {
    process.env.AI_PROVIDER = "proxy";
    process.env.AI_BASE_URL = `http://127.0.0.1:${port}/v1/`;
    process.env.AI_API_KEY = "test-key";
    process.env.AI_MODEL_CHAT = "claude-opus-5-5";
    process.env.AI_MODEL_FAST = "claude-haiku-5-5";

    const ai = getAiLanguageModel("chat");
    if (!ai.ok) throw new Error(ai.error);
    expect(ai.provider).toBe("proxy");
    const r = await generateText({ model: ai.model, prompt: "oi", ...samplingFor(ai, 0.2) });
    expect(r.text).toBe("olá");
    expect(seen[0].url).toBe("/v1/chat/completions");
    expect(seen[0].auth).toBe("Bearer test-key");
    expect(seen[0].body?.model).toBe("claude-opus-5-5");
    expect(seen[0].body).not.toHaveProperty("temperature");

    const fast = getAiLanguageModel("categorize");
    const vision = getAiLanguageModel("vision");
    expect(fast.ok && fast.modelId).toBe("claude-haiku-5-5");
    expect(vision.ok && vision.modelId).toBe("claude-haiku-5-5");
  });

  it("mantém temperature para modelos que aceitam", async () => {
    process.env.AI_PROVIDER = "proxy";
    process.env.AI_BASE_URL = `http://127.0.0.1:${port}/v1`;
    process.env.AI_MODEL_CHAT = "llama3.1";
    const ai = getAiLanguageModel("chat");
    if (!ai.ok) throw new Error(ai.error);
    await generateText({ model: ai.model, prompt: "oi", ...samplingFor(ai, 0.2) });
    expect(seen[0].body?.temperature).toBe(0.2);
    expect(seen[0].auth).toBeUndefined();
  });

  it("normaliza AI_BASE_URL colado com /models ou /chat/completions", () => {
    expect(normalizeBaseUrl("https://p.example/v1/models")).toBe("https://p.example/v1");
    expect(normalizeBaseUrl("https://p.example/v1/models/")).toBe("https://p.example/v1");
    expect(normalizeBaseUrl("https://p.example/v1/chat/completions")).toBe("https://p.example/v1");
    expect(normalizeBaseUrl("https://p.example/v1/")).toBe("https://p.example/v1");
    expect(normalizeBaseUrl("https://p.example/api/openai/v1")).toBe("https://p.example/api/openai/v1");
  });

  it("chama /v1/chat/completions mesmo com base em /models", async () => {
    process.env.AI_PROVIDER = "proxy";
    process.env.AI_BASE_URL = `http://127.0.0.1:${port}/v1/models`;
    process.env.AI_MODEL_CHAT = "m";
    const ai = getAiLanguageModel("chat");
    if (!ai.ok) throw new Error(ai.error);
    await generateText({ model: ai.model, prompt: "oi" });
    expect(seen[0].url).toBe("/v1/chat/completions");
  });

  it("auto prefere o proxy configurado", () => {
    process.env.AI_PROVIDER = "auto";
    process.env.GROQ_API_KEY = "g";
    process.env.AI_BASE_URL = "http://x/v1";
    process.env.AI_MODEL_CHAT = "m";
    const ai = getAiLanguageModel("chat");
    expect(ai.ok && ai.provider).toBe("proxy");
  });
});
