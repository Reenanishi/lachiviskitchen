// CSRF protection for a cookie-authenticated JSON API. Three layers:
//  1. Mutating requests must be application/json (a cross-site <form> cannot send that without CORS preflight).
//  2. If the browser sends Origin / Sec-Fetch-Site, it must be same-origin.
//  3. Double-submit token: the X-CSRF-Token header must equal the __Host-csrf cookie.
//     The token is obtained from GET /api/csrf, which other origins cannot read (no CORS headers are sent).
import { HttpError, isSecureRequest, parseCookies, serializeCookie } from '../http.js';
import { randomToken } from './session.js';
import { timingSafeEqual } from './password.js';

export const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfCookieName(request) {
  return isSecureRequest(request) ? '__Host-csrf' : 'csrf';
}

export function csrfCookie(request, token) {
  return serializeCookie(csrfCookieName(request), token, {
    httpOnly: true,
    secure: isSecureRequest(request),
    sameSite: 'Strict',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function newCsrfToken() {
  return randomToken(24);
}

export function currentCsrfToken(request) {
  return parseCookies(request.headers.get('Cookie'))[csrfCookieName(request)] || null;
}

export function assertSameOrigin(request) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) throw new HttpError(403, 'Cross-origin request blocked');
  const site = request.headers.get('Sec-Fetch-Site');
  if (site && !['same-origin', 'none'].includes(site)) throw new HttpError(403, 'Cross-site request blocked');
}

export function assertCsrf(request) {
  assertSameOrigin(request);
  const cookie = currentCsrfToken(request);
  const header = request.headers.get('X-CSRF-Token');
  const enc = new TextEncoder();
  if (!cookie || !header || !timingSafeEqual(enc.encode(cookie), enc.encode(header))) {
    throw new HttpError(403, 'Missing or invalid CSRF token. Reload the page and try again.');
  }
}
