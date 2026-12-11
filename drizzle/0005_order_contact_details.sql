-- Optional fictional contact data does not enter the main CRM or analytics tables.
CREATE TABLE IF NOT EXISTS order_contact_details (
 request_id TEXT PRIMARY KEY NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
 customer_name TEXT NOT NULL DEFAULT '',
 customer_phone TEXT NOT NULL DEFAULT '',
 customer_address TEXT NOT NULL DEFAULT '',
 consent_version TEXT NOT NULL,
 consented_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS clear_order_contact_on_withdrawal
AFTER UPDATE OF status, visitor ON requests
WHEN NEW.status='withdrawn' OR NEW.visitor IS NULL
BEGIN
 DELETE FROM order_contact_details WHERE request_id=NEW.id;
END;
