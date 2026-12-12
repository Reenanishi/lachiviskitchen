import * as v from '../validate.js';
import { HttpError, json } from '../http.js';
import { addDays, todayIn, weekday } from '../config.js';
import { notify } from '../mail/index.js';

const COLUMNS = 'id, type, date, slot, guests, notes, status, created_at AS createdAt';


/** Pure rule check, exported for tests. Throws HttpError when the request is not allowed. */
export function validateBooking(input, config, now = new Date()) {
  const type = v.oneOf(input.type, 'type', ['conversation', 'catering']);
  const date = v.dateStr(input.date);
  const notes = v.str(input.notes, 'notes', { max: 500, required: false, multiline: true });
  const today = todayIn(config.timezone, now);
  const latest = addDays(today, config.bookingMaxAheadDays);
  if (date < today) throw new HttpError(422, 'date: that day has already passed', { field: 'date' });
  if (date > latest) throw new HttpError(422, `date: bookings open up to ${config.bookingMaxAheadDays} days ahead`, { field: 'date' });

  if (type === 'conversation') {
    const slot = v.oneOf(input.slot, 'slot', config.slots);
    if (!config.conversationDays.includes(weekday(date))) throw new HttpError(422, 'date: conversations are not offered that day', { field: 'date' });
    const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: config.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
    if (date === today && slot <= hhmm) throw new HttpError(422, 'slot: that time has already passed', { field: 'slot' });
    return { type, date, slot, guests: null, notes };
  }

  const earliest = addDays(today, config.cateringMinLeadDays);
  if (date < earliest) throw new HttpError(422, `date: catering needs at least ${config.cateringMinLeadDays} days' notice`, { field: 'date' });
  const guests = v.int(input.guests, 'guests', { min: 1, max: 500 });
  return { type, date, slot: '', guests, notes };
}

export function register(r) {
  // Public, anonymised: only which slots/days are already taken.
  r.get('/bookings/availability', async ({ db, url, config }) => {
    const today = todayIn(config.timezone);
    const from = url.searchParams.get('from') ? v.dateStr(url.searchParams.get('from'), 'from') : today;
    const to = url.searchParams.get('to') ? v.dateStr(url.searchParams.get('to'), 'to') : addDays(from, 45);
    if (to < from || addDays(from, 200) < to) throw new HttpError(422, 'Invalid date range');
    const { results } = await db
      .prepare("SELECT type, date, slot FROM bookings WHERE date BETWEEN ? AND ? AND status IN ('pending','confirmed')")
      .bind(from, to)
      .all();
    return { taken: results };
  });

  r.get('/bookings', async ({ db, user }) => {
    const { results } = await db.prepare(`SELECT ${COLUMNS} FROM bookings WHERE user_id = ? ORDER BY date DESC, slot DESC LIMIT 100`).bind(user.id).all();
    return { bookings: results };
  }, { auth: true });

  r.post('/bookings', async (ctx) => {
    const { db, user, config } = ctx;
    const data = validateBooking(await ctx.body(), config);

    const active = await db
      .prepare("SELECT COUNT(*) AS n FROM bookings WHERE user_id = ? AND date >= ? AND status IN ('pending','confirmed')")
      .bind(user.id, todayIn(config.timezone))
      .first();
    if (active.n >= 10) throw new HttpError(429, 'You have several upcoming bookings already. Please cancel one or message us.');

    let booking;
    try {
      booking = await db
        .prepare(`INSERT INTO bookings (user_id, type, date, slot, guests, notes) VALUES (?, ?, ?, ?, ?, ?) RETURNING ${COLUMNS}`)
        .bind(user.id, data.type, data.date, data.slot, data.guests, data.notes)
        .first();
    } catch (err) {
      if (/UNIQUE/i.test(String(err.message))) {
        throw new HttpError(409, data.type === 'catering' ? 'Sorry, that day is already booked for catering.' : 'Sorry, that time slot was just taken. Please pick another.');
      }
      throw err;
    }
    notify(ctx, 'bookingCreated', { booking, user });
    return json({ booking }, { status: 201 });
  }, { auth: true, limit: { name: 'booking', limit: 10, window: 3600, perUser: true } });

  r.post('/bookings/:id/cancel', async (ctx) => {
    const id = v.idParam(ctx.params.id);
    const res = await ctx.db
      .prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status IN ('pending','confirmed')")
      .bind(id, ctx.user.id)
      .run();
    if (!res.meta.changes) throw new HttpError(404, 'Booking not found or already closed');
    return { ok: true };
  }, { auth: true });
}
