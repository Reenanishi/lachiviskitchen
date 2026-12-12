import * as v from '../validate.js';

const firstName = (n) => {
  const [first, ...rest] = String(n).split(' ');
  return rest.length ? `${first} ${rest[rest.length - 1][0].toUpperCase()}.` : first;
};

export function register(r) {
  r.get('/reviews', async ({ db, user }) => {
    const { results } = await db
      .prepare(`SELECT r.id, r.rating, r.body, r.created_at AS createdAt, u.name, r.user_id AS userId
                  FROM reviews r JOIN users u ON u.id = r.user_id ORDER BY r.updated_at DESC LIMIT 30`)
      .all();
    const stats = await db.prepare('SELECT COUNT(*) AS count, AVG(rating) AS average FROM reviews').first();
    return {
      average: stats.count ? Math.round(stats.average * 10) / 10 : null,
      count: stats.count,
      mine: user ? (results.find((x) => x.userId === user.id)?.id ?? null) : null,
      reviews: results.map(({ userId, name, ...rest }) => ({ ...rest, name: firstName(name), mine: user?.id === userId })),
    };
  });

  // One review per customer; posting again edits it.
  r.post('/reviews', async (ctx) => {
    const body = await ctx.body();
    const rating = v.int(body.rating, 'rating', { min: 1, max: 5 });
    const text = v.str(body.body, 'body', { min: 5, max: 600, multiline: true });
    await ctx.db
      .prepare(`INSERT INTO reviews (user_id, rating, body) VALUES (?1, ?2, ?3)
                ON CONFLICT(user_id) DO UPDATE SET rating = ?2, body = ?3, updated_at = unixepoch()`)
      .bind(ctx.user.id, rating, text)
      .run();
    return { ok: true };
  }, { auth: true });

  r.delete('/reviews/mine', async ({ db, user }) => {
    await db.prepare('DELETE FROM reviews WHERE user_id = ?').bind(user.id).run();
    return { ok: true };
  }, { auth: true });
}
