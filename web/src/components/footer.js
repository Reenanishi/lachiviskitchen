import { h } from '../lib/dom.js';
import { getState } from '../lib/store.js';
import { whatsappLink, smsLink } from '../lib/format.js';

export function renderFooter() {
  const { config } = getState();
  const phone = config.ownerPhone;
  return h('footer', { class: 'site-footer' },
    h('div', { class: 'container footer-grid' },
      h('div', { class: 'footer-brand' }, h('img', { src: '/logo-sm.webp', alt: '', width: 44, height: 48, loading: 'lazy' }), h('div', {}, h('strong', {}, config.siteName), h('p', { class: 'small' }, 'Homemade with love. Pickup & local delivery. Catering by request.'))),
      phone ? h('div', {}, h('strong', {}, 'Message the cook'),
        h('p', { class: 'small' },
          h('a', { href: whatsappLink(phone, `Hi ${config.siteName}!`), target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'), ' · ',
          h('a', { href: smsLink(phone, `Hi ${config.siteName}!`) }, 'Text'), ' · ',
          h('a', { href: `tel:+${phone}` }, 'Call'))) : null,
      h('div', {}, h('strong', {}, 'Explore'), h('p', { class: 'small' }, h('a', { href: '#/book' }, 'Book'), ' · ', h('a', { href: '#/swap' }, 'Swap board'), ' · ', h('a', { href: '#/account' }, 'My orders'))),
      h('p', { class: 'small' }, `© ${new Date().getFullYear()} ${config.siteName}`)));
}
