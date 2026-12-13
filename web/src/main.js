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

async function boot() {
  const app = document.getElementById('app');
  try {
    const [config, menu] = await Promise.all([get('/config'), get('/menu')]);
    setState({ config, menu: menu.items });
    document.title = `${config.siteName} | Homemade Mexican food, catering & swaps`;
    await refreshUserData();
  } catch (err) {
    app.append(h('p', { class: 'container section' }, 'Sorry, the site could not load. Please refresh in a moment.'));
    console.error(err);
    return;
  }
  // Cart lines may reference items whose price/availability changed since they were saved.
  const byId = new Map(getState().menu.map((m) => [m.id, m]));
  setState({ cart: getState().cart.filter((l) => byId.get(l.menuItemId)?.available).map((l) => ({ ...l, priceCents: byId.get(l.menuItemId).priceCents })) });

  const main = h('main', { id: 'main', tabIndex: -1 });
  app.append(renderTopbar(), main, renderFooter(), ...contactFab());
  startRouter({
    '/': homeView,
    '/book': bookingView,
    '/swap': swapView,
    '/account': accountView,
    '/admin': adminView,
  }, main, markActiveNav);
}

boot();
