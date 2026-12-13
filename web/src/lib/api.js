// Fetch wrapper: JSON in/out, CSRF token handling, typed errors.
import { t } from './i18n.js';

export class ApiError extends Error {
  constructor(status, message, field) {
    super(t(message));
    this.status = status;
    this.field = field;
  }
}

let csrfToken = null;

async function fetchCsrf() {
  const res = await fetch('/api/csrf', { credentials: 'same-origin' });
  csrfToken = (await res.json()).token;
  return csrfToken;
}

export async function api(method, path, body) {
  const mutating = method !== 'GET';
  for (let attempt = 0; attempt < 2; attempt++) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (mutating) headers['X-CSRF-Token'] = csrfToken || (await fetchCsrf());
    let res;
    try {
      res = await fetch(`/api${path}`, {
        method,
        headers,
        credentials: 'same-origin',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(0, 'Network error. Check your connection and try again.');
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 403 && mutating && attempt === 0 && /CSRF/i.test(data.error || '')) {
      csrfToken = null;
      continue;
    }
    if (!res.ok) throw new ApiError(res.status, data.error || 'Request failed', data.field);
    return data;
  }
  throw new ApiError(403, 'Security check failed. Please reload the page.');
}

export const get = (path) => api('GET', path);
export const post = (path, body = {}) => api('POST', path, body);
export const put = (path, body = {}) => api('PUT', path, body);
export const del = (path) => api('DELETE', path);
