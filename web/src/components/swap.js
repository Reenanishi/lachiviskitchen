import { h } from '../lib/dom.js';
import { get, post } from '../lib/api.js';
import { toast } from '../lib/toast.js';
import { capitalize } from '../lib/format.js';
import { t, tn } from '../lib/i18n.js';
import { requireAuth } from './auth.js';
import { field, openDialog, pill, showFormError, withBusy } from './ui.js';

export function swapView(container) {
  const root = h('div', { class: 'container section' });
  const list = h('div', { class: 'grid' });
  const filter = h('select', { 'aria-label': t('Filter by category') });
  container.append(root);
  let data = { swaps: [], categories: [] };

  root.append(
    h('div', { class: 'section-head' },
      h('div', {}, h('h2', {}, t('Swap board')), h('p', { class: 'muted' }, t('Got extra sourdough starter, jars, herbs or kitchen gear? Offer it and trade with other members, like a clothing swap, but for the kitchen.'))),
      h('button', { class: 'btn', type: 'button', onclick: newListing }, t('+ Offer something'))),
    h('div', { class: 'toolbar' }, filter),
    list);
  filter.addEventListener('change', render);

  async function load() {
    try {
      data = await get('/swaps');
      filter.replaceChildren(h('option', { value: '' }, t('All categories')), ...data.categories.map((c) => h('option', { value: c }, t(capitalize(c)))));
      render();
    } catch (err) { list.replaceChildren(h('p', { class: 'muted' }, err.message)); }
  }

  function render() {
    const swaps = data.swaps.filter((s) => !filter.value || s.category === filter.value);
    list.replaceChildren(...(swaps.length ? swaps.map(card) : [h('div', { class: 'empty card' }, t('No swaps yet. Be the first to offer something!'))]));
  }

  function card(s) {
    const action = s.mine
      ? h('span', { class: 'muted small' }, t('Your listing') + (s.offerCount ? tn(s.offerCount, ' · {n} offer (see My orders > Swaps)', ' · {n} offers (see My orders > Swaps)') : ''))
      : s.myOfferStatus ? pill(s.myOfferStatus)
      : s.status === 'open' ? h('button', { class: 'btn btn-sm', type: 'button', onclick: () => makeOffer(s) }, t('Make an offer')) : null;
    return h('article', { class: 'card swap-card' },
      h('div', { class: 'entry-head' }, h('span', { class: 'pill' }, t(capitalize(s.category))), pill(s.status)),
      h('h3', {}, s.title),
      s.description ? h('p', { class: 'muted' }, s.description) : null,
      s.wanted ? h('div', { class: 'wants' }, h('strong', {}, t('Looking for: ')), s.wanted) : null,
      h('div', { class: 'item-foot' }, h('span', { class: 'muted small' }, t('by {name}', { name: s.owner })), action));
  }

  async function newListing() {
    if (!(await requireAuth(t('Sign in to offer something for swap.')))) return;
    const form = h('form', { novalidate: true },
      h('h2', {}, t('Offer something')),
      field(t('What are you offering?'), h('input', { name: 'title', maxLength: 80, required: true, placeholder: t('e.g. Jar of homemade jam') })),
      field(t('Category'), h('select', { name: 'category' }, ...data.categories.map((c) => h('option', { value: c }, t(capitalize(c)))))),
      field(t('Details'), h('textarea', { name: 'description', maxLength: 500 })),
      field(t('What would you like in return?'), h('input', { name: 'wanted', maxLength: 200, placeholder: t('e.g. Fresh herbs or baked goods') })),
      h('button', { class: 'btn btn-block', type: 'submit' }, t('Post to the swap board')));
    const { close } = openDialog(form, { label: 'New swap listing' });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await withBusy(form.querySelector('button[type=submit]'), async () => {
        try { await post('/swaps', Object.fromEntries(new FormData(form))); close(); toast(t('Posted!'), 'success'); load(); } catch (err) { showFormError(form, err); }
      });
    });
  }

  async function makeOffer(swap) {
    if (!(await requireAuth(t('Sign in to make an offer.')))) return;
    const form = h('form', { novalidate: true },
      h('h2', {}, t('Make an offer')), h('p', { class: 'muted' }, t('For: {title}', { title: swap.title })),
      field(t('What will you swap?'), h('input', { name: 'offered', maxLength: 120, required: true })),
      field(t('Message (optional)'), h('textarea', { name: 'message', maxLength: 400 })),
      h('button', { class: 'btn btn-block', type: 'submit' }, t('Send offer')));
    const { close } = openDialog(form, { label: 'Make an offer' });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await withBusy(form.querySelector('button[type=submit]'), async () => {
        try { await post(`/swaps/${swap.id}/offers`, Object.fromEntries(new FormData(form))); close(); toast(t('Offer sent!'), 'success'); load(); } catch (err) { showFormError(form, err); }
      });
    });
  }

  load();
}
