CREATE TABLE IF NOT EXISTS sellers (
 slug TEXT PRIMARY KEY,
 name TEXT NOT NULL, arabic TEXT NOT NULL, city TEXT NOT NULL,
 login_hash TEXT UNIQUE, salt TEXT, password_hash TEXT,
 created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS products (
 id TEXT PRIMARY KEY, slug TEXT NOT NULL REFERENCES sellers(slug),
 name TEXT NOT NULL, arabic TEXT NOT NULL,
 price_cents INTEGER NOT NULL CHECK(price_cents BETWEEN 1 AND 10000000)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS products_by_seller ON products(slug);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS visitors (
 token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS seller_sessions (
 token_hash TEXT PRIMARY KEY, slug TEXT NOT NULL REFERENCES sellers(slug), expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS favorites (
 visitor TEXT NOT NULL REFERENCES visitors(token_hash) ON DELETE CASCADE,
 slug TEXT NOT NULL REFERENCES sellers(slug),
 PRIMARY KEY(visitor,slug)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS requests (
 id TEXT PRIMARY KEY, visitor TEXT REFERENCES visitors(token_hash) ON DELETE SET NULL,
 slug TEXT NOT NULL REFERENCES sellers(slug), product TEXT NOT NULL REFERENCES products(id),
 kind TEXT NOT NULL CHECK(kind IN ('order','box','demand')),
 city TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100),
 status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','accepted','declined','withdrawn')),
 consent_version TEXT,
 consented_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS requests_by_seller ON requests(slug,created);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS requests_by_visitor ON requests(visitor,created);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS requests_by_kind_city ON requests(kind,city);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS crm (
 id TEXT PRIMARY KEY, slug TEXT NOT NULL REFERENCES sellers(slug),
 name TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', followup TEXT NOT NULL DEFAULT '',
 consent_version TEXT, consented_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 revoked_at TEXT, created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS crm_by_seller ON crm(slug,created);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS rate_limits (
 id TEXT NOT NULL, bucket INTEGER NOT NULL, n INTEGER NOT NULL,
 PRIMARY KEY(id,bucket)
);
