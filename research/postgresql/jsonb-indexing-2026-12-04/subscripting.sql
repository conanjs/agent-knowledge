-- T-131: jsonb subscripting UPDATE edge cases and containment rules. Each statement runs alone (psql autocommit).
\set ON_ERROR_STOP 0
\pset null '(null)'
DROP TABLE IF EXISTS s;
CREATE TABLE s (k text PRIMARY KEY, j jsonb);
INSERT INTO s VALUES ('arr', '[1, 2]'), ('scalar', '{"a": 1}'), ('nullcol', NULL), ('nullcol2', NULL),
                     ('empty', '{}'), ('nested', '{"a": {"b": 1}}'), ('neg', '[1, 2, 3]');
\echo --- S1 index beyond the end of an array: null padding
UPDATE s SET j[5] = '"x"' WHERE k = 'arr';
\echo --- S2 assign through a scalar intermediate: error
UPDATE s SET j['a']['b'] = '2' WHERE k = 'scalar';
\echo --- S3 assign to a NULL column with a text key, and with an integer key
UPDATE s SET j['a'] = '1' WHERE k = 'nullcol';
UPDATE s SET j[0] = '1' WHERE k = 'nullcol2';
\echo --- S4 create a nested path in an empty object
UPDATE s SET j['a'][0]['b'] = '1' WHERE k = 'empty';
\echo --- S5 negative index assignment and read
UPDATE s SET j[-1] = '30' WHERE k = 'neg';
SELECT j[-1] AS last, j[0] AS first, pg_typeof(j[0]) FROM s WHERE k = 'neg';
\echo --- S6 assigning a value that is not jsonb text: error
UPDATE s SET j['a']['b'] = 'not json' WHERE k = 'nested';
SELECT k, j FROM s ORDER BY k;
\echo --- S7 subscripted read through a missing key returns NULL; ->> on a missing key returns NULL
SELECT j['zz']['y'] AS sub, j ->> 'zz' AS arrow FROM s WHERE k = 'nested';
\echo --- C1 containment and existence rules
SELECT '[1,2,3]'::jsonb @> '[3,1]' AS arr_order_free,
       '[1,2,[1,3]]'::jsonb @> '[1,3]' AS nested_flat,
       '[1,2,[1,3]]'::jsonb @> '[[1,3]]' AS nested_match,
       '{"foo":{"bar":"baz"}}'::jsonb @> '{"bar":"baz"}' AS not_top_level,
       '["foo","bar"]'::jsonb @> '"bar"' AS scalar_in_array,
       '"bar"'::jsonb @> '["bar"]' AS not_reciprocal,
       '{"foo":"bar"}'::jsonb ? 'bar' AS exists_on_value,
       '{"a":{"b":1}}'::jsonb ? 'b' AS exists_nested;
\echo --- C2 @? and @@ suppress errors; strict mode in a function raises
SELECT '{"a":1}'::jsonb @? 'strict $.b' AS at_q_strict_missing,
       '{"a":"x"}'::jsonb @@ '$.a > 1' AS at_at_type_mismatch,
       '{"a":[1,2]}'::jsonb @@ '$.a[*]' AS at_at_not_boolean;
SELECT jsonb_path_exists('{"a":1}', 'strict $.b') AS fn_strict_missing;
SELECT jsonb_path_exists('{"a":1}', 'strict $.b', silent => true) AS fn_silent;
\echo --- C3 duplicate keys and key order
SELECT '{"b":1,"a":2,"b":3}'::jsonb AS jsonb_value, '{"b":1,"a":2,"b":3}'::json AS json_value;
