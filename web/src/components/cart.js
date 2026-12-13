import { h, icon } from '../lib/dom.js';
import { getState, setState, subscribe, setQuantity, cartTotal } from '../lib/store.js';
import { post } from '../lib/api.js';
import { money, priceLabel, isoDate } from '../lib/format.js';
import { t, itemName } from '../lib/i18n.js';
import { reducedMotion } from '../lib/motion.js';
import { navigate } from '../lib/router.js';
import { requireAuth } from './auth.js';
import { openDialog, showFormError, withBusy } from './ui.js';
import { unitText } from './menu.js';

const hasUnpriced = (cart) => cart.some((l) => l.priceCents === 0);

function successView(order, close) {
  return h('div', { class: 'order-success', role: 'status' },
    h('div', { class: 'check-wrap' },
      h('svg', { class: 'check', viewBox: '0 0 52 52', width: 96, height: 96, 'aria-hidden': 'true' },
        h('circle', { class: 'check-circle', cx: 26, cy: 26, r: 24, fill: 'none' }),
        h('path', { class: 'check-mark', fill: 'none', d: 'M14 27l8 8 16-17' })),
      ...(reducedMotion() ? [] : Array.from({ length: 12 }, (_, i) => h('span', { class: 'confetti', style: `--a:${i * 30}deg;--d:${(i % 3) * 40}ms` })))),
    h('h2', {}, t('Order placed!')),
    h('p', { class: 'muted' }, t('Thank you! We received order #{id}. We will confirm it shortly.', { id: order.id })),
    h('div', { class: 'stack' },
      h('button', { class: 'btn btn-block', type: 'button', onclick: () => { close(); navigate('/account'); } }, t('View my orders')),
      h('button', { class: 'btn btn-ghost btn-block', type: 'button', onclick: () => { close(); navigate('/'); } }, t('Keep browsing'))));
}

export function openCart({ reorderOf = null } = {}) {
  const body = h('div', { class: 'cart' });
  const { dialog, close } = openDialog(body, { variant: 'drawer', label: 'Your cart' });
  let done = false;

  const title = h('h2', {});
  const lines = h('div', { class: 'cart-lines' });
  const totalNum = h('span', { class: 'total-num' });
  const note = h('p', { class: 'muted small', hidden: true }, t('Some items are priced on request. We will confirm the final total with you.'));
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const form = h('form', { novalidate: true, class: 'stack cart-form' },
    h('div', { class: 'field' }, h('label', { for: 'ord-ful' }, t('How would you like it?')),
      h('select', { id: 'ord-ful', name: 'fulfilment' }, h('option', { value: 'pickup' }, t('Pickup')), h('option', { value: 'delivery' }, t('Delivery (we will confirm details)')))),
    h('div', { class: 'field' }, h('label', { for: 'ord-date' }, t('Needed by (optional)')), h('input', { id: 'ord-date', name: 'neededBy', type: 'date', min: isoDate(tomorrow) })),
    h('div', { class: 'field' }, h('label', { for: 'ord-notes' }, t('Notes (allergies, spice level...)')), h('textarea', { id: 'ord-notes', name: 'notes', maxLength: 500 })),
    h('div', { class: 'total' }, h('span', {}, t('Total')), totalNum),
    note,
    h('p', { class: 'muted small' }, t('No payment now. We confirm your order, and you pay at pickup or delivery.')),
    h('button', { class: 'btn btn-block btn-place', type: 'submit' }, h('span', { class: 'btn-label' }, t('Place order')), h('span', { class: 'spinner', 'aria-hidden': 'true' })));
  const empty = h('div', {},
    h('div', { class: 'empty' }, t('Your cart is empty. Add something delicious from the menu!')),
    h('button', { class: 'btn', type: 'button', onclick: () => { close(); navigate('/'); } }, t('Browse the menu')));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!(await requireAuth(t('Sign in to place your order.')))) return;
    const data = Object.fromEntries(new FormData(form));
    const btn = form.querySelector('button[type=submit]');
    await withBusy(btn, async () => {
      btn.classList.add('loading');
      try {
        const items = getState().cart.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity }));
        const { order } = await post('/orders', { items, fulfilment: data.fulfilment, neededBy: data.neededBy || undefined, notes: data.notes, reorderOf: reorderOf || undefined });
        done = true;
        setState({ cart: [] });
        body.replaceChildren(successView(order, close));
        body.classList.add('is-success');
      } catch (err) { showFormError(form, err); } finally { btn.classList.remove('loading'); }
    });
  });

  let lastTotal = null;
  function renderLine(l) {
    const name = itemName(l);
    return h('div', { class: 'cart-line', dataset: { id: String(l.menuItemId) } },
      h('span', { class: 'emoji', 'aria-hidden': 'true' }, l.emoji ?? '🍽️'),
      h('div', {}, h('strong', {}, name), h('div', { class: 'muted small' }, l.priceCents > 0 ? `${money(l.priceCents)} ${unitText(l)}` : priceLabel(0))),
      h('div', { class: 'qty' },
        h('button', { type: 'button', 'aria-label': t('Remove one {name}', { name }), onclick: () => removeOne(l) }, '−'),
        h('span', { 'aria-live': 'polite' }, String(l.quantity)),
        h('button', { type: 'button', 'aria-label': t('Add one {name}', { name }), onclick: () => setQuantity(l.menuItemId, l.quantity + 1) }, '+')));
  }
  function removeOne(l) {
    if (l.quantity > 1) { setQuantity(l.menuItemId, l.quantity - 1); return; }
    const row = lines.querySelector(`[data-id="${l.menuItemId}"]`);
    if (!row || reducedMotion()) { setQuantity(l.menuItemId, 0); return; }
    row.classList.add('leaving');
    setTimeout(() => setQuantity(l.menuItemId, 0), 220);
  }

  function render() {
    if (done) return;
    const { cart } = getState();
    title.textContent = t('Your cart');
    if (!cart.length) { body.replaceChildren(title, empty); return; }
    if (!form.isConnected) body.replaceChildren(title, lines, form);
    const existing = new Map([...lines.children].map((el) => [el.dataset.id, el]));
    const next = cart.map((l) => {
      const old = existing.get(String(l.menuItemId));
      const fresh = renderLine(l);
      if (old) { old.replaceWith(fresh); return fresh; }
      fresh.classList.add('entering');
      return fresh;
    });
    lines.replaceChildren(...next);
    const total = cartTotal();
    totalNum.textContent = total === 0 && hasUnpriced(cart) ? priceLabel(0) : money(total) + (hasUnpriced(cart) ? ` ${t('+ price on request')}` : '');
    note.hidden = !hasUnpriced(cart);
    if (lastTotal !== null && lastTotal !== total && !reducedMotion()) {
      totalNum.classList.remove('tick-up');
      void totalNum.offsetWidth;
      totalNum.classList.add('tick-up');
    }
    lastTotal = total;
  }

  const unsub = subscribe('cart', render);
  dialog.addEventListener('close', unsub);
  render();
}
