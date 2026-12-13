import { h } from '../lib/dom.js';
import { isoDate } from '../lib/format.js';
import { t, locale } from '../lib/i18n.js';

/**
 * Month calendar. opts: { isDisabled(dateStr), isTaken(dateStr), onSelect(dateStr), min, max }
 * Returns { el, select(dateStr), refresh() }
 */
export function calendar({ isDisabled, isTaken = () => false, onSelect, min, max }) {
  const start = new Date();
  let view = new Date(start.getFullYear(), start.getMonth(), 1);
  let selected = null;
  const el = h('div', { class: 'calendar' });

  function render() {
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push(h('span', { class: 'cal-day cal-blank' }));
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = isoDate(new Date(view.getFullYear(), view.getMonth(), d));
      const outOfRange = (min && ds < min) || (max && ds > max);
      const taken = !outOfRange && isTaken(ds);
      const disabled = outOfRange || taken || isDisabled(ds);
      cells.push(h('button', {
        class: `cal-day${taken ? ' taken' : ''}`, type: 'button', disabled, 'aria-pressed': String(ds === selected),
        'aria-label': taken ? t('{date} (booked)', { date: ds }) : ds,
        onclick: () => { selected = ds; render(); onSelect(ds); },
      }, String(d)));
    }
    const prevDisabled = min && isoDate(new Date(view.getFullYear(), view.getMonth(), 0)) < min;
    const nextDisabled = max && isoDate(new Date(view.getFullYear(), view.getMonth() + 1, 1)) > max;
    el.replaceChildren(
      h('div', { class: 'cal-head' },
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': t('Previous month'), disabled: prevDisabled, onclick: () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); render(); } }, '‹'),
        h('span', {}, view.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': t('Next month'), disabled: nextDisabled, onclick: () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); render(); } }, '›')),
      h('div', { class: 'cal-grid' },
        ...(locale().startsWith('es') ? ['D', 'L', 'M', 'M', 'J', 'V', 'S'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S']).map((d) => h('span', { class: 'cal-dow', 'aria-hidden': 'true' }, d)),
        ...cells));
  }
  render();
  return { el, refresh: render, select(ds) { selected = ds; render(); } };
}
