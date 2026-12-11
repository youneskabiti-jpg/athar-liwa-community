ALTER TABLE products ADD COLUMN pack_size TEXT CHECK (pack_size IS NULL OR (category IN ('dates','coffee') AND pack_size='1kg') OR (category='honey' AND pack_size IN ('500ml','1l')));
