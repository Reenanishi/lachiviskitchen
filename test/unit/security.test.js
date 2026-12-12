import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../../src/server/security/password.js';
import { assertCsrf, assertSameOrigin } from '../../src/server/security/csrf.js';
import { parseCookies, serializeCookie } from '../../src/server/http.js';
import * as v from '../../src/server/validate.js';

test('password hashing is salted, verifiable and rejects wrong/malformed', async () => {
  const a = await hashPassword('s3cret-password');
  const b = await hashPassword('s3cret-password');
  assert.notEqual(a, b);
  assert.match(a, /^pbkdf2\$sha256\$100000\$/);
  assert.equal(await verifyPassword('s3cret-password', a), true);
  assert.equal(await verifyPassword('wrong', a), false);
  assert.equal(await verifyPassword('x', '!disabled'), false);
  assert.equal(await verifyPassword('x', 'pbkdf2$sha256$999999999$AA==$AA=='), false);
});

const req = (headers, url = 'https://lachiviskitchen.com/api/x') => new Request(url, { method: 'POST', headers });

test('csrf: needs matching cookie and header', () => {
  const ok = req({ Cookie: '__Host-csrf=abc123', 'X-CSRF-Token': 'abc123', Origin: 'https://lachiviskitchen.com' });
  assert.doesNotThrow(() => assertCsrf(ok));
  assert.throws(() => assertCsrf(req({ Cookie: '__Host-csrf=abc123' })), /CSRF/);
  assert.throws(() => assertCsrf(req({ Cookie: '__Host-csrf=abc123', 'X-CSRF-Token': 'zzz' })), /CSRF/);
  assert.throws(() => assertCsrf(req({ 'X-CSRF-Token': 'abc123' })), /CSRF/);
});

test('csrf: cross-origin blocked', () => {
  assert.throws(() => assertSameOrigin(req({ Origin: 'https://evil.example' })), /Cross-origin/);
  assert.throws(() => assertSameOrigin(req({ 'Sec-Fetch-Site': 'cross-site' })), /Cross-site/);
  assert.doesNotThrow(() => assertSameOrigin(req({ 'Sec-Fetch-Site': 'same-origin' })));
});

test('cookies round trip', () => {
  const c = serializeCookie('a', 'b c', { httpOnly: true, secure: true, maxAge: 5 });
  assert.match(c, /HttpOnly; Secure|Secure; HttpOnly|HttpOnly/);
  assert.deepEqual(parseCookies('a=b%20c; x=1'), { a: 'b c', x: '1' });
});

test('validators', () => {
  assert.equal(v.email(' Foo@Bar.COM '), 'foo@bar.com');
  assert.throws(() => v.email('a@b'), /valid/);
  assert.throws(() => v.email('a b@c.com'), /valid/);
  assert.throws(() => v.password('short'), /8/);
  assert.throws(() => v.password('aaaaaaaaaa'), /simple/);
  assert.equal(v.str('  hi\u0000 there ', 'x', { min: 1 }), 'hi there');
  assert.equal(v.str('a\nb', 'x', { multiline: false }), 'a b');
  assert.throws(() => v.str(123, 'x', { min: 1 }), /text/);
  assert.throws(() => v.dateStr('2025-02-30'), /real date/);
  assert.equal(v.int('5', 'n', { min: 1, max: 9 }), 5);
  assert.throws(() => v.int(1.5, 'n'), /whole/);
  assert.throws(() => v.phone('abc'), /phone/);
});
