import { h } from '../lib/dom.js';
import { getState } from '../lib/store.js';
import { whatsappLink, smsLink } from '../lib/format.js';
import { t } from '../lib/i18n.js';

export function renderFooter() {
  const { config } = getState();
  const phone = config.ownerPhone;
  return h('footer', { class: 'site-footer' },
    h('div', { class: 'container footer-grid' },
      h('div', { class: 'footer-brand' }, h('img', { src: '/logo-sm.webp', alt: '', width: 44, height: 48, loading: 'lazy' }), h('div', {}, h('strong', {}, config.siteName), h('p', { class: 'small' }, t('Homemade with love. Pickup & local delivery. Catering by request.')))),
      phone ? h('div', {}, h('strong', {}, t('Message the cook')),
        h('p', { class: 'small' },
          h('a', { href: whatsappLink(phone, t('Hi {site}!', { site: config.siteName })), target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'), ' · ',
          h('a', { href: smsLink(phone, t('Hi {site}!', { site: config.siteName })) }, t('Text')), ' · ',
          h('a', { href: `tel:+${phone}` }, t('Call')))) : null,
      h('div', {}, h('strong', {}, t('Explore')), h('p', { class: 'small' }, h('a', { href: '#/book' }, t('Book')), ' · ', h('a', { href: '#/swap' }, t('Swap board')), ' · ', h('a', { href: '#/account' }, t('My orders')))),
      h('p', { class: 'small' }, t('© {year} {site}', { year: new Date().getFullYear(), site: config.siteName }))));
}
