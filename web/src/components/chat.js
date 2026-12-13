import { h, icon } from '../lib/dom.js';
import { get, post } from '../lib/api.js';
import { getState, subscribe } from '../lib/store.js';
import { t } from '../lib/i18n.js';
import { requireAuth } from './auth.js';

/** Simple polling chat between a signed-in customer and the owner. */
export function chatWidget() {
  const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite' });
  const input = h('input', { name: 'body', placeholder: t('Type a message...'), maxLength: 1000, autocomplete: 'off', 'aria-label': t('Message') });
  const form = h('form', { class: 'chat-form' }, input, h('button', { class: 'btn btn-sm', type: 'submit' }, t('Send')));
  const el = h('section', { class: 'card chat-panel', 'aria-label': t('Chat with the cook') },
    h('div', { class: 'chat-head' }, h('strong', {}, t('Chat with the cook')), h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Close chat'), onclick: () => closePanel() }, icon('close', { size: 16 }))),
    log, form);
  let lastId = 0;
  let timer = null;
  const seen = new Set();

  const addMessages = (messages) => {
    for (const m of messages) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      lastId = Math.max(lastId, m.id);
      log.append(h('div', { class: `bubble ${m.sender === 'customer' ? 'me' : 'them'}` }, m.body));
    }
    if (messages.length) log.scrollTop = log.scrollHeight;
  };
  const poll = async () => {
    try { addMessages((await get(`/chat?after=${lastId}`)).messages); } catch { /* transient */ }
  };
  const reset = () => { log.replaceChildren(); seen.clear(); lastId = 0; };
  function closePanel() { el.classList.remove('open'); clearInterval(timer); timer = null; }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = input.value.trim();
    if (!body) return;
    input.value = '';
    try { addMessages([(await post('/chat', { body })).message]); } catch (err) { log.append(h('div', { class: 'form-error' }, err.message)); }
  });
  subscribe('user', () => { reset(); if (!getState().user) closePanel(); });

  return {
    el,
    async open() {
      if (!(await requireAuth(t('Sign in to chat with the cook.')))) return;
      if (getState().user.role === 'owner') { location.hash = '#/admin'; return; }
      el.classList.add('open');
      if (!seen.size) log.append(h('div', { class: 'bubble them' }, t('Hi {name}! Ask us anything about the menu, orders or catering.', { name: getState().user.name.split(' ')[0] })));
      await poll();
      input.focus();
      timer ??= setInterval(poll, 8000);
    },
  };
}
