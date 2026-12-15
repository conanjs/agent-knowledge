-- Owned by the inventory module.
CREATE TABLE items (
    sku   TEXT PRIMARY KEY,
    stock INTEGER NOT NULL CHECK (stock >= 0)
);
