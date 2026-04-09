import { upsertMemoryFacts } from "../db/repositories";
import type { Env } from "../types/env";
import { embedPrompt, upsertMemoryFactEmbeddings } from "./vectorize";

interface ExtractedFact {
  fact: string;
  importance: number;
}

async function extractFacts(env: Env, text: string): Promise<ExtractedFact[]> {
  // TODO: switch to structured output via provider-specific JSON mode.
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${env.GOOGLE_API_KEY}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Extract up to 5 long-term memory facts from assistant response. JSON only: [{"fact":"...","importance":0-1}]. Text: ${text}`,
              },
            ],
          },
        ],
      }),
    },
  );

  if (!response.ok) return [];
  const json = (await response.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const raw = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";

  try {
    const parsed = JSON.parse(raw) as ExtractedFact[];
    return parsed.filter((p) => p.fact?.trim());
  } catch {
    return [];
  }
}

export async function extractAndStoreFacts(env: Env, conversationId: string, assistantText: string): Promise<void> {
  const facts = await extractFacts(env, assistantText);
  if (!facts.length) return;

  const embeddings = await Promise.all(
    facts.map(async (fact) => ({
      ...fact,
      vectorizeId: crypto.randomUUID(),
      embedding: await embedPrompt(env, fact.fact),
    })),
  );

  await upsertMemoryFactEmbeddings(
    env,
    embeddings.map((fact) => ({
      conversationId,
      factText: fact.fact,
      vectorizeId: fact.vectorizeId,
      embedding: fact.embedding,
    })),
  );

  await upsertMemoryFacts(
    env.DB,
    embeddings.map((fact) => ({
      conversationId,
      factText: fact.fact,
      vectorizeId: fact.vectorizeId,
      importance: fact.importance,
    })),
  );
}
