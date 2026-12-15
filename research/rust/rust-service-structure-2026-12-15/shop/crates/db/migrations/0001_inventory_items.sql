-- owner: inventory
CREATE TABLE items (
    sku              TEXT   PRIMARY KEY,
    name             TEXT   NOT NULL,
    unit_price_cents BIGINT NOT NULL,
    stock            INT    NOT NULL CHECK (stock >= 0)
);
