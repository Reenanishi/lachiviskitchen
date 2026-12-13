import { h, icon } from '../lib/dom.js';
import { get, post, del } from '../lib/api.js';
import { getState } from '../lib/store.js';
import { toast } from '../lib/toast.js';
import { t, tn } from '../lib/i18n.js';
import { requireAuth } from './auth.js';
import { stars, showFormError, withBusy } from './ui.js';

export function reviewsSection() {
  const root = h('section', { class: 'section container', id: 'reviews', 'aria-labelledby': 'reviews-title' });
  const strip = h('div', { class: 'reviews-strip', tabIndex: 0, 'aria-label': t('Customer reviews') });
  const summary = h('div', { class: 'reviews-summary' });
  const formWrap = h('div', { class: 'review-form card panel' });
  strip.append(...[1, 2, 3].map(() => h('div', { class: 'card review skeleton-card', 'aria-hidden': 'true' }, h('div', { class: 'skeleton sk-line short' }), h('div', { class: 'skeleton sk-line' }), h('div', { class: 'skeleton sk-line' }), h('div', { class: 'skeleton sk-line short' }))));
  root.append(
    h('div', { class: 'section-head' }, h('div', {}, h('h2', { id: 'reviews-title' }, t('What our neighbors say')), summary),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { if (await requireAuth(t('Sign in to leave a review.'))) { formWrap.classList.toggle('open'); renderForm(); } } }, icon('star', { size: 18 }), t('Write a review'))),
    strip, formWrap);

  let data;
  const renderForm = () => {
    const mine = data?.reviews.find((r) => r.mine);
    let rating = mine?.rating ?? 5;
    const starBtns = [1, 2, 3, 4, 5].map((n) => h('button', { type: 'button', 'aria-label': tn(n, '{n} star', '{n} stars'), onclick: () => { rating = n; paint(); } }, '★'));
    const paint = () => starBtns.forEach((b, i) => b.classList.toggle('on', i < rating));
    const text = h('textarea', { name: 'body', maxLength: 600, required: true, placeholder: t('What did you order? How was it?') });
    text.value = mine?.body ?? '';
    const form = h('form', { novalidate: true },
      h('h3', {}, t(mine ? 'Edit your review' : 'Your review')),
      h('div', { class: 'star-input field', role: 'group', 'aria-label': t('Rating') }, ...starBtns),
      h('div', { class: 'field' }, text),
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'submit' }, t(mine ? 'Update review' : 'Post review')),
        mine ? h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => { await del('/reviews/mine'); toast(t('Review removed.')); formWrap.classList.remove('open'); load(); } }, t('Delete')) : null));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await withBusy(form.querySelector('button[type=submit]'), async () => {
        try {
          await post('/reviews', { rating, body: text.value });
          toast(t('Thanks for your review!'), 'success');
          formWrap.classList.remove('open');
          load();
        } catch (err) { showFormError(form, err); }
      });
    });
    paint();
    formWrap.replaceChildren(form);
  };

  const renderList = () => {
    summary.replaceChildren(data.count
      ? h('span', {}, stars(data.average), ' ', h('strong', {}, String(data.average)), h('span', { class: 'muted' }, tn(data.count, ' from {n} review', ' from {n} reviews')))
      : h('span', { class: 'muted' }, t('Be the first to leave a review.')));
    strip.replaceChildren(...(data.reviews.length
      ? data.reviews.map((r) => h('article', { class: 'card review' }, stars(r.rating), h('blockquote', {}, r.body), h('footer', {}, h('strong', {}, r.name), r.mine ? h('span', { class: 'pill' }, t('You')) : null)))
      : [h('div', { class: 'card review muted' }, t('No reviews yet. Order something tasty and tell us what you think!'))]));
  };

  async function load() {
    try { data = await get('/reviews'); renderList(); } catch { strip.replaceChildren(h('p', { class: 'muted' }, t('Reviews are unavailable right now.'))); }
  }
  load();
  return root;
}
