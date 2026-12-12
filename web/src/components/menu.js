import { h, icon, debounce } from '../lib/dom.js';
import { getState, setState, subscribe, addToCart } from '../lib/store.js';
import { put, del } from '../lib/api.js';
import { money } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { createSearch } from '../search/index.js';
import { requireAuth } from './auth.js';

export function itemToCartLine(item) {
  return { menuItemId: item.id, name: item.name, priceCents: item.priceCents, emoji: item.emoji, unit: item.unit };
}

export function menuSection() {
  const { menu } = getState();
  const root = h('section', { class: 'section container', id: 'menu', 'aria-labelledby': 'menu-title' });
  const grid = h('div', { class: 'grid', role: 'list' });
  const status = h('div', { class: 'search-status', 'aria-live': 'polite' });
  const chipsEl = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by category' });
  const input = h('input', { type: 'search', id: 'menu-search', placeholder: 'Search the menu: try "something sweet" or "vegan lunch"', autocomplete: 'off', 'aria-label': 'Search the menu' });
  let category = 'All';
  let matchedIds = null; // null = no query
  let runId = 0;

  const search = createSearch(menu, (s) => {
    status.textContent = s.state === 'loading' ? `Loading smart search (one-time download, ${s.progress ?? 0}%). Keyword search works meanwhile.`
      : s.state === 'ready' ? 'Smart search is on: it understands meaning and runs privately in your browser.'
      : s.state === 'unavailable' ? 'Using keyword search.' : '';
    if (s.state === 'ready' && input.value.trim()) runSearch();
  });

  const categories = ['All', ...new Set(menu.map((m) => m.category))];
  const renderChips = () => chipsEl.replaceChildren(...categories.map((c) =>
    h('button', { class: 'chip', type: 'button', 'aria-pressed': String(c === category), onclick: () => { category = c; renderChips(); renderGrid(); } }, c)));

  function card(item) {
    const fav = getState().favorites.has(item.id);
    const favBtn = h('button', { class: 'fav', type: 'button', 'aria-pressed': String(fav), 'aria-label': fav ? `Remove ${item.name} from favorites` : `Save ${item.name} to favorites`,
      onclick: async () => {
        if (!(await requireAuth('Sign in to save favorites.'))) return;
        const favs = new Set(getState().favorites);
        if (favs.has(item.id)) { await del(`/favorites/${item.id}`); favs.delete(item.id); } else { await put(`/favorites/${item.id}`); favs.add(item.id); }
        setState({ favorites: favs });
      } }, icon('heart', { size: 18, filled: fav }));
    return h('article', { class: `card item ${item.available ? '' : 'sold-out'}`, role: 'listitem' },
      h('div', { class: 'item-art' }, item.imageUrl ? h('img', { src: item.imageUrl, alt: '', loading: 'lazy' }) : h('span', { 'aria-hidden': 'true' }, item.emoji), favBtn),
      h('div', { class: 'item-body' },
        h('div', { class: 'item-top' }, h('h3', {}, item.name), h('span', { class: 'price' }, money(item.priceCents))),
        h('span', { class: 'muted small' }, `${item.category} · per ${item.unit}`),
        h('p', { class: 'item-desc' }, item.description),
        h('div', { class: 'item-foot' },
          item.available
            ? h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { addToCart(itemToCartLine(item)); toast(`${item.name} added to cart`, 'success'); } }, '+ Add to cart')
            : h('span', { class: 'pill pill-cancelled' }, 'Sold out'))));
  }

  function renderGrid() {
    let items = menu.filter((m) => category === 'All' || m.category === category);
    if (matchedIds) {
      const rank = new Map(matchedIds.map((id, i) => [id, i]));
      items = items.filter((m) => rank.has(m.id)).sort((a, b) => rank.get(a.id) - rank.get(b.id));
    }
    grid.replaceChildren(...(items.length ? items.map(card) : [h('div', { class: 'empty card' }, 'Nothing matched. Try different words, or message us for a custom order!')]));
  }

  async function runSearch() {
    const id = ++runId;
    const ids = await search.search(input.value);
    if (id !== runId) return;
    matchedIds = ids;
    renderGrid();
  }

  input.addEventListener('focus', () => search.enable(), { once: true });
  input.addEventListener('input', debounce(runSearch, 180));
  subscribe('favorites', renderGrid);

  root.append(
    h('div', { class: 'section-head' }, h('h2', { id: 'menu-title' }, 'Our menu')),
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, icon('search'), input), chipsEl),
    status, grid);
  renderChips();
  renderGrid();
  return root;
}
