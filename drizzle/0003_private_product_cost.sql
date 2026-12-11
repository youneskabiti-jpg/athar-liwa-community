ALTER TABLE products ADD COLUMN private_cost_cents INTEGER CHECK(private_cost_cents IS NULL OR (typeof(private_cost_cents) = 'integer' AND private_cost_cents BETWEEN 0 AND 10000000));
