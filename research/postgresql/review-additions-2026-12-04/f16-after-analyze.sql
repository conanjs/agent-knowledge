-- F16 (pg-ops): which tables the vacuumdb run analyzed, and the extended statistics afterwards
SELECT relname, analyze_count, last_analyze IS NOT NULL AS analyzed FROM pg_stat_user_tables ORDER BY 1;
SELECT statistics_name, n_distinct IS NOT NULL AS has_ndistinct, dependencies IS NOT NULL AS has_dependencies,
       most_common_vals IS NOT NULL AS has_mcv FROM pg_stats_ext WHERE schemaname = 'public';
EXPLAIN SELECT * FROM orders WHERE city = 'city1' AND zip = 'zip1';
