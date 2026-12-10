ALTER TABLE products ADD COLUMN description TEXT;
--> statement-breakpoint
ALTER TABLE products ADD COLUMN description_ar TEXT;
--> statement-breakpoint
ALTER TABLE products ADD COLUMN category TEXT NOT NULL DEFAULT 'other' CHECK(category IN ('dates','honey','coffee','other'));
--> statement-breakpoint
ALTER TABLE products ADD COLUMN availability TEXT CHECK(availability IN ('available','limited','unavailable'));
