---
schema: knowledge-doc/v1
type: reference
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18.7 (postgres:18 image), 1,000,000 synthetic documents, measured 2026-12-04", "PostgreSQL 18 documentation: 8.14, 9.16, 65.4 (read 2026-12-04)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [postgresql/jsonb-querying-and-indexing.md]
tags: [postgresql, jsonb, jsonpath, gin, jsonb_ops, jsonb_path_ops, expression-index, subscripting]
ranked-sources: true
---

# JSONB index choices: which index serves which operator

## Summary
**TL;DR:** Pick the index by the operator your queries use: GIN `jsonb_ops` (the default) for containment, key existence and jsonpath equality; GIN `jsonb_path_ops` for containment and jsonpath equality only; a B-tree expression index for `->>` equality; a GIN expression index for queries on one subtree ✅[^gin] ✅[^json] ✅[^lab]. No GIN class served a jsonpath range filter or `->>` equality in the lab ✅[^lab].
**Use this when:** you are adding an index for a JSONB query, or a JSONB query shows a `Seq Scan` although an index exists.
**Not this doc:** why each class behaves this way, the full plan table and the subscripting edge cases → `postgresql/jsonb-querying-and-indexing.md`; reading `EXPLAIN` in general → `postgresql/query-performance.md`.

## Scope
PostgreSQL 18 documentation (sections 8.14.4, 9.16 and 65.4.2) and a lab on PostgreSQL 18.7 with 1,000,000 synthetic documents (200 MB table), each query run under no index, GIN `jsonb_ops`, GIN `jsonb_path_ops`, and a B-tree on `(doc->>'status')` plus a GIN on `(doc->'tags')`. "Used" means the plan showed a Bitmap Index Scan on that index ✅[^lab].

## Catalog

### Operator support by index

| Query shape | GIN `jsonb_ops` | GIN `jsonb_path_ops` | B-tree `((doc->>'k'))` | GIN `((doc->'sub'))` |
|---|---|---|---|---|
| `doc @> '{"k":"v"}'` | used ✅[^gin] ✅[^lab] | used ✅[^gin] ✅[^lab] | no ✅[^lab] | no ✅[^lab] |
| `doc ? 'k'` | used ✅[^gin] ✅[^lab] | not supported ✅[^gin] ✅[^lab] | no ✅[^lab] | no ✅[^lab] |
| `doc ?| array`, `doc ?& array` | supported ✅[^gin] | not supported ✅[^gin] | — | — |
| `doc @? '$.a ? (@.b == "v")'` | used ✅[^json] ✅[^lab] | used ✅[^json] ✅[^lab] | no ✅[^lab] | no ✅[^lab] |
| `doc @@ '$.k == "v"'` | used ✅[^json] ✅[^lab] | used ✅[^json] ✅[^lab] | no ✅[^lab] | no ✅[^lab] |
| `doc @? '$.n ? (@ > 10)'` (range) | not used ✅[^json] ✅[^lab] | not used ✅[^json] ✅[^lab] | no ✅[^lab] | no ✅[^lab] |
| jsonpath with `.*` or `.**` | supported ✅[^json] | not supported ✅[^json] | — | — |
| `doc ->> 'k' = 'v'` | not used ✅[^lab] | not used ✅[^lab] | used ✅[^lab] | — |
| `doc -> 'sub' @> '["v"]'` | — | — | — | used ✅[^json] ✅[^lab] |
| `doc @> '{"sub":["v"]}'` with only the subtree index | — | — | — | not used ✅[^lab] |
| `doc @> '{"k":{}}'` (empty structure) | used, 4 buffers ✅[^lab] | full-index scan ✅[^json]; planner chose Seq Scan ✅[^lab] | — | — |

### Measured index sizes and index buffers (1,000,000 documents)

| Index | Size | Index buffers for `@> '{"status":"refunded"}'` (10,000 rows) |
|---|---|---|
| GIN `jsonb_ops` on `doc` | 77,422,592 bytes ✅[^lab] | 276 ✅[^lab] |
| GIN `jsonb_path_ops` on `doc` | 70,434,816 bytes ✅[^lab] | 8 ✅[^lab] |
| B-tree on `(doc->>'status')` | 6,987,776 bytes ✅[^lab] | — (`->>` query: 11, reads from disk, not hits) ✅[^lab] |
| GIN on `(doc->'tags')` | 4,202,496 bytes ✅[^lab] | — (`doc->'tags' @> '["t7"]'`: 9) ✅[^lab] |

### Index DDL

