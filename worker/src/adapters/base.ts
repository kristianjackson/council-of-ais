import type { ChatMessage, Env, ModelName } from "../types/env";

export interface StreamContext {
  env: Env;
  model: ModelName;
  prompt: string;
  messages: ChatMessage[];
  system: string;
}

export type DeltaHandler = (delta: string) => void;

export interface ModelAdapter {
  stream(ctx: StreamContext, onDelta: DeltaHandler): Promise<void>;
}
