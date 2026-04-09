export type ModelName = "claude" | "gpt4o" | "gemini";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  model?: ModelName;
}

export interface SSEChunk {
  model: ModelName;
  delta: string;
  done: boolean;
  error?: string;
}

export interface ChatRequest {
  prompt: string;
  conversationId: string;
  userOverride?: ModelName | "bulk";
}
