import { h } from './dom.js';

let region;
export function toast(message, kind = 'info') {
  region ??= document.body.appendChild(h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }));
  const el = h('div', { class: `toast toast-${kind}` }, message);
  region.append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 6000 : 3500);
}
