CREATE EXTENSION btree_gist;
CREATE TABLE booking_slot (
  room text NOT NULL, period tstzrange NOT NULL CHECK (NOT isempty(period)),
  EXCLUDE USING gist (room WITH =, period WITH &&)
);
INSERT INTO booking_slot VALUES
  ('blue',tstzrange('2026-01-02 09:00+00','2026-01-02 10:00+00','[)')),
  ('blue',tstzrange('2026-01-02 10:00+00','2026-01-02 11:00+00','[)'));
DO $$ BEGIN
  INSERT INTO booking_slot VALUES
    ('blue',tstzrange('2026-01-02 09:59+00','2026-01-02 10:01+00','[)'));
  RAISE EXCEPTION 'expected overlap to fail';
EXCEPTION WHEN exclusion_violation THEN RAISE NOTICE 'PASS overlap SQLSTATE %', SQLSTATE;
END $$;
SELECT lab_check('two adjacent non-overlapping slots',count(*)=2) FROM booking_slot;

WITH RECURSIVE edge(src,dst) AS (VALUES (1,2),(2,3),(3,1)),
walk(node) AS (
  VALUES (1)
  UNION ALL SELECT e.dst FROM walk w JOIN edge e ON e.src=w.node
) CYCLE node SET is_cycle USING path
SELECT lab_check('cycle: 1 -> 2 -> 3 -> 1 then stop',count(*)=4
  AND count(*) FILTER (WHERE is_cycle AND node=1)=1) FROM walk;
WITH snippets(id, body) AS (VALUES (1,'running fast'),(2,'blue boat'))
SELECT lab_check('English full text: run -> 1',array_agg(id)=ARRAY[1])
FROM snippets WHERE to_tsvector('english',body) @@ plainto_tsquery('english','run');

CREATE TABLE reading (day date NOT NULL, device int NOT NULL, value int NOT NULL,
                      PRIMARY KEY(day,device)) PARTITION BY RANGE(day);
CREATE TABLE reading_jan PARTITION OF reading FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE reading_feb PARTITION OF reading FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
INSERT INTO reading VALUES ('2026-01-31',7,11),('2026-02-01',7,22);
EXPLAIN (COSTS OFF) SELECT value FROM reading WHERE day=DATE '2026-02-01';
SELECT lab_check('upper range bound belongs to following partition',
  tableoid='reading_feb'::regclass AND value=22) FROM reading WHERE day=DATE '2026-02-01';
CREATE MATERIALIZED VIEW device_sum AS SELECT device,sum(value) AS total FROM reading GROUP BY device;
CREATE UNIQUE INDEX device_sum_key ON device_sum(device);
INSERT INTO reading VALUES ('2026-02-02',7,33);
SELECT lab_check('materialized total before refresh=33',total=33) FROM device_sum WHERE device=7;
REFRESH MATERIALIZED VIEW CONCURRENTLY device_sum;
SELECT lab_check('materialized total after refresh=66',total=66) FROM device_sum WHERE device=7;
