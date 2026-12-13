// Tiny i18n: English strings are the keys, Spanish translations live in es.js. Unknown keys fall back to the English text.
// The language is chosen once per page load (saved choice, else browser language) and switching reloads the page.
import { ES } from './es.js';

const STORAGE_KEY = 'lang';
export const LANGS = ['en', 'es'];

export function detectLang(storage = globalThis.localStorage, nav = globalThis.navigator) {
  let saved = null;
  try { saved = storage?.getItem(STORAGE_KEY); } catch { /* storage blocked */ }
  if (LANGS.includes(saved)) return saved;
  const prefs = [...(nav?.languages ?? []), nav?.language].filter(Boolean);
  for (const p of prefs) {
    const base = String(p).toLowerCase().split('-')[0];
    if (LANGS.includes(base)) return base;
  }
  return 'en';
}

let lang = detectLang();
export const getLang = () => lang;
export const locale = () => (lang === 'es' ? 'es-US' : 'en-US');

export function setLang(next, { reload = true } = {}) {
  if (!LANGS.includes(next) || next === lang) return;
  lang = next;
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* storage blocked */ }
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  if (reload) location.reload();
}

/** Translate an English string. Supports {name} placeholders. */
export function t(text, vars) {
  let out = lang === 'es' ? (ES[text] ?? text) : text;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return out;
}

/** Singular/plural helper: tn(n, one, many) with {n} placeholders. */
export const tn = (n, one, many) => t(n === 1 ? one : many, { n });

// Menu content comes from the database in both languages.
const pick = (es, en) => (lang === 'es' ? es || en : en || es) || '';
export const itemName = (i) => pick(i.nameEs ?? i.name, i.nameEn ?? i.name);
export const itemDesc = (i) => pick(i.descriptionEs, i.descriptionEn);
export const itemCategory = (i) => pick(i.categoryEs, i.categoryEn);
/** Stable key for a category (Spanish label is the base language). */
export const categoryKey = (i) => i.categoryEs || i.categoryEn;

if (typeof document !== 'undefined') document.documentElement.lang = lang;
