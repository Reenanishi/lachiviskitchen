import * as v from '../validate.js';
import { HttpError, json } from '../http.js';
import { addDays, todayIn } from '../config.js';
import { notify } from '../mail/index.js';

const ORDER_COLUMNS = 'id, status, fulfilment, needed_by AS neededBy, notes, total_cents AS totalCents, reorder_of AS reorderOf, created_at AS createdAt';

async function loadItems(db, orderIds) {
  if (!orderIds.length) return new Map();
  const marks = orderIds.map(() => '?').join(',');
  const { results } = await db
    .prepare(`SELECT order_id AS orderId, menu_item_id AS menuItemId, name, price_cents AS priceCents, quantity FROM order_items WHERE order_id IN (${marks}) ORDER BY id`)
    .bind(...orderIds)
    .all();
  const map = new Map();
  for (const row of results) {
    if (!map.has(row.orderId)) map.set(row.orderId, []);
    map.get(row.orderId).push(row);
  }
  return map;
}

/** Validates cart lines against the live menu and returns priced lines. Exported for tests. */
export function priceCart(lines, menuById) {
  if (!Array.isArray(lines) || lines.length === 0) throw new HttpError(422, 'items: add at least one item', { field: 'items' });
  if (lines.length > 30) throw new HttpError(422, 'items: too many different items', { field: 'items' });
  const seen = new Set();
  return lines.map((line, i) => {
    const id = v.idParam(line?.menuItemId, `items[${i}].menuItemId`);
    const quantity = v.int(line?.quantity, `items[${i}].quantity`, { min: 1, max: 50 });
    if (seen.has(id)) throw new HttpError(422, 'items: duplicate item in cart', { field: 'items' });
    seen.add(id);
    const item = menuById.get(id);
    if (!item) throw new HttpError(422, `items: item ${id} is not on the menu`, { field: 'items' });
    if (!item.available) throw new HttpError(422, `items: ${item.name} is not available right now`, { field: 'items' });
    return { menuItemId: id, name: item.name, price_cents: item.price_cents, quantity };
  });
}

export function register(r) {
  r.get('/orders', async ({ db, user }) => {
    const { results } = await db.prepare(`SELECT ${ORDER_COLUMNS} FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 50`).bind(user.id).all();
    const items = await loadItems(db, results.map((o) => o.id));
    return { orders: results.map((o) => ({ ...o, items: items.get(o.id) ?? [] })) };
  }, { auth: true });

  // "Your usuals": items this customer orders most, for one-tap reordering.
  r.get('/orders/usuals', async ({ db, user }) => {
    const { results } = await db
      .prepare(
        `SELECT m.id, m.slug, m.name_es AS nameEs, m.name_en AS nameEn, m.emoji, m.price_cents AS priceCents, m.unit, m.available, SUM(oi.quantity) AS timesOrdered
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id AND o.user_id = ? AND o.status != 'cancelled'
           JOIN menu_items m ON m.id = oi.menu_item_id
          GROUP BY m.id ORDER BY timesOrdered DESC, m.name_es LIMIT 6`,
      )
      .bind(user.id)
      .all();
    return { usuals: results.map((x) => ({ ...x, available: !!x.available })) };
  }, { auth: true });

  // Rebuilds a cart from a past order using today's menu and prices.
  r.get('/orders/:id/reorder', async ({ db, user, params }) => {
    const id = v.idParam(params.id);
    const order = await db.prepare('SELECT id FROM orders WHERE id = ? AND user_id = ?').bind(id, user.id).first();
    if (!order) throw new HttpError(404, 'Order not found');
    const { results } = await db
      .prepare(
        `SELECT oi.menu_item_id AS menuItemId, oi.name AS pastName, oi.price_cents AS pastPriceCents, oi.quantity,
                m.name_es AS nameEs, m.name_en AS nameEn, m.price_cents AS priceCents, m.available, m.emoji, m.unit
           FROM order_items oi LEFT JOIN menu_items m ON m.id = oi.menu_item_id WHERE oi.order_id = ?`,
      )
      .bind(id)
      .all();
    const cart = [];
    const unavailable = [];
    for (const row of results) {
      if (row.nameEs && row.available) {
        cart.push({
          menuItemId: row.menuItemId, name: row.nameEs, nameEs: row.nameEs, nameEn: row.nameEn, priceCents: row.priceCents, quantity: row.quantity,
          emoji: row.emoji, unit: row.unit, priceChanged: row.priceCents !== row.pastPriceCents,
        });
      } else unavailable.push(row.pastName);
    }
    return { orderId: id, cart, unavailable };
  }, { auth: true });

  r.post('/orders', async (ctx) => {
    const { db, user, config } = ctx;
    const body = await ctx.body();
    const fulfilment = v.oneOf(body.fulfilment ?? 'pickup', 'fulfilment', ['pickup', 'delivery']);
    const notes = v.str(body.notes, 'notes', { max: 500, required: false, multiline: true });
    let neededBy = null;
    if (body.neededBy) {
      neededBy = v.dateStr(body.neededBy, 'neededBy');
      const today = todayIn(config.timezone);
      if (neededBy < today) throw new HttpError(422, 'neededBy: that day has already passed', { field: 'neededBy' });
      if (neededBy > addDays(today, config.bookingMaxAheadDays)) throw new HttpError(422, 'neededBy: too far ahead', { field: 'neededBy' });
    }
    const reorderOf = body.reorderOf ? v.idParam(body.reorderOf, 'reorderOf') : null;

    const { results: menu } = await db.prepare('SELECT id, name_es AS name, price_cents, available FROM menu_items').all();
    const lines = priceCart(body.items, new Map(menu.map((m) => [m.id, m])));
    const total = lines.reduce((s, l) => s + l.price_cents * l.quantity, 0);

    const order = await db
      .prepare(
        `INSERT INTO orders (user_id, fulfilment, needed_by, notes, total_cents, reorder_of)
         VALUES (?1, ?2, ?3, ?4, ?5, (SELECT id FROM orders WHERE id = ?6 AND user_id = ?1))
         RETURNING ${ORDER_COLUMNS}`,
      )
      .bind(user.id, fulfilment, neededBy, notes, total, reorderOf)
      .first();
    try {
      await db.batch(
        lines.map((l) =>
          db.prepare('INSERT INTO order_items (order_id, menu_item_id, name, price_cents, quantity) VALUES (?, ?, ?, ?, ?)')
            .bind(order.id, l.menuItemId, l.name, l.price_cents, l.quantity),
        ),
      );
    } catch (err) {
      await db.prepare('DELETE FROM orders WHERE id = ?').bind(order.id).run();
      throw err;
    }
    notify(ctx, 'orderCreated', { order, items: lines, user });
    return json({ order: { ...order, items: lines.map((l) => ({ ...l, priceCents: l.price_cents })) } }, { status: 201 });
  }, { auth: true, limit: { name: 'order', limit: 15, window: 3600, perUser: true } });

  r.post('/orders/:id/cancel', async (ctx) => {
    const res = await ctx.db
      .prepare("UPDATE orders SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status = 'pending'")
      .bind(v.idParam(ctx.params.id), ctx.user.id)
      .run();
    if (!res.meta.changes) throw new HttpError(409, 'Only orders that are still pending can be cancelled. Please message us.');
    return { ok: true };
  }, { auth: true });
}
