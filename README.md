# La Chivis's Kitchen

Website for a homemade kitchen (**lachiviskitchen.com**): menu with in-browser semantic search, reviews, orders with one-tap reorder, conversation and catering bookings, a swap board, chat, and WhatsApp/SMS/call shortcuts. Built to run on Cloudflare's free tier.

| Layer | Choice | Why (cheapest) |
|---|---|---|
| Hosting | Cloudflare Worker serving static assets (`dist/`) | free, unlimited static asset requests |
| API | Same Worker (`src/worker.js` -> `src/server`; Pages Functions copy in `functions/`) | free tier: 100k requests/day |
| Database | Cloudflare D1 = **SQLite** | free tier: 5 GB, 5M reads/day |
| Local dev / tests | Plain **SQLite** (`node:sqlite`) | no Cloudflare tooling needed |
| Search | transformers.js (all-MiniLM-L6-v2) in the browser + keyword fallback | no backend, no per-query cost |
| Email | Gmail SMTP over Workers TCP sockets (or Resend / MailChannels) | free |

## Layout

```
web/                    front-end (vanilla JS modules, Vite)
  src/components/       one file per feature: menu, reviews, booking, swap, account, chat, admin, cart, ...
  src/search/           keyword.js, semantic.js, index.js (hybrid ranking)
  src/lib/              api client (CSRF), store, router, dom helpers
  public/_headers       security headers + CSP (served by Worker assets and Pages)
src/worker.js            Worker entry: /api/* -> src/server, everything else -> static assets
functions/api/          Pages Function entry (one catch-all, delegates to src/server)
src/server/
  app.js                router + CSRF, auth, rate limiting, error handling
  routes/               one module per feature (auth, menu, reviews, bookings, orders, swaps, chat, admin)
  security/             password (PBKDF2), session, csrf, ratelimit
  mail/                 smtp.js, providers (gmail-smtp | resend | mailchannels), templates.js
  db/                   index.js (portable DB interface) and sqlite-node.js (local SQLite adapter)
migrations/             plain SQLite SQL, applied by both wrangler (D1) and scripts/migrate-sqlite.js
db/                     paste-ready D1 console fallback (d1-schema.sql, d1-mark-migrated.sql); not run by wrangler
seeds/dev-sample.sql    DEV-ONLY sample reviews
scripts/                migrate-sqlite.js, dev-server.js (SQLite dev server)
test/                   unit + integration tests (run on SQLite)
```

**Adding a feature:** add `src/server/routes/<feature>.js` exporting `register(router)` and list it in `src/server/app.js`; add a migration `migrations/000N_<name>.sql`; add `web/src/components/<feature>.js` and a route in `web/src/main.js`. Email templates live in `src/server/mail/templates.js`.

## Database portability (SQLite)

* All SQL is plain SQLite (3.35+ for `RETURNING`, `unixepoch()` needs 3.38+; D1 and Node 22 both qualify). No D1-only features are used.
* Application code only touches a small D1-shaped interface (`prepare().bind().first()/all()/run()`, `batch()`), documented in `src/server/db/index.js`. Production passes the D1 binding; local dev and tests pass `SqliteDatabase` from `src/server/db/sqlite-node.js` (Node-only, never bundled into the Worker).
* To move to another SQLite host (Turso/libSQL, better-sqlite3, ...), write another adapter with the same interface and pass it as `env.DB`. Migrations keep working as-is.
* The migration runner records applied files in `d1_migrations`, the same table wrangler uses, so a SQLite file and a D1 database stay interchangeable.

## Menu, languages, pictures and branding

