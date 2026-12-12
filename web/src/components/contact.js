import { h, icon } from '../lib/dom.js';
import { getState } from '../lib/store.js';
import { whatsappLink, smsLink } from '../lib/format.js';
import { chatWidget } from './chat.js';

/** Floating "message the cook" button: site chat, WhatsApp, SMS and call deep links. */
export function contactFab() {
  const { config } = getState();
  const phone = config.ownerPhone;
  const hello = `Hi ${config.siteName}! I have a question.`;
  const chat = chatWidget();
  const options = h('div', { class: 'fab-options' },
    h('button', { type: 'button', onclick: () => { fab.classList.remove('open'); chat.open(); } }, icon('chat', { size: 18 }), 'Chat on site'),
    phone ? h('a', { href: whatsappLink(phone, hello), target: '_blank', rel: 'noopener noreferrer' }, icon('whatsapp', { size: 18 }), 'WhatsApp') : null,
    phone ? h('a', { href: smsLink(phone, hello) }, icon('sms', { size: 18 }), 'Text message') : null,
    phone ? h('a', { href: `tel:+${phone}` }, icon('phone', { size: 18 }), 'Call') : null);
  const main = h('button', { class: 'fab-main', type: 'button', 'aria-label': 'Message the cook', 'aria-expanded': 'false', onclick: () => { const open = fab.classList.toggle('open'); main.setAttribute('aria-expanded', String(open)); } }, icon('chat', { size: 26 }));
  const fab = h('div', { class: 'fab' }, options, main);
  return [fab, chat.el];
}
