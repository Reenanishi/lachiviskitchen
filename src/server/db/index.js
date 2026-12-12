// Database access point. The whole app talks to a tiny D1-shaped interface and nothing else:
//
//   db.prepare(sql).bind(...values)  ->  statement
//   statement.first() | .all() | .run()
//   db.batch([statement, ...])        (runs atomically)
//
// Production: Cloudflare D1 binding (env.DB), which is SQLite.
// Local dev & tests: src/server/db/sqlite-node.js (node:sqlite) implements the same interface.
// To move to another SQLite host (Turso/libSQL, better-sqlite3, ...), add another adapter that
// implements this interface and pass it as env.DB. SQL stays plain SQLite (no D1-only features).
import { HttpError } from '../http.js';

/**
 * @typedef {object} Statement
 * @property {(...values: unknown[]) => Statement} bind
 * @property {(column?: string) => Promise<any | null>} first
 * @property {() => Promise<{ results: any[] }>} all
 * @property {() => Promise<{ success: boolean, meta: { changes: number, last_row_id: number } }>} run
 *
 * @typedef {object} Database
 * @property {(sql: string) => Statement} prepare
 * @property {(statements: Statement[]) => Promise<any[]>} batch
 */

/** @returns {Database} */
export function resolveDb(env) {
  const db = env.DB;
  if (!db || typeof db.prepare !== 'function' || typeof db.batch !== 'function') {
    throw new HttpError(500, 'Database binding "DB" is not configured');
  }
  return db;
}
