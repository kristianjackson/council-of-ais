import { callGeminiFlashRouter } from "../adapters/gemini";
import { logRoutingDecision } from "../db/repositories";
import type { Env, RouteDecision } from "../types/env";
import { embedPrompt, matchIntentCluster } from "./vectorize";

export async function routePrompt(
  env: Env,
  input: { prompt: string; conversationId: string; userOverride?: "claude" | "gpt4o" | "gemini" | "bulk" },
): Promise<RouteDecision> {
  if (input.userOverride === "bulk") {
    await logRoutingDecision(env.DB, {
      conversationId: input.conversationId,
      promptExcerpt: input.prompt.slice(0, 500),
      method: "bulk",
      chosenModel: "ALL",
    });
    return { model: "ALL", method: "bulk" };
  }

  if (input.userOverride) {
    await logRoutingDecision(env.DB, {
      conversationId: input.conversationId,
      promptExcerpt: input.prompt.slice(0, 500),
      method: "user_override",
      chosenModel: input.userOverride,
    });
    return { model: input.userOverride, method: "user_override" };
  }

  const embedding = await embedPrompt(env, input.prompt);
  const top = await matchIntentCluster(env, embedding);
  const threshold = Number(env.ROUTER_CONFIDENCE_THRESHOLD || "0.72");

  if (top && top.score >= threshold) {
    await logRoutingDecision(env.DB, {
      conversationId: input.conversationId,
      promptExcerpt: input.prompt.slice(0, 500),
      method: "semantic",
      chosenModel: top.recommendedModel,
      confidenceScore: top.score,
      vectorCluster: top.cluster,
    });

    return {
      model: top.recommendedModel,
      method: "semantic",
      confidence: top.score,
      cluster: top.cluster,
    };
  }

  const fallback = await callGeminiFlashRouter(input.prompt, env.GOOGLE_API_KEY);
  await logRoutingDecision(env.DB, {
    conversationId: input.conversationId,
    promptExcerpt: input.prompt.slice(0, 500),
    method: "llm_fallback",
    chosenModel: fallback.model,
    confidenceScore: top?.score ?? 0,
    vectorCluster: top?.cluster,
    llmReasoning: fallback.reason,
  });

  return {
    model: fallback.model,
    method: "llm_fallback",
    reason: fallback.reason,
    confidence: top?.score ?? 0,
    cluster: top?.cluster,
  };
}
