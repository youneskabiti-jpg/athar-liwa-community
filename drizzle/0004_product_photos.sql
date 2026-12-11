CREATE TABLE product_photos (
 product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 2),
 jpeg TEXT NOT NULL CHECK(length(jpeg) BETWEEN 32 AND 191152),
 PRIMARY KEY(product_id,slot)
);
