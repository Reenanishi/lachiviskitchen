import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { SqliteDatabase, migrate } from '../../src/server/db/sqlite-node.js';
import { resolveDb } from '../../src/server/db/index.js';

const migrations = path.resolve(import.meta.dirname, '../../migrations');

test('migrations apply cleanly to plain SQLite, are idempotent, and seed the menu', async () => {
  const db = new SqliteDatabase(':memory:');
  const first = migrate(db, migrations);
  assert.ok(first.length >= 2);
  assert.deepEqual(migrate(db, migrations), []);
  const { results } = await db.prepare('SELECT COUNT(*) AS n FROM menu_items').all();
  assert.ok(results[0].n >= 10);
});

test('D1-shaped interface: first/all/run, bind, errors', async () => {
  const db = new SqliteDatabase(':memory:');
  db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT UNIQUE)');
  const run = await db.prepare('INSERT INTO t (name) VALUES (?)').bind('a').run();
  assert.equal(run.meta.changes, 1);
  assert.equal(await db.prepare('SELECT name FROM t WHERE id = ?').bind(1).first('name'), 'a');
  assert.equal(await db.prepare('SELECT * FROM t WHERE id = 99').first(), null);
  assert.throws(() => db.prepare('SELECT ?').bind(undefined), /undefined/);
  await assert.rejects(db.prepare('INSERT INTO t (name) VALUES (?)').bind('a').run(), /UNIQUE/);
});

test('batch is atomic and foreign keys are enforced like D1', async () => {
  const db = new SqliteDatabase(':memory:');
  db.exec('CREATE TABLE p (id INTEGER PRIMARY KEY); CREATE TABLE c (pid INTEGER REFERENCES p(id))');
  await assert.rejects(db.batch([db.prepare('INSERT INTO p (id) VALUES (1)'), db.prepare('INSERT INTO c (pid) VALUES (42)')]), /FOREIGN KEY/);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM p').first()).n, 0);
});

test('resolveDb rejects a missing binding', () => {
  assert.throws(() => resolveDb({}), /not configured/);
});

test('db/*.sql console fallback files are in sync with migrations/', async () => {
  const { build } = await import('../../scripts/build-d1-schema.js');
  const { readFileSync } = await import('node:fs');
  const { schema, mark } = build();
  assert.equal(readFileSync('db/d1-schema.sql', 'utf8'), schema, 'run npm run db:build-schema');
  assert.equal(readFileSync('db/d1-mark-migrated.sql', 'utf8'), mark, 'run npm run db:build-schema');
});

test('every menu item has its default dish picture file', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readFileSync, readdirSync, existsSync } = await import('node:fs');
  const db = new DatabaseSync(':memory:');
  for (const f of readdirSync('migrations').filter((n) => n.endsWith('.sql')).sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'));
  const rows = db.prepare('SELECT slug, image_url FROM menu_items').all();
  assert.ok(rows.length >= 70);
  for (const r of rows) {
    assert.equal(r.image_url, `/food/${r.slug}.webp`);
    assert.ok(existsSync(`web/public${r.image_url}`), `missing ${r.image_url}`);
  }
});
