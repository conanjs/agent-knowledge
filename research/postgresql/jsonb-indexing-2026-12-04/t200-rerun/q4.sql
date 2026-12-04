-- T-200 L4 Q4: NOT (doc @? 'strict ...') versus (doc @? ...) IS NOT TRUE when @? suppresses an error.
SELECT version();
DROP TABLE IF EXISTS q4;
CREATE TABLE q4 (id int PRIMARY KEY, doc jsonb NOT NULL);
INSERT INTO q4 VALUES (1, '{"a":1}'), (2, '{"b":1}');
\pset null '<NULL>'
\echo === Q4.1 per row: the strict and lax @? results and their negations
SELECT id, doc,
       doc @? 'strict $.b'               AS strict_b,
       NOT (doc @? 'strict $.b')         AS not_strict_b,
       (doc @? 'strict $.b') IS NOT TRUE AS strict_b_is_not_true,
       doc @? '$.b'                      AS lax_b,
       NOT (doc @? '$.b')                AS not_lax_b
FROM q4 ORDER BY id;
\echo === Q4.2 counts of rows "without b"
SELECT (SELECT count(*) FROM q4 WHERE NOT (doc @? 'strict $.b'))         AS where_not_strict,
       (SELECT count(*) FROM q4 WHERE (doc @? 'strict $.b') IS NOT TRUE) AS where_strict_is_not_true,
       (SELECT count(*) FROM q4 WHERE NOT (doc @? '$.b'))                AS where_not_lax;
\echo === Q4.3 the same with @@ and a wrong-type comparison ('{"a":"x"}' @@ '$.a > 1' is suppressed to NULL)
SELECT '{"a":"x"}'::jsonb @@ '$.a > 1'               AS at_at,
       NOT ('{"a":"x"}'::jsonb @@ '$.a > 1')         AS not_at_at,
       ('{"a":"x"}'::jsonb @@ '$.a > 1') IS NOT TRUE AS at_at_is_not_true;
