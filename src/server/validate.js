// Tiny input validation helpers. Every function throws HttpError(400/422) on bad input and returns a clean value.
import { HttpError } from './http.js';

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function fail(field, message) {
  throw new HttpError(422, `${field}: ${message}`, { field });
}

export function str(value, field, { min = 0, max = 500, required = true, multiline = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required && min > 0) fail(field, 'is required');
    return '';
  }
  if (typeof value !== 'string') fail(field, 'must be text');
  let v = value.normalize('NFC').replace(CONTROL, '');
  if (!multiline) v = v.replace(/[\r\n\t]+/g, ' ');
  v = v.trim();
  if (v.length < min) fail(field, min === 1 ? 'is required' : `must be at least ${min} characters`);
  if (v.length > max) fail(field, `must be at most ${max} characters`);
  return v;
}

export function email(value) {
  const v = str(value, 'email', { min: 3, max: 254 }).toLowerCase();
  if (!/^[^\s@<>()",;:\\]+@[^\s@<>()",;:\\]+\.[^\s@<>()",;:\\]{2,}$/.test(v)) fail('email', 'is not a valid address');
  return v;
}

export function phone(value, { required = false } = {}) {
  const v = str(value, 'phone', { max: 25, required });
  if (!v) return '';
  if (!/^\+?[0-9 ()\-.]{7,25}$/.test(v)) fail('phone', 'is not a valid phone number');
  return v;
}

export function password(value, forEmail = '') {
  if (typeof value !== 'string') fail('password', 'is required');
  if (value.length < 8) fail('password', 'must be at least 8 characters');
  if (value.length > 128) fail('password', 'must be at most 128 characters');
  if (forEmail && value.toLowerCase() === forEmail.toLowerCase()) fail('password', 'must not be your email');
  if (/^(.)\1+$/.test(value)) fail('password', 'is too simple');
  return value;
}

export function int(value, field, { min = -Infinity, max = Infinity, required = true } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) fail(field, 'is required');
    return null;
  }
  const n = typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : value;
  if (!Number.isInteger(n)) fail(field, 'must be a whole number');
  if (n < min || n > max) fail(field, `must be between ${min} and ${max}`);
  return n;
}

export function oneOf(value, field, allowed) {
  if (!allowed.includes(value)) fail(field, `must be one of: ${allowed.join(', ')}`);
  return value;
}

export function dateStr(value, field = 'date') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(field, 'must be YYYY-MM-DD');
  const d = new Date(value + 'T00:00:00Z');
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) fail(field, 'is not a real date');
  return value;
}

export function idParam(value, field = 'id') {
  return int(value, field, { min: 1, max: 2 ** 31 });
}

/** Menu photo: an https:// URL or a site-relative path like /photos/x.jpg. Empty clears it (returns null). */
export function imageUrl(value, field = 'imageUrl') {
  if (value === null || value === undefined) return null;
  const s = str(value, field, { max: 500, required: false });
  if (!s) return null;
  if (/[\s"'<>\\`]/.test(s)) fail(field, 'contains characters that are not allowed');
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  let url;
  try { url = new URL(s); } catch { fail(field, 'enter a full https:// link or a path starting with /'); }
  if (url.protocol !== 'https:') fail(field, 'link must start with https://');
  return s;
}
