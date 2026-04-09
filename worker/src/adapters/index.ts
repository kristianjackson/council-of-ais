import type { ModelName } from "../types/env";
import type { ModelAdapter } from "./base";
import { claudeAdapter } from "./claude";
import { geminiAdapter } from "./gemini";
import { openAIAdapter } from "./openai";

export const modelAdapters: Record<ModelName, ModelAdapter> = {
  claude: claudeAdapter,
  gpt4o: openAIAdapter,
  gemini: geminiAdapter,
};
