-- T-131: synthetic documents. :n is the row count (psql -v n=...).
SELECT version();
DROP TABLE IF EXISTS docs;
CREATE TABLE docs (id bigint PRIMARY KEY, doc jsonb NOT NULL);
INSERT INTO docs
SELECT i, jsonb_build_object(
    'id', i,
    'status', CASE WHEN i % 100 = 0 THEN 'refunded'
                   ELSE (ARRAY['new','paid','shipped','delivered'])[1 + i % 4] END,
    'amount', (i::bigint * 7919) % 10000,
    'customer', jsonb_build_object('tier', CASE WHEN i % 1000 = 0 THEN 'platinum' ELSE 'standard' END,
                                   'country', (ARRAY['VN','DE','US','JP','BR'])[1 + i % 5]),
    'tags', jsonb_build_array('t' || (i % 50), 't' || (i % 7 + 100)))
  || CASE WHEN i % 100 = 1 THEN '{"flag": true}'::jsonb ELSE '{}'::jsonb END
  || CASE WHEN i % 10000 = 2 THEN '{"extra": {}}'::jsonb ELSE '{}'::jsonb END
FROM generate_series(1, :n) AS i;
VACUUM ANALYZE docs;
SELECT count(*) AS rows, pg_size_pretty(pg_table_size('docs')) AS table_size FROM docs;
SELECT doc FROM docs WHERE id IN (100, 101, 1000) ORDER BY id;
