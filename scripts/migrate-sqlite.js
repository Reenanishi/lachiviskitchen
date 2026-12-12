// Applies migrations/*.sql to a local SQLite file (default .data/dev.sqlite). Same SQL files D1 uses.
//   node scripts/migrate-sqlite.js [file] [--seed]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { SqliteDatabase, migrate } from '../src/server/db/sqlite-node.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const file = path.resolve(args.find((a) => !a.startsWith('--')) ?? path.join(root, '.data/dev.sqlite'));
const db = new SqliteDatabase(file);
const ran = migrate(db, path.join(root, 'migrations'));
console.log(ran.length ? `Applied: ${ran.join(', ')}` : 'Already up to date.');
if (args.includes('--seed')) {
  db.exec(fs.readFileSync(path.join(root, 'seeds/dev-sample.sql'), 'utf8'));
  console.log('Loaded seeds/dev-sample.sql (dev-only sample reviews).');
}
console.log(`SQLite database: ${file}`);
db.close();
