-- Up Migration
CREATE TABLE orders (
    id            bigserial PRIMARY KEY,
    sku           text NOT NULL REFERENCES products (sku),
    qty           integer NOT NULL CHECK (qty > 0),
    total_cents   integer NOT NULL,
    payment_token text NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- Down Migration
DROP TABLE orders;
