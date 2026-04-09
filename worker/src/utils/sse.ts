import type { SSEEnvelope } from "../types/env";

const encoder = new TextEncoder();

export function formatSSE(data: SSEEnvelope): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(data)}\n\n`);
}

export function doneSSE(): Uint8Array {
  return encoder.encode("data: [DONE]\n\n");
}
