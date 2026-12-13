// Offline keyword search with light stemming, synonyms and typo tolerance. Used instantly and as the fallback
// whenever the embedding model is unavailable (offline, blocked, still downloading, unsupported browser).
// Works in Spanish and English: items carry both languages and the lexicon links the two vocabularies.
import { GROUPS, SPANISH_STOP } from './lexicon.js';

const SYNONYMS = {
  veggie: ['vegetarian', 'vegan'],
  vegetarian: ['veggie', 'vegan'],
  meatless: ['vegetarian', 'vegan'],
  sweet: ['dessert', 'sugar'],
  treat: ['dessert', 'sweet'],
  pudding: ['dessert', 'custard'],
  cake: ['dessert', 'baked'],
  bread: ['baked', 'loaf'],
  spicy: ['hot', 'chile', 'jalapeno'],
  hot: ['spicy', 'warm'],
  drink: ['beverage', 'lemonade'],
  beverage: ['drink'],
  gf: ['gluten', 'free'],
  celiac: ['gluten', 'free'],
  meal: ['dinner', 'mains'],
  lunch: ['salad', 'soup', 'light'],
  breakfast: ['brunch', 'bread', 'rolls'],
  party: ['family', 'tray', 'snack'],
  chips: ['salsa', 'dip'],
  pasta: ['lasagna', 'italian'],
  jar: ['pantry', 'condiment'],
};

const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function stem(word) {
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

const STOP = new Set([...SPANISH_STOP, 'the', 'and', 'for', 'with', 'something', 'some', 'any', 'want', 'need', 'looking', 'day', 'can', 'you', 'get', 'have', 'has', 'are', 'that', 'this', 'what', 'like', 'give', 'show', 'food', 'dish', 'dishes', 'item', 'items']);

export const tokenize = (text) => strip(text).split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !STOP.has(t)).map(stem);

for (const g of GROUPS) {
  const words = [...g.es, ...g.en].map((w) => strip(w)).filter((w) => !w.includes(' '));
  for (const w of words) {
    const key = stem(w);
    const set = new Set(SYNONYMS[key] ?? []);
    for (const o of words) if (stem(o) !== key) set.add(o);
    SYNONYMS[key] = [...set];
  }
}

function editDistanceAtMost1(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return true;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

function matchToken(q, tokens) {
  let best = 0;
  for (const t of tokens) {
    if (t === q) return 1;
    if (q.length >= 3 && (t.startsWith(q) || q.startsWith(t) && t.length >= 4)) best = Math.max(best, 0.7);
    else if (q.length >= 5 && editDistanceAtMost1(q, t)) best = Math.max(best, 0.5);
  }
  return best;
}

const join = (item, key) => [item[key], item[`${key}Es`], item[`${key}En`]].filter(Boolean).join(' ');

export function buildKeywordIndex(items) {
  return items.map((item) => ({
    id: item.id,
    name: tokenize(join(item, 'name')),
    tags: tokenize((item.tags ?? '').replace(/,/g, ' ')),
    category: tokenize(join(item, 'category')),
    description: tokenize(join(item, 'description')),
  }));
}

/** Returns Map(id -> score 0..1). Items with no match are omitted. */
export function keywordSearch(index, query) {
  const qTokens = tokenize(query);
  const scores = new Map();
  if (!qTokens.length) return scores;
  for (const doc of index) {
    let total = 0;
    for (const q of qTokens) {
      const variants = [q, ...(SYNONYMS[q] ?? []).map((s) => stem(s))];
      let best = 0;
      variants.forEach((variant, i) => {
        const penalty = i === 0 ? 1 : 0.6;
        const s =
          5 * matchToken(variant, doc.name) +
          3 * matchToken(variant, doc.tags) +
          2 * matchToken(variant, doc.category) +
          1 * matchToken(variant, doc.description);
        best = Math.max(best, s * penalty);
      });
      total += best;
    }
    if (total > 0) scores.set(doc.id, Math.min(1, total / (3 * qTokens.length)));
  }
  return scores;
}
