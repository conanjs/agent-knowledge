-- Up Migration
CREATE TABLE orders (id bigserial PRIMARY KEY, sku text NOT NULL REFERENCES products (sku), qty integer NOT NULL);
-- Down Migration
DROP TABLE orders;