| Goal | Statement |
|---|---|
| Default GIN ✅[^json] | `CREATE INDEX ON docs USING gin (doc);` |
| Path GIN ✅[^json] | `CREATE INDEX ON docs USING gin (doc jsonb_path_ops);` |
| One key, equality ✅[^lab] | `CREATE INDEX ON docs ((doc ->> 'status'));` |
| One subtree ✅[^json] | `CREATE INDEX ON docs USING gin ((doc -> 'tags'));` |

### Subscripting assignment

| Statement | Before | After or error |
|---|---|---|
| `SET j[5] = '"x"'` | `[1, 2]` | `[1, 2, null, null, null, "x"]` ✅[^json] ✅[^lab] |
| `SET j['a'] = '1'` | NULL | `{"a": 1}` ✅[^json] ✅[^lab] |
| `SET j[0] = '1'` | NULL | `[1]` ✅[^json] ✅[^lab] |
| `SET j['a'][0]['b'] = '1'` | `{}` | `{"a": [{"b": 1}]}` ✅[^json] ✅[^lab] |
| `SET j[-1] = '30'` | `[1, 2, 3]` | `[1, 2, 30]` ✅[^json] ✅[^lab] |
| `SET j['a']['b'] = '2'` | `{"a": 1}` | `ERROR: cannot replace existing key` ✅[^json] ✅[^lab] |
| `SET j['a']['b'] = 'not json'` | `{"a": {"b": 1}}` | `ERROR: invalid input syntax for type json` ✅[^json] ✅[^lab] |

## Lookup notes
- The index serves the operator as written: the subtree GIN served `doc -> 'tags' @> …` but not the equivalent `doc @> '{"tags": …}'` ✅[^lab].
- Size: `jsonb_path_ops` is "usually much smaller" ✅[^json], but was only 9 % smaller on these short documents ✅[^lab]; measure on your own data.
- `@?` and `@@` return NULL, not false, when they suppress an error (missing field in strict mode, wrong type) ✅[^func] ✅[^lab]. So `WHERE NOT (doc @? 'strict $.b')` also drops the rows without `b`: on one row with `b` and one without, it counted 0, while `WHERE (doc @? 'strict $.b') IS NOT TRUE` counted 1 ✅[^rerun].
- Predicate-check paths such as `$.k == "v"` belong in `@@`; filter paths such as `$.a ? (…)` in `@?` ✅[^func].
- Every GIN plan rechecks rows (`Recheck Cond`); results were identical under every index state ✅[^lab].

## Takeaways
- Match the index to the operator: list the operators your queries use before choosing `jsonb_ops`, `jsonb_path_ops` or an expression index. [rule-candidate]
- Keep `jsonb_ops` if any query uses `?`, `?|`, `?&` or empty-structure containment.
- For `->>` equality on one hot key, add a B-tree expression index, or rewrite the condition as `@>`.
- Write jsonpath conditions as `chain == constant` when they must use a GIN index; range filters need another index.

## Verification status
- Verified: 82 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/postgresql/jsonb-indexing-2026-12-04/` ([README](../../research/postgresql/jsonb-indexing-2026-12-04/README.md)) — lab of 2026-12-04: `postgres:18` (18.7), 1,000,000 documents; outputs `out-indexes.txt`, `out-q7-forced.txt`, `out-subscripting.txt`. [^lab]
- `research/postgresql/jsonb-indexing-2026-12-04/t200-rerun/` ([README](../../research/postgresql/jsonb-indexing-2026-12-04/t200-rerun/README.md)) — lab re-run of 2026-12-04 for T-200, case Q4, same image: `out/q4.txt` (rows `{"a":1}` and `{"b":1}`; `NOT (doc @? 'strict $.b')` counts 0, `IS NOT TRUE` counts 1, line 21). [^rerun]
- `postgresql/jsonb-querying-and-indexing.md` — the deep dive this doc was synthesized from (not a source of facts).
- [PostgreSQL 18: 8.14 JSON Types](https://www.postgresql.org/docs/18/datatype-json.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, Catalog, Lookup notes. [^json]
- [PostgreSQL 18: 9.16 JSON Functions and Operators](https://www.postgresql.org/docs/18/functions-json.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Lookup notes. [^func]
- [PostgreSQL 18: 65.4 GIN Indexes](https://www.postgresql.org/docs/18/gin.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, Catalog. [^gin]

## Related
- `postgresql/jsonb-querying-and-indexing.md` — mechanisms, the full plan table and edge cases.
- `postgresql/data-model-and-sql.md` — when to store JSONB.
- `postgresql/query-performance.md` — `EXPLAIN` and index choice in general.
