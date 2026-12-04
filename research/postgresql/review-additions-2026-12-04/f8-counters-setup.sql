-- F8 counters, session 1: two 1,000-row tables. c_check gets a validated CHECK (qty IS NOT NULL).
CREATE TABLE c_scan (id int PRIMARY KEY, qty int);
CREATE TABLE c_check (id int PRIMARY KEY, qty int);
INSERT INTO c_scan SELECT g, g FROM generate_series(1, 1000) g;
INSERT INTO c_check SELECT g, g FROM generate_series(1, 1000) g;
ALTER TABLE c_check ADD CONSTRAINT c_check_qty_nn CHECK (qty IS NOT NULL);
