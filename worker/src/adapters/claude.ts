import type { ModelAdapter } from "./base";
import { readEventStream } from "./shared";

export const claudeAdapter: ModelAdapter = {
  async stream(ctx, onDelta) {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "anthropic-version": "2023-06-01",
        "x-api-key": ctx.env.ANTHROPIC_API_KEY,
      },
      body: JSON.stringify({
        model: "claude-3-5-sonnet-latest",
        stream: true,
        max_tokens: 2048,
        system: ctx.system,
        messages: ctx.messages.map((m) => ({ role: m.role, content: m.content })),
      }),
    });

    if (!response.ok) throw new Error(`Claude request failed: ${response.status}`);

    await readEventStream(response, (payload) => {
      const evt = JSON.parse(payload) as { type?: string; delta?: { text?: string } };
      if (evt.type === "content_block_delta" && evt.delta?.text) {
        onDelta(evt.delta.text);
      }
    });
  },
};
