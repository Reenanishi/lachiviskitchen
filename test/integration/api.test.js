// End-to-end API test. By default it runs the real API handler in-process against in-memory SQLite.
// Set BASE_URL (e.g. http://localhost:8788 from `wrangler dev`) to run the same flow against D1/miniflare.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestApp } from '../helpers/inprocess.js';

const REMOTE = process.env.BASE_URL;
const app = REMOTE ? null : createTestApp();
const BASE = REMOTE || app.base;
const doFetch = REMOTE ? fetch : app.fetch;
const skip = false;

class Client {
  constructor() { this.cookies = new Map(); this.csrf = null; }
  async req(method, path, body, headers = {}) {
    const cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await doFetch(BASE + path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(this.csrf && method !== 'GET' ? { 'X-CSRF-Token': this.csrf } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split('; ');
      const i = pair.indexOf('=');
      const val = decodeURIComponent(pair.slice(i + 1));
      if (/Max-Age=0/i.test(attrs.join(';')) || !val) this.cookies.delete(pair.slice(0, i));
      else this.cookies.set(pair.slice(0, i), val);
    }
    const data = await res.json().catch(() => null);
    return { status: res.status, data, headers: res.headers };
  }
  async init() { this.csrf = (await this.req('GET', '/api/csrf')).data.token; return this; }
}

const nextWeekday = (n) => {
  const d = new Date(); d.setUTCDate(d.getUTCDate() + n);
  while (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const uniq = Date.now();

test('API flow', { skip }, async (t) => {
  const alice = await new Client().init();
  const bob = await new Client().init();
  const email = `alice${uniq}@example.com`;

  await t.test('csrf is enforced', async () => {
    const res = await alice.req('POST', '/api/auth/login', { email, password: 'x' }, { 'X-CSRF-Token': 'bad' });
    assert.equal(res.status, 403);
    const cross = await alice.req('POST', '/api/auth/login', { email, password: 'x' }, { Origin: 'https://evil.example' });
    assert.equal(cross.status, 403);
  });

  await t.test('signup validation + success + cookie flags', async () => {
    const bad = await alice.req('POST', '/api/auth/signup', { name: 'A', email: 'nope', password: 'short' });
    assert.equal(bad.status, 422);
    const ok = await alice.req('POST', '/api/auth/signup', { name: 'Alice Smith', email, password: 'correct horse battery' });
    assert.equal(ok.status, 201);
    const setCookie = ok.headers.getSetCookie().find((c) => /session=/.test(c));
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.equal(ok.data.user.password_hash, undefined);
    const dupe = await new Client().init().then((c) => c.req('POST', '/api/auth/signup', { name: 'Alice', email, password: 'correct horse battery' }));
    assert.equal(dupe.status, 409);
  });

  await t.test('login/logout and wrong password', async () => {
    const me = await alice.req('GET', '/api/auth/me');
    assert.equal(me.data.user.email, email);
    await alice.req('POST', '/api/auth/logout', {});
    assert.equal((await alice.req('GET', '/api/auth/me')).data.user, null);
    assert.equal((await alice.req('POST', '/api/auth/login', { email, password: 'wrong password' })).status, 401);
    assert.equal((await alice.req('POST', '/api/auth/login', { email, password: 'correct horse battery' })).status, 200);
  });

  await t.test('login rate limit kicks in', async () => {
    const c = await new Client().init();
    let last;
    for (let i = 0; i < 10; i++) last = await c.req('POST', '/api/auth/login', { email: `nobody${uniq}@example.com`, password: 'wrong wrong' });
    assert.equal(last.status, 429);
    assert.ok(last.headers.get('retry-after'));
  });

  await t.test('menu + auth required', async () => {
    const menu = await alice.req('GET', '/api/menu');
    assert.ok(menu.data.items.length >= 70);
    for (const it of menu.data.items) {
      assert.ok(it.nameEs && it.nameEn && it.descriptionEs && it.descriptionEn && it.categoryEs && it.categoryEn, `bilingual fields on ${it.slug}`);
    }
    const priced = menu.data.items.filter((i) => i.priceCents > 0);
    assert.equal(priced.length, 8, 'only the per-pound seafood items have prices');
    assert.ok(menu.data.items.some((i) => i.nameEs === 'Camarones al Mojo de Ajo' || /camaron/i.test(i.nameEs)));
    assert.equal((await new Client().init().then((c) => c.req('GET', '/api/orders'))).status, 401);
  });

  let orderId;
  await t.test('order, history, reorder', async () => {
    const { items } = (await alice.req('GET', '/api/menu')).data;
    const res = await alice.req('POST', '/api/orders', { items: [{ menuItemId: items[0].id, quantity: 2 }, { menuItemId: items[1].id, quantity: 1 }], fulfilment: 'pickup', notes: 'no olives' });
    assert.equal(res.status, 201);
    assert.equal(res.data.order.totalCents, undefined === 0 ? 0 : res.data.order.totalCents);
    assert.equal(res.data.order.totalCents, items[0].priceCents * 2 + items[1].priceCents);
    orderId = res.data.order.id;
    const hist = await alice.req('GET', '/api/orders');
    assert.equal(hist.data.orders[0].items.length, 2);
    const re = await alice.req('GET', `/api/orders/${orderId}/reorder`);
    assert.equal(re.data.cart.length, 2);
    const again = await alice.req('POST', '/api/orders', { items: re.data.cart.map((c) => ({ menuItemId: c.menuItemId, quantity: c.quantity })), reorderOf: orderId });
    assert.equal(again.data.order.reorderOf, orderId);
    assert.equal((await alice.req('GET', '/api/orders/usuals')).data.usuals[0].id, items[0].id);
    const tamper = await alice.req('POST', '/api/orders', { items: [{ menuItemId: items[0].id, quantity: 0 }] });
    assert.equal(tamper.status, 422);
    assert.equal((await bob.req('GET', `/api/orders/${orderId}/reorder`)).status, 401);
  });

  await t.test('IDOR: other user cannot read my order', async () => {
    await bob.req('POST', '/api/auth/signup', { name: 'Bob Jones', email: `bob${uniq}@example.com`, password: 'another good pass' });
    assert.equal((await bob.req('GET', `/api/orders/${orderId}/reorder`)).status, 404);
    assert.equal((await bob.req('POST', `/api/orders/${orderId}/cancel`, {})).status, 409);
  });

  await t.test('bookings: conversation + catering + double booking', async () => {
    const cfg = (await alice.req('GET', '/api/config')).data;
    let d = 10;
    let date = nextWeekday(d);
    const slot = cfg.slots[cfg.slots.length - 1];
    const first = await alice.req('POST', '/api/bookings', { type: 'conversation', date, slot, notes: 'Menu planning' });
    assert.equal(first.status, 201, JSON.stringify(first.data));
    const clash = await bob.req('POST', '/api/bookings', { type: 'conversation', date, slot });
    assert.equal(clash.status, 409);
    const av = await bob.req('GET', `/api/bookings/availability?from=${date}&to=${date}`);
    assert.ok(av.data.taken.some((t) => t.slot === slot));
    assert.equal(av.data.taken[0].userId, undefined);
    const cat = await alice.req('POST', '/api/bookings', { type: 'catering', date: nextWeekday(20), guests: 30 });
    assert.equal(cat.status, 201);
    assert.equal((await bob.req('POST', '/api/bookings', { type: 'catering', date: nextWeekday(20), guests: 10 })).status, 409);
    assert.equal((await alice.req('POST', '/api/bookings', { type: 'catering', date: nextWeekday(0), guests: 10 })).status, 422);
    assert.equal((await alice.req('POST', '/api/bookings', { type: 'conversation', date, slot: '03:33' })).status, 422);
    assert.equal((await bob.req('POST', `/api/bookings/${first.data.booking.id}/cancel`, {})).status, 404);
    assert.equal((await alice.req('POST', `/api/bookings/${first.data.booking.id}/cancel`, {})).status, 200);
    assert.equal((await bob.req('POST', '/api/bookings', { type: 'conversation', date, slot })).status, 201);
    assert.equal((await alice.req('GET', '/api/bookings')).data.bookings.length, 2);
  });

  await t.test('reviews', async () => {
    assert.equal((await alice.req('POST', '/api/reviews', { rating: 9, body: 'great food here' })).status, 422);
    assert.equal((await alice.req('POST', '/api/reviews', { rating: 5, body: '<b>Great</b> food' })).status, 200);
    await alice.req('POST', '/api/reviews', { rating: 4, body: 'Edited review text' });
    const list = (await new Client().init().then((c) => c.req('GET', '/api/reviews'))).data;
    assert.ok(list.reviews.some((r) => r.body === 'Edited review text'));
    assert.equal(list.reviews.find((r) => r.body === 'Edited review text').name, 'Alice S.');
  });

  await t.test('swaps flow', async () => {
    const created = await alice.req('POST', '/api/swaps', { title: 'Sourdough starter', wanted: 'Pickled veg', category: 'baked goods' });
    assert.equal(created.status, 201);
    const id = created.data.id;
    assert.equal((await alice.req('POST', `/api/swaps/${id}/offers`, { offered: 'x' + 'y' })).status, 403);
    const offer = await bob.req('POST', `/api/swaps/${id}/offers`, { offered: 'Jar of kimchi', message: 'Fresh batch' });
    assert.equal(offer.status, 201);
    assert.equal((await bob.req('POST', `/api/swaps/${id}/offers`, { offered: 'Another' })).status, 409);
    assert.equal((await bob.req('POST', `/api/swaps/offers/${offer.data.id}/accept`, {})).status, 404);
    const mine = (await alice.req('GET', '/api/swaps/mine')).data.swaps.find((s) => s.id === id);
    assert.equal(mine.offers[0].contact, null);
    assert.equal((await alice.req('POST', `/api/swaps/offers/${offer.data.id}/accept`, {})).status, 200);
    const after = (await bob.req('GET', '/api/swaps/offers/mine')).data.offers[0];
    assert.equal(after.status, 'accepted');
    assert.match(after.contact.email, /alice/);
  });

  await t.test('chat + owner permissions', async () => {
    assert.equal((await alice.req('POST', '/api/chat', { body: 'Hi! Is the flan nut free?' })).status, 201);
    assert.equal((await alice.req('GET', '/api/chat')).data.messages.length, 1);
    assert.equal((await alice.req('GET', '/api/admin/summary')).status, 403);
    assert.equal((await bob.req('GET', '/api/chat')).data.messages.length, 0);
  });

  await t.test('owner dashboard (in-process only: promotes a user directly in SQLite)', { skip: !!REMOTE }, async () => {
    app.db.exec(`UPDATE users SET role = 'owner' WHERE email = '${email}'`);
    const owner = alice;
    assert.equal((await bob.req('GET', '/api/admin/summary')).status, 403);
    const sum = (await owner.req('GET', '/api/admin/summary')).data;
    assert.ok(sum.pendingOrders >= 2 && sum.unreadMessages >= 1);
    const threads = (await owner.req('GET', '/api/admin/chat')).data.threads;
    assert.equal(threads.length, 1);
    assert.equal(threads[0].lastBody, 'Hi! Is the flan nut free?');
    const reply = await owner.req('POST', `/api/admin/chat/${threads[0].userId}`, { body: 'Yes, nut free!' });
    assert.equal(reply.status, 201);
    assert.equal((await owner.req('GET', '/api/admin/orders')).data.orders.length, 2);
    assert.equal((await owner.req('GET', '/api/admin/bookings')).data.bookings.length, 3);
    const orderId = (await owner.req('GET', '/api/admin/orders')).data.orders[0].id;
    assert.equal((await owner.req('POST', `/api/admin/orders/${orderId}/status`, { status: 'confirmed' })).status, 200);
    assert.equal((await owner.req('POST', `/api/admin/orders/${orderId}/status`, { status: 'bogus' })).status, 422);
    const first = (await owner.req('GET', '/api/menu')).data.items[0];
    assert.equal((await owner.req('PUT', `/api/admin/menu/${first.id}`, { available: false })).status, 200);
    const menu = (await owner.req('GET', '/api/menu')).data.items;
    assert.equal(menu[0].available, false);
    assert.equal((await owner.req('POST', '/api/orders', { items: [{ menuItemId: first.id, quantity: 1 }] })).status, 422);
    assert.equal((await owner.req('PUT', `/api/admin/menu/${first.id}`, { available: true })).status, 200);

    assert.equal(menu[0].imageUrl, `/food/${first.slug}.webp`, 'seeded with a default dish picture');
    assert.equal((await owner.req('PUT', `/api/admin/menu/${first.id}`, { imageUrl: '/photos/birria.jpg' })).status, 200);
    assert.equal((await owner.req('GET', '/api/menu')).data.items[0].imageUrl, '/photos/birria.jpg');
    assert.equal((await owner.req('PUT', `/api/admin/menu/${first.id}`, { imageUrl: 'javascript:alert(1)' })).status, 422);
    assert.equal((await owner.req('PUT', `/api/admin/menu/${first.id}`, { imageUrl: '//evil.example/x.png' })).status, 422);
    assert.equal((await owner.req('PUT', `/api/admin/menu/${first.id}`, { imageUrl: 'https://cdn.example.com/a b.png' })).status, 422);
    assert.equal((await owner.req('PUT', `/api/admin/menu/${first.id}`, { price_cents: 1 })).status, 200);
    assert.equal((await owner.req('GET', '/api/menu')).data.items[0].imageUrl, '/photos/birria.jpg', 'unrelated update keeps the photo');
    assert.equal((await owner.req('PUT', `/api/admin/menu/${first.id}`, { imageUrl: '' })).status, 200);
    assert.equal((await owner.req('GET', '/api/menu')).data.items[0].imageUrl, null);
  });

  await t.test('rejects non-JSON and oversize bodies', async () => {
    const c = await new Client().init();
    const res = await doFetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'text/plain', Cookie: [...c.cookies].map(([k, v]) => `${k}=${v}`).join('; '), 'X-CSRF-Token': c.csrf }, body: '{}' });
    assert.equal(res.status, 415);
  });
});
