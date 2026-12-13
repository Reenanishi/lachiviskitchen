// Local server without Cloudflare tooling: serves dist/ and runs the same /api code against a SQLite file.
//   npm run build && npm run dev:sqlite        (http://localhost:8790)
// Settings come from [vars] in wrangler.toml, overridden by .dev.vars and the process environment.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi } from '../src/server/app.js';
import { SqliteDatabase, migrate } from '../src/server/db/sqlite-node.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const port = Number(process.env.PORT || 8790);

function readVars(file, section) {
  if (!fs.existsSync(file)) return {};
  const vars = {};
  let inSection = !section;
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (/^\[.*\]$/.test(line)) inSection = line === `[${section}]`;
    else if (inSection) {
      const m = line.match(/^([A-Z0-9_]+)\s*=\s*"?(.*?)"?$/);
      if (m) vars[m[1]] = m[2];
    }
  }
  return vars;
}

const env = {
  ...readVars(path.join(root, 'wrangler.toml'), 'vars'),
  MAIL_PROVIDER: 'none',
  ...readVars(path.join(root, '.dev.vars')),
  ...process.env,
};
const db = new SqliteDatabase(process.env.SQLITE_FILE || path.join(root, '.data/dev.sqlite'));
const applied = migrate(db, path.join(root, 'migrations'));
if (applied.length) console.log('Applied migrations:', applied.join(', '));
env.DB = db;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };

async function toRequest(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  return new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
}

http.createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/api/')) {
      const response = await handleApi(await toRequest(req), env, { waitUntil: (p) => p.catch((e) => console.error(e)) });
      const headers = {};
      for (const [k, v] of response.headers) if (k !== 'set-cookie') headers[k] = v;
      headers['set-cookie'] = response.headers.getSetCookie();
      res.writeHead(response.status, headers);
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    let file = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(dist)) throw new Error('bad path');
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    console.error(err);
    res.writeHead(500).end('Server error');
  }
}).listen(port, () => console.log(`SQLite dev server on http://localhost:${port} (db: ${db.sqlite.location?.() ?? 'file'})`));
