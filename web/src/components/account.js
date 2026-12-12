import { h, icon, mount } from '../lib/dom.js';
import { get, post, put } from '../lib/api.js';
import { getState, setState, addToCart, subscribe } from '../lib/store.js';
import { money, prettyDate, prettyTime, prettyStamp } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { navigate } from '../lib/router.js';
import { requireAuth, refreshUserData } from './auth.js';
import { openCart } from './cart.js';
import { itemToCartLine } from './menu.js';
import { field, pill, showFormError, withBusy } from './ui.js';

const TABS = [['orders', 'Orders'], ['bookings', 'Bookings'], ['swaps', 'My swaps'], ['favorites', 'Favorites'], ['profile', 'Profile']];

export function accountView(container, [tab = 'orders']) {
  const root = h('div', { class: 'container section' });
  const content = h('div');
  container.append(root);
  let unsub = () => {};

  (async () => {
    if (!getState().user && !(await requireAuth('Sign in to see your history.'))) { navigate('/'); return; }
    root.append(
      h('h2', {}, `Hi ${getState().user.name.split(' ')[0]}`),
      h('div', { class: 'tabs', role: 'tablist' }, ...TABS.map(([key, label]) =>
        h('button', { class: 'tab', role: 'tab', 'aria-selected': String(key === tab), type: 'button', onclick: () => navigate(`/account/${key}`) }, label))),
      content);
    const render = { orders: ordersTab, bookings: bookingsTab, swaps: swapsTab, favorites: favoritesTab, profile: profileTab }[tab] ?? ordersTab;
    unsub = render(content) || unsub;
  })();
  return () => unsub();
}

const lineList = (items, { reusable = false } = {}) => h('ul', { class: 'lines' }, ...items.map((i) => {
  const menuItem = getState().menu.find((m) => m.id === i.menuItemId);
  return h('li', {},
    h('span', {}, `${i.quantity} × ${i.name}`),
    h('span', { class: 'row' },
      h('span', { class: 'muted' }, money(i.priceCents * i.quantity)),
      reusable && menuItem?.available ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', title: 'Add this item to your cart', onclick: () => { addToCart({ ...itemToCartLine(menuItem) }, i.quantity); toast(`${menuItem.name} added to cart`, 'success'); } }, '+ Add again') : null));
}));

function loading(el) { el.replaceChildren(h('p', { class: 'muted' }, 'Loading...')); }

async function reorder(order) {
  try {
    const { cart, unavailable } = await get(`/orders/${order.id}/reorder`);
    if (!cart.length) return toast('None of those items are available right now.', 'error');
    setState({ cart });
    if (unavailable.length) toast(`Not available now: ${unavailable.join(', ')}`, 'error');
    if (cart.some((c) => c.priceChanged)) toast('Some prices changed since your last order.');
    openCart({ reorderOf: order.id });
  } catch (err) { toast(err.message, 'error'); }
}

function ordersTab(el) {
  loading(el);
  const load = async () => {
    try {
      const [{ orders }, { usuals }] = await Promise.all([get('/orders'), get('/orders/usuals')]);
      const menu = getState().menu;
      mount(el,
        usuals.length ? h('section', { class: 'section', 'aria-label': 'Your usuals' }, h('h3', {}, 'Your usuals'), h('p', { class: 'muted small' }, 'The things you order most. One tap to add.'),
          h('div', { class: 'usuals' }, ...usuals.map((u) => h('div', { class: 'card usual' }, h('span', { class: 'emoji', 'aria-hidden': 'true' }, u.emoji), h('strong', {}, u.name), h('span', { class: 'muted small' }, `ordered ${u.timesOrdered}×`),
            u.available ? h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { addToCart(itemToCartLine(menu.find((m) => m.id === u.id))); toast(`${u.name} added`, 'success'); } }, '+ Add') : h('span', { class: 'pill pill-cancelled' }, 'Sold out'))))) : null,
        h('h3', {}, 'Order history'),
        orders.length ? h('div', { class: 'list' }, ...orders.map((o) => h('article', { class: 'card entry' },
          h('div', { class: 'entry-head' }, h('strong', {}, `Order #${o.id}`), pill(o.status)),
          h('div', { class: 'muted small' }, `${prettyStamp(o.createdAt)} · ${o.fulfilment}${o.neededBy ? ` · needed by ${prettyDate(o.neededBy)}` : ''}`),
          lineList(o.items, { reusable: true }),
          o.notes ? h('div', { class: 'muted small' }, `Notes: ${o.notes}`) : null,
          h('div', { class: 'entry-head' }, h('strong', {}, money(o.totalCents)),
            h('div', { class: 'entry-actions' },
              o.status === 'pending' ? h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: async () => { try { await post(`/orders/${o.id}/cancel`); toast('Order cancelled.'); load(); } catch (err) { toast(err.message, 'error'); } } }, 'Cancel') : null,
              h('button', { class: 'btn btn-sm', type: 'button', onclick: () => reorder(o) }, icon('repeat', { size: 16 }), 'Reorder all'))))))
          : h('div', { class: 'empty card' }, 'No orders yet. Your history and one-tap reorders will show up here.'));
    } catch (err) { el.replaceChildren(h('p', { class: 'form-error' }, err.message)); }
  };
  load();
}

