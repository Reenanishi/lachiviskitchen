import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { detectLang, t, tn, itemName, itemCategory, categoryKey } from '../../web/src/lib/i18n.js';
import { ES } from '../../web/src/lib/es.js';

const store = (v) => ({ getItem: () => v });

test('language: saved choice wins, otherwise browser language, default English', () => {
  assert.equal(detectLang(store('es'), { languages: ['en-US'] }), 'es');
  assert.equal(detectLang(store('en'), { languages: ['es-MX'] }), 'en');
  assert.equal(detectLang(store(null), { languages: ['fr-FR', 'es-MX', 'en'] }), 'es');
  assert.equal(detectLang(store(null), { languages: ['de'] }), 'en');
  assert.equal(detectLang(store('xx'), { language: 'es-ES' }), 'es');
  assert.equal(detectLang({ getItem() { throw new Error('blocked'); } }, { languages: [] }), 'en');
});

test('English is the default and placeholders are filled', () => {
  assert.equal(t('Welcome back, {name}!', { name: 'Ana' }), 'Welcome back, Ana!');
  assert.equal(tn(1, '{n} review', '{n} reviews'), '1 review');
  assert.equal(tn(3, '{n} review', '{n} reviews'), '3 reviews');
  assert.equal(itemName({ nameEs: 'Birria de Res', nameEn: 'Beef Birria' }), 'Beef Birria');
  assert.equal(itemName({ name: 'Legacy line' }), 'Legacy line');
  assert.equal(categoryKey({ categoryEs: 'Postres', categoryEn: 'Desserts' }), 'Postres');
  assert.equal(itemCategory({ categoryEs: 'Postres', categoryEn: 'Desserts' }), 'Desserts');
});

test('every t("...") string in the web app has a Spanish translation', () => {
  const files = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (p.endsWith('.js') && !p.endsWith('/es.js')) files.push(p); } };
  walk('web/src');
  const missing = new Set();
  const re = /\bt\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
  const re2 = /\btn\(\s*[^,]+,\s*(['"`])((?:\\.|(?!\1).)*)\1\s*,\s*(['"`])((?:\\.|(?!\3).)*)\3/g;
  const re3 = /\bt\(\s*[\w.!]+\s*\?\s*(['"])((?:\\.|(?!\1).)*)\1\s*:\s*(['"])((?:\\.|(?!\3).)*)\3/g;
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(re)) { const k = m[2].replace(/\\'/g, "'"); if (!(k in ES)) missing.add(k); }
    for (const m of src.matchAll(re3)) for (const k of [m[2], m[4]]) { const kk = k.replace(/\\'/g, "'"); if (!(kk in ES)) missing.add(kk); }
    for (const m of src.matchAll(re2)) for (const k of [m[2], m[4]]) { const kk = k.replace(/\\'/g, "'"); if (!(kk in ES)) missing.add(kk); }
  }
  assert.deepEqual([...missing], []);
});
