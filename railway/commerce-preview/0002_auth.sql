-- Isolated auth fixture migration. Not loaded by either HTTP runtime.
CREATE TABLE commerce_auth_credentials (
 account_id TEXT PRIMARY KEY NOT NULL REFERENCES commerce_accounts(id),
 handle TEXT NOT NULL UNIQUE CHECK(length(handle) BETWEEN 3 AND 48),
 password_salt TEXT NOT NULL CHECK(length(password_salt)=64),
 password_hash TEXT NOT NULL CHECK(length(password_hash)=64)
) STRICT;

CREATE TABLE commerce_auth_invites (
 token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64),
 role TEXT NOT NULL CHECK(role IN ('owner','seller')),
 seller_id TEXT REFERENCES commerce_sellers(id),
 handle TEXT NOT NULL CHECK(length(handle) BETWEEN 3 AND 48),
 creator_account_id TEXT REFERENCES commerce_accounts(id),
 expires_at INTEGER NOT NULL,
 redeemed_account_id TEXT UNIQUE REFERENCES commerce_accounts(id),
 redeemed_at INTEGER,
 revoked_at INTEGER,
 CHECK ((role='owner' AND seller_id IS NULL AND creator_account_id IS NULL) OR
        (role='seller' AND seller_id IS NOT NULL AND creator_account_id IS NOT NULL)),
 CHECK ((redeemed_account_id IS NULL AND redeemed_at IS NULL) OR
        (redeemed_account_id IS NOT NULL AND redeemed_at IS NOT NULL))
) STRICT;
CREATE INDEX commerce_auth_invites_scope ON commerce_auth_invites(role,seller_id,expires_at);

CREATE TABLE commerce_auth_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64),
 account_id TEXT NOT NULL REFERENCES commerce_accounts(id),
 expires_at INTEGER NOT NULL,
 revoked_at INTEGER
) STRICT;
CREATE INDEX commerce_auth_sessions_account_expiry ON commerce_auth_sessions(account_id,expires_at);

CREATE TRIGGER commerce_auth_revoke_account_after_deactivation
AFTER UPDATE OF state ON commerce_accounts
WHEN OLD.state = 'active' AND NEW.state <> 'active'
BEGIN
 UPDATE commerce_auth_sessions SET revoked_at = CAST(strftime('%s','now') AS INTEGER)
 WHERE account_id = NEW.id AND revoked_at IS NULL;
 UPDATE commerce_auth_invites SET revoked_at = CAST(strftime('%s','now') AS INTEGER)
 WHERE creator_account_id = NEW.id AND revoked_at IS NULL AND redeemed_at IS NULL;
END;

CREATE TRIGGER commerce_auth_revoke_seller_after_deactivation
AFTER UPDATE OF state ON commerce_sellers
WHEN OLD.state = 'active' AND NEW.state <> 'active'
BEGIN
 UPDATE commerce_auth_sessions SET revoked_at = CAST(strftime('%s','now') AS INTEGER)
 WHERE account_id IN (SELECT id FROM commerce_accounts WHERE seller_id=NEW.id AND role='seller')
 AND revoked_at IS NULL;
 UPDATE commerce_auth_invites SET revoked_at = CAST(strftime('%s','now') AS INTEGER)
 WHERE seller_id = NEW.id AND revoked_at IS NULL AND redeemed_at IS NULL;
END;

CREATE TRIGGER commerce_auth_prevent_principal_scope_mutation
BEFORE UPDATE OF role,seller_id ON commerce_accounts
WHEN NEW.role <> OLD.role OR NEW.seller_id IS NOT OLD.seller_id
BEGIN
 SELECT RAISE(ABORT,'principal scope is immutable');
END;
