import type { Env } from "../types/env";

export interface TraceSpan {
  id: string;
  name: string;
  startedAt: number;
}

export function openSpan(name: string): TraceSpan {
  return {
    id: crypto.randomUUID(),
    name,
    startedAt: Date.now(),
  };
}

export async function closeSpan(env: Env, span: TraceSpan, status: "ok" | "error", metadata: Record<string, unknown> = {}) {
  if (!env.LANGFUSE_PUBLIC_KEY || !env.LANGFUSE_SECRET_KEY) {
    return;
  }

  // TODO: Replace with real Langfuse ingestion endpoint wiring.
  await Promise.resolve({
    span,
    status,
    metadata,
    durationMs: Date.now() - span.startedAt,
  });
}
