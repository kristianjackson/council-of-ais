import type { Env, ModelName } from "../types/env";

export interface IntentMatch {
  score: number;
  recommendedModel: ModelName;
  cluster?: string;
}

export async function embedPrompt(env: Env, text: string): Promise<number[]> {
  const res = await env.AI.run("@cf/baai/bge-base-en-v1.5", { text });
  const values = (res as { data?: number[][] }).data?.[0];
  if (!values) throw new Error("Embedding failed");
  return values;
}

export async function matchIntentCluster(env: Env, embedding: number[]): Promise<IntentMatch | null> {
  const res = await env.VECTORIZE.query(embedding, {
    topK: 1,
    returnMetadata: true,
    namespace: "intent-clusters",
  });

  const match = res.matches?.[0];
  if (!match) return null;

  const metadata = (match.metadata ?? {}) as { recommended_model?: ModelName; cluster?: string };
  if (!metadata.recommended_model) return null;

  return {
    score: match.score,
    recommendedModel: metadata.recommended_model,
    cluster: metadata.cluster,
  };
}

export async function retrieveMemoryFacts(env: Env, conversationId: string, embedding: number[], topK = 5) {
  const res = await env.FACTS_VECTORIZE.query(embedding, {
    topK,
    namespace: `facts-${conversationId}`,
    returnMetadata: true,
  });

  return (res.matches ?? []).map((m) => ({
    factText: ((m.metadata ?? {}) as { fact_text?: string }).fact_text ?? "",
    score: m.score,
  }));
}

export async function upsertMemoryFactEmbeddings(
  env: Env,
  input: { conversationId: string; factText: string; vectorizeId: string; embedding: number[] }[],
) {
  if (!input.length) return;
  await env.FACTS_VECTORIZE.upsert(
    input.map((fact) => ({
      id: fact.vectorizeId,
      values: fact.embedding,
      namespace: `facts-${fact.conversationId}`,
      metadata: { fact_text: fact.factText },
    })),
  );
}
