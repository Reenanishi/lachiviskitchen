import * as v from '../validate.js';
import { HttpError, json } from '../http.js';
import { notify } from '../mail/index.js';

const CATEGORIES = ['baked goods', 'meals', 'produce', 'pantry', 'drinks', 'kitchenware', 'other'];

const shortName = (n) => {
  const [first, ...rest] = String(n).split(' ');
  return rest.length ? `${first} ${rest[rest.length - 1][0].toUpperCase()}.` : first;
};

async function getSwap(db, id) {
  const swap = await db.prepare('SELECT id, user_id AS userId, title, status FROM swaps WHERE id = ?').bind(id).first();
  if (!swap) throw new HttpError(404, 'Swap not found');
  return swap;
}

async function getOfferWithSwap(db, offerId) {
  const row = await db
    .prepare(
      `SELECT o.id, o.swap_id AS swapId, o.user_id AS offererId, o.offered, o.message, o.status,
              s.user_id AS ownerId, s.title, s.status AS swapStatus
         FROM swap_offers o JOIN swaps s ON s.id = o.swap_id WHERE o.id = ?`,
    )
    .bind(offerId)
    .first();
  if (!row) throw new HttpError(404, 'Offer not found');
  return row;
}

export function register(r) {
  r.get('/swaps', async ({ db, user }) => {
    const { results } = await db
      .prepare(
        `SELECT s.id, s.title, s.description, s.wanted, s.category, s.status, s.created_at AS createdAt,
                s.user_id AS userId, u.name AS ownerName,
                (SELECT COUNT(*) FROM swap_offers o WHERE o.swap_id = s.id AND o.status = 'pending') AS offerCount,
                (SELECT status FROM swap_offers o WHERE o.swap_id = s.id AND o.user_id = ?1) AS myOfferStatus
           FROM swaps s JOIN users u ON u.id = s.user_id
          WHERE s.status = 'open' OR s.user_id = ?1
          ORDER BY s.created_at DESC LIMIT 100`,
      )
      .bind(user?.id ?? 0)
      .all();
    return {
      categories: CATEGORIES,
      swaps: results.map(({ userId, ownerName, ...s }) => ({ ...s, owner: shortName(ownerName), mine: user?.id === userId })),
    };
  });

  r.post('/swaps', async (ctx) => {
    const body = await ctx.body();
    const title = v.str(body.title, 'title', { min: 3, max: 80 });
    const description = v.str(body.description, 'description', { max: 500, required: false, multiline: true });
    const wanted = v.str(body.wanted, 'wanted', { max: 200, required: false });
    const category = v.oneOf(body.category ?? 'other', 'category', CATEGORIES);
    const open = await ctx.db.prepare("SELECT COUNT(*) AS n FROM swaps WHERE user_id = ? AND status = 'open'").bind(ctx.user.id).first();
    if (open.n >= 10) throw new HttpError(429, 'You have 10 open swaps already. Close one before adding another.');
    const swap = await ctx.db
      .prepare('INSERT INTO swaps (user_id, title, description, wanted, category) VALUES (?, ?, ?, ?, ?) RETURNING id')
      .bind(ctx.user.id, title, description, wanted, category)
      .first();
    return json({ id: swap.id }, { status: 201 });
  }, { auth: true, limit: { name: 'swap', limit: 20, window: 3600, perUser: true } });

  // My listings with the offers they received.
  r.get('/swaps/mine', async ({ db, user }) => {
    const { results: swaps } = await db
      .prepare('SELECT id, title, description, wanted, category, status, created_at AS createdAt FROM swaps WHERE user_id = ? ORDER BY id DESC LIMIT 50')
      .bind(user.id)
      .all();
    const { results: offers } = await db
      .prepare(
        `SELECT o.id, o.swap_id AS swapId, o.offered, o.message, o.status, u.name, u.email, u.phone
           FROM swap_offers o JOIN users u ON u.id = o.user_id
           JOIN swaps s ON s.id = o.swap_id WHERE s.user_id = ? ORDER BY o.id`,
      )
      .bind(user.id)
      .all();
    return {
      swaps: swaps.map((s) => ({
        ...s,
        offers: offers.filter((o) => o.swapId === s.id).map(({ email, phone, name, ...o }) => ({
          ...o,
          from: shortName(name),
          contact: o.status === 'accepted' ? { name, email, phone } : null,
        })),
      })),
    };
  }, { auth: true });

  // Offers I made on other people's listings.
  r.get('/swaps/offers/mine', async ({ db, user }) => {
    const { results } = await db
      .prepare(
        `SELECT o.id, o.swap_id AS swapId, o.offered, o.message, o.status, s.title, u.name AS ownerName, u.email AS ownerEmail, u.phone AS ownerPhone
           FROM swap_offers o JOIN swaps s ON s.id = o.swap_id JOIN users u ON u.id = s.user_id
          WHERE o.user_id = ? ORDER BY o.id DESC LIMIT 50`,
      )
      .bind(user.id)
      .all();
    return {
      offers: results.map(({ ownerName, ownerEmail, ownerPhone, ...o }) => ({
        ...o,
        owner: shortName(ownerName),
        contact: o.status === 'accepted' ? { name: ownerName, email: ownerEmail, phone: ownerPhone } : null,
      })),
    };
  }, { auth: true });

  r.post('/swaps/:id/offers', async (ctx) => {
    const swap = await getSwap(ctx.db, v.idParam(ctx.params.id));
    if (swap.userId === ctx.user.id) throw new HttpError(403, 'You cannot make an offer on your own listing.');
    if (swap.status !== 'open') throw new HttpError(409, 'This swap is no longer open.');
    const body = await ctx.body();
    const offered = v.str(body.offered, 'offered', { min: 2, max: 120 });
    const message = v.str(body.message, 'message', { max: 400, required: false, multiline: true });
    let offer;
    try {
      offer = await ctx.db
        .prepare('INSERT INTO swap_offers (swap_id, user_id, offered, message) VALUES (?, ?, ?, ?) RETURNING id, offered, message')
        .bind(swap.id, ctx.user.id, offered, message)
        .first();
    } catch (err) {
      if (/UNIQUE/i.test(String(err.message))) throw new HttpError(409, 'You already made an offer on this swap.');
      throw err;
    }
    const swapOwner = await ctx.db.prepare('SELECT name, email FROM users WHERE id = ?').bind(swap.userId).first();
    notify(ctx, 'swapOffer', { swap, offer, owner: swapOwner, offerer: ctx.user });
    return json({ id: offer.id }, { status: 201 });
  }, { auth: true, limit: { name: 'swap-offer', limit: 30, window: 3600, perUser: true } });

  for (const decision of ['accept', 'decline']) {
    r.post(`/swaps/offers/:offerId/${decision}`, async (ctx) => {
      const offer = await getOfferWithSwap(ctx.db, v.idParam(ctx.params.offerId, 'offerId'));
      if (offer.ownerId !== ctx.user.id) throw new HttpError(404, 'Offer not found');
      if (offer.status !== 'pending') throw new HttpError(409, 'This offer was already handled.');
      if (decision === 'accept') {
        if (offer.swapStatus !== 'open') throw new HttpError(409, 'This swap is no longer open.');
        await ctx.db.batch([
          ctx.db.prepare("UPDATE swap_offers SET status = 'accepted' WHERE id = ?").bind(offer.id),
          ctx.db.prepare("UPDATE swap_offers SET status = 'declined' WHERE swap_id = ? AND id != ? AND status = 'pending'").bind(offer.swapId, offer.id),
          ctx.db.prepare("UPDATE swaps SET status = 'matched' WHERE id = ?").bind(offer.swapId),
        ]);
      } else {
        await ctx.db.prepare("UPDATE swap_offers SET status = 'declined' WHERE id = ?").bind(offer.id).run();
      }
      const offerer = await ctx.db.prepare('SELECT name, email FROM users WHERE id = ?').bind(offer.offererId).first();
      notify(ctx, 'swapDecision', { swap: { title: offer.title }, offer, decision: decision === 'accept' ? 'accepted' : 'declined', offerer });
      return { ok: true };
    }, { auth: true });
  }

  r.post('/swaps/offers/:offerId/withdraw', async (ctx) => {
    const res = await ctx.db
      .prepare("UPDATE swap_offers SET status = 'withdrawn' WHERE id = ? AND user_id = ? AND status = 'pending'")
      .bind(v.idParam(ctx.params.offerId, 'offerId'), ctx.user.id)
      .run();
    if (!res.meta.changes) throw new HttpError(404, 'Offer not found or already handled');
    return { ok: true };
  }, { auth: true });

  r.post('/swaps/:id/close', async (ctx) => {
    const res = await ctx.db
      .prepare("UPDATE swaps SET status = 'closed' WHERE id = ? AND user_id = ? AND status != 'closed'")
      .bind(v.idParam(ctx.params.id), ctx.user.id)
      .run();
    if (!res.meta.changes) throw new HttpError(404, 'Swap not found');
    return { ok: true };
  }, { auth: true });
}
