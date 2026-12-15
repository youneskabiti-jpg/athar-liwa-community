-- Isolated commerce preview fixture migration. Not applied at server startup.
CREATE TABLE commerce_orders (
 id TEXT PRIMARY KEY NOT NULL,
 seller_id TEXT NOT NULL REFERENCES commerce_sellers(id),
 customer_ref TEXT NOT NULL,
 request_key TEXT NOT NULL,
 request_digest TEXT NOT NULL CHECK(length(request_digest)=64),
 state TEXT NOT NULL CHECK(state IN ('requested','confirmed')),
 created_at TEXT NOT NULL,
 confirmed_at TEXT,
 CHECK ((state='requested' AND confirmed_at IS NULL) OR (state='confirmed' AND confirmed_at IS NOT NULL)),
 UNIQUE(seller_id,id),
 UNIQUE(seller_id,customer_ref,request_key)
) STRICT;

CREATE TABLE commerce_order_lines (
 seller_id TEXT NOT NULL,
 order_id TEXT NOT NULL,
 sku TEXT NOT NULL,
 grams INTEGER NOT NULL CHECK(grams BETWEEN 1 AND 1000000000),
 PRIMARY KEY(seller_id,order_id,sku),
 FOREIGN KEY(seller_id,order_id) REFERENCES commerce_orders(seller_id,id),
 FOREIGN KEY(seller_id,sku) REFERENCES commerce_inventory(seller_id,sku)
) STRICT;

CREATE TABLE commerce_stock_events (
 seller_id TEXT NOT NULL,
 order_id TEXT NOT NULL,
 sku TEXT NOT NULL,
 delta_grams INTEGER NOT NULL CHECK(delta_grams BETWEEN -1000000000 AND -1),
 created_at TEXT NOT NULL,
 PRIMARY KEY(seller_id,order_id,sku),
 FOREIGN KEY(seller_id,order_id,sku) REFERENCES commerce_order_lines(seller_id,order_id,sku)
) STRICT;

CREATE UNIQUE INDEX commerce_accounts_id_seller ON commerce_accounts(id,seller_id);

CREATE TABLE commerce_order_events (
 seller_id TEXT NOT NULL,
 order_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('order_requested','order_confirmed')),
 actor_account_id TEXT,
 created_at TEXT NOT NULL,
 CHECK ((kind='order_requested' AND actor_account_id IS NULL) OR (kind='order_confirmed' AND actor_account_id IS NOT NULL)),
 PRIMARY KEY(seller_id,order_id,kind),
 FOREIGN KEY(actor_account_id,seller_id) REFERENCES commerce_accounts(id,seller_id),
 FOREIGN KEY(seller_id,order_id) REFERENCES commerce_orders(seller_id,id)
) STRICT;

CREATE TABLE commerce_notice_outbox (
 seller_id TEXT NOT NULL,
 order_id TEXT NOT NULL,
 kind TEXT NOT NULL,
 created_at TEXT NOT NULL,
 PRIMARY KEY(seller_id,order_id,kind),
 FOREIGN KEY(seller_id,order_id,kind) REFERENCES commerce_order_events(seller_id,order_id,kind)
) STRICT;

CREATE TRIGGER commerce_order_lines_no_updates BEFORE UPDATE ON commerce_order_lines
BEGIN SELECT RAISE(ABORT,'order lines are immutable'); END;
CREATE TRIGGER commerce_order_lines_no_deletes BEFORE DELETE ON commerce_order_lines
BEGIN SELECT RAISE(ABORT,'order lines are immutable'); END;
CREATE TRIGGER commerce_order_events_no_updates BEFORE UPDATE ON commerce_order_events
BEGIN SELECT RAISE(ABORT,'order events are immutable'); END;
CREATE TRIGGER commerce_order_events_no_deletes BEFORE DELETE ON commerce_order_events
BEGIN SELECT RAISE(ABORT,'order events are immutable'); END;
CREATE TRIGGER commerce_stock_events_no_updates BEFORE UPDATE ON commerce_stock_events
BEGIN SELECT RAISE(ABORT,'stock events are immutable'); END;
CREATE TRIGGER commerce_stock_events_no_deletes BEFORE DELETE ON commerce_stock_events
BEGIN SELECT RAISE(ABORT,'stock events are immutable'); END;
CREATE TRIGGER commerce_outbox_no_updates BEFORE UPDATE ON commerce_notice_outbox
BEGIN SELECT RAISE(ABORT,'outbox records are immutable'); END;
CREATE TRIGGER commerce_outbox_no_deletes BEFORE DELETE ON commerce_notice_outbox
BEGIN SELECT RAISE(ABORT,'outbox records are immutable'); END;
