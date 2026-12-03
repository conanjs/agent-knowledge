\echo --- D7 a new session after the refresh: no warning expected
SELECT count(*) FROM names WHERE n > 'name5';
SELECT count(*) FROM names_libc WHERE n > 'name5';
