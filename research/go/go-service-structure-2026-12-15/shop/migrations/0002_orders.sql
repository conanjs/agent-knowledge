CREATE TABLE orders (
    id          bigserial PRIMARY KEY,
    sku         text NOT NULL REFERENCES products (sku),
    qty         integer NOT NULL,
    total_cents bigint NOT NULL
);
