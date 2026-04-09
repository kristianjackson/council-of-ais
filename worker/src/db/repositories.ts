import type { ChatMessage, ModelName } from "../types/env";

export async function ensureConversation(db: D1Database, conversationId: string, userId = "anon-user") {
  await db
    .prepare(
      `INSERT INTO conversations (id, user_id, created_at, updated_at)
       VALUES (?1, ?2, unixepoch(), unixepoch())
       ON CONFLICT(id) DO UPDATE SET updated_at = unixepoch()`,
    )
    .bind(conversationId, userId)
    .run();
}

export async function insertMessage(
  db: D1Database,
  input: { conversationId: string; role: ChatMessage["role"]; content: string; model?: ModelName; tokensUsed?: number },
) {
  await db
    .prepare(
      `INSERT INTO messages (conversation_id, role, model, content, tokens_used, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, unixepoch())`,
    )
    .bind(input.conversationId, input.role, input.model ?? null, input.content, input.tokensUsed ?? null)
    .run();
}

export async function getSummary(db: D1Database, conversationId: string): Promise<string | null> {
  const row = await db.prepare(`SELECT summary FROM conversations WHERE id = ?1`).bind(conversationId).first<{ summary: string | null }>();
  return row?.summary ?? null;
}

export async function getRecentMessages(db: D1Database, conversationId: string, limit: number): Promise<ChatMessage[]> {
  const result = await db
    .prepare(
      `SELECT role, model, content
       FROM messages
       WHERE conversation_id = ?1 AND is_in_window = 1
       ORDER BY created_at ASC
       LIMIT ?2`,
    )
    .bind(conversationId, limit)
    .all<ChatMessage>();

  return result.results;
}

export async function logRoutingDecision(
  db: D1Database,
  input: {
    conversationId: string;
    promptExcerpt: string;
    method: "semantic" | "llm_fallback" | "user_override" | "bulk";
    chosenModel: string;
    confidenceScore?: number;
    vectorCluster?: string;
    llmReasoning?: string;
  },
) {
  await db
    .prepare(
      `INSERT INTO routing_decisions
       (conversation_id, prompt_excerpt, method, chosen_model, confidence_score, vector_cluster, llm_reasoning, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, unixepoch())`,
    )
    .bind(
      input.conversationId,
      input.promptExcerpt,
      input.method,
      input.chosenModel,
      input.confidenceScore ?? null,
      input.vectorCluster ?? null,
      input.llmReasoning ?? null,
    )
    .run();
}

export async function getInWindowCount(db: D1Database, conversationId: string): Promise<number> {
  const row = await db
    .prepare(`SELECT COUNT(*) as count FROM messages WHERE conversation_id = ?1 AND is_in_window = 1`)
    .bind(conversationId)
    .first<{ count: number }>();

  return Number(row?.count ?? 0);
}

export async function getOldestInWindowMessages(db: D1Database, conversationId: string, limit: number) {
  const result = await db
    .prepare(
      `SELECT id, role, content
       FROM messages
       WHERE conversation_id = ?1 AND is_in_window = 1
       ORDER BY created_at ASC
       LIMIT ?2`,
    )
    .bind(conversationId, limit)
    .all<{ id: string; role: ChatMessage["role"]; content: string }>();
  return result.results;
}

export async function markMessagesOutOfWindow(db: D1Database, messageIds: string[]) {
  if (!messageIds.length) return;
  const placeholders = messageIds.map(() => "?").join(",");
  const stmt = db.prepare(`UPDATE messages SET is_in_window = 0 WHERE id IN (${placeholders})`).bind(...messageIds);
  await stmt.run();
}

export async function updateSummary(db: D1Database, conversationId: string, summary: string) {
  await db
    .prepare(`UPDATE conversations SET summary = ?1, summary_version = summary_version + 1, updated_at = unixepoch() WHERE id = ?2`)
    .bind(summary, conversationId)
    .run();
}

export async function upsertMemoryFacts(
  db: D1Database,
  input: { conversationId: string; factText: string; vectorizeId: string; importance?: number }[],
) {
  const statements = input.map((fact) =>
    db
      .prepare(
        `INSERT INTO memory_facts (conversation_id, fact_text, vectorize_id, importance, created_at)
         VALUES (?1, ?2, ?3, ?4, unixepoch())`,
      )
      .bind(fact.conversationId, fact.factText, fact.vectorizeId, fact.importance ?? 0.5),
  );

  await db.batch(statements);
}
