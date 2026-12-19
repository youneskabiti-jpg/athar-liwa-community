-- Main only. Empty by default; no import or seed.
CREATE TABLE commerce_account_consent (
 account_id TEXT PRIMARY KEY REFERENCES commerce_accounts(id),
 notice_version TEXT NOT NULL CHECK (notice_version='athar-account-v1'),
 accepted_at INTEGER NOT NULL CHECK (accepted_at>0)
) STRICT;
--> statement-breakpoint
CREATE TABLE commerce_main_rate_limit (
 bucket INTEGER NOT NULL,
 scope TEXT NOT NULL CHECK(length(scope) BETWEEN 1 AND 64),
 attempts INTEGER NOT NULL CHECK(attempts BETWEEN 1 AND 120),
 PRIMARY KEY(bucket,scope)
) STRICT;
--> statement-breakpoint
CREATE TABLE commerce_main_public_catalogue (
 seller_id TEXT NOT NULL,
 sku TEXT NOT NULL,
 title_en TEXT NOT NULL CHECK(length(trim(title_en)) BETWEEN 1 AND 120),
 title_ar TEXT NOT NULL CHECK(length(trim(title_ar)) BETWEEN 1 AND 120),
 published_at INTEGER NOT NULL CHECK(published_at>0),
 PRIMARY KEY(seller_id,sku),
 FOREIGN KEY(seller_id,sku) REFERENCES commerce_inventory(seller_id,sku)
) STRICT;
