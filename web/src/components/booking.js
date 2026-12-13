import { h, icon } from '../lib/dom.js';
import { get, post } from '../lib/api.js';
import { getState } from '../lib/store.js';
import { prettyDate, prettyTime, isoDate } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { navigate } from '../lib/router.js';
import { calendar } from './calendar.js';
import { requireAuth } from './auth.js';
import { t } from '../lib/i18n.js';
import { field, showFormError, withBusy } from './ui.js';

const addDaysLocal = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDate(d); };

export function bookingView(container) {
  const { config } = getState();
  const prefill = JSON.parse(sessionStorage.getItem('rebook') || 'null');
  sessionStorage.removeItem('rebook');
  let taken = [];
  const root = h('div', { class: 'container section' },
    h('h2', {}, t('Book with us')),
    h('p', { class: 'muted' }, t('Pick a time to talk through a custom order, or reserve a whole day for catering. Times are in the kitchen\'s local time zone.')));
  const cols = h('div', { class: 'two-col' });
  root.append(cols);
  container.append(root);

  const load = async () => {
    try { taken = (await get(`/bookings/availability?from=${addDaysLocal(0)}&to=${addDaysLocal(config.bookingMaxAheadDays)}`)).taken; } catch { taken = []; }
  };

  function conversationCard() {
    let date = null;
    let slot = null;
    const slotsEl = h('div', { class: 'slots', role: 'group', 'aria-label': t('Time slots') }, h('span', { class: 'muted small' }, t('Pick a day to see times.')));
    const selection = h('p', { class: 'muted' }, '');
    const notes = h('textarea', { name: 'notes', maxLength: 500, placeholder: t('What would you like to talk about?') });
    if (prefill?.notes) notes.value = prefill.notes;
    const nowLocal = new Date();
    const cal = calendar({
      min: addDaysLocal(0), max: addDaysLocal(config.bookingMaxAheadDays),
      isDisabled: (ds) => {
        const [y, m, d] = ds.split('-').map(Number);
        const dow = new Date(y, m - 1, d).getDay();
        if (!config.conversationDays.includes(dow)) return true;
        return config.slots.every((s) => taken.some((t) => t.type === 'conversation' && t.date === ds && t.slot === s));
      },
      onSelect: (ds) => { date = ds; slot = null; renderSlots(); },
    });
    function renderSlots() {
      selection.textContent = date ? prettyDate(date) : '';
      slotsEl.replaceChildren(...config.slots.map((s) => {
        const isTaken = taken.some((t) => t.type === 'conversation' && t.date === date && t.slot === s);
        const [hh, mm] = s.split(':').map(Number);
        const past = date === isoDate(nowLocal) && (hh * 60 + mm) <= nowLocal.getHours() * 60 + nowLocal.getMinutes();
        return h('button', { class: 'slot', type: 'button', disabled: isTaken || past, 'aria-pressed': String(slot === s), onclick: () => { slot = s; renderSlots(); } }, prettyTime(s));
      }));
    }
    const submit = h('button', { class: 'btn btn-accent btn-block', type: 'submit' }, t('Request this time'));
    const form = h('form', { novalidate: true },
      cal.el, selection, slotsEl, field(t('Notes (optional)'), notes), submit);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!date || !slot) return showFormError(form, { message: t('Please pick a day and a time.') });
      if (!(await requireAuth(t('Sign in to book a conversation.')))) return;
      await withBusy(submit, async () => {
        try {
          await post('/bookings', { type: 'conversation', date, slot, notes: notes.value });
          toast(t('Requested {date} at {time}. Check your email.', { date: prettyDate(date), time: prettyTime(slot) }), 'success');
          navigate('/account/bookings');
        } catch (err) { showFormError(form, err); await load(); cal.refresh(); renderSlots(); }
      });
    });
    return h('section', { class: 'card panel' }, h('h3', {}, icon('chat', { size: 20 }), ' ', t('Talk with the cook')), h('p', { class: 'muted small' }, t('30-minute call or visit to plan your order.')), form);
  }

  function cateringCard() {
    let date = null;
    const selection = h('p', { class: 'muted' }, t('Pick a day.'));
    const guests = h('input', { name: 'guests', type: 'number', min: 1, max: 500, value: prefill?.guests ?? 20 });
    const notes = h('textarea', { name: 'notes', maxLength: 500, placeholder: t('Event type, dietary needs, dishes you like...') });
    if (prefill?.notes) notes.value = prefill.notes;
    const cal = calendar({
      min: addDaysLocal(config.cateringMinLeadDays), max: addDaysLocal(config.bookingMaxAheadDays),
      isDisabled: () => false,
      isTaken: (ds) => taken.some((t) => t.type === 'catering' && t.date === ds),
      onSelect: (ds) => { date = ds; selection.textContent = t('Selected: {date}', { date: prettyDate(ds) }); },
    });
    const submit = h('button', { class: 'btn btn-block', type: 'submit' }, t('Request this day'));
    const form = h('form', { novalidate: true },
      cal.el, selection, h('div', { class: 'row' }, field(t('Number of guests'), guests)), field(t('Details'), notes), submit);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!date) return showFormError(form, { message: t('Please pick a day for your event.') });
      if (!(await requireAuth(t('Sign in to book catering.')))) return;
      await withBusy(submit, async () => {
        try {
          await post('/bookings', { type: 'catering', date, guests: Number(guests.value), notes: notes.value });
          toast(t('Catering requested for {date}.', { date: prettyDate(date) }), 'success');
          navigate('/account/bookings');
        } catch (err) { showFormError(form, err); await load(); cal.refresh(); }
      });
    });
    return h('section', { class: 'card panel' }, h('h3', {}, icon('calendar', { size: 20 }), ' ', t('Catering day')),
      h('p', { class: 'muted small' }, t('Reserve a whole day for your event. We need at least {n} days\' notice. Crossed-out days are taken.', { n: config.cateringMinLeadDays })), form);
  }

  load().then(() => cols.append(conversationCard(), cateringCard()));
}
