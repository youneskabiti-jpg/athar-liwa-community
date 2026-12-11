ALTER TABLE requests ADD COLUMN assortment TEXT CHECK(assortment IS NULL OR (kind='box' AND quantity=1 AND pack_size IS NULL AND json_valid(assortment) AND json_type(assortment)='array' AND json_array_length(assortment) BETWEEN 2 AND 5));
CREATE TRIGGER athar_assortment_immutable BEFORE UPDATE OF assortment ON requests
WHEN OLD.assortment IS NOT NEW.assortment BEGIN SELECT RAISE(ABORT,'mixed box contents are immutable'); END;
