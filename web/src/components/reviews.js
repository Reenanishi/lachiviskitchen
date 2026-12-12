import { h, icon } from '../lib/dom.js';
import { get, post, del } from '../lib/api.js';
import { getState } from '../lib/store.js';
import { toast } from '../lib/toast.js';
import { requireAuth } from './auth.js';
import { stars, showFormError, withBusy } from './ui.js';

export function reviewsSection() {
  const root = h('section', { class: 'section container', id: 'reviews', 'aria-labelledby': 'reviews-title' });
  const strip = h('div', { class: 'reviews-strip', tabIndex: 0, 'aria-label': 'Customer reviews' });
  const summary = h('div', { class: 'reviews-summary' });
  const formWrap = h('div', { class: 'review-form card panel' });
  root.append(
    h('div', { class: 'section-head' }, h('div', {}, h('h2', { id: 'reviews-title' }, 'What our neighbors say'), summary),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { if (await requireAuth('Sign in to leave a review.')) { formWrap.classList.toggle('open'); renderForm(); } } }, icon('star', { size: 18 }), 'Write a review')),
    strip, formWrap);

  let data;
  const renderForm = () => {
    const mine = data?.reviews.find((r) => r.mine);
    let rating = mine?.rating ?? 5;
    const starBtns = [1, 2, 3, 4, 5].map((n) => h('button', { type: 'button', 'aria-label': `${n} star${n > 1 ? 's' : ''}`, onclick: () => { rating = n; paint(); } }, '★'));
    const paint = () => starBtns.forEach((b, i) => b.classList.toggle('on', i < rating));
    const text = h('textarea', { name: 'body', maxLength: 600, required: true, placeholder: 'What did you order? How was it?' });
    text.value = mine?.body ?? '';
    const form = h('form', { novalidate: true },
      h('h3', {}, mine ? 'Edit your review' : 'Your review'),
      h('div', { class: 'star-input field', role: 'group', 'aria-label': 'Rating' }, ...starBtns),
      h('div', { class: 'field' }, text),
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'submit' }, mine ? 'Update review' : 'Post review'),
        mine ? h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => { await del('/reviews/mine'); toast('Review removed.'); formWrap.classList.remove('open'); load(); } }, 'Delete') : null));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await withBusy(form.querySelector('button[type=submit]'), async () => {
        try {
          await post('/reviews', { rating, body: text.value });
          toast('Thanks for your review!', 'success');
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
      ? h('span', {}, stars(data.average), ' ', h('strong', {}, String(data.average)), h('span', { class: 'muted' }, ` from ${data.count} review${data.count > 1 ? 's' : ''}`))
      : h('span', { class: 'muted' }, 'Be the first to leave a review.'));
    strip.replaceChildren(...(data.reviews.length
      ? data.reviews.map((r) => h('article', { class: 'card review' }, stars(r.rating), h('blockquote', {}, r.body), h('footer', {}, h('strong', {}, r.name), r.mine ? h('span', { class: 'pill' }, 'You') : null)))
      : [h('div', { class: 'card review muted' }, 'No reviews yet. Order something tasty and tell us what you think!')]));
  };

  async function load() {
    try { data = await get('/reviews'); renderList(); } catch { strip.replaceChildren(h('p', { class: 'muted' }, 'Reviews are unavailable right now.')); }
  }
  load();
  return root;
}