* **Menu data** comes from `migrations/0003_real_bilingual_menu.sql` (78 items from the 13 menu cards, 12 categories) and `0004_menu_photos.sql` (default pictures). Every item has `name_es/name_en`, `description_es/description_en` and `category_es/category_en`. The "Incluye..." text is kept as the Spanish description. Proper dish names (Birria, Pozole, Mole, Carnitas...) stay as they are, with English explanations in the English description. The English texts are a first draft of the owner's cards, so review them.
* **Prices.** Only the per-pound seafood items carry a price. `price_cents = 0` means "Ask for price" on the site, and the cart total shows "price on request". The owner sets real prices in the dashboard (Menu tab, price 0.00 keeps "Ask for price"). The 8 starred flavors on the Aguas frescas card are listed as "Starred flavors, ask which are available".
* **Language toggle.** The EN/ES switch in the header is saved in `localStorage` (`lang`) and defaults to the browser language. UI text uses `t('English text')` with the Spanish dictionary in `web/src/lib/es.js`, and menu text is read from the database in the chosen language (`itemName`, `itemDesc`, `itemCategory` in `web/src/lib/i18n.js`). A unit test fails if a `t('...')` string has no Spanish entry. Customer emails and the order-item names saved on past orders stay in one language (Spanish dish names, English email text).
* **Search** understands Spanish and English (`web/src/search/`): keyword search indexes both languages plus a Spanish/English food lexicon (`lexicon.js`), and the in-browser semantic model (English-only MiniLM) gets Spanish queries expanded with their English words, so "camarones", "shrimp", "postre" and "dessert" all work.
* **Dish pictures.** `web/public/food/<slug>.webp` (640×480) plus a matching `<slug>-sm.webp` (360×270, ~18 KB) for each item. Menu cards use responsive `srcset`/`sizes` with `loading="lazy"` so phones and the grid download the small file first; the detail sheet loads the larger one. Pictures are illustrative (note on the detail sheet). To use a real photo, open the owner dashboard, Menu tab, and paste a photo URL (an `https://` link or a `/path` served by the site). Clearing the field falls back to the emoji and gradient card. Photos are validated server side (`imageUrl`).
* **Branding.** The site name is "La Chivis's Kitchen" (`SITE_NAME` in `wrangler.toml`, used in titles, meta tags and emails). Logo files are in `web/public/` (`logo.webp`, `logo-sm.webp`, `favicon.ico`, `apple-touch-icon.png`, `og-image.jpg`), made from `assets/brand/logo-original.jpg`.
* **Motion.** Card hover/press, detail sheet that grows from the clicked card, add-to-cart stepper, fly-to-cart, cart drawer, order success animation, skeleton loaders and scroll fade-in use CSS and the Web Animations API only (`web/src/lib/motion.js`, `main.css`) and are turned off with `prefers-reduced-motion`.

## Run locally

Requires Node 22.13+.

**Option A, plain SQLite (no Cloudflare tooling):**

```bash
npm install
npm run build
npm run db:seed:sqlite    # creates .data/dev.sqlite, applies migrations, adds dev-only sample reviews
npm run dev:sqlite        # http://localhost:8790  (emails are logged, not sent)
```

**Option B, wrangler (closest to production, D1 via miniflare):**

```bash
npm run db:migrate:local
npm run db:seed:local       # optional sample reviews
npm run preview             # http://localhost:8788
cp .dev.vars.example .dev.vars   # then fill in secrets if you want real emails
```

For front-end hot reload run `npm run dev` (Vite on :5173, proxies `/api` to :8788).

## Tests

```bash
npm test                # unit + full API integration flow, in-process on in-memory SQLite
npm run test:wrangler   # same API flow against a running `npm run preview` (D1/miniflare). Use a fresh DB: rm -rf .wrangler/state && npm run db:migrate:local
```

Covers password hashing, CSRF/origin checks, validation, booking and cart rules, the SMTP client (fake server), keyword search, the SQLite adapter, and the end-to-end API (signup/login, rate limit, IDOR checks, orders + reorder, double-booking prevention, swaps, chat, owner dashboard).

## Deploy to Cloudflare

The site deploys as **one Cloudflare Worker** (`wrangler.toml`): the Vite build in `dist/` is served as static assets, and `/api/*` runs the API (`src/worker.js` -> `src/server`) with the D1 database bound as `DB`. This is the same setup the dashboard's Workers Builds uses, so the default deploy command works as is.

### A. Git-connected deploy from the Cloudflare dashboard (Workers & Pages -> Create -> Workers -> Import a repository)

