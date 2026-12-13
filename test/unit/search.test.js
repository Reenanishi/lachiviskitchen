import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildKeywordIndex, keywordSearch, stem, tokenize } from '../../web/src/search/keyword.js';

const items = [
  { id: 1, name: 'Beef Empanadas', description: 'Flaky pastry with beef.', category: 'Mains', tags: 'savory,pastry,baked' },
  { id: 2, name: 'Caramel Flan', description: 'Silky custard.', category: 'Desserts', tags: 'dessert,sweet,creamy' },
  { id: 3, name: 'Hearty Lentil Soup', description: 'Warm smoky soup.', category: 'Soups & Salads', tags: 'vegan,vegetarian,soup' },
  { id: 4, name: 'Garden Veggie Lasagna', description: 'Roasted zucchini.', category: 'Mains', tags: 'vegetarian,pasta,cheese' },
];
const index = buildKeywordIndex(items);
const top = (q) => [...keywordSearch(index, q)].sort((a, b) => b[1] - a[1]).map(([id]) => id);

test('tokenizer stems and drops stop words', () => {
  assert.equal(stem('empanadas'), 'empanada');
  assert.deepEqual(tokenize('Something sweet for the day'), ['sweet']);
});

test('keyword search: exact, synonyms, typos, prefixes', () => {
  assert.equal(top('soup')[0], 3);
  assert.equal(top('something sweet')[0], 2);
  assert.equal(top('empanda')[0], 1); // typo
  assert.equal(top('lasag')[0], 4); // prefix
  assert.ok(top('veggie').includes(4));
  assert.deepEqual(top('xyzzy'), []);
  assert.deepEqual(top('   '), []);
});

test('bilingual search over the real menu seed', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readFileSync, readdirSync } = await import('node:fs');
  const db = new DatabaseSync(':memory:');
  for (const f of readdirSync('migrations').filter((n) => n.endsWith('.sql')).sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'));
  const menu = db.prepare(`SELECT id, name_es AS nameEs, name_en AS nameEn, description_es AS descriptionEs,
    description_en AS descriptionEn, category_es AS categoryEs, category_en AS categoryEn, tags FROM menu_items`).all();
  assert.ok(menu.length >= 70);
  const idx = buildKeywordIndex(menu);
  const search = (q) => [...keywordSearch(idx, q)].sort((a, b) => b[1] - a[1]).map(([id]) => menu.find((m) => m.id === id));
  const topCats = (q, n = 5) => search(q).slice(0, n).map((m) => m.categoryEn);

  assert.ok(search('camarones').length > 0, 'Spanish query finds shrimp');
  assert.ok(search('shrimp').length > 0, 'English query finds shrimp');
  assert.ok(topCats('shrimp').every((c) => /Seafood/.test(c)));
  assert.ok(topCats('camarones').every((c) => /Seafood/.test(c)));
  assert.ok(search('postre').some((m) => m.categoryEn === 'Desserts'));
  assert.ok(search('dessert').some((m) => m.categoryEn === 'Desserts'));
  assert.ok(search('birria').length >= 3);
  assert.ok(search('pollo').some((m) => m.categoryEn === 'Chicken'));
  assert.ok(search('chicken').some((m) => m.categoryEn === 'Chicken'));
  assert.ok(search('frijoles').length > 0 && search('beans').length > 0);
});
