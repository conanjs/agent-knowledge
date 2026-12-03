-- One round of the six query shapes; :label names the index state.
\echo ===== :label
SET max_parallel_workers_per_gather = 0;
\echo --- Q1 containment @> status refunded
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc @> '{"status":"refunded"}';
\echo --- Q2 key existence ? flag
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc ? 'flag';
\echo --- Q3a jsonpath @? equality filter on a nested key
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc @? '$.customer ? (@.tier == "platinum")';
\echo --- Q3b jsonpath @? range filter
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc @? '$.amount ? (@ > 9990)';
\echo --- Q4 jsonpath @@ predicate equality
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc @@ '$.status == "refunded"';
\echo --- Q5 ->> equality
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc ->> 'status' = 'refunded';
\echo --- Q6 array containment tags
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc @> '{"tags":["t7"]}';
\echo --- Q7 containment of an empty object {"extra":{}}
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc @> '{"extra":{}}';
\echo --- result counts (same with every index)
SELECT (SELECT count(*) FROM docs WHERE doc @> '{"status":"refunded"}') q1,
       (SELECT count(*) FROM docs WHERE doc ? 'flag') q2,
       (SELECT count(*) FROM docs WHERE doc @? '$.customer ? (@.tier == "platinum")') q3a,
       (SELECT count(*) FROM docs WHERE doc @? '$.amount ? (@ > 9990)') q3b,
       (SELECT count(*) FROM docs WHERE doc @@ '$.status == "refunded"') q4,
       (SELECT count(*) FROM docs WHERE doc ->> 'status' = 'refunded') q5,
       (SELECT count(*) FROM docs WHERE doc @> '{"tags":["t7"]}') q6,
       (SELECT count(*) FROM docs WHERE doc @> '{"extra":{}}') q7;
