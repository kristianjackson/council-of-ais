import { z } from "zod";
import { handleChatRequest } from "./services/chat";
import type { Env } from "./types/env";

const chatSchema = z.object({
  prompt: z.string().min(1),
  conversationId: z.string().min(1),
  userOverride: z.enum(["claude", "gpt4o", "gemini", "bulk"]).optional(),
});

function json(data: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      ...init.headers,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET,POST,OPTIONS",
          "access-control-allow-headers": "content-type",
        },
      });
    }

    if (url.pathname === "/health") {
      return json({ ok: true, now: new Date().toISOString() });
    }

    if (url.pathname === "/dashboard" && request.method === "GET") {
      const [routing, dist] = await Promise.all([
        env.DB.prepare(
          `SELECT method, chosen_model, confidence_score, created_at
           FROM routing_decisions
           ORDER BY created_at DESC
           LIMIT 50`,
        ).all(),
        env.DB.prepare(
          `SELECT chosen_model, COUNT(*) as count
           FROM routing_decisions
           GROUP BY chosen_model`,
        ).all(),
      ]);

      return json({ routing: routing.results, modelDistribution: dist.results });
    }

    if (url.pathname === "/chat" && request.method === "POST") {
      const body = await request.json();
      const parsed = chatSchema.safeParse(body);
      if (!parsed.success) {
        return json({ error: "Invalid payload", issues: parsed.error.issues }, { status: 400 });
      }
      return handleChatRequest(env, parsed.data);
    }

    return json({ error: "Not found" }, { status: 404 });
  },

  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    // TODO: For MVP, scheduled summarization is mostly request-triggered.
    await env.DB.prepare(
      `UPDATE conversations
       SET updated_at = updated_at
       WHERE id IN (
         SELECT id FROM conversations
         ORDER BY updated_at DESC
         LIMIT 1
       )`,
    ).run();
    controller.noRetry();
  },
};
