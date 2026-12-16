-- Up Migration
ALTER TABLE products ADD COLUMN weight_g integer;
-- Down Migration
ALTER TABLE products DROP COLUMN weight_g;
