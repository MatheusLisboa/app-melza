import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { stepCountIs, streamText, tool } from "ai";
import { z } from "zod";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

/**
 * Valida as premissas do /api/ai/chat sobre o fullStream do AI SDK 7:
 * tool-call traz toolCallId/input, tool-result traz output, text-delta traz text.
 */
let server: Server;
let port = 0;
let call = 0;

function sse(res: import("node:http").ServerResponse, chunks: unknown[]) {
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  for (const c of chunks) res.write(`data: ${JSON.stringify(c)}\n\n`);
  res.end("data: [DONE]\n\n");
}
const base = { id: "c", object: "chat.completion.chunk", created: 0, model: "m" };

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      call++;
      if (call === 1) {
        sse(res, [
          { ...base, choices: [{ index: 0, delta: { role: "assistant", tool_calls: [{ index: 0, id: "t1", type: "function", function: { name: "createTransaction", arguments: "" } }] } }] },
          { ...base, choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '{"description":"iFood","amount":45,"confirm":false}' } }] } }] },
          { ...base, choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] },
        ]);
      } else {
        sse(res, [
          { ...base, choices: [{ index: 0, delta: { role: "assistant", content: "Confira " } }] },
          { ...base, choices: [{ index: 0, delta: { content: "e confirme." } }] },
          { ...base, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
        ]);
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  port = (server.address() as { port: number }).port;
});
afterAll(() => server.close());

describe("chat stream events", () => {
  it("emite status, confirm e texto na ordem", async () => {
    const model = createOpenAICompatible({ name: "proxy", baseURL: `http://127.0.0.1:${port}/v1` }).chatModel("m");
    const tools = {
      createTransaction: tool({
        description: "x",
        inputSchema: z.object({ description: z.string(), amount: z.number(), confirm: z.boolean() }),
        execute: async () => ({ needsConfirmation: true, previewId: "pv_123", preview: { amount: 45 } }),
      }),
    };
    const result = streamText({ model, prompt: "lança 45 ifood", tools, stopWhen: stepCountIs(3) });
    const events: unknown[] = [];
    const inputs = new Map<string, unknown>();
    for await (const part of result.fullStream) {
      if (part.type === "text-delta") events.push({ t: "text", v: part.text });
      else if (part.type === "tool-call") {
        inputs.set(part.toolCallId, part.input);
        events.push({ t: "status", tool: part.toolName });
      } else if (part.type === "tool-result") {
        const out = part.output as { needsConfirmation?: boolean; previewId?: string };
        if (out.needsConfirmation) events.push({ t: "confirm", previewId: out.previewId, input: inputs.get(part.toolCallId) });
      } else if (part.type === "error") throw part.error;
    }
    expect(events).toEqual([
      { t: "status", tool: "createTransaction" },
      { t: "confirm", previewId: "pv_123", input: { description: "iFood", amount: 45, confirm: false } },
      { t: "text", v: "Confira " },
      { t: "text", v: "e confirme." },
    ]);
  });
});
