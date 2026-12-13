// Owner-only endpoints. Grant the role with:
//   wrangler d1 execute lachivis-kitchen --remote --command "UPDATE users SET role='owner' WHERE email='you@gmail.com'"
import * as v from '../validate.js';
import { HttpError, json } from '../http.js';
import { notify } from '../mail/index.js';

const OWNER = { auth: true, role: 'owner' };
const ORDER_STATUSES = ['pending', 'confirmed', 'ready', 'completed', 'cancelled'];
const BOOKING_STATUSES = ['pending', 'confirmed', 'cancelled', 'completed'];

export function register(r) {
  r.get('/admin/summary', async ({ db }) => {
    const [orders, bookings, unread] = await Promise.all([
      db.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'pending'").first(),
      db.prepare("SELECT COUNT(*) AS n FROM bookings WHERE status = 'pending'").first(),
      db.prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE sender = 'customer' AND read_by_owner = 0").first(),
    ]);
    return { pendingOrders: orders.n, pendingBookings: bookings.n, unreadMessages: unread.n };
  }, OWNER);

  r.get('/admin/orders', async ({ db }) => {
    const { results } = await db
      .prepare(
        `SELECT o.id, o.status, o.fulfilment, o.needed_by AS neededBy, o.notes, o.total_cents AS totalCents, o.created_at AS createdAt,
                u.name, u.email, u.phone,
                (SELECT group_concat(oi.quantity || ' x ' || oi.name, ', ') FROM order_items oi WHERE oi.order_id = o.id) AS summary
           FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 100`,
      )
      .all();
    return { orders: results };
  }, OWNER);

  r.get('/admin/bookings', async ({ db }) => {
    const { results } = await db
      .prepare(
        `SELECT b.id, b.type, b.date, b.slot, b.guests, b.notes, b.status, u.name, u.email, u.phone
           FROM bookings b JOIN users u ON u.id = b.user_id ORDER BY b.date DESC, b.slot DESC LIMIT 100`,
      )
      .all();
    return { bookings: results };
  }, OWNER);

  for (const [kind, table, statuses] of [['order', 'orders', ORDER_STATUSES], ['booking', 'bookings', BOOKING_STATUSES]]) {
    r.post(`/admin/${table}/:id/status`, async (ctx) => {
      const id = v.idParam(ctx.params.id);
      const status = v.oneOf((await ctx.body()).status, 'status', statuses);
      const row = await ctx.db
        .prepare(`UPDATE ${table} SET status = ? WHERE id = ? RETURNING user_id AS userId`)
        .bind(status, id)
        .first();
      if (!row) throw new HttpError(404, `${kind} not found`);
      const customer = await ctx.db.prepare('SELECT name, email FROM users WHERE id = ?').bind(row.userId).first();
      notify(ctx, 'statusChanged', { kind, id, status, user: customer });
      return { ok: true };
    }, OWNER);
  }

  r.get('/admin/chat', async ({ db }) => {
    const { results } = await db
      .prepare(
        `SELECT u.id AS userId, u.name, u.email, u.phone, t.lastId, c.body AS lastBody, t.unread
           FROM (SELECT thread_user_id, MAX(id) AS lastId,
                        SUM(CASE WHEN sender = 'customer' AND read_by_owner = 0 THEN 1 ELSE 0 END) AS unread
                   FROM chat_messages GROUP BY thread_user_id) t
           JOIN users u ON u.id = t.thread_user_id
           JOIN chat_messages c ON c.id = t.lastId
          ORDER BY t.lastId DESC LIMIT 50`,
      )
      .all();
    return { threads: results };
  }, OWNER);

  r.get('/admin/chat/:userId', async ({ db, params, url }) => {
    const userId = v.idParam(params.userId, 'userId');
    const after = v.int(url.searchParams.get('after') ?? 0, 'after', { min: 0, max: 2 ** 31 });
    const { results } = await db
      .prepare('SELECT id, sender, body, created_at AS createdAt FROM chat_messages WHERE thread_user_id = ? AND id > ? ORDER BY id LIMIT 200')
      .bind(userId, after)
      .all();
    await db.prepare("UPDATE chat_messages SET read_by_owner = 1 WHERE thread_user_id = ? AND sender = 'customer'").bind(userId).run();
    return { messages: results };
  }, OWNER);

  r.post('/admin/chat/:userId', async (ctx) => {
    const userId = v.idParam(ctx.params.userId, 'userId');
    const body = v.str((await ctx.body()).body, 'body', { min: 1, max: 1000, multiline: true });
    const target = await ctx.db.prepare('SELECT 1 FROM users WHERE id = ?').bind(userId).first();
    if (!target) throw new HttpError(404, 'User not found');
    const msg = await ctx.db
      .prepare("INSERT INTO chat_messages (thread_user_id, sender, body, read_by_owner) VALUES (?, 'owner', ?, 1) RETURNING id, sender, body, created_at AS createdAt")
      .bind(userId, body)
      .first();
    return json({ message: msg }, { status: 201 });
  }, OWNER);

  r.put('/admin/menu/:id', async (ctx) => {
    const id = v.idParam(ctx.params.id);
    const body = await ctx.body();
    const available = body.available === undefined ? null : body.available ? 1 : 0;
    const price = body.priceCents === undefined ? null : v.int(body.priceCents, 'priceCents', { min: 0, max: 1_000_000 });
    const setImage = body.imageUrl === undefined ? 0 : 1;
    const image = setImage ? v.imageUrl(body.imageUrl) : null;
    const res = await ctx.db
      .prepare('UPDATE menu_items SET available = COALESCE(?, available), price_cents = COALESCE(?, price_cents), image_url = CASE WHEN ? = 1 THEN ? ELSE image_url END WHERE id = ?')
      .bind(available, price, setImage, image, id)
      .run();
    if (!res.meta.changes) throw new HttpError(404, 'Menu item not found');
    return { ok: true };
  }, OWNER);

  r.delete('/admin/reviews/:id', async ({ db, params }) => {
    await db.prepare('DELETE FROM reviews WHERE id = ?').bind(v.idParam(params.id)).run();
    return { ok: true };
  }, OWNER);
}
