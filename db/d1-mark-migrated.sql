-- Run AFTER db/d1-schema.sql when the schema was pasted into the D1 console instead of applied with wrangler.
-- Records the migrations as applied so a later `wrangler d1 migrations apply` does not try to re-run them.
-- Add one row per migration file that db/d1-schema.sql contains.
CREATE TABLE IF NOT EXISTS d1_migrations(
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0001_init.sql'), ('0002_seed_menu.sql');
