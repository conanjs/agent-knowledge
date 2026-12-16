-- Up Migration
CREATE TABLE products (
    sku      text PRIMARY KEY,
    name     text NOT NULL,
    in_stock integer NOT NULL
);

-- Down Migration
DROP TABLE products;
