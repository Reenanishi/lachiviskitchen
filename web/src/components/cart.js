import { h } from '../lib/dom.js';
import { getState, setState, subscribe, setQuantity, cartTotal } from '../lib/store.js';
import { post } from '../lib/api.js';
import { money, isoDate } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { navigate } from '../lib/router.js';
import { requireAuth } from './auth.js';
import { openDialog, showFormError, withBusy } from './ui.js';

export function openCart({ reorderOf = null } = {}) {
  const body = h('div', { class: 'stack' });
  const { dialog, close } = openDialog(body, { variant: 'drawer', label: 'Your cart' });
  let currentReorderOf = reorderOf;
  const unsub = subscribe('cart', render);
  dialog.addEventListener('close', unsub);

  function render() {
    const { cart } = getState();
    if (!cart.length) {
      body.replaceChildren(h('h2', {}, 'Your cart'), h('div', { class: 'empty' }, 'Your cart is empty. Add something delicious from the menu!'),
        h('button', { class: 'btn', type: 'button', onclick: () => { close(); navigate('/'); } }, 'Browse the menu'));
      return;
    }
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const form = h('form', { novalidate: true, class: 'stack' },
      h('div', { class: 'field' }, h('label', { for: 'ord-ful' }, 'How would you like it?'),
        h('select', { id: 'ord-ful', name: 'fulfilment' }, h('option', { value: 'pickup' }, 'Pickup'), h('option', { value: 'delivery' }, 'Delivery (we will confirm details)'))),
      h('div', { class: 'field' }, h('label', { for: 'ord-date' }, 'Needed by (optional)'), h('input', { id: 'ord-date', name: 'neededBy', type: 'date', min: isoDate(tomorrow) })),
      h('div', { class: 'field' }, h('label', { for: 'ord-notes' }, 'Notes (allergies, spice level...)'), h('textarea', { id: 'ord-notes', name: 'notes', maxLength: 500 })),
      h('div', { class: 'total' }, h('span', {}, 'Total'), h('span', {}, money(cartTotal()))),
      h('p', { class: 'muted small' }, 'No payment now. We confirm your order, and you pay at pickup or delivery.'),
      h('button', { class: 'btn btn-block', type: 'submit' }, 'Place order'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!(await requireAuth('Sign in to place your order.'))) return;
      const data = Object.fromEntries(new FormData(form));
      await withBusy(form.querySelector('button[type=submit]'), async () => {
        try {
          const items = getState().cart.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity }));
          const { order } = await post('/orders', { items, fulfilment: data.fulfilment, neededBy: data.neededBy || undefined, notes: data.notes, reorderOf: currentReorderOf || undefined });
          setState({ cart: [] });
          close();
          toast(`Order #${order.id} placed. Check your email for details.`, 'success');
          navigate('/account');
        } catch (err) { showFormError(form, err); }
      });
    });
    body.replaceChildren(
      h('h2', {}, 'Your cart'),
      ...cart.map((l) => h('div', { class: 'cart-line' },
        h('span', { class: 'emoji', 'aria-hidden': 'true' }, l.emoji ?? '🍽️'),
        h('div', {}, h('strong', {}, l.name), h('div', { class: 'muted small' }, `${money(l.priceCents)} per ${l.unit ?? 'each'}`)),
        h('div', { class: 'qty' },
          h('button', { type: 'button', 'aria-label': `Remove one ${l.name}`, onclick: () => setQuantity(l.menuItemId, l.quantity - 1) }, '−'),
          h('span', { 'aria-live': 'polite' }, String(l.quantity)),
          h('button', { type: 'button', 'aria-label': `Add one ${l.name}`, onclick: () => setQuantity(l.menuItemId, l.quantity + 1) }, '+')))),
      form);
  }
  render();
}
