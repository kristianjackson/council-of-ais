import { modelAdapters } from "../adapters";
import { ensureConversation, insertMessage } from "../db/repositories";
import type { Env, ModelName, SSEEnvelope } from "../types/env";
import { closeSpan, openSpan } from "../utils/observability";
import { withRetry } from "../utils/retry";
import { doneSSE, formatSSE } from "../utils/sse";
import { buildContextPayload } from "./context";
import { extractAndStoreFacts } from "./facts";
import { routePrompt } from "./router";
import { maybeSummarizeConversation } from "./summarizer";

async function streamSingleModel(
  env: Env,
  model: ModelName,
  context: Awaited<ReturnType<typeof buildContextPayload>>,
  prompt: string,
  stream: TransformStream<Uint8Array, Uint8Array>,
): Promise<string> {
  const writer = stream.writable.getWriter();
  let aggregated = "";

  try {
    await withRetry(async () => {
      await modelAdapters[model].stream({ env, model, prompt, ...context }, async (delta) => {
        aggregated += delta;
        const payload: SSEEnvelope = { model, delta, done: false };
        await writer.write(formatSSE(payload));
      });
    });

    await writer.write(formatSSE({ model, delta: "", done: true }));
  } catch (error) {
    await writer.write(
      formatSSE({
        model,
        delta: "",
        done: true,
        error: error instanceof Error ? error.message : "Unknown model error",
      }),
    );
  }

  await writer.releaseLock();
  return aggregated;
}

async function fanOutBulk(
  env: Env,
  context: Awaited<ReturnType<typeof buildContextPayload>>,
  prompt: string,
  stream: TransformStream<Uint8Array, Uint8Array>,
): Promise<Record<ModelName, string>> {
  const outputs: Record<ModelName, string> = { claude: "", gpt4o: "", gemini: "" };

  for (const model of ["claude", "gpt4o", "gemini"] as const) {
    outputs[model] = await streamSingleModel(env, model, context, prompt, stream);
  }

  return outputs;
}

export async function handleChatRequest(
  env: Env,
  request: { prompt: string; conversationId: string; userOverride?: "claude" | "gpt4o" | "gemini" | "bulk" },
): Promise<Response> {
  const span = openSpan("chat.request");
  await ensureConversation(env.DB, request.conversationId);
  await insertMessage(env.DB, { conversationId: request.conversationId, role: "user", content: request.prompt });

  const outputStream = new TransformStream<Uint8Array, Uint8Array>();
  const writer = outputStream.writable.getWriter();
  await writer.releaseLock();

  const run = async () => {
    try {
      const decision = await routePrompt(env, request);
      const context = await buildContextPayload(env, request.conversationId, request.prompt);

      if (decision.model === "ALL") {
        const outputs = await fanOutBulk(env, context, request.prompt, outputStream);

        for (const [model, content] of Object.entries(outputs) as Array<[ModelName, string]>) {
          if (!content) continue;
          await insertMessage(env.DB, {
            conversationId: request.conversationId,
            role: "assistant",
            content,
            model,
          });
          await extractAndStoreFacts(env, request.conversationId, content);
        }
      } else {
        const content = await streamSingleModel(env, decision.model, context, request.prompt, outputStream);
        if (content) {
          await insertMessage(env.DB, {
            conversationId: request.conversationId,
            role: "assistant",
            content,
            model: decision.model,
          });
          await extractAndStoreFacts(env, request.conversationId, content);
        }
      }

      await maybeSummarizeConversation(env, request.conversationId);
      await closeSpan(env, span, "ok", {
        conversationId: request.conversationId,
      });
    } catch (error) {
      const errWriter = outputStream.writable.getWriter();
      await errWriter.write(
        formatSSE({
          model: "claude",
          delta: "",
          done: true,
          error: error instanceof Error ? error.message : "Unhandled error",
        }),
      );
      await errWriter.releaseLock();
      await closeSpan(env, span, "error", {
        error: error instanceof Error ? error.message : "unknown",
      });
    } finally {
      const doneWriter = outputStream.writable.getWriter();
      await doneWriter.write(doneSSE());
      await doneWriter.close();

      // Persist raw stream envelope to R2 (MVP observability artifact).
      await env.RAW_STREAMS.put(
        `streams/${request.conversationId}/${Date.now()}.ndjson`,
        JSON.stringify({ conversationId: request.conversationId, prompt: request.prompt }),
      );
    }
  };

  run().catch(() => {
    // no-op, stream lifecycle is handled in run().
  });

  return new Response(outputStream.readable, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
