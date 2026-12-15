-- owner: payments
CREATE TABLE accounts (
    customer  TEXT   PRIMARY KEY,
    due_cents BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE processed_events (
    consumer TEXT NOT NULL,
    event_id TEXT NOT NULL,
    PRIMARY KEY (consumer, event_id)
);
