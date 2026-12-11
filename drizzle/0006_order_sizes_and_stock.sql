ALTER TABLE products ADD COLUMN stock_packs INTEGER CHECK(stock_packs IS NULL OR (typeof(stock_packs)='integer' AND stock_packs BETWEEN 0 AND 99999));
ALTER TABLE requests ADD COLUMN pack_size TEXT CHECK(pack_size IS NULL OR pack_size IN ('1kg','500ml','1l','piece','box'));
