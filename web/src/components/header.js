import { h, icon } from '../lib/dom.js';
import { getState, subscribe, cartCount } from '../lib/store.js';
import { requireAuth, signOut } from './auth.js';
import { openCart } from './cart.js';
import { navigate } from '../lib/router.js';

const LINKS = [
  ['/', 'Menu & reviews'],
  ['/book', 'Book'],
  ['/swap', 'Swap board'],
];

export function renderTopbar() {
  const { config } = getState();
  const nav = h('nav', { class: 'nav', id: 'site-nav', 'aria-label': 'Main' });
  const accountSlot = h('span');
  const badge = h('span', { class: 'badge', hidden: true });
  const cartBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Open cart', onclick: openCart }, icon('cart'), badge);
  const toggle = h('button', { class: 'icon-btn menu-toggle', type: 'button', 'aria-label': 'Toggle menu', 'aria-controls': 'site-nav', 'aria-expanded': 'false',
    onclick: () => { const open = nav.classList.toggle('open'); toggle.setAttribute('aria-expanded', String(open)); } }, icon('menu'));

  const renderNav = () => {
    const { user } = getState();
    nav.replaceChildren(...[...LINKS.map(([path, label]) => h('a', { href: `#${path}`, dataset: { path }, onclick: () => nav.classList.remove('open') }, label)),
      user ? h('a', { href: '#/account', dataset: { path: '/account' }, onclick: () => nav.classList.remove('open') }, 'My orders') : null,
      user?.role === 'owner' ? h('a', { href: '#/admin', dataset: { path: '/admin' }, onclick: () => nav.classList.remove('open') }, 'Owner') : null].filter(Boolean));
  };
  const renderAccount = () => {
    const { user } = getState();
    accountSlot.replaceChildren(user
      ? h('span', { class: 'row' },
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => navigate('/account') }, icon('user', { size: 16 }), h('span', { class: 'hide-mobile' }, user.name.split(' ')[0])),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: signOut }, 'Sign out'))
      : h('button', { class: 'btn btn-sm', type: 'button', onclick: () => requireAuth() }, 'Sign in'));
  };
  const renderBadge = () => {
    const n = cartCount();
    badge.hidden = n === 0;
    badge.textContent = String(n);
  };
  subscribe('user', () => { renderNav(); renderAccount(); });
  subscribe('cart', renderBadge);
  renderNav(); renderAccount(); renderBadge();

  return h('div', { class: 'topbar' },
    h('div', { class: 'container topbar-inner' },
      h('a', { class: 'brand', href: '#/', 'aria-label': `${config.siteName} home` }, h('img', { src: '/logo-sm.webp', alt: '', width: 44, height: 48 }), h('span', {}, config.siteName)),
      nav,
      h('div', { class: 'topbar-actions' }, cartBtn, accountSlot, toggle)));
}

export function markActiveNav(path) {
  document.querySelectorAll('.nav a').forEach((a) => {
    if (a.dataset.path === path) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

export function renderHero() {
  const { config } = getState();
  return h('header', { class: 'site-header' },
    h('div', { class: 'container hero' },
      h('div', {},
        h('h1', {}, 'Homemade food, ', h('em', {}, 'made with love'), ' in our kitchen.'),
        h('p', { class: 'lead' }, `${config.siteName} cooks home-style Mexican food by the plate, the tray and the pound, and caters for gatherings. Order for pickup, book a chat or a catering day, and swap with neighbors.`),
        h('div', { class: 'hero-actions' },
          h('a', { class: 'btn', href: '#menu', onclick: (e) => { e.preventDefault(); document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' }); } }, 'See the menu'),
          h('a', { class: 'btn btn-ghost', href: '#/book' }, icon('calendar', { size: 18 }), 'Book catering'))),
      h('div', { class: 'hero-art' }, h('img', { src: '/logo.webp', alt: `${config.siteName} logo`, width: 480, height: 521, fetchpriority: 'high' }))));
}
