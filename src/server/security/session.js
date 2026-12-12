// Server-side sessions. The cookie holds a random token; the DB holds only its SHA-256.
import { parseCookies, serializeCookie, isSecureRequest } from '../http.js';

const SESSION_DAYS = 30;
const SESSION_SECONDS = SESSION_DAYS * 86400;

export function cookieName(request) {
  // The __Host- prefix needs HTTPS; fall back to a plain name on http://localhost.
  return isSecureRequest(request) ? '__Host-session' : 'session';
}

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(text) {
  return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

export function randomToken(bytes = 32) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createSession(db, userId) {
  const token = randomToken(32);
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256Hex(token), userId, now, now + SESSION_SECONDS)
    .run();
  return token;
}

export function sessionCookie(request, token) {
  return serializeCookie(cookieName(request), token, {
    httpOnly: true,
    secure: isSecureRequest(request),
    sameSite: 'Lax',
    maxAge: SESSION_SECONDS,
  });
}

export function clearSessionCookie(request) {
  return serializeCookie(cookieName(request), '', {
    httpOnly: true,
    secure: isSecureRequest(request),
    sameSite: 'Lax',
    maxAge: 0,
  });
}

/** Returns { user, tokenHash } or null. */
export async function loadSession(db, request) {
  const token = parseCookies(request.headers.get('Cookie'))[cookieName(request)];
  if (!token || token.length > 128) return null;
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.phone, u.role, s.expires_at
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .bind(tokenHash, now)
    .first();
  if (!row) return null;
  return {
    tokenHash,
    user: { id: row.id, email: row.email, name: row.name, phone: row.phone, role: row.role },
  };
}

export async function destroySession(db, tokenHash) {
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
}

export async function purgeExpiredSessions(db) {
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(Math.floor(Date.now() / 1000)).run();
}
