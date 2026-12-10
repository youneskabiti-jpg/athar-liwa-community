ALTER TABLE sellers ADD COLUMN demo_private INTEGER NOT NULL DEFAULT 0 CHECK (demo_private IN (0,1));
