CREATE TEMP TABLE scores (tenant_id int, id int, score int, PRIMARY KEY (tenant_id,id));
INSERT INTO scores VALUES (1,1,7),(1,2,7),(1,3,7),(1,4,5),(1,5,NULL),(1,6,NULL),(2,7,9);
SELECT lab_check('empty input: scalar count=0 and sum=NULL; grouped result has zero rows',
  (SELECT count(*)=0 AND sum(id) IS NULL FROM scores WHERE tenant_id=99)
  AND NOT EXISTS (SELECT tenant_id,count(*) FROM scores WHERE tenant_id=99 GROUP BY tenant_id));
SELECT lab_check('mixed DESC/ASC after 7/2 -> 3,4', ARRAY(
  SELECT id FROM scores WHERE tenant_id=1 AND score IS NOT NULL AND
    (score<7 OR (score=7 AND id>2)) ORDER BY score DESC,id ASC)=ARRAY[3,4]);
SELECT lab_check('DESC NULLS LAST after 5/4 -> nulls 6,5', ARRAY(
  SELECT id FROM scores WHERE tenant_id=1 AND
    (score IS NULL OR score<5 OR (score=5 AND id<4))
  ORDER BY score DESC NULLS LAST,id DESC)=ARRAY[6,5]);
SELECT lab_check('within null bucket after null/6 -> 5', ARRAY(
  SELECT id FROM scores WHERE tenant_id=1 AND score IS NULL AND id<6
  ORDER BY score DESC NULLS LAST,id DESC)=ARRAY[5]);

CREATE TABLE late_arrival (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, label text);
SELECT dblink_connect('late','dbname=app_lab');
BEGIN;
INSERT INTO late_arrival(label) VALUES ('slow A');
SELECT lab_check('B commits higher sequence value first',id=2)
FROM dblink('late',$q$INSERT INTO late_arrival(label) VALUES ('fast B') RETURNING id$q$) as b(id int);
SELECT lab_check('at watermark 2, B only sees row 2',ids=ARRAY[2]) FROM dblink('late',
  'SELECT array_agg(id ORDER BY id) FROM late_arrival WHERE id<=2') as b(ids integer[]);
COMMIT;
SELECT lab_check('same watermark after A commits sees 1,2',
  array_agg(id ORDER BY id)=ARRAY[1,2]) FROM late_arrival WHERE id<=2;
SELECT dblink_disconnect('late');

CREATE TABLE dispatch_request (id int PRIMARY KEY);
CREATE TABLE outbox (id bigint PRIMARY KEY, event_id text UNIQUE NOT NULL, state text NOT NULL,
                     lease_until timestamptz, claim_token uuid);
BEGIN;
INSERT INTO dispatch_request VALUES (42);
INSERT INTO outbox(id,event_id,state) VALUES (7,'evt-7','ready');
ROLLBACK;
SELECT lab_check('rollback removed both request and intent',
  NOT EXISTS (SELECT FROM dispatch_request) AND NOT EXISTS (SELECT FROM outbox));
BEGIN;
INSERT INTO dispatch_request VALUES (42);
INSERT INTO outbox(id,event_id,state) VALUES (7,'evt-7','ready');
COMMIT;
PREPARE claim(uuid,int) AS
  WITH picked AS (
    SELECT id FROM outbox
    WHERE state='ready' OR (state='working' AND lease_until <= statement_timestamp())
    ORDER BY id FOR UPDATE SKIP LOCKED LIMIT $2
  ) UPDATE outbox o SET state='working',claim_token=$1,lease_until=statement_timestamp()+interval '30 seconds'
    FROM picked WHERE o.id=picked.id RETURNING o.id,o.event_id,o.claim_token;
EXECUTE claim('00000000-0000-0000-0000-000000000001',1);
SELECT lab_check('claim recorded its token',state='working' AND
  claim_token='00000000-0000-0000-0000-000000000001') FROM outbox WHERE id=7;
-- Advance only the test fixture's lease; this makes the race deterministic without a sleep.
UPDATE outbox SET lease_until='-infinity' WHERE id=7;
EXECUTE claim('00000000-0000-0000-0000-000000000002',1);
WITH ack AS (UPDATE outbox SET state='sent',lease_until=NULL WHERE id=7 AND
  claim_token='00000000-0000-0000-0000-000000000001' AND state='working' RETURNING id)
SELECT lab_check('expired owner cannot acknowledge after reassignment',count(*)=0) FROM ack;
WITH ack AS (UPDATE outbox SET state='sent',lease_until=NULL WHERE id=7 AND
  claim_token='00000000-0000-0000-0000-000000000002' AND state='working' RETURNING id)
SELECT lab_check('new owner acknowledges once',count(*)=1) FROM ack;
