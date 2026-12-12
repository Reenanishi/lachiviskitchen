// Fixed-window rate limiter backed by D1 (no extra paid service needed).
// For stronger protection also add a Cloudflare WAF rate-limiting rule on /api/auth/* (see README).
import { HttpError } from '../http.js';

/**
 * @param {D1Database} db
 * @param {string} key   e.g. `login:ip:1.2.3.4`
 * @param {number} limit max hits per window
 * @param {number} windowSeconds
 */
export async function rateLimit(db, key, limit, windowSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const cutoff = now - windowSeconds;
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_start <= ?3 THEN 1 ELSE count + 1 END,
         window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END
       RETURNING count, window_start`,
    )
    .bind(key.slice(0, 200), now, cutoff)
    .first();
  if (row.count > limit) {
    const retryAfter = Math.max(1, row.window_start + windowSeconds - now);
    const err = new HttpError(429, 'Too many requests. Please slow down and try again shortly.');
    err.headers = { 'Retry-After': String(retryAfter) };
    throw err;
  }
}

export async function purgeRateLimits(db, olderThanSeconds = 86400) {
  await db
    .prepare('DELETE FROM rate_limits WHERE window_start < ?')
    .bind(Math.floor(Date.now() / 1000) - olderThanSeconds)
    .run();
}
