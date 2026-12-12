import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBooking } from '../../src/server/routes/bookings.js';
import { priceCart } from '../../src/server/routes/orders.js';
import { getConfig, addDays } from '../../src/server/config.js';

const config = getConfig({ SITE_TIMEZONE: 'America/Los_Angeles', CONVERSATION_SLOTS: '10:00,14:00', CONVERSATION_DAYS: '1,2,3,4,5', CATERING_MIN_LEAD_DAYS: '3', BOOKING_MAX_AHEAD_DAYS: '60' });
const now = new Date('2026-12-14T18:00:00Z'); // Monday 10:00 in Los Angeles

test('conversation booking rules', () => {
  assert.deepEqual(validateBooking({ type: 'conversation', date: '2026-12-15', slot: '10:00' }, config, now).slot, '10:00');
  assert.throws(() => validateBooking({ type: 'conversation', date: '2026-12-14', slot: '10:00' }, config, now), /passed/); // same time
  assert.doesNotThrow(() => validateBooking({ type: 'conversation', date: '2026-12-14', slot: '14:00' }, config, now));
  assert.throws(() => validateBooking({ type: 'conversation', date: '2026-12-13', slot: '10:00' }, config, now), /passed/);
  assert.throws(() => validateBooking({ type: 'conversation', date: '2026-12-19', slot: '10:00' }, config, now), /not offered/); // Saturday
  assert.throws(() => validateBooking({ type: 'conversation', date: '2026-12-15', slot: '10:30' }, config, now), /slot/);
  assert.throws(() => validateBooking({ type: 'conversation', date: '2027-06-01', slot: '10:00' }, config, now), /ahead/);
});

test('catering booking rules', () => {
  assert.equal(validateBooking({ type: 'catering', date: '2026-12-17', guests: 20 }, config, now).slot, '');
  assert.throws(() => validateBooking({ type: 'catering', date: '2026-12-16', guests: 20 }, config, now), /notice/);
  assert.throws(() => validateBooking({ type: 'catering', date: '2026-12-20' }, config, now), /guests/);
  assert.throws(() => validateBooking({ type: 'catering', date: '2026-12-20', guests: 0 }, config, now), /guests/);
});

test('cart pricing uses server prices and rejects bad lines', () => {
  const menu = new Map([[1, { id: 1, name: 'A', price_cents: 500, available: 1 }], [2, { id: 2, name: 'B', price_cents: 100, available: 0 }]]);
  const lines = priceCart([{ menuItemId: 1, quantity: 3, price_cents: 1 }], menu);
  assert.equal(lines[0].price_cents, 500);
  assert.throws(() => priceCart([], menu), /at least one/);
  assert.throws(() => priceCart([{ menuItemId: 2, quantity: 1 }], menu), /not available/);
  assert.throws(() => priceCart([{ menuItemId: 9, quantity: 1 }], menu), /not on the menu/);
  assert.throws(() => priceCart([{ menuItemId: 1, quantity: 1 }, { menuItemId: 1, quantity: 1 }], menu), /duplicate/);
  assert.throws(() => priceCart([{ menuItemId: 1, quantity: 99 }], menu), /quantity/);
});

test('addDays', () => assert.equal(addDays('2026-12-30', 3), '2027-01-02'));
