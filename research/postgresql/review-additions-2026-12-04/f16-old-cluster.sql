-- F16 (pg-ops): data and statistics in the OLD cluster, before pg_upgrade
SELECT version();
CREATE TABLE orders (id int PRIMARY KEY, tenant int, city text, zip text, note text);
INSERT INTO orders SELECT g, g % 50, 'city' || (g % 100), 'zip' || (g % 100), md5(g::text) FROM generate_series(1, 20000) g;
CREATE INDEX orders_lower_note ON orders (lower(note));
CREATE STATISTICS orders_city_zip (dependencies, ndistinct, mcv) ON city, zip FROM orders;
CREATE TABLE plain_t (id int PRIMARY KEY, v int);
INSERT INTO plain_t SELECT g, g % 10 FROM generate_series(1, 5000) g;
ANALYZE;
\echo '== statistics present in the old cluster'
SELECT tablename, count(*) AS pg_stats_rows FROM pg_stats WHERE schemaname = 'public' GROUP BY 1 ORDER BY 1;
SELECT statistics_name, n_distinct IS NOT NULL AS has_ndistinct, dependencies IS NOT NULL AS has_dependencies,
       most_common_vals IS NOT NULL AS has_mcv FROM pg_stats_ext WHERE schemaname = 'public';
SELECT relname, reltuples, relpages FROM pg_class WHERE relname IN ('orders', 'plain_t', 'orders_lower_note') ORDER BY 1;
\echo '== estimate that uses the extended statistics (functional dependency city -> zip)'
EXPLAIN SELECT * FROM orders WHERE city = 'city1' AND zip = 'zip1';
