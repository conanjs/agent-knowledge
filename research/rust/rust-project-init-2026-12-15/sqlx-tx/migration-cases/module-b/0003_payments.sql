-- A second module keeping its own migrations folder against the same database.
CREATE TABLE payments (
    order_id INTEGER NOT NULL REFERENCES orders (id),
    cents    INTEGER NOT NULL
);
