\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE transfer(id int PRIMARY KEY, units int NOT NULL);
CREATE TEMP TABLE change_batch(rows_touched bigint, net_units bigint);
CREATE FUNCTION pg_temp.summarize_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO change_batch
  SELECT (SELECT count(*) FROM after_rows),
         coalesce((SELECT sum(units) FROM after_rows),0) -
         coalesce((SELECT sum(units) FROM before_rows),0);
  RETURN NULL;
END
$$;
CREATE TRIGGER measure_batch AFTER UPDATE ON transfer
REFERENCING OLD TABLE AS before_rows NEW TABLE AS after_rows
FOR EACH STATEMENT EXECUTE FUNCTION pg_temp.summarize_update();

INSERT INTO transfer VALUES (1,10),(2,20);
UPDATE transfer SET units=units+3;
UPDATE transfer SET units=units WHERE id=99;
UPDATE transfer SET units=units WHERE id=1;
DO $$ BEGIN
  IF (SELECT count(*) FROM change_batch) <> 3 OR
     NOT EXISTS (SELECT FROM change_batch WHERE (rows_touched,net_units)=(2,6)) OR
     NOT EXISTS (SELECT FROM change_batch WHERE (rows_touched,net_units)=(0,0)) OR
     NOT EXISTS (SELECT FROM change_batch WHERE (rows_touched,net_units)=(1,0))
  THEN RAISE EXCEPTION 'wrong transition batches'; END IF;
END $$;
\echo PASS update-two=(2,6) update-none=(0,0) update-same=(1,0)
SAVEPOINT before_edit;
UPDATE transfer SET units=100 WHERE id=1;
ROLLBACK TO before_edit;
DO $$ BEGIN
  IF (SELECT count(*) FROM change_batch) <> 3 OR (SELECT units FROM transfer WHERE id=1) IS DISTINCT FROM 13
  THEN RAISE EXCEPTION 'partial rollback'; END IF;
END $$;
\echo PASS rollback removes both base update and fourth batch
ROLLBACK;
