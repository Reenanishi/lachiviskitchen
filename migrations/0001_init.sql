-- La Chivis's Kitchen: core schema (Cloudflare D1 / SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  phone         TEXT,
  password_hash TEXT NOT NULL,            -- pbkdf2$sha256$<iterations>$<salt b64>$<hash b64>
  role          TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'owner')),
  created_at    INTEGER NOT NULL DEFAULT (unixepoch())
);

-- Only a SHA-256 of the session token is stored, so a DB leak cannot be replayed.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

-- Fixed-window rate limiter (see src/server/security/ratelimit.js)
CREATE TABLE rate_limits (
  key          TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL
);
CREATE INDEX idx_rate_limits_window ON rate_limits(window_start);

CREATE TABLE menu_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL,
  category    TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  unit        TEXT NOT NULL DEFAULT 'each',
  tags        TEXT NOT NULL DEFAULT '',     -- comma separated, used by search
  emoji       TEXT NOT NULL DEFAULT '🍽️',
  image_url   TEXT,
  available   INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE reviews (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, -- one review per user (editable)
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- type = 'conversation' (30 min chat with the cook, needs a slot) or 'catering' (whole day, slot = '')
CREATE TABLE bookings (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL CHECK (type IN ('conversation', 'catering')),
  date       TEXT NOT NULL,                 -- YYYY-MM-DD (kitchen's local date)
  slot       TEXT NOT NULL DEFAULT '',      -- HH:MM, '' for catering
  guests     INTEGER,
  notes      TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_bookings_user ON bookings(user_id, date);
-- Prevent double booking of the same slot/day at the database level.
CREATE UNIQUE INDEX uq_bookings_active_slot
  ON bookings(type, date, slot) WHERE status IN ('pending', 'confirmed');

CREATE TABLE orders (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'ready', 'completed', 'cancelled')),
  fulfilment   TEXT NOT NULL DEFAULT 'pickup' CHECK (fulfilment IN ('pickup', 'delivery')),
  needed_by    TEXT,                          -- YYYY-MM-DD
  notes        TEXT NOT NULL DEFAULT '',
  total_cents  INTEGER NOT NULL,
  reorder_of   INTEGER REFERENCES orders(id) ON DELETE SET NULL,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_orders_user ON orders(user_id, created_at DESC);

-- Name/price are snapshotted so history stays correct when the menu changes.
CREATE TABLE order_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id      INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id  INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
  name          TEXT NOT NULL,
  price_cents   INTEGER NOT NULL,
  quantity      INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 50)
);
CREATE INDEX idx_order_items_order ON order_items(order_id);

CREATE TABLE favorites (
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  menu_item_id INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (user_id, menu_item_id)
);

-- Swap board (like a clothing swap): members list things they offer and what they would like back.
CREATE TABLE swaps (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  wanted      TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL DEFAULT 'other',
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'closed')),
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_swaps_status ON swaps(status, created_at DESC);
CREATE INDEX idx_swaps_user ON swaps(user_id);

CREATE TABLE swap_offers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  swap_id    INTEGER NOT NULL REFERENCES swaps(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  offered    TEXT NOT NULL,
  message    TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (swap_id, user_id)
);
CREATE INDEX idx_swap_offers_user ON swap_offers(user_id);

-- One chat thread per customer (thread_user_id); sender is the customer or the owner.
CREATE TABLE chat_messages (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender         TEXT NOT NULL CHECK (sender IN ('customer', 'owner')),
  body           TEXT NOT NULL,
  read_by_owner  INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_chat_thread ON chat_messages(thread_user_id, id);
