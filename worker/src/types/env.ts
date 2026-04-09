export interface Env {
  DB: D1Database;
  VECTORIZE: VectorizeIndex;
  FACTS_VECTORIZE: VectorizeIndex;
  RAW_STREAMS: R2Bucket;
  AI: Ai;

  ANTHROPIC_API_KEY: string;
  OPENAI_API_KEY: string;
  GOOGLE_API_KEY: string;
  LANGFUSE_PUBLIC_KEY?: string;
  LANGFUSE_SECRET_KEY?: string;

  ROUTER_CONFIDENCE_THRESHOLD: string;
  SLIDING_WINDOW_SIZE: string;
  SUMMARY_TRIGGER_COUNT: string;
}

export type ModelName = "claude" | "gpt4o" | "gemini";

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
  model?: ModelName;
}

export interface SSEEnvelope {
  model: ModelName;
  delta: string;
  done: boolean;
  error?: string;
}

export interface RouteDecision {
  model: ModelName | "ALL";
  method: "semantic" | "llm_fallback" | "user_override" | "bulk";
  confidence?: number;
  cluster?: string;
  reason?: string;
}
