import * as v from '../validate.js';
import { HttpError } from '../http.js';

const COLUMNS = 'id, slug, name, description, category, price_cents AS priceCents, unit, tags, emoji, image_url AS imageUrl, available';

export function register(r) {
  r.get('/menu', async ({ db }) => {
    const { results } = await db.prepare(`SELECT ${COLUMNS} FROM menu_items ORDER BY sort_order, name`).all();
    return { items: results.map((i) => ({ ...i, available: !!i.available })) };
  });

  r.get('/favorites', async ({ db, user }) => {
    const { results } = await db.prepare('SELECT menu_item_id AS id FROM favorites WHERE user_id = ?').bind(user.id).all();
    return { ids: results.map((x) => x.id) };
  }, { auth: true });

  r.put('/favorites/:id', async ({ db, user, params }) => {
    const id = v.idParam(params.id);
    const item = await db.prepare('SELECT 1 FROM menu_items WHERE id = ?').bind(id).first();
    if (!item) throw new HttpError(404, 'Menu item not found');
    await db.prepare('INSERT OR IGNORE INTO favorites (user_id, menu_item_id) VALUES (?, ?)').bind(user.id, id).run();
    return { ok: true };
  }, { auth: true });

  r.delete('/favorites/:id', async ({ db, user, params }) => {
    await db.prepare('DELETE FROM favorites WHERE user_id = ? AND menu_item_id = ?').bind(user.id, v.idParam(params.id)).run();
    return { ok: true };
  }, { auth: true });
}
