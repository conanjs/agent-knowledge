-- F16 (pg-ops): the NEW cluster right after pg_upgrade, before any ANALYZE
SELECT version();
SELECT tablename, count(*) AS pg_stats_rows FROM pg_stats WHERE schemaname = 'public' GROUP BY 1 ORDER BY 1;
SELECT statistics_name, n_distinct IS NOT NULL AS has_ndistinct, dependencies IS NOT NULL AS has_dependencies,
       most_common_vals IS NOT NULL AS has_mcv FROM pg_stats_ext WHERE schemaname = 'public';
SELECT stxname FROM pg_statistic_ext;
SELECT relname, reltuples, relpages FROM pg_class WHERE relname IN ('orders', 'plain_t', 'orders_lower_note') ORDER BY 1;
SELECT relname, last_analyze, last_autoanalyze, analyze_count FROM pg_stat_user_tables ORDER BY 1;
EXPLAIN SELECT * FROM orders WHERE city = 'city1' AND zip = 'zip1';
