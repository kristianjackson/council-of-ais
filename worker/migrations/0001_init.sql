-- USERS
CREATE TABLE IF NOT EXISTS users (
  id           TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  email        TEXT UNIQUE,
  display_name TEXT,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch()),
  settings     TEXT DEFAULT '{}'
);

-- CONVERSATIONS
CREATE TABLE IF NOT EXISTS conversations (
  id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           TEXT,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at      INTEGER NOT NULL DEFAULT (unixepoch()),
  summary         TEXT,
  summary_version INTEGER DEFAULT 0
);

-- MESSAGES
CREATE TABLE IF NOT EXISTS messages (
  id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
  model           TEXT,
  content         TEXT NOT NULL,
  tokens_used     INTEGER,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch()),
  is_in_window    INTEGER DEFAULT 1
);

-- ROUTING DECISIONS
CREATE TABLE IF NOT EXISTS routing_decisions (
  id               TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  conversation_id  TEXT REFERENCES conversations(id),
  message_id       TEXT REFERENCES messages(id),
  prompt_excerpt   TEXT NOT NULL,
  method           TEXT NOT NULL CHECK(method IN ('semantic','llm_fallback','user_override','bulk')),
  chosen_model     TEXT NOT NULL,
  confidence_score REAL,
  vector_cluster   TEXT,
  llm_reasoning    TEXT,
  was_correct      INTEGER,
  created_at       INTEGER NOT NULL DEFAULT (unixepoch())
);

-- MEMORY FACTS
CREATE TABLE IF NOT EXISTS memory_facts (
  id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  fact_text       TEXT NOT NULL,
  vectorize_id    TEXT,
  importance      REAL DEFAULT 0.5,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch()),
  last_retrieved  INTEGER
);

CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_routing_conv ON routing_decisions(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_facts_conv ON memory_facts(conversation_id, importance DESC);
