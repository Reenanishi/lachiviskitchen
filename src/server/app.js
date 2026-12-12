// API entry: routing + cross-cutting concerns (CSRF, auth, rate limiting, errors).
import { HttpError, json, readJson, clientIp } from './http.js';
import { Router } from './router.js';
import { assertCsrf, SAFE_METHODS } from './security/csrf.js';
import { loadSession } from './security/session.js';
import { rateLimit, purgeRateLimits } from './security/ratelimit.js';
import { getConfig } from './config.js';

import * as meta from './routes/meta.js';
import * as auth from './routes/auth.js';
import * as menu from './routes/menu.js';
import * as reviews from './routes/reviews.js';
import * as bookings from './routes/bookings.js';
import * as orders from './routes/orders.js';
import * as swaps from './routes/swaps.js';
import * as chat from './routes/chat.js';
import * as admin from './routes/admin.js';

// To add a feature: create src/server/routes/<feature>.js exporting register(router) and list it here.
const modules = [meta, auth, menu, reviews, bookings, orders, swaps, chat, admin];

export const router = new Router();
for (const m of modules) m.register(router);

const DEFAULT_WRITE_LIMIT = { name: 'write', limit: 60, window: 60 };

export async function handleApi(request, env, execCtx) {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/^\/api/, '') || '/';
  try {
    if (!env.DB) throw new HttpError(500, 'Database binding "DB" is not configured');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { Allow: 'GET, POST, PUT, DELETE' } });

    const found = router.match(request.method, pathname);
    if (!found) throw new HttpError(404, 'Not found');
    if (found.methodNotAllowed) throw new HttpError(405, 'Method not allowed');
    const { route, params } = found;
    const opts = route.options;
    const mutating = !SAFE_METHODS.has(request.method);

    if (mutating && opts.csrf !== false) assertCsrf(request);

    const ctx = {
      request, env, url, params, db: env.DB,
      config: getConfig(env),
      ip: clientIp(request),
      waitUntil: (p) => execCtx?.waitUntil?.(p),
      session: null,
      user: null,
      body: () => readJson(request, opts.maxBody),
    };

    const session = await loadSession(env.DB, request);
    if (session) { ctx.session = session; ctx.user = session.user; }
    if (opts.auth && !ctx.user) throw new HttpError(401, 'Please sign in first');
    if (opts.role && ctx.user?.role !== opts.role) throw new HttpError(403, 'Not allowed');

    const rl = opts.limit ?? (mutating ? DEFAULT_WRITE_LIMIT : null);
    if (rl) {
      const who = rl.perUser && ctx.user ? `u:${ctx.user.id}` : `ip:${ctx.ip}`;
      await rateLimit(env.DB, `${rl.name}:${who}`, rl.limit, rl.window);
    }
    if (mutating && Math.random() < 0.02) ctx.waitUntil(purgeRateLimits(env.DB));

    const result = await route.handler(ctx);
    return result instanceof Response ? result : json(result ?? { ok: true });
  } catch (err) {
    if (err instanceof HttpError) {
      return json({ error: err.message, field: err.details?.field }, { status: err.status, headers: err.headers });
    }
    console.error('Unhandled API error', err?.stack || err);
    return json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 });
  }
}
