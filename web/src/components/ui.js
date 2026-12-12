// Shared UI building blocks.
import { h, icon } from '../lib/dom.js';

export function stars(rating) {
  const el = h('span', { class: 'stars', role: 'img', 'aria-label': `${rating} out of 5 stars` });
  for (let i = 1; i <= 5; i++) el.append(h('span', { class: i <= Math.round(rating) ? '' : 'off', 'aria-hidden': 'true' }, '★'));
  return el;
}

export const pill = (status) => h('span', { class: `pill pill-${status}` }, status);

export function field(label, input, error) {
  const id = input.id || `f-${Math.random().toString(36).slice(2, 8)}`;
  input.id = id;
  return h('div', { class: 'field' }, h('label', { for: id }, label), input, error ? h('div', { class: 'field-error' }, error) : null);
}

/** Opens a native <dialog>. Returns { dialog, close }. */
export function openDialog(content, { variant = 'modal', label = 'Dialog' } = {}) {
  const dialog = h('dialog', { class: variant, 'aria-label': label });
  const card = h('div', { class: 'dialog-card' }, content);
  const closeBtn = h('button', { class: 'icon-btn dialog-close', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'));
  card.prepend(closeBtn);
  dialog.append(card);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, close: () => dialog.close() };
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