function bookingsTab(el) {
  loading(el);
  const load = async () => {
    try {
      const { bookings } = await get('/bookings');
      el.replaceChildren(bookings.length ? h('div', { class: 'list' }, ...bookings.map((b) => h('article', { class: 'card entry' },
        h('div', { class: 'entry-head' }, h('strong', {}, b.type === 'catering' ? 'Catering day' : 'Conversation'), pill(b.status)),
        h('div', {}, `${prettyDate(b.date)}${b.slot ? ` at ${prettyTime(b.slot)}` : ''}${b.guests ? ` · ${b.guests} guests` : ''}`),
        b.notes ? h('div', { class: 'muted small' }, b.notes) : null,
        h('div', { class: 'entry-actions' },
          ['pending', 'confirmed'].includes(b.status) ? h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: async () => { try { await post(`/bookings/${b.id}/cancel`); toast('Booking cancelled.'); load(); } catch (err) { toast(err.message, 'error'); } } }, 'Cancel') : null,
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { sessionStorage.setItem('rebook', JSON.stringify({ type: b.type, guests: b.guests, notes: b.notes })); navigate('/book'); } }, icon('repeat', { size: 16 }), 'Book again'))))) : h('div', { class: 'empty card' }, 'No bookings yet.'),
      h('p', {}, h('a', { class: 'btn', href: '#/book' }, 'Book a time')));
    } catch (err) { el.replaceChildren(h('p', { class: 'form-error' }, err.message)); }
  };
  load();
}

