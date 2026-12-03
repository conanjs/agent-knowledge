# Sources for T-131 (retrieved 2026-12-04)

Quotes are short excerpts.

1. **PostgreSQL 18, 8.14 JSON Types** — https://www.postgresql.org/docs/18/datatype-json.html
   - jsonb is "stored in a decomposed binary format"; duplicate keys: "only the last value is kept"; does not preserve white space or key order.
   - 8.14.3: array order not significant; nested structures must match; scalar-in-array exception "is not reciprocal"; `?` only at the top level, values not considered.
   - 8.14.4: `jsonb_ops` (default) supports `?`, `?|`, `?&`, `@>`, `@?`, `@@`; `jsonb_path_ops` "does not support the key-exists operators" but supports `@>`, `@?`, `@@`; "usually much smaller"; "produces no index entries for JSON structures not containing any values, such as {"a": {}}" — a full-index scan; jsonpath: only `accessors_chain == constant` clauses are extracted; `.*` and `.**` only with `jsonb_ops`; expression index on `(jdoc -> 'tags')` "likely to be smaller and faster to search"; B-tree and hash "usually useful only" for whole-document equality.
   - 8.14.5: subscripting result is always jsonb; negative indexes count from the end; a scalar or null along the path raises an error; NULL source treated as an empty object or array; null padding "until the index is reachable"; nested paths created; values must be jsonb text.
2. **PostgreSQL 18, 9.16 JSON Functions and Operators** — https://www.postgresql.org/docs/18/functions-json.html
   - `@?`: "Does JSON path return any item for the specified JSON value?"; `@@`: result of a predicate check, NULL if the result is not a single boolean.
   - `->`/`->>` return NULL rather than failing on a wrong structure.
   - Lax mode is the default; strict raises on structural errors.
   - `@?` and `@@` "suppress the following errors: missing object field or array element, unexpected JSON item type, datetime and numeric errors"; `jsonb_path_exists`/`jsonb_path_match` with `silent => true` suppress the same.
3. **PostgreSQL 18, 65.4 GIN Indexes (65.4.2 Built-in Operator Classes, 65.4.4.1 Fast Update)** — https://www.postgresql.org/docs/18/gin.html
   - Table 65.3: `jsonb_ops` `@>`, `@?`, `@@`, `?`, `?|`, `?&`; `jsonb_path_ops` `@>`, `@?`, `@@`; "jsonb_ops is the default"; `jsonb_path_ops` "supports fewer operators but offers better performance for those operators".
   - Pending list: searches "must scan the list of pending entries"; `fastupdate` can be turned off.
