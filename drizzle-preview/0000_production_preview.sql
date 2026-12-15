-- Separate production-preview database only. It contains no seller/customer seeds.
CREATE TABLE athar_preview_identity (
 singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
 mode TEXT NOT NULL CHECK (mode = 'production-preview')
) STRICT;
--> statement-breakpoint
INSERT INTO athar_preview_identity(singleton,mode) VALUES (1,'production-preview');
--> statement-breakpoint
CREATE TABLE commerce_sellers (
 id TEXT PRIMARY KEY NOT NULL,
 display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 120),
 state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','active','suspended'))
) STRICT;
--> statement-breakpoint
CREATE TABLE commerce_accounts (
 id TEXT PRIMARY KEY NOT NULL,
 role TEXT NOT NULL CHECK (role IN ('owner','seller')),
 seller_id TEXT REFERENCES commerce_sellers(id),
 state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','active','suspended')),
 CHECK ((role='owner' AND seller_id IS NULL) OR (role='seller' AND seller_id IS NOT NULL))
) STRICT;
--> statement-breakpoint
CREATE TABLE commerce_inventory (
 seller_id TEXT NOT NULL REFERENCES commerce_sellers(id),
 sku TEXT NOT NULL,
 stock_grams INTEGER NOT NULL DEFAULT 0 CHECK (stock_grams BETWEEN 0 AND 1000000000),
 PRIMARY KEY(seller_id,sku)
) STRICT;
