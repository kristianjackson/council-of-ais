"use client";

import { useMemo, useState } from "react";
import { streamChat } from "@/lib/sse";
import type { ModelName, SSEChunk } from "@/types/chat";

const MODELS: Array<ModelName | "bulk"> = ["claude", "gpt4o", "gemini", "bulk"];

type DraftResponses = Record<ModelName, string>;

const initResponses = (): DraftResponses => ({ claude: "", gpt4o: "", gemini: "" });

export function ChatPanel() {
  const [prompt, setPrompt] = useState("");
  const [conversationId, setConversationId] = useState(() => crypto.randomUUID());
  const [modelOverride, setModelOverride] = useState<ModelName | "bulk" | "">("");
  const [responses, setResponses] = useState<DraftResponses>(initResponses);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleModels = useMemo<ModelName[]>(() => {
    if (modelOverride === "claude" || modelOverride === "gpt4o" || modelOverride === "gemini") {
      return [modelOverride];
    }
    return ["claude", "gpt4o", "gemini"];
  }, [modelOverride]);

  const applyChunk = (chunk: SSEChunk) => {
    setResponses((prev) => ({
      ...prev,
      [chunk.model]: `${prev[chunk.model]}${chunk.delta}`,
    }));

    if (chunk.error) {
      setError(chunk.error);
    }
  };

  const submit = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    setResponses(initResponses());

    try {
      await streamChat(
        process.env.NEXT_PUBLIC_WORKER_URL ? `${process.env.NEXT_PUBLIC_WORKER_URL}/chat` : "/api/placeholder",
        {
          prompt,
          conversationId,
          userOverride: modelOverride || undefined,
        },
        applyChunk,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown stream error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 p-6">
      <header className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h1 className="text-2xl font-semibold">Council of AIs</h1>
        <p className="text-sm text-slate-400">Multi-model chat with semantic routing + fallback.</p>
      </header>

      <section className="grid gap-4 rounded-xl border border-slate-800 bg-slate-900 p-4 md:grid-cols-[1fr_auto]">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask something..."
          className="min-h-28 rounded border border-slate-700 bg-slate-950 p-3 text-sm outline-none focus:border-indigo-400"
        />
        <div className="flex flex-col gap-2">
          <select
            value={modelOverride}
            onChange={(e) => setModelOverride(e.target.value as ModelName | "bulk" | "")}
            className="rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="">Auto route</option>
            {MODELS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <button
            onClick={submit}
            disabled={loading}
            className="rounded bg-indigo-500 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
          >
            {loading ? "Streaming..." : "Send"}
          </button>
          <button
            onClick={() => setConversationId(crypto.randomUUID())}
            className="rounded border border-slate-700 px-4 py-2 text-xs text-slate-300"
          >
            New Conversation
          </button>
        </div>
      </section>

      {error && <div className="rounded border border-rose-800 bg-rose-950 p-3 text-sm text-rose-300">{error}</div>}

      <section className="grid gap-4 md:grid-cols-3">
        {visibleModels.map((model) => (
          <article key={model} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h2 className="mb-2 text-sm font-semibold uppercase text-slate-300">{model}</h2>
            <pre className="whitespace-pre-wrap text-sm text-slate-200">{responses[model] || "Waiting for stream..."}</pre>
          </article>
        ))}
      </section>
    </main>
  );
}
