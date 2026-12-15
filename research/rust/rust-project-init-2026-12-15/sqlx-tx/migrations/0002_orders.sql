-- Owned by the orders module; refers to inventory's table by key only.
CREATE TABLE orders (
    id       INTEGER PRIMARY KEY,
    sku      TEXT NOT NULL REFERENCES items (sku),
    quantity INTEGER NOT NULL CHECK (quantity > 0)
);
