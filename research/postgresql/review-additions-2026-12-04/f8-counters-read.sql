-- F8 counters: read the cumulative sequential-scan counters (a new session, so earlier sessions have flushed)
SELECT relname, seq_scan, seq_tup_read FROM pg_stat_user_tables
 WHERE relname IN ('c_scan', 'c_check') ORDER BY relname;
