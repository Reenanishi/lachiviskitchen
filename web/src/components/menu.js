import { h, icon, debounce } from '../lib/dom.js';
import { getState, setState, subscribe, addToCart, setQuantity } from '../lib/store.js';
import { put, del } from '../lib/api.js';
import { priceLabel } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { t, itemName, itemDesc, itemCategory, categoryKey } from '../lib/i18n.js';
import { flyToCart, reveal, pulse } from '../lib/motion.js';
import { createSearch } from '../search/index.js';
import { requireAuth } from './auth.js';
import { openDialog } from './ui.js';

export function itemToCartLine(item) {
  return {
    menuItemId: item.id, nameEs: item.nameEs, nameEn: item.nameEn, priceCents: item.priceCents,
    emoji: item.emoji, unit: item.unit, imageUrl: item.imageUrl ?? null,
  };
}

const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const categoryClass = (item) => `cat-${slugify(categoryKey(item) || 'other')}`;

export const unitText = (item) => (item.priceCents > 0 ? t('per {unit}', { unit: t(item.unit) }) : '');

/** Built-in dish photos ship as /food/<slug>.webp (640w) + /food/<slug>-sm.webp (360w). Custom owner URLs stay as-is. */
function foodPictureAttrs(url, { large = false } = {}) {
  const attrs = {
    src: url,
    alt: '',
    width: large ? 640 : 360,
    height: large ? 480 : 270,
    decoding: 'async',
    loading: large ? 'eager' : 'lazy',
    fetchPriority: large ? 'high' : 'low',
  };
  if (typeof url === 'string' && /^\/food\/[^/]+\.webp$/.test(url) && !url.endsWith('-sm.webp')) {
    const sm = url.replace(/\.webp$/, '-sm.webp');
    attrs.srcset = `${sm} 360w, ${url} 640w`;
    // Grid cards are ~240–320px; the detail sheet is roughly half the dialog (~480–520px).
    attrs.sizes = large ? '(max-width: 600px) 100vw, 520px' : '(max-width: 600px) 46vw, 280px';
    if (!large) attrs.src = sm; // default to the small file before the browser picks from srcset
  }
  return attrs;
}

/** Picture area: owner photo when set, otherwise the dish emoji on a per-category gradient. */
export function itemArt(item, { large = false } = {}) {
  const art = h('div', { class: `item-art ${categoryClass(item)}${large ? ' item-art-lg' : ''}` });
  const emoji = h('span', { class: 'item-emoji', 'aria-hidden': 'true' }, item.emoji);
  if (item.imageUrl) {
    const img = h('img', foodPictureAttrs(item.imageUrl, { large }));
    img.addEventListener('error', () => { img.remove(); art.append(emoji); });
    art.append(img);
  } else art.append(emoji);
  return art;
}

// "Add to cart" button that turns into a quantity stepper once the item is in the cart. All live controls are
// refreshed from one cart subscription (dead ones are dropped when their element leaves the page).
const controls = new Set();
let subscribed = false;
const lineFor = (id) => getState().cart.find((l) => l.menuItemId === id);

export function addControl(item, { large = false } = {}) {
  const el = h('div', { class: `add-control${large ? ' large' : ''}` });
  let lastQty = null;
  const render = () => {
    const line = lineFor(item.id);
    const qty = line?.quantity ?? 0;
    const name = itemName(item);
    if (qty === lastQty && el.firstChild) return;
    const grew = lastQty !== null && qty > lastQty;
    const wasEmpty = !lastQty;
    lastQty = qty;
    if (qty === 0) {
      const btn = h('button', { class: 'btn btn-add', type: 'button', onclick: (e) => add(btn, e) }, icon('cart', { size: 16 }), h('span', {}, t('Add to cart')));
      el.replaceChildren(btn);
      btn.classList.add('swap-in');
      return;
    }
    if (!wasEmpty && el.querySelector('.stepper')) {
      const num = el.querySelector('.stepper-num');
      num.textContent = String(qty);
      pulse(num, grew ? 'tick-up' : 'tick-down');
      return;
    }
    const num = h('span', { class: 'stepper-num', 'aria-live': 'polite' }, String(qty));
    const stepper = h('div', { class: 'stepper swap-in', role: 'group', 'aria-label': t('Quantity') },
      h('button', { type: 'button', 'aria-label': t('Remove one {name}', { name }), onclick: () => setQuantity(item.id, (lineFor(item.id)?.quantity ?? 1) - 1) }, '−'),
      num,
      h('button', { type: 'button', 'aria-label': t('Add one {name}', { name }), onclick: (e) => add(e.currentTarget, e, false) }, '+'));
    el.replaceChildren(stepper);
  };
  const add = (from, _e, fly = true) => {
    addToCart(itemToCartLine(item));
    if (fly) {
      const url = item.imageUrl;
      const sm = typeof url === 'string' && /^\/food\/[^/]+\.webp$/.test(url) && !url.endsWith('-sm.webp')
        ? url.replace(/\.webp$/, '-sm.webp') : url;
      flyToCart(from, { emoji: item.emoji, src: sm }, () => pulse(document.querySelector('[data-cart-button]'), 'bump'));
    }
  };
  const ctl = { el, render };
  controls.add(ctl);
  if (!subscribed) {
    subscribed = true;
    subscribe('cart', () => { for (const c of [...controls]) { if (!c.el.isConnected && c.seen) controls.delete(c); else c.render(); } });
  }
  render();
  queueMicrotask(() => { ctl.seen = true; });
  return item.available ? el : h('span', { class: 'pill pill-cancelled' }, t('Sold out'));
}

