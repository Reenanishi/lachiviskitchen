// Runtime configuration derived from env vars (see wrangler.toml [vars]).

const list = (v, fallback) => (v ? String(v).split(',').map((s) => s.trim()).filter(Boolean) : fallback);
const num = (v, fallback) => (Number.isFinite(Number(v)) && v !== undefined && v !== '' ? Number(v) : fallback);

export function getConfig(env) {
  return {
    siteName: env.SITE_NAME || "La Chivis's Kitchen",
    timezone: env.SITE_TIMEZONE || 'America/Los_Angeles',
    ownerPhone: String(env.OWNER_PHONE || '').replace(/\D/g, ''),
    slots: list(env.CONVERSATION_SLOTS, ['10:00', '11:00', '13:00', '14:00', '15:00', '16:00']),
    conversationDays: list(env.CONVERSATION_DAYS, ['1', '2', '3', '4', '5', '6']).map(Number),
    cateringMinLeadDays: num(env.CATERING_MIN_LEAD_DAYS, 3),
    bookingMaxAheadDays: num(env.BOOKING_MAX_AHEAD_DAYS, 120),
  };
}

/** Today's date (YYYY-MM-DD) in the kitchen's timezone. */
export function todayIn(timezone, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function weekday(dateStr) {
  return new Date(dateStr + 'T00:00:00Z').getUTCDay();
}
