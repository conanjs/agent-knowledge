-- Q7 under jsonb_path_ops only, with sequential scans disabled, to see the full-index scan.
DROP INDEX IF EXISTS docs_gin_ops;
SET enable_seqscan = off;
SET max_parallel_workers_per_gather = 0;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc @> '{"extra":{}}';
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc @> '{"status":"refunded"}';
