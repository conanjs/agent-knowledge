\pset tuples_only on
\pset format unaligned
SET TIME ZONE 'UTC';
SELECT version();

CREATE FUNCTION lab_check(label text, ok boolean) RETURNS text
LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAILED: %', label; END IF;
  RETURN 'PASS ' || label;
END $$;

CREATE TABLE purchase (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id integer NOT NULL,
  ref text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  meta jsonb NOT NULL DEFAULT '{}',
  UNIQUE (tenant_id, ref)
);
INSERT INTO purchase (tenant_id, ref, amount, meta) VALUES
  (1,'A',12.50,'{"tags":["cold","fast"]}'), (1,'B',0,'{"tags":[]}');
INSERT INTO purchase (tenant_id, ref, amount) VALUES (1,'A',99)
  ON CONFLICT (tenant_id, ref) DO NOTHING;
SELECT lab_check('unique business key: one A, original amount',
  count(*) = 1 AND min(amount) = 12.50) FROM purchase WHERE tenant_id=1 AND ref='A';
DO $$ BEGIN
  INSERT INTO purchase (tenant_id,ref,amount) VALUES (1,'C',-1);
  RAISE EXCEPTION 'negative amount accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS CHECK SQLSTATE %', SQLSTATE;
END $$;
CREATE TABLE line (purchase_id bigint NOT NULL REFERENCES purchase, n integer NOT NULL,
                   PRIMARY KEY (purchase_id,n));
INSERT INTO line VALUES (1,1),(1,2);
WITH grouped AS (
  SELECT p.ref, count(*) AS joined, count(l.n) AS items
  FROM purchase p LEFT JOIN line l ON l.purchase_id=p.id WHERE p.tenant_id=1 GROUP BY p.ref
) SELECT lab_check('LEFT JOIN -> A:(2,2), B:(1,0)',
  array_agg(format('%s:%s:%s',ref,joined,items) ORDER BY ref) = ARRAY['A:2:2','B:1:0']) FROM grouped;
SELECT lab_check('NOT IN with NULL is unknown; null-safe equality',
  (2 NOT IN (1,NULL::integer)) IS NULL AND (NULL::int IS NOT DISTINCT FROM NULL::int));
SELECT lab_check('UNNEST preserves requested positions via WITH ORDINALITY',
  array_agg(coalesce(p.ref,'missing') ORDER BY i.pos) = ARRAY['B','missing','A','B'])
FROM unnest(ARRAY['B','X','A','B']) WITH ORDINALITY i(ref,pos)
LEFT JOIN purchase p ON (p.tenant_id,p.ref)=(1,i.ref);
SELECT lab_check('JSONB containment tests nested array element', count(*)=1)
FROM purchase WHERE meta @> '{"tags":["cold"]}';
SELECT lab_check('timestamptz identifies an instant', timestamptz '2026-01-01 07:00+07' =
  timestamptz '2026-01-01 00:00+00');

CREATE TABLE feed (tenant_id int NOT NULL, created_at timestamptz NOT NULL,
                   id bigint PRIMARY KEY, state text NOT NULL);
INSERT INTO feed
SELECT CASE WHEN g<=100000 THEN 1 ELSE 2 END,
       timestamptz '2026-01-01 00:00+00' + ((g-1)/10) * interval '1 second',
       g, CASE WHEN g % 100 = 0 THEN 'open' ELSE 'closed' END
FROM generate_series(1,110000) AS g;
CREATE INDEX feed_page ON feed (tenant_id, created_at DESC, id DESC);
VACUUM (ANALYZE) feed;
CREATE TEMP VIEW by_offset AS
  SELECT created_at,id FROM feed WHERE tenant_id=1
  ORDER BY created_at DESC,id DESC OFFSET 50000 LIMIT 20;
CREATE TEMP VIEW by_key AS
  SELECT created_at,id FROM feed WHERE tenant_id=1 AND
    (created_at,id)<(timestamptz '2026-01-01 01:23:20+00',50001::bigint)
  ORDER BY created_at DESC,id DESC LIMIT 20;
SELECT lab_check('same deep page: 50000 down to 49981',
  (SELECT array_agg(id ORDER BY created_at DESC,id DESC) FROM by_offset) =
  (SELECT array_agg(id ORDER BY created_at DESC,id DESC) FROM by_key) AND
  (SELECT (count(*),max(id),min(id))=(20,50000,49981) FROM by_key));
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) SELECT * FROM by_offset;
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) SELECT * FROM by_key;

