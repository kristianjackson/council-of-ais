import type { ModelAdapter, StreamContext } from "./base";

async function streamGemini(ctx: StreamContext, model: "gemini-1.5-pro" | "gemini-1.5-flash", onDelta: (delta: string) => void) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${ctx.env.GOOGLE_API_KEY}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: ctx.system }] },
        contents: ctx.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      }),
    },
  );

  if (!response.ok) throw new Error(`Gemini request failed: ${response.status}`);
  if (!response.body) return;

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";

    for (const event of events) {
      const line = event.split("\n").find((l) => l.startsWith("data:"));
      if (!line) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      const parsed = JSON.parse(payload) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const delta = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
      if (delta) onDelta(delta);
    }
  }
}

export const geminiAdapter: ModelAdapter = {
  async stream(ctx, onDelta) {
    await streamGemini(ctx, "gemini-1.5-pro", onDelta);
  },
};

export async function callGeminiFlashRouter(prompt: string, apiKey: string): Promise<{ model: "claude" | "gpt4o" | "gemini"; reason: string }> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Choose model: claude (reasoning/code), gpt4o (creative), gemini (long-context). Return JSON only: {"model":"claude|gpt4o|gemini","reason":"..."}. Prompt: ${prompt}`,
              },
            ],
          },
        ],
      }),
    },
  );

  if (!response.ok) throw new Error(`Gemini router failed: ${response.status}`);
  const json = (await response.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";

  try {
    return JSON.parse(text);
  } catch {
    // TODO: improve guardrail parsing for non-JSON responses.
    return { model: "claude", reason: "fallback parse failure" };
  }
}
