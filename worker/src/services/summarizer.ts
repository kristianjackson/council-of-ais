import { getInWindowCount, getOldestInWindowMessages, getSummary, markMessagesOutOfWindow, updateSummary } from "../db/repositories";
import type { Env } from "../types/env";

export async function maybeSummarizeConversation(env: Env, conversationId: string): Promise<void> {
  const trigger = Number(env.SUMMARY_TRIGGER_COUNT || "40");
  const count = await getInWindowCount(env.DB, conversationId);
  if (count < trigger) return;

  const oldMessages = await getOldestInWindowMessages(env.DB, conversationId, 20);
  if (!oldMessages.length) return;

  const existingSummary = await getSummary(env.DB, conversationId);

  // TODO: optionally switch to Claude SDK wrapper for richer guardrails.
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "anthropic-version": "2023-06-01",
      "x-api-key": env.ANTHROPIC_API_KEY,
    },
    body: JSON.stringify({
      model: "claude-3-5-sonnet-latest",
      max_tokens: 700,
      messages: [
        {
          role: "user",
          content: `Summarize conversation memory. Existing summary: ${existingSummary ?? "None"}\nNew turns:\n${oldMessages
            .map((m) => `${m.role}: ${m.content}`)
            .join("\n")}\nReturn concise factual summary under 400 words.`,
        },
      ],
    }),
  });

  if (!response.ok) return;
  const json = (await response.json()) as { content?: Array<{ text?: string }> };
  const newSummary = json.content?.[0]?.text;
  if (!newSummary) return;

  await markMessagesOutOfWindow(
    env.DB,
    oldMessages.map((m) => m.id),
  );
  await updateSummary(env.DB, conversationId, newSummary);
}