function swapsTab(el) {
  loading(el);
  const act = async (path, msg) => { try { await post(path); toast(msg, 'success'); load(); } catch (err) { toast(err.message, 'error'); } };
  const contact = (c) => c && h('div', { class: 'wants card panel' }, h('strong', {}, `Contact ${c.name}: `), c.email, c.phone ? ` · ${c.phone}` : '');
  const load = async () => {
    try {
      const [{ swaps }, { offers }] = await Promise.all([get('/swaps/mine'), get('/swaps/offers/mine')]);
      el.replaceChildren(
        h('h3', {}, 'My listings'),
        swaps.length ? h('div', { class: 'list' }, ...swaps.map((s) => h('article', { class: 'card entry' },
          h('div', { class: 'entry-head' }, h('strong', {}, s.title), pill(s.status)),
          ...s.offers.map((o) => h('div', { class: 'stack' },
            h('div', { class: 'entry-head' }, h('span', {}, `${o.from} offers: `, h('strong', {}, o.offered), o.message ? ` ("${o.message}")` : ''), pill(o.status)),
            o.status === 'pending' && s.status === 'open' ? h('div', { class: 'entry-actions' },
              h('button', { class: 'btn btn-accent btn-sm', type: 'button', onclick: () => act(`/swaps/offers/${o.id}/accept`, 'Offer accepted. Contact details are shared.') }, 'Accept'),
              h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => act(`/swaps/offers/${o.id}/decline`, 'Offer declined.') }, 'Decline')) : null,
            contact(o.contact))),
          s.status !== 'closed' ? h('div', { class: 'entry-actions' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => act(`/swaps/${s.id}/close`, 'Listing closed.') }, 'Close listing')) : null)))
          : h('div', { class: 'empty card' }, 'You have not listed anything yet.'),
        h('h3', { class: 'section' }, 'Offers I made'),
        offers.length ? h('div', { class: 'list' }, ...offers.map((o) => h('article', { class: 'card entry' },
          h('div', { class: 'entry-head' }, h('strong', {}, `${o.offered} → ${o.title}`), pill(o.status)),
          h('div', { class: 'muted small' }, `Listing by ${o.owner}`),
          contact(o.contact),
          o.status === 'pending' ? h('div', { class: 'entry-actions' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => act(`/swaps/offers/${o.id}/withdraw`, 'Offer withdrawn.') }, 'Withdraw')) : null)))
          : h('div', { class: 'empty card' }, 'No offers yet. Browse the Swap board!'),
        h('p', {}, h('a', { class: 'btn', href: '#/swap' }, 'Go to swap board')));
    } catch (err) { el.replaceChildren(h('p', { class: 'form-error' }, err.message)); }
  };
  load();
}

function favoritesTab(el) {
  const render = () => {
    const { menu, favorites } = getState();
    const items = menu.filter((m) => favorites.has(m.id));
    el.replaceChildren(items.length ? h('div', { class: 'grid' }, ...items.map((m) => h('article', { class: 'card entry' },
      h('div', { class: 'entry-head' }, h('strong', {}, `${m.emoji} ${m.name}`), h('span', { class: 'price' }, money(m.priceCents))),
      h('p', { class: 'muted small' }, m.description),
      m.available ? h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { addToCart(itemToCartLine(m)); toast(`${m.name} added`, 'success'); } }, '+ Add to cart') : h('span', { class: 'pill pill-cancelled' }, 'Sold out'))))
      : h('div', { class: 'empty card' }, 'Tap the heart on any menu item to save it here.'));
  };
  render();
  return subscribe('favorites', render);
}

function profileTab(el) {
  const { user } = getState();
  const profile = h('form', { class: 'card panel', novalidate: true },
    h('h3', {}, 'Your details'),
    field('Name', h('input', { name: 'name', value: user.name, maxLength: 60, required: true })),
    field('Email', h('input', { value: user.email, disabled: true })),
    field('Phone', h('input', { name: 'phone', type: 'tel', value: user.phone ?? '', maxLength: 25 })),
    h('button', { class: 'btn', type: 'submit' }, 'Save'));
  profile.addEventListener('submit', async (e) => {
    e.preventDefault();
    await withBusy(profile.querySelector('button'), async () => {
      try { await put('/auth/profile', Object.fromEntries(new FormData(profile))); await refreshUserData(); toast('Saved.', 'success'); } catch (err) { showFormError(profile, err); }
    });
  });
  const pw = h('form', { class: 'card panel', novalidate: true },
    h('h3', {}, 'Change password'),
    field('Current password', h('input', { name: 'current', type: 'password', autocomplete: 'current-password', required: true })),
    field('New password (8+ characters)', h('input', { name: 'next', type: 'password', autocomplete: 'new-password', required: true, minLength: 8 })),
    h('button', { class: 'btn', type: 'submit' }, 'Update password'));
  pw.addEventListener('submit', async (e) => {
    e.preventDefault();
    await withBusy(pw.querySelector('button'), async () => {
      try { await post('/auth/password', Object.fromEntries(new FormData(pw))); pw.reset(); toast('Password changed. Other devices were signed out.', 'success'); } catch (err) { showFormError(pw, err); }
    });
  });
  el.replaceChildren(h('div', { class: 'two-col' }, profile, pw));
}