| Setting | Value |
|---|---|
| Git repository | `Reenanishi/lachiviskitchen`, production branch `main` |
| Project / Worker name | `lachivis-kitchen` (must match `name` in `wrangler.toml`) |
| Root directory | `/` (leave empty: the repo root, where `package.json` and `wrangler.toml` live) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` (the default) |
| Non-production branch deploy command | `npx wrangler versions upload` (the default) |
| Node version | 22.13 or newer (`engines` in `package.json`; set build variable `NODE_VERSION` = `22` if needed) |

The build prints `../dist/...` because Vite's root is `web/` and it writes to `<repo>/dist`; that is expected.

The first `npx wrangler deploy` creates the D1 database `lachivis-kitchen` automatically (the binding in `wrangler.toml` has no `database_id`). Then create its tables **once**:

```bash
npx wrangler login
npm run db:migrate:remote      # npx wrangler d1 migrations apply lachivis-kitchen --remote
```

To have every deploy also apply new migrations (safe to repeat), set the dashboard **Deploy command** to `npx wrangler deploy && npx wrangler d1 migrations apply lachivis-kitchen --remote` instead.

Then, in the Worker's **Settings -> Variables and Secrets**, add the secret `GMAIL_APP_PASSWORD` (or use the CLI, step 3 below), and in **Settings -> Domains & Routes** add the custom domains `lachiviskitchen.com` and `www.lachiviskitchen.com`.

### B. Deploy from your computer

1. **Edit `wrangler.toml` `[vars]`** (not secret): `OWNER_PHONE` (digits only with country code, e.g. `15551234567`), `OWNER_EMAIL` (inbox for notifications), `GMAIL_USER`, `SITE_TIMEZONE`, booking slots/days.
2. **Build, deploy and migrate:**
   ```bash
   npx wrangler login
   npm run deploy      # npm run build && wrangler deploy && wrangler d1 migrations apply lachivis-kitchen --remote
   ```
3. **Set secrets** (never commit them):
   ```bash
   npx wrangler secret put GMAIL_APP_PASSWORD
   ```
4. **Custom domain:** dashboard -> the Worker -> Settings -> Domains & Routes -> add `lachiviskitchen.com` (and `www`). Or uncomment a `routes` entry in `wrangler.toml`.
5. **Make yourself the owner** (sign up on the site first, then):
   ```bash
   npx wrangler d1 execute lachivis-kitchen --remote --command "UPDATE users SET role='owner' WHERE email='you@gmail.com'"
   ```
   This unlocks the **Owner** page: orders, bookings, chat inbox, menu availability/prices.
6. **Edit the menu** with SQL (`menu_items` table) or the Owner page (price/availability).

If you already created the database with `npx wrangler d1 create lachivis-kitchen`, add its id as `database_id` under `[[d1_databases]]` in `wrangler.toml`.

### Alternative: Cloudflare Pages (`wrangler pages deploy`)

The `functions/` folder keeps a Pages Functions version of the API, so this also works:

```bash
npm run deploy:pages      # npm run build && wrangler pages deploy dist --project-name lachivis-kitchen
```

With Pages, `wrangler.toml` is ignored (wrangler prints a warning), so set the `DB` D1 binding, the `[vars]` values and secrets in the Pages project's dashboard settings. In a Pages Git integration use build command `npm run build`, output directory `dist`, root directory `/`. Pages and the Worker are separate projects: use one or the other for the live domain.

### Fallback: paste the schema into the D1 console

Normally tables are created with `npm run db:migrate:remote` (or the deploy command). If you cannot run wrangler, open the D1 database in the dashboard (Storage & Databases -> D1 -> `lachivis-kitchen` -> Console) and paste:

1. `db/d1-schema.sql`: all of `migrations/` combined in order (tables, indexes, the real menu and its pictures), one statement after another.
2. `db/d1-mark-migrated.sql`: records those migrations in `d1_migrations`. **Do not skip this step** if you will ever run `wrangler d1 migrations apply` or use a deploy command that does, otherwise wrangler tries to re-run `0001_init.sql` and fails with "table users already exists".

These files live in `db/`, not `migrations/`, so wrangler never runs them. Use them only on an empty database. When you add a migration (`migrations/000N_<name>.sql`), run `npm run db:build-schema`, which regenerates both files from `migrations/` (a unit test fails if they are out of date). Avoid `;` inside `--` comments in these files, as the console may split statements there.

**Upgrading a database that already has 0001 and 0002** (for example the first deploy): run `npm run db:migrate:remote`, or paste `migrations/0003_real_bilingual_menu.sql` and then `migrations/0004_menu_photos.sql` into the D1 console one after the other, followed by:

```sql
INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0003_real_bilingual_menu.sql'), ('0004_menu_photos.sql');
```

Migration 0003 deletes the 12 placeholder menu items (past orders keep their text, the link to the item is cleared) and renames the menu columns. Run it once.

### Required secrets and settings

| Name | Kind | Needed for |
|---|---|---|
| `GMAIL_APP_PASSWORD` | secret | Gmail SMTP (16-char Google App Password; needs 2-Step Verification on the Google account) |
| `GMAIL_USER`, `OWNER_EMAIL`, `OWNER_PHONE` | var | sender account, where owner alerts go, WhatsApp/SMS number |
| `RESEND_API_KEY` + `MAIL_FROM` | secret + var | only if `MAIL_PROVIDER = "resend"` (3,000 free emails/month, needs a verified domain) |
| `MAILCHANNELS_API_KEY` + `MAIL_FROM` | secret + var | only if `MAIL_PROVIDER = "mailchannels"` |

Set `MAIL_PROVIDER = "none"` to disable email (messages are only logged).

## Email notes

* Default is Gmail SMTP (`smtp.gmail.com:465`, implicit TLS) from the Worker via `cloudflare:sockets`; this is free and needs only an App Password. Gmail sends from the authenticated Gmail address and has daily send limits (about 500/day), plenty for a home kitchen.
* The classic free "MailChannels from Workers" route was discontinued by MailChannels, so it is only offered here as an API-key provider.
* Mail is sent with `waitUntil`, so a mail failure never blocks or fails a booking/order; errors are logged (`npx wrangler tail`).

## Security summary

* Passwords: PBKDF2-SHA256 via WebCrypto (100,000 iterations, the Workers maximum), random 16-byte salt, constant-time compare, dummy hash on unknown email to blunt timing/enumeration.
* Sessions: random 256-bit token in an `HttpOnly; Secure; SameSite=Lax` cookie (`__Host-` prefix on HTTPS); only the SHA-256 is stored in D1; 30-day expiry; password change signs out other devices.
* CSRF: JSON-only mutations, same-origin check (`Origin`/`Sec-Fetch-Site`), and a double-submit token (`__Host-csrf` cookie + `X-CSRF-Token` header).
* Rate limiting: D1-backed fixed windows per IP and per account (login, signup, bookings, orders, chat, swaps, general writes). For heavier protection add a Cloudflare WAF rate-limit rule on `/api/auth/*` (the free plan includes one rule).
* Validation on every input, parameterized SQL only, output rendered with `textContent` (no HTML injection), strict CSP and security headers in `web/public/_headers`, ownership checks on every user-scoped query.

## Assumptions (change freely)

* Brand name "La Chivis's Kitchen"; the starter menu, prices and review text are placeholders. `seeds/dev-sample.sql` sample reviews are for local preview only; do not load them in production.
* Orders are requests: no online payment. The owner confirms, and payment is collected at pickup/delivery (Stripe could be added as a new `routes/payments.js` module).
* Conversations are 30-minute slots on configurable weekdays; catering reserves a whole day (one event per day) with 3 days' notice. Double booking is blocked by a unique index in the database.
* One review per customer (editable). New reviews publish immediately; the owner can delete reviews via `DELETE /api/admin/reviews/:id` (no UI yet).
* Swap board has no photos (image storage such as R2 is a later add-on) and shares contact details only after the listing owner accepts an offer.
* Semantic search downloads a ~23 MB model from huggingface.co (and the ONNX runtime from jsDelivr) the first time someone focuses the search box, then caches it in the browser. Until then, and if loading fails or is blocked, keyword search with synonyms/typo tolerance is used. To self-host the model, put it under `web/public/models/` and set `env.localModelPath` in `web/src/search/semantic.js`.
* Email address verification and "forgot password" are not implemented yet (password reset by email is a natural next module using the mailer).
* Times use `SITE_TIMEZONE`.

## Known limits

* The Gmail SMTP client is unit-tested against a fake SMTP server but has not been exercised against real Gmail from a deployed Worker; check it once after deploy (place a test order and look at `npx wrangler tail`).
* Production deploy to Cloudflare was not performed from this repo (no Cloudflare credentials); everything was verified locally on SQLite and wrangler/miniflare D1.
