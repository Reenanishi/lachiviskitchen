import { json } from '../http.js';
import { csrfCookie, currentCsrfToken, newCsrfToken } from '../security/csrf.js';

export function register(r) {
  // Public site settings (phone number comes from env, never hardcoded in the client).
  r.get('/config', ({ config }) => ({
    siteName: config.siteName,
    ownerPhone: config.ownerPhone,
    slots: config.slots,
    conversationDays: config.conversationDays,
    cateringMinLeadDays: config.cateringMinLeadDays,
    bookingMaxAheadDays: config.bookingMaxAheadDays,
    timezone: config.timezone,
  }));

  // Hands out a double-submit CSRF token. Other origins cannot read this response.
  r.get('/csrf', ({ request }) => {
    const token = currentCsrfToken(request) || newCsrfToken();
    return json({ token }, { headers: { 'Set-Cookie': csrfCookie(request, token) } });
  });

  r.get('/health', () => ({ ok: true }));
}
