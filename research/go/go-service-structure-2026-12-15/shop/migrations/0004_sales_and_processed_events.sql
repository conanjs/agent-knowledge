CREATE TABLE sales (
    sku        text PRIMARY KEY REFERENCES products (sku),
    units_sold integer NOT NULL
);
CREATE TABLE processed_events (
    consumer text NOT NULL,
    event_id text NOT NULL,
    PRIMARY KEY (consumer, event_id)
);
