// Shared UI building blocks.
import { h, icon } from '../lib/dom.js';
import { t } from '../lib/i18n.js';
import { reducedMotion } from '../lib/motion.js';

export function stars(rating) {
  const el = h('span', { class: 'stars', role: 'img', 'aria-label': t('{n} out of 5 stars', { n: rating }) });
  for (let i = 1; i <= 5; i++) el.append(h('span', { class: i <= Math.round(rating) ? '' : 'off', 'aria-hidden': 'true' }, '★'));
  return el;
}

export const pill = (status) => h('span', { class: `pill pill-${status}` }, t(status));

export function field(label, input, error) {
  const id = input.id || `f-${Math.random().toString(36).slice(2, 8)}`;
  input.id = id;
  return h('div', { class: 'field' }, h('label', { for: id }, label), input, error ? h('div', { class: 'field-error' }, error) : null);
}

/**
 * Opens a native <dialog> with enter/exit animation. Returns { dialog, close }.
 * `origin` ({x, y} in viewport px) makes a modal grow out of that point (e.g. the clicked card).
 */
export function openDialog(content, { variant = 'modal', label = 'Dialog', origin = null } = {}) {
  const dialog = h('dialog', { class: variant, 'aria-label': t(label) });
  const card = h('div', { class: 'dialog-card' }, content);
  const close = () => {
    if (!dialog.open) return;
    if (reducedMotion()) { dialog.close(); return; }
    if (dialog.classList.contains('closing')) return;
    dialog.classList.add('closing');
    setTimeout(() => dialog.close(), 200);
  };
  const closeBtn = h('button', { class: 'icon-btn dialog-close', type: 'button', 'aria-label': t('Close'), onclick: close }, icon('close'));
  card.prepend(closeBtn);
  dialog.append(card);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  document.body.append(dialog);
  dialog.showModal();
  if (origin) {
    const r = card.getBoundingClientRect();
    card.style.transformOrigin = `${Math.round(origin.x - r.left)}px ${Math.round(origin.y - r.top)}px`;
  }
  return { dialog, close };
}

export function showFormError(form, err) {
  form.querySelectorAll('.field-error, .form-error').forEach((n) => n.remove());
  const msg = h('div', { class: 'form-error', role: 'alert' }, err.message);
  const target = err.field && form.querySelector(`[name="${err.field}"]`);
  if (target) {
    target.closest('.field')?.append(h('div', { class: 'field-error', role: 'alert' }, err.message));
    target.focus();
  } else {
    form.prepend(msg);
  }
}

export async function withBusy(button, fn) {
  button.disabled = true;
  try {
    return await fn();
  } finally {
    button.disabled = false;
  }
}
