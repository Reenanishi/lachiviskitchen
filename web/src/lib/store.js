// Minimal reactive app state. Components subscribe to keys and re-render when they change.
const state = {
  config: null,
  user: null,
  menu: [],
  favorites: new Set(),
  cart: JSON.parse(localStorage.getItem('cart') || '[]'),
};
const listeners = new Map();

export const getState = () => state;

export function setState(patch) {
  const changed = [];
  for (const [k, v] of Object.entries(patch)) {
    state[k] = v;
    changed.push(k);
  }
  if (patch.cart) localStorage.setItem('cart', JSON.stringify(state.cart));
  for (const k of changed) (listeners.get(k) || []).forEach((fn) => fn(state[k], state));
}

export function subscribe(key, fn) {
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key).add(fn);
  return () => listeners.get(key).delete(fn);
}

// Cart helpers (cart lines: { menuItemId, name, priceCents, quantity, emoji, unit })
export function addToCart(item, quantity = 1) {
  const cart = state.cart.map((l) => ({ ...l }));
  const line = cart.find((l) => l.menuItemId === item.menuItemId);
  if (line) line.quantity = Math.min(50, line.quantity + quantity);
  else cart.push({ ...item, quantity: Math.min(50, quantity) });
  setState({ cart });
}

export function setQuantity(menuItemId, quantity) {
  const cart = state.cart.map((l) => ({ ...l })).filter((l) => l.menuItemId !== menuItemId || quantity > 0);
  const line = cart.find((l) => l.menuItemId === menuItemId);
  if (line) line.quantity = Math.min(50, quantity);
  setState({ cart });
}

export const cartCount = () => state.cart.reduce((n, l) => n + l.quantity, 0);
export const cartTotal = () => state.cart.reduce((n, l) => n + l.quantity * l.priceCents, 0);
