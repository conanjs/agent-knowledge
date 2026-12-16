-- Up Migration
CREATE TABLE sales (
    sku        text PRIMARY KEY,
    units_sold integer NOT NULL
);
CREATE TABLE processed_events (
    consumer text NOT NULL,
    event_id text NOT NULL,
    PRIMARY KEY (consumer, event_id)
);

-- Down Migration
DROP TABLE processed_events;
DROP TABLE sales;
