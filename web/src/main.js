import './styles/main.css';
import { get } from './lib/api.js';
import { h } from './lib/dom.js';
import { setState, getState } from './lib/store.js';
import { startRouter } from './lib/router.js';
import { refreshUserData } from './components/auth.js';
import { renderTopbar, markActiveNav } from './components/header.js';
import { renderFooter } from './components/footer.js';
import { contactFab } from './components/contact.js';
import { homeView } from './components/home.js';
import { bookingView } from './components/booking.js';
import { swapView } from './components/swap.js';
import { accountView } from './components/account.js';
import { adminView } from './components/admin.js';
import { t } from './lib/i18n.js';
import { reveal } from './lib/motion.js';

function skeletonShell() {
  const card = () => h('div', { class: 'card item skeleton-card' }, h('div', { class: 'skeleton sk-art' }), h('div', { class: 'item-body' }, h('div', { class: 'skeleton sk-line' }), h('div', { class: 'skeleton sk-line short' }), h('div', { class: 'skeleton sk-line' })));
  return h('div', { class: 'skeleton-shell', 'aria-hidden': 'true' },
    h('div', { class: 'topbar' }, h('div', { class: 'container topbar-inner' }, h('div', { class: 'skeleton sk-brand' }))),
    h('div', { class: 'container hero' }, h('div', {}, h('div', { class: 'skeleton sk-title' }), h('div', { class: 'skeleton sk-line' }), h('div', { class: 'skeleton sk-line short' })), h('div', { class: 'skeleton sk-logo' })),
    h('div', { class: 'container section' }, h('div', { class: 'grid' }, ...Array.from({ length: 6 }, card))));
}

async function boot() {
  const app = document.getElementById('app');
  app.append(skeletonShell());
  try {
    const [config, menu] = await Promise.all([get('/config'), get('/menu')]);
    setState({ config, menu: menu.items });
    document.title = `${config.siteName} | ${t('Homemade Mexican food, catering & swaps')}`;
    await refreshUserData();
  } catch (err) {
    app.replaceChildren(h('p', { class: 'container section' }, t('Sorry, the site could not load. Please refresh in a moment.')));
    console.error(err);
    return;
  }
  // Cart lines may reference items whose price/availability changed since they were saved.
  const byId = new Map(getState().menu.map((m) => [m.id, m]));
  setState({
    cart: getState().cart.filter((l) => byId.get(l.menuItemId)?.available).map((l) => {
      const m = byId.get(l.menuItemId);
      return { ...l, nameEs: m.nameEs, nameEn: m.nameEn, priceCents: m.priceCents, unit: m.unit, emoji: m.emoji };
    }),
  });

  const main = h('main', { id: 'main', tabIndex: -1 });
  app.replaceChildren(renderTopbar(), main, renderFooter(), ...contactFab());
  startRouter({
    '/': homeView,
    '/book': bookingView,
    '/swap': swapView,
    '/account': accountView,
    '/admin': adminView,
  }, main, markActiveNav);
}

boot();
