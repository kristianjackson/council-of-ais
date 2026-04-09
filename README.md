# Council of AIs (MVP)

Cloudflare-native multi-model chat MVP with semantic routing, streaming SSE, and layered memory.

## Repo Structure

- `apps/web` – Next.js + Tailwind frontend chat UI
- `worker` – Cloudflare Worker API + routing + model adapters
- `worker/migrations` – D1 schema migrations

## Run and Deploy

1. Install dependencies:
   ```bash
   npm install
   ```
2. Frontend dev server:
   ```bash
   npm run dev:web
   ```
3. Worker local dev:
   ```bash
   npm run dev:worker
   ```
4. Apply local D1 migration:
   ```bash
   npm --workspace @council/worker run d1:migrate
   ```
5. Deploy worker:
   ```bash
   npm run deploy:worker
   ```

## Missing Secrets / Bindings Checklist

- [ ] `ANTHROPIC_API_KEY`
- [ ] `OPENAI_API_KEY`
- [ ] `GOOGLE_API_KEY`
- [ ] `LANGFUSE_PUBLIC_KEY` (optional for now)
- [ ] `LANGFUSE_SECRET_KEY` (optional for now)
- [ ] Replace `TODO_DATABASE_ID` in `worker/wrangler.toml`
- [ ] Ensure Vectorize indexes exist: `council-intents`, `council-facts`
- [ ] Ensure R2 bucket exists: `council-raw-streams`
- [ ] Set `NEXT_PUBLIC_WORKER_URL` in `apps/web/.env.local`

## Next Implementation Priorities

1. Harden provider JSON parsing (router and fact extraction) with strict schema validation.
2. Add auth/session binding for real users and remove anonymous default user path.
3. Improve bulk mode to parallel fan-out with interleaved stream fairness.
4. Add token accounting per provider and persist `tokens_used` accurately.
5. Wire real Langfuse traces and dashboard charts (token usage + latency + errors).
6. Add test coverage for router thresholds, context assembly, and SSE formatting.
