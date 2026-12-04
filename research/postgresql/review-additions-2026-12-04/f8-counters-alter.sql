-- F8 counters, session 3: SET NOT NULL on both tables
SET client_min_messages = debug1;
ALTER TABLE c_scan ALTER COLUMN qty SET NOT NULL;
ALTER TABLE c_check ALTER COLUMN qty SET NOT NULL;
