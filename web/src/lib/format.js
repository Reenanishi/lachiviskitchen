import { t, locale } from './i18n.js';

export const money = (cents) => `$${(cents / 100).toFixed(2)}`;
/** Price 0 means "ask for price" (the owner quotes it). */
export const priceLabel = (cents) => (cents > 0 ? money(cents) : t('Ask for price'));

export function prettyDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function prettyTime(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });
}

export function prettyStamp(unixSeconds) {
  return new Date(unixSeconds * 1000).toLocaleString(locale(), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function whatsappLink(phone, text) {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
export function smsLink(phone, text) {
  return `sms:+${phone}?&body=${encodeURIComponent(text)}`;
}
