import { getRecentMessages, getSummary } from "../db/repositories";
import type { ChatMessage, Env } from "../types/env";
import { embedPrompt, retrieveMemoryFacts } from "./vectorize";

export interface ContextPayload {
  system: string;
  messages: ChatMessage[];
}

export async function buildContextPayload(env: Env, conversationId: string, userPrompt: string): Promise<ContextPayload> {
  const summary = await getSummary(env.DB, conversationId);
  const windowSize = Number(env.SLIDING_WINDOW_SIZE || "20");
  const recentMessages = await getRecentMessages(env.DB, conversationId, windowSize);
  const embedding = await embedPrompt(env, userPrompt);
  const facts = await retrieveMemoryFacts(env, conversationId, embedding, 5);

  const factBlock = facts.length ? facts.map((f) => `- ${f.factText}`).join("\n") : "No specific facts retrieved for this query.";

  const system = `You are a helpful AI assistant in a multi-model council.

## Conversation Summary (older history)
${summary ?? "No summary yet — this is an early conversation."}

## Key Facts from Long-Term Memory
${factBlock}

## Instructions
- Build on summary and facts when relevant.
- Be concise but thorough.
- If uncertain, ask a clarifying question.`;

  return {
    system,
    messages: [...recentMessages, { role: "user", content: userPrompt }],
  };
}
