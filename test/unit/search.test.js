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
