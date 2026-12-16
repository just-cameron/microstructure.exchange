CREATE TABLE IF NOT EXISTS winter2027_reviews (
  reviewer_id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  profile TEXT NOT NULL,
  response TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);
