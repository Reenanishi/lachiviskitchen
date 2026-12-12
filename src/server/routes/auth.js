import { json } from '../http.js';
import { HttpError } from '../http.js';
import * as v from '../validate.js';
import { hashPassword, verifyPassword, burnPasswordCheck } from '../security/password.js';
import {
  createSession, sessionCookie, clearSessionCookie, destroySession, purgeExpiredSessions, sha256Hex,
} from '../security/session.js';
import { rateLimit } from '../security/ratelimit.js';
import { notify } from '../mail/index.js';

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

export function register(r) {
  r.get('/auth/me', ({ user }) => ({ user: user ? publicUser(user) : null }));

  r.post('/auth/signup', async (ctx) => {
    const { db, ip } = ctx;
    const body = await ctx.body();
    const name = v.str(body.name, 'name', { min: 1, max: 60 });
    const email = v.email(body.email);
    const phone = v.phone(body.phone);
    const password = v.password(body.password, email);

    const exists = await db.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first();
    if (exists) throw new HttpError(409, 'An account with this email already exists. Try signing in.', { field: 'email' });

    const hash = await hashPassword(password);
    let row;
    try {
      row = await db
        .prepare("INSERT INTO users (email, name, phone, password_hash) VALUES (?, ?, ?, ?) RETURNING id, email, name, phone, role")
        .bind(email, name, phone || null, hash)
        .first();
    } catch {
      throw new HttpError(409, 'An account with this email already exists. Try signing in.', { field: 'email' });
    }
    const token = await createSession(db, row.id);
    notify(ctx, 'welcome', { user: row });
    return json({ user: publicUser(row) }, { status: 201, headers: { 'Set-Cookie': sessionCookie(ctx.request, token) } });
  }, { limit: { name: 'signup', limit: 5, window: 3600 } });

  r.post('/auth/login', async (ctx) => {
    const { db } = ctx;
    const body = await ctx.body();
    const email = v.email(body.email);
    if (typeof body.password !== 'string' || body.password.length > 128) throw new HttpError(422, 'password: is required', { field: 'password' });

    // Second limiter per target account slows distributed guessing against one email.
    await rateLimit(db, `login:acct:${await sha256Hex(email)}`, 8, 900);

    const user = await db.prepare('SELECT id, email, name, phone, role, password_hash FROM users WHERE email = ?').bind(email).first();
    let ok = false;
    if (user) ok = await verifyPassword(body.password, user.password_hash);
    else await burnPasswordCheck(body.password);
    if (!ok) throw new HttpError(401, 'Incorrect email or password.');

    const token = await createSession(db, user.id);
    if (Math.random() < 0.05) ctx.waitUntil(purgeExpiredSessions(db));
    return json({ user: publicUser(user) }, { headers: { 'Set-Cookie': sessionCookie(ctx.request, token) } });
  }, { limit: { name: 'login', limit: 15, window: 900 } });

  r.post('/auth/logout', async ({ db, session, request }) => {
    if (session) await destroySession(db, session.tokenHash);
    return json({ ok: true }, { headers: { 'Set-Cookie': clearSessionCookie(request) } });
  });

  r.put('/auth/profile', async (ctx) => {
    const body = await ctx.body();
    const name = v.str(body.name, 'name', { min: 1, max: 60 });
    const phone = v.phone(body.phone);
    await ctx.db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').bind(name, phone || null, ctx.user.id).run();
    return { user: publicUser({ ...ctx.user, name, phone: phone || null }) };
  }, { auth: true });

  r.post('/auth/password', async (ctx) => {
    const body = await ctx.body();
    const row = await ctx.db.prepare('SELECT password_hash FROM users WHERE id = ?').bind(ctx.user.id).first();
    if (typeof body.current !== 'string' || !(await verifyPassword(body.current, row.password_hash))) {
      throw new HttpError(403, 'Current password is incorrect.', { field: 'current' });
    }
    const next = v.password(body.next, ctx.user.email);
    await ctx.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(next), ctx.user.id).run();
    // Sign out all other devices.
    await ctx.db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(ctx.user.id, ctx.session.tokenHash).run();
    return { ok: true };
  }, { auth: true, limit: { name: 'pwchange', limit: 5, window: 900, perUser: true } });
}