CREATE TABLE boundary (id int PRIMARY KEY, k int NOT NULL);
INSERT INTO boundary VALUES (101,10),(102,10),(103,11),(104,12),(105,12);
CREATE EXTENSION dblink;
SELECT dblink_connect('b','dbname=app_lab');
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT lab_check('page 1: 105,104',ARRAY(SELECT id FROM boundary ORDER BY k DESC,id DESC LIMIT 2)=ARRAY[105,104]);
SELECT dblink_exec('b','INSERT INTO boundary VALUES (106,13)');
SELECT lab_check('offset page 2 repeats 104',ARRAY(SELECT id FROM boundary ORDER BY k DESC,id DESC OFFSET 2 LIMIT 2)=ARRAY[104,103]);
SELECT lab_check('seek page 2: 103,102',ARRAY(SELECT id FROM boundary WHERE (k,id)<(12,104) ORDER BY k DESC,id DESC LIMIT 2)=ARRAY[103,102]);
SELECT lab_check('previous page: 105,104',
  ARRAY(SELECT id FROM (SELECT * FROM boundary WHERE (k,id)>(11,103) ORDER BY k,id LIMIT 2) s ORDER BY k DESC,id DESC)=ARRAY[105,104]);
SELECT dblink_exec('b','UPDATE boundary SET k=14 WHERE id=102');
SELECT lab_check('changing a sort key can hide unread 102',
  ARRAY(SELECT id FROM boundary WHERE (k,id)<(12,104) ORDER BY k DESC,id DESC LIMIT 2)=ARRAY[103,101]);
COMMIT;
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT lab_check('snapshot starts with six rows',count(*)=6) FROM boundary;
SELECT dblink_exec('b','INSERT INTO boundary VALUES (107,15)');
SELECT lab_check('same snapshot still has six rows',count(*)=6) FROM boundary;
COMMIT;
SELECT lab_check('new snapshot has seven rows',count(*)=7) FROM boundary;

CREATE TABLE roster (id int PRIMARY KEY, on_call boolean NOT NULL);
INSERT INTO roster VALUES (1,true),(2,true);
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT dblink_exec('b','BEGIN ISOLATION LEVEL REPEATABLE READ');
SELECT lab_check('RR A reads two',count(*)=2) FROM roster WHERE on_call;
SELECT lab_check('RR B reads two',n=2) FROM dblink('b','SELECT count(*) FROM roster WHERE on_call') AS t(n bigint);
UPDATE roster SET on_call=false WHERE id=1;
SELECT dblink_exec('b','UPDATE roster SET on_call=false WHERE id=2');
COMMIT;
SELECT dblink_exec('b','COMMIT');
SELECT lab_check('RR different-row write skew: zero on call',count(*)=0) FROM roster WHERE on_call;
UPDATE roster SET on_call=true;
BEGIN ISOLATION LEVEL SERIALIZABLE;
SELECT dblink_exec('b','BEGIN ISOLATION LEVEL SERIALIZABLE');
SELECT lab_check('serializable A reads two',count(*)=2) FROM roster WHERE on_call;
SELECT lab_check('serializable B reads two',n=2) FROM dblink('b','SELECT count(*) FROM roster WHERE on_call') AS t(n bigint);
UPDATE roster SET on_call=false WHERE id=1;
SELECT dblink_exec('b','UPDATE roster SET on_call=false WHERE id=2');
COMMIT;
DO $$ BEGIN
  PERFORM dblink_exec('b','COMMIT');
  RAISE EXCEPTION 'expected a serialization failure';
EXCEPTION WHEN serialization_failure THEN RAISE NOTICE 'PASS serializable SQLSTATE %', SQLSTATE;
END $$;
SELECT lab_check('serializable leaves one on call',count(*)=1) FROM roster WHERE on_call;

CREATE TABLE job (id int PRIMARY KEY, state text NOT NULL);
INSERT INTO job VALUES (1,'ready'),(2,'ready');
SELECT dblink_exec('b','BEGIN');
SELECT lab_check('B holds job 1',id=1)
FROM dblink('b','SELECT id FROM job WHERE id=1 FOR UPDATE') AS t(id integer);
WITH next_job AS (SELECT id FROM job WHERE state='ready' ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1)
UPDATE job j SET state='running' FROM next_job n WHERE j.id=n.id RETURNING lab_check('worker A claimed job 2',j.id=2);
SELECT dblink_exec('b','ROLLBACK');
SELECT lab_check('only job 1 is ready',ARRAY(SELECT id FROM job WHERE state='ready')=ARRAY[1]);
SELECT dblink_disconnect('b');

CREATE TABLE inbox (event_id text PRIMARY KEY);
CREATE TABLE counter (id int PRIMARY KEY, value int NOT NULL);
INSERT INTO counter VALUES (1,0);
PREPARE consume(text) AS
  WITH accepted AS (INSERT INTO inbox VALUES ($1) ON CONFLICT DO NOTHING RETURNING 1)
  UPDATE counter SET value=value+1 WHERE id=1 AND EXISTS (SELECT FROM accepted);
BEGIN; EXECUTE consume('evt-7'); ROLLBACK;
EXECUTE consume('evt-7');
EXECUTE consume('evt-7');
SELECT lab_check('rollback then two deliveries -> one database effect',value=1) FROM counter WHERE id=1;
