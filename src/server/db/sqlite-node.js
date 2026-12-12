// Node-only SQLite adapter (node:sqlite) that implements the same interface as a Cloudflare D1 binding.
// Used for local development and tests. NEVER import this from code that is bundled into the Worker.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

function normalize(values) {
  return values.map((v) => {
    if (v === undefined) throw new Error('D1_TYPE_ERROR: undefined is not a valid SQL value, use null');
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v;
  });
}

const plain = (row) => (row ? { ...row } : null);

class Statement {
  constructor(sqlite, sql, values = []) {
    this.sqlite = sqlite;
    this.sql = sql;
    this.values = values;
  }

  bind(...values) {
    return new Statement(this.sqlite, this.sql, normalize(values));
  }

  async first(column) {
    const row = plain(this.sqlite.prepare(this.sql).get(...this.values));
    return row && column ? row[column] : row;
  }

  async all() {
    const results = this.sqlite.prepare(this.sql).all(...this.values).map(plain);
    return { success: true, results, meta: { changes: 0 } };
  }

  async run() {
    const info = this.sqlite.prepare(this.sql).run(...this.values);
    return { success: true, results: [], meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
  }
}

export class SqliteDatabase {
  /** @param {string} file path to a database file, or ':memory:' */
  constructor(file = ':memory:') {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.sqlite = new DatabaseSync(file);
    this.sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  }

  prepare(sql) {
    return new Statement(this.sqlite, sql);
  }

  /** Atomic, like D1.batch(): all statements succeed or none are applied. */
  async batch(statements) {
    const out = [];
    this.sqlite.exec('BEGIN');
    try {
      for (const s of statements) out.push(s.sql.trim().match(/^(select|with)\b/i) ? await s.all() : await s.run());
      this.sqlite.exec('COMMIT');
    } catch (err) {
      this.sqlite.exec('ROLLBACK');
      throw err;
    }
    return out;
  }

  exec(sql) {
    this.sqlite.exec(sql);
  }

  close() {
    this.sqlite.close();
  }
}

/** Applies migrations/*.sql in order. Tracks them in `d1_migrations`, the same table wrangler uses. */
export function migrate(db, migrationsDir) {
  db.exec('CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  const applied = new Set(db.sqlite.prepare('SELECT name FROM d1_migrations').all().map((r) => r.name));
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  const ran = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    db.exec('BEGIN');
    try {
      db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
      db.sqlite.prepare('INSERT INTO d1_migrations (name) VALUES (?)').run(file);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`Migration ${file} failed: ${err.message}`);
    }
    ran.push(file);
  }
  return ran;
}
