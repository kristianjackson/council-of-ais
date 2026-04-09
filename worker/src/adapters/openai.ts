import type { ModelAdapter } from "./base";
import { readEventStream } from "./shared";

export const openAIAdapter: ModelAdapter = {
  async stream(ctx, onDelta) {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${ctx.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o",
        stream: true,
        messages: [{ role: "system", content: ctx.system }, ...ctx.messages.map((m) => ({ role: m.role, content: m.content }))],
      }),
    });

    if (!response.ok) throw new Error(`OpenAI request failed: ${response.status}`);

    await readEventStream(response, (payload) => {
      const evt = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: string } }> };
      const delta = evt.choices?.[0]?.delta?.content;
      if (delta) onDelta(delta);
    });
  },
};
