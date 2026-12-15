CREATE TABLE products (
    sku         text PRIMARY KEY,
    name        text NOT NULL,
    price_cents bigint NOT NULL
);
CREATE TABLE stock (
    sku      text PRIMARY KEY REFERENCES products (sku),
    in_stock integer NOT NULL CHECK (in_stock >= 0)
);
