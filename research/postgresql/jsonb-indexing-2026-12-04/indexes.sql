-- Runs queries.sql under each index state and records index sizes.
\set label 'no index'
\ir queries.sql
CREATE INDEX docs_gin_ops ON docs USING gin (doc);
ANALYZE docs;
\set label 'GIN jsonb_ops'
\ir queries.sql
DROP INDEX docs_gin_ops;
CREATE INDEX docs_gin_path ON docs USING gin (doc jsonb_path_ops);
ANALYZE docs;
\set label 'GIN jsonb_path_ops'
\ir queries.sql
DROP INDEX docs_gin_path;
CREATE INDEX docs_status_btree ON docs ((doc ->> 'status'));
CREATE INDEX docs_tags_gin ON docs USING gin ((doc -> 'tags'));
ANALYZE docs;
\set label 'B-tree on (doc->>status) and GIN on (doc->tags)'
\ir queries.sql
\echo --- Q6b subtree query that matches the expression index: doc -> 'tags' @> '["t7"]'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM docs WHERE doc -> 'tags' @> '["t7"]';
\echo ===== index sizes (each built alone on the same table)
CREATE INDEX docs_gin_ops ON docs USING gin (doc);
CREATE INDEX docs_gin_path ON docs USING gin (doc jsonb_path_ops);
SELECT c.relname AS index, pg_relation_size(c.oid) AS bytes, pg_size_pretty(pg_relation_size(c.oid)) AS size
FROM pg_class c JOIN pg_index i ON i.indexrelid = c.oid
WHERE i.indrelid = 'docs'::regclass ORDER BY bytes DESC;
SELECT pg_size_pretty(pg_table_size('docs')) AS table_size;
