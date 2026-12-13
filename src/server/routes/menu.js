import * as v from '../validate.js';
import { HttpError } from '../http.js';

export const MENU_COLUMNS = `id, slug, name_es AS nameEs, name_en AS nameEn, description_es AS descriptionEs, description_en AS descriptionEn,
  category_es AS categoryEs, category_en AS categoryEn, price_cents AS priceCents, unit, tags, emoji, image_url AS imageUrl, available`;

export function register(r) {
  r.get('/menu', async ({ db }) => {
    const { results } = await db.prepare(`SELECT ${MENU_COLUMNS} FROM menu_items ORDER BY sort_order, name_es`).all();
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
