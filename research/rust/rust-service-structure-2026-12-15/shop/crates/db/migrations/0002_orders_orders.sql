-- owner: orders
CREATE TABLE orders (
    id          BIGINT PRIMARY KEY,
    customer    TEXT   NOT NULL,
    sku         TEXT   NOT NULL,
    quantity    INT    NOT NULL,
    total_cents BIGINT NOT NULL
);
