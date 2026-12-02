CREATE INDEX feed_open ON feed (tenant_id,id) WHERE state='open';
PREPARE upcoming(int,text) AS
  SELECT id FROM feed WHERE tenant_id=$1 AND state=$2 ORDER BY id LIMIT 12;
SET plan_cache_mode=force_custom_plan;
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) EXECUTE upcoming(1,'open');
SET plan_cache_mode=force_generic_plan;
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) EXECUTE upcoming(1,'open');
RESET plan_cache_mode;

CREATE TABLE locality AS
  SELECT (g%100)/10 AS region, g%100 AS depot FROM generate_series(1,100000) AS g;
ANALYZE locality;
EXPLAIN (ANALYZE, TIMING OFF) SELECT * FROM locality WHERE region=2 AND depot=23;
CREATE STATISTICS locality_corr (dependencies,mcv) ON region,depot FROM locality;
ANALYZE locality;
EXPLAIN (ANALYZE, TIMING OFF) SELECT * FROM locality WHERE region=2 AND depot=23;
SELECT lab_check('correlated columns: exactly 1000 matches', count(*)=1000)
FROM locality WHERE region=2 AND depot=23;

CREATE TABLE migration_demo (id int PRIMARY KEY, qty int);
INSERT INTO migration_demo VALUES (1,-5);
ALTER TABLE migration_demo ADD CONSTRAINT positive_qty CHECK (qty>=0) NOT VALID;
DO $$ BEGIN
  INSERT INTO migration_demo VALUES (2,-1);
  RAISE EXCEPTION 'expected new invalid row to be rejected';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS NOT VALID checks new rows';
END $$;
DO $$ BEGIN
  ALTER TABLE migration_demo VALIDATE CONSTRAINT positive_qty;
  RAISE EXCEPTION 'expected old invalid row to fail validation';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS VALIDATE finds old bad row';
END $$;
UPDATE migration_demo SET qty=0 WHERE id=1;
ALTER TABLE migration_demo VALIDATE CONSTRAINT positive_qty;
SELECT lab_check('repaired data validates',convalidated) FROM pg_constraint
WHERE conrelid='migration_demo'::regclass AND conname='positive_qty';

CREATE ROLE lab_reader;
CREATE TABLE owned_note (owner_name name NOT NULL, memo text);
INSERT INTO owned_note VALUES ('lab_reader','alpha'), ('another_reader','beta');
GRANT SELECT ON owned_note TO lab_reader;
ALTER TABLE owned_note ENABLE ROW LEVEL SECURITY;
SET ROLE lab_reader;
SELECT lab_check('no RLS policy: ordinary reader sees zero',count(*)=0) FROM owned_note;
RESET ROLE;
CREATE POLICY notes_read ON owned_note FOR SELECT USING (owner_name=current_user);
SET ROLE lab_reader;
SELECT lab_check('reader policy: only alpha',array_agg(memo)=ARRAY['alpha']) FROM owned_note;
RESET ROLE;
