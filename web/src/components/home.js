import { h } from '../lib/dom.js';
import { t } from '../lib/i18n.js';
import { reveal } from '../lib/motion.js';
import { renderHero } from './header.js';
import { reviewsSection } from './reviews.js';
import { menuSection } from './menu.js';

export function homeView(container) {
  const how = h('section', { class: 'section container reveal', 'aria-labelledby': 'how-title' },
    h('h2', { id: 'how-title' }, t('How it works')),
    h('div', { class: 'how' },
      ...[
        ['1', 'Pick your favorites', 'Browse the menu or just describe what you are craving in the search box.'],
        ['2', 'Order or book', 'Place an order for pickup, book a chat, or reserve a catering day.'],
        ['3', 'Enjoy & reorder', 'Your history is saved, so reordering a favorite takes one tap.'],
      ].map(([n, title, d], i) => h('div', { class: 'card reveal', style: `--i:${i}` }, h('div', { class: 'num' }, n), h('h3', {}, t(title)), h('p', { class: 'muted' }, t(d))))));
  const reviews = reviewsSection();
  reviews.classList.add('reveal');
  container.append(renderHero(), reviews, menuSection(), how);
  reveal(container);
}
