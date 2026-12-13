// Owner dashboard: orders, bookings, chat inbox and menu availability. Visible only to role = owner.
import { h } from '../lib/dom.js';
import { get, post, put } from '../lib/api.js';
import { getState, setState } from '../lib/store.js';
import { money, prettyDate, prettyTime, prettyStamp } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { navigate } from '../lib/router.js';
import { t, itemName } from '../lib/i18n.js';
import { priceLabel } from '../lib/format.js';


const ORDER_STATUSES = ['pending', 'confirmed', 'ready', 'completed', 'cancelled'];
const BOOKING_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
const TABS = [['orders', 'Orders'], ['bookings', 'Bookings'], ['chat', 'Chat'], ['menu', 'Menu']];

export function adminView(container, [tab = 'orders']) {
  if (getState().user?.role !== 'owner') { navigate('/'); return undefined; }
  const content = h('div');
  const summary = h('p', { class: 'muted' });
  container.append(h('div', { class: 'container section' },
    h('h2', {}, t('Owner dashboard')), summary,
    h('div', { class: 'tabs', role: 'tablist' }, ...TABS.map(([k, l]) => h('button', { class: 'tab', role: 'tab', type: 'button', 'aria-selected': String(k === tab), onclick: () => navigate(`/admin/${k}`) }, t(l)))),
    content));
  get('/admin/summary').then((s) => { summary.textContent = t('{a} pending orders · {b} pending bookings · {c} unread messages', { a: s.pendingOrders, b: s.pendingBookings, c: s.unreadMessages }); });

  let timer;
  const statusSelect = (statuses, current, onChange) => {
    const sel = h('select', { 'aria-label': t('Status') }, ...statuses.map((s) => h('option', { value: s, selected: s === current }, t(s))));
    sel.addEventListener('change', async () => { try { await onChange(sel.value); toast(t('Updated. The customer was emailed.'), 'success'); } catch (err) { toast(err.message, 'error'); } });
    return sel;
  };
  const who = (r) => h('div', {}, h('strong', {}, r.name), h('div', { class: 'muted small' }, r.email, r.phone ? ` · ${r.phone}` : ''));

  const table = (headers, rows) => h('div', { class: 'table-wrap' }, h('table', { class: 'admin-table' },
    h('thead', {}, h('tr', {}, ...headers.map((t) => h('th', {}, t)))),
    h('tbody', {}, ...rows.map((cells) => h('tr', {}, ...cells.map((c) => h('td', {}, c)))))));

  async function orders() {
    const { orders: rows } = await get('/admin/orders');
    content.replaceChildren(table(['#', t('Customer'), t('Items'), t('Total'), t('When'), t('Status')], rows.map((o) => [
      String(o.id),
      who(o),
      [o.summary, o.notes ? h('div', { class: 'muted small' }, t('Notes: {notes}', { notes: o.notes })) : null],
      money(o.totalCents),
      `${t(o.fulfilment)}${o.neededBy ? ` · ${prettyDate(o.neededBy)}` : ''}`,
      statusSelect(ORDER_STATUSES, o.status, (s) => post(`/admin/orders/${o.id}/status`, { status: s })),
    ])));
  }

  async function bookings() {
    const { bookings: rows } = await get('/admin/bookings');
    content.replaceChildren(table([t('Type'), t('When'), t('Customer'), t('Details'), t('Status')], rows.map((b) => [
      t(b.type),
      `${prettyDate(b.date)}${b.slot ? ` ${prettyTime(b.slot)}` : ''}`,
      who(b),
      [b.guests ? t('{n} guests', { n: b.guests }) : '', b.notes].filter(Boolean).join(' · '),
      statusSelect(BOOKING_STATUSES, b.status, (s) => post(`/admin/bookings/${b.id}/status`, { status: s })),
    ])));
  }

  async function chat() {
    const { threads } = await get('/admin/chat');
    const log = h('div', { class: 'chat-log card' });
    const input = h('input', { placeholder: t('Reply...'), maxLength: 1000, 'aria-label': t('Reply') });
    const form = h('form', { class: 'chat-form' }, input, h('button', { class: 'btn btn-sm', type: 'submit' }, t('Send')));
    let active = null;
    const open = async (t) => {
      active = t;
      const { messages } = await get(`/admin/chat/${t.userId}`);
      log.replaceChildren(...messages.map((m) => h('div', { class: `bubble ${m.sender === 'owner' ? 'me' : 'them'}`, title: prettyStamp(m.createdAt) }, m.body)));
      log.scrollTop = log.scrollHeight;
    };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!active || !input.value.trim()) return;
      const body = input.value; input.value = '';
      try { await post(`/admin/chat/${active.userId}`, { body }); await open(active); } catch (err) { toast(err.message, 'error'); }
    });
    content.replaceChildren(h('div', { class: 'two-col' },
      h('div', { class: 'thread-list' }, ...(threads.length ? threads.map((th) => h('button', { class: 'thread', type: 'button', onclick: () => open(th) },
        h('strong', {}, th.name), th.unread ? h('span', { class: 'pill pill-pending' }, t(' {n} new', { n: th.unread })) : null, h('div', { class: 'muted small' }, th.lastBody.slice(0, 80)))) : [h('p', { class: 'muted' }, t('No conversations yet.'))])),
      h('div', {}, log, form)));
    timer = setInterval(() => active && open(active), 10000);
  }
  async function menu() {
    const items = getState().menu;
    content.replaceChildren(
      h('p', { class: 'muted small' }, t('Price 0.00 shows "Ask for price" on the site.')),
      h('div', { class: 'list' }, ...items.map((m) => {
        const name = itemName(m);
        const price = h('input', { type: 'number', min: 0, step: '0.01', value: (m.priceCents / 100).toFixed(2), 'aria-label': t('Price for {name}', { name }) });
        const avail = h('input', { type: 'checkbox', checked: m.available, 'aria-label': t('{name} available', { name }) });
        const photo = h('input', { type: 'text', class: 'photo-input', value: m.imageUrl ?? '', maxLength: 500, placeholder: 'https://... / /photos/x.jpg', 'aria-label': t('Photo link') });
        const save = async () => {
          try {
            await put(`/admin/menu/${m.id}`, { available: avail.checked, priceCents: Math.round(Number(price.value) * 100), imageUrl: photo.value.trim() });
            toast(t('Saved.'), 'success');
            setState({ menu: (await get('/menu')).items });
          } catch (err) { toast(err.message, 'error'); }
        };
        avail.addEventListener('change', save); price.addEventListener('change', save); photo.addEventListener('change', save);
        return h('div', { class: 'card entry' },
          h('div', { class: 'entry-head' }, h('strong', {}, `${m.emoji} ${name}`), h('label', { class: 'row' }, avail, t('Available')), h('span', {}, '$', price)),
          h('label', { class: 'field photo-field' }, h('span', { class: 'muted small' }, t('Photo URL (https://... or /photos/x.jpg). Leave empty for the default picture.')), photo));
      })));
  }
  const render = { orders, bookings, chat, menu }[tab] ?? orders;
  render().catch((err) => content.replaceChildren(h('p', { class: 'form-error' }, err.message)));
  return () => clearInterval(timer);
}