let lastToggled = null;
function favButton(item) {
  const fav = getState().favorites.has(item.id);
  const name = itemName(item);
  return h('button', { class: `fav${fav ? ' is-fav' : ''}${lastToggled === item.id ? ' pop' : ''}`, type: 'button', 'aria-pressed': String(fav), 'aria-label': fav ? t('Remove {name} from favorites', { name }) : t('Save {name} to favorites', { name }),
    onclick: async (e) => {
      e.stopPropagation();
      if (!(await requireAuth(t('Sign in to save favorites.')))) return;
      const favs = new Set(getState().favorites);
      if (favs.has(item.id)) { await del(`/favorites/${item.id}`); favs.delete(item.id); } else { await put(`/favorites/${item.id}`); favs.add(item.id); }
      lastToggled = item.id;
      setState({ favorites: favs });
      setTimeout(() => { lastToggled = null; }, 600);
    } }, icon('heart', { size: 18, filled: fav }));
}

export function openItemDetail(item, origin) {
  const body = h('div', { class: 'detail' },
    itemArt(item, { large: true }),
    h('div', { class: 'detail-body' },
      h('span', { class: 'pill' }, itemCategory(item)),
      h('h2', {}, itemName(item)),
      h('div', { class: 'detail-price' }, h('strong', { class: 'price' }, priceLabel(item.priceCents)), h('span', { class: 'muted small' }, unitText(item))),
      h('p', { class: 'detail-desc' }, itemDesc(item)),
      item.imageUrl?.startsWith('/food/') ? h('p', { class: 'muted small' }, t('Illustrative picture. The real dish may look a little different.')) : null,
      item.priceCents === 0 ? h('p', { class: 'muted small' }, t('Price on request: we will confirm the price when we confirm your order.')) : null,
      h('div', { class: 'detail-actions' }, addControl(item, { large: true }))));
  openDialog(body, { variant: 'modal sheet', label: itemName(item), origin });
}

export function menuSection() {
  const { menu } = getState();
  const root = h('section', { class: 'section container', id: 'menu', 'aria-labelledby': 'menu-title' });
  const grid = h('div', { class: 'grid', role: 'list' });
  const status = h('div', { class: 'search-status', 'aria-live': 'polite' });
  const chipsEl = h('div', { class: 'chips', role: 'group', 'aria-label': t('Filter by category') });
  const input = h('input', { type: 'search', id: 'menu-search', placeholder: t('Search the menu: try "something sweet" or "vegan lunch"'), autocomplete: 'off', 'aria-label': t('Search the menu') });
  let category = 'All';
  let matchedIds = null; // null = no query
  let runId = 0;

  const search = createSearch(menu, (s) => {
    status.textContent = s.state === 'loading' ? t('Loading smart search (one-time download, {n}%). Keyword search works meanwhile.', { n: s.progress ?? 0 })
      : s.state === 'ready' ? t('Smart search is on: it understands meaning and runs privately in your browser.')
      : s.state === 'unavailable' ? t('Using keyword search.') : '';
    if (s.state === 'ready' && input.value.trim()) runSearch();
  });

  const categories = [...new Map(menu.map((m) => [categoryKey(m), m])).entries()];
  const renderChips = () => chipsEl.replaceChildren(
    h('button', { class: 'chip', type: 'button', 'aria-pressed': String(category === 'All'), onclick: () => { category = 'All'; renderChips(); renderGrid(); } }, t('All')),
    ...categories.map(([key, sample]) =>
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(key === category), onclick: () => { category = key; renderChips(); renderGrid(); } }, itemCategory(sample))));

  const itemOf = new WeakMap();
  function card(item, index) {
    const open = (e) => openItemDetail(item, { x: e.clientX || innerWidth / 2, y: e.clientY || innerHeight / 2 });
    const name = itemName(item);
    const el = h('article', { class: `card item reveal ${item.available ? '' : 'sold-out'}`, role: 'listitem', style: `--i:${index % 12}`, onclick: (e) => { if (!e.target.closest('button, a, input')) open(e); } },
      h('div', { class: 'item-art-wrap' }, itemArt(item), favButton(item)),
      h('div', { class: 'item-body' },
        h('div', { class: 'item-top' },
          h('h3', {}, h('button', { class: 'item-title', type: 'button', 'aria-label': `${name}. ${t('View details')}`, onclick: open }, name)),
          h('span', { class: `price${item.priceCents === 0 ? ' price-ask' : ''}` }, priceLabel(item.priceCents))),
        h('span', { class: 'muted small' }, [itemCategory(item), unitText(item)].filter(Boolean).join(' · ')),
        h('p', { class: 'item-desc' }, itemDesc(item)),
        h('div', { class: 'item-foot' }, addControl(item))));
    itemOf.set(el, item);
    return el;
  }

  function renderGrid() {
    let items = menu.filter((m) => category === 'All' || categoryKey(m) === category);
    if (matchedIds) {
      const rank = new Map(matchedIds.map((id, i) => [id, i]));
      items = items.filter((m) => rank.has(m.id)).sort((a, b) => rank.get(a.id) - rank.get(b.id));
    }
    grid.replaceChildren(...(items.length ? items.map(card) : [h('div', { class: 'empty card' }, t('Nothing matched. Try different words, or message us for a custom order!'))]));
    reveal(grid);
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
  const unsubFav = subscribe('favorites', () => {
    if (!root.isConnected) { unsubFav(); return; }
    for (const el of grid.querySelectorAll('.item')) {
      const item = itemOf.get(el);
      if (item) el.querySelector('.fav')?.replaceWith(favButton(item));
    }
  });

  root.append(
    h('div', { class: 'section-head' }, h('h2', { id: 'menu-title' }, t('Our menu'))),
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, icon('search'), input), chipsEl),
    status, grid);
  renderChips();
  renderGrid();
  return root;
}
