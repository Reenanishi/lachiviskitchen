// Owner dashboard: orders, bookings, chat inbox and menu availability. Visible only to role = owner.
import { h } from '../lib/dom.js';
import { get, post, put } from '../lib/api.js';
import { getState, setState } from '../lib/store.js';
import { money, prettyDate, prettyTime, prettyStamp } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { navigate } from '../lib/router.js';


const ORDER_STATUSES = ['pending', 'confirmed', 'ready', 'completed', 'cancelled'];
const BOOKING_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
const TABS = [['orders', 'Orders'], ['bookings', 'Bookings'], ['chat', 'Chat'], ['menu', 'Menu']];

export function adminView(container, [tab = 'orders']) {
  if (getState().user?.role !== 'owner') { navigate('/'); return undefined; }
  const content = h('div');
  const summary = h('p', { class: 'muted' });
  container.append(h('div', { class: 'container section' },
    h('h2', {}, 'Owner dashboard'), summary,
    h('div', { class: 'tabs', role: 'tablist' }, ...TABS.map(([k, l]) => h('button', { class: 'tab', role: 'tab', type: 'button', 'aria-selected': String(k === tab), onclick: () => navigate(`/admin/${k}`) }, l))),
    content));
  get('/admin/summary').then((s) => { summary.textContent = `${s.pendingOrders} pending orders · ${s.pendingBookings} pending bookings · ${s.unreadMessages} unread messages`; });

  let timer;
  const statusSelect = (statuses, current, onChange) => {
    const sel = h('select', { 'aria-label': 'Status' }, ...statuses.map((s) => h('option', { value: s, selected: s === current }, s)));
    sel.addEventListener('change', async () => { try { await onChange(sel.value); toast('Updated. The customer was emailed.', 'success'); } catch (err) { toast(err.message, 'error'); } });
    return sel;
  };
  const who = (r) => h('div', {}, h('strong', {}, r.name), h('div', { class: 'muted small' }, r.email, r.phone ? ` · ${r.phone}` : ''));

  const table = (headers, rows) => h('div', { class: 'table-wrap' }, h('table', { class: 'admin-table' },
    h('thead', {}, h('tr', {}, ...headers.map((t) => h('th', {}, t)))),
    h('tbody', {}, ...rows.map((cells) => h('tr', {}, ...cells.map((c) => h('td', {}, c)))))));

  async function orders() {
    const { orders: rows } = await get('/admin/orders');
    content.replaceChildren(table(['#', 'Customer', 'Items', 'Total', 'When', 'Status'], rows.map((o) => [
      String(o.id),
      who(o),
      [o.summary, o.notes ? h('div', { class: 'muted small' }, `Notes: ${o.notes}`) : null],
      money(o.totalCents),
      `${o.fulfilment}${o.neededBy ? ` · ${prettyDate(o.neededBy)}` : ''}`,
      statusSelect(ORDER_STATUSES, o.status, (s) => post(`/admin/orders/${o.id}/status`, { status: s })),
    ])));
  }

  async function bookings() {
    const { bookings: rows } = await get('/admin/bookings');
    content.replaceChildren(table(['Type', 'When', 'Customer', 'Details', 'Status'], rows.map((b) => [
      b.type,
      `${prettyDate(b.date)}${b.slot ? ` ${prettyTime(b.slot)}` : ''}`,
      who(b),
      [b.guests ? `${b.guests} guests` : '', b.notes].filter(Boolean).join(' · '),
      statusSelect(BOOKING_STATUSES, b.status, (s) => post(`/admin/bookings/${b.id}/status`, { status: s })),
    ])));
  }

  async function chat() {
    const { threads } = await get('/admin/chat');
    const log = h('div', { class: 'chat-log card' });
    const input = h('input', { placeholder: 'Reply...', maxLength: 1000, 'aria-label': 'Reply' });
    const form = h('form', { class: 'chat-form' }, input, h('button', { class: 'btn btn-sm', type: 'submit' }, 'Send'));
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
      h('div', { class: 'thread-list' }, ...(threads.length ? threads.map((t) => h('button', { class: 'thread', type: 'button', onclick: () => open(t) },
        h('strong', {}, t.name), t.unread ? h('span', { class: 'pill pill-pending' }, ` ${t.unread} new`) : null, h('div', { class: 'muted small' }, t.lastBody.slice(0, 80)))) : [h('p', { class: 'muted' }, 'No conversations yet.')])),
      h('div', {}, log, form)));
    timer = setInterval(() => active && open(active), 10000);
  }
  async function menu() {
    const items = getState().menu;
    content.replaceChildren(h('div', { class: 'list' }, ...items.map((m) => {
      const price = h('input', { type: 'number', min: 0, step: '0.01', value: (m.priceCents / 100).toFixed(2), 'aria-label': `Price for ${m.name}` });
      const avail = h('input', { type: 'checkbox', checked: m.available, 'aria-label': `${m.name} available` });
      const save = async () => {
        try { await put(`/admin/menu/${m.id}`, { available: avail.checked, priceCents: Math.round(Number(price.value) * 100) }); toast('Saved.', 'success');
          setState({ menu: (await get('/menu')).items }); } catch (err) { toast(err.message, 'error'); }
      };
      avail.addEventListener('change', save); price.addEventListener('change', save);
      return h('div', { class: 'card entry' }, h('div', { class: 'entry-head' }, h('strong', {}, `${m.emoji} ${m.name}`), h('label', { class: 'row' }, avail, 'Available'), h('span', {}, '$', price)));
    })));
  }
  const render = { orders, bookings, chat, menu }[tab] ?? orders;
  render().catch((err) => content.replaceChildren(h('p', { class: 'form-error' }, err.message)));
  return () => clearInterval(timer);
}
