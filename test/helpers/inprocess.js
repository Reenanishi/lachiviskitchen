// Runs the real API handler in-process against an in-memory SQLite database (no servers, no Cloudflare tooling).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi } from '../../src/server/app.js';
import { SqliteDatabase, migrate } from '../../src/server/db/sqlite-node.js';

const migrationsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');

export const baseEnv = {
  SITE_NAME: "La Chivis's Kitchen",
  SITE_TIMEZONE: 'America/Los_Angeles',
  OWNER_PHONE: '15555550123',
  OWNER_EMAIL: 'owner@example.com',
  CONVERSATION_SLOTS: '09:00,10:00,11:00,13:00,14:00,15:00,16:00,17:00',
  CONVERSATION_DAYS: '1,2,3,4,5,6',
  CATERING_MIN_LEAD_DAYS: '3',
  BOOKING_MAX_AHEAD_DAYS: '120',
  MAIL_PROVIDER: 'none',
};

export function createTestApp() {
  const db = new SqliteDatabase(':memory:');
  migrate(db, migrationsDir);
  const env = { ...baseEnv, DB: db };
  const pending = [];
  const fetchApi = async (url, init) => {
    const res = await handleApi(new Request(url, init), env, { waitUntil: (p) => pending.push(p) });
    await Promise.allSettled(pending.splice(0));
    return res;
  };
  return { db, env, fetch: fetchApi, base: 'http://localhost' };
}
