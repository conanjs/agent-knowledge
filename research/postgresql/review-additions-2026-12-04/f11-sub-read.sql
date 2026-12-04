-- F11 end to end, subscriber: what arrived
SELECT 'sub full_t' AS t, * FROM full_t ORDER BY a;
SELECT 'sub pk_pub_only' AS t, * FROM pk_pub_only ORDER BY id;
SELECT srrelid::regclass, srsubstate FROM pg_subscription_rel ORDER BY 1;
SELECT subname, apply_error_count, sync_error_count FROM pg_stat_subscription_stats;
