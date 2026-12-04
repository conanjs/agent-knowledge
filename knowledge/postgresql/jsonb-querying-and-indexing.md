---
schema: deep-dive/v1
topic: postgresql
status: draft
applies-to: ["PostgreSQL 18.7 (postgres:18 image), 1,000,000 synthetic documents, measured 2026-12-04", "PostgreSQL 18 documentation: 8.14 JSON Types, 9.16 JSON Functions and Operators, 65.4 GIN Indexes (read 2026-12-04)", "doc source json.sgml at REL_18_7 (read 2026-12-04)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: postgresql/jsonb-index-operator-classes.md, on: 2026-12-04 }
tags: [postgresql, jsonb, jsonpath, gin, jsonb_ops, jsonb_path_ops, expression-index, containment, subscripting]
ranked-sources: true
---

# JSONB querying and indexing: containment, jsonpath and GIN operator classes

## Summary
**TL;DR:** An index helps a JSONB query only when the query's operator belongs to the index's operator class. The default GIN class `jsonb_ops` serves `@>`, `?`, `?|`, `?&`, `@?` and `@@`; `jsonb_path_ops` serves only `@>`, `@?` and `@@` and cannot answer key existence ✅[^gin] ✅[^json]. Neither serves `->>` equality or a jsonpath range filter: on 1,000,000 documents those queries scanned the whole table under both GIN classes, and `->>` equality used only a B-tree expression index ✅[^lab]. `jsonb_path_ops` read 8 index buffers where `jsonb_ops` read 276 for the same containment query, but it was only 9 % smaller (67 MB against 74 MB) and fell back to scanning all its entries for an empty object ✅[^lab].
**Use this when:** choosing an index for JSONB columns, finding out why a JSONB query ignores an index, writing jsonpath conditions that an index can use, or updating JSONB with subscripts.
**Depth:** containment and existence rules; the operators and jsonpath (lax and strict, error suppression); both GIN operator classes, what each indexes and which jsonpath clauses they can use; expression indexes on a key or subtree; seven query shapes measured under four index states with buffer counts and index sizes; subscripting assignment edge cases. Not covered: `json` (text) type functions, SQL/JSON query functions (`JSON_TABLE`, `JSON_QUERY`), GIN pending-list tuning.

## 1. Mental model

**Analogy:** a library card catalogue. `jsonb_ops` files one card for every key and every value separately ("has a `status` key", "has the value `refunded` somewhere"), so it can answer "which books have a `flag` key?" but must cross-check two cards to find `status = refunded`. `jsonb_path_ops` files one card per value with its whole path stamped on it ("`status` → `refunded`"): fewer, more precise cards, but no card for "has a key" and none for a path that ends in an empty folder. A B-tree on `doc->>'status'` is a separate drawer sorted by one field: perfect for that field, useless for anything else.

| Term | Plain meaning | Example |
|---|---|---|
| Containment `@>` | The left document includes the right one's structure and values ✅[^json] | `doc @> '{"status":"refunded"}'` |
| Existence `?` | A key or array element exists at the top level ✅[^json] | `doc ? 'flag'` |
| jsonpath | A path language over JSON with filters ✅[^func] | `$.amount ? (@ > 9990)` |
| `@?` | Does the path return any item ✅[^func] | `doc @? '$.customer ? (@.tier == "platinum")'` |
| `@@` | The boolean result of a path predicate ✅[^func] | `doc @@ '$.status == "refunded"'` |
| Operator class | The set of operators one index type can serve for a data type ✅[^gin] | `USING gin (doc jsonb_path_ops)` |

**Artifact** (lab, 1,000,000 documents ✅[^lab]):
```text
doc @> '{"status":"refunded"}'   jsonb_ops:      Bitmap Index Scan on docs_gin_ops   Buffers: shared hit=276
                                 jsonb_path_ops: Bitmap Index Scan on docs_gin_path  Buffers: shared hit=8
doc ? 'flag'                     jsonb_path_ops: Seq Scan on docs  Rows Removed by Filter: 990000
doc ->> 'status' = 'refunded'    jsonb_ops:      Seq Scan on docs  (only the B-tree on (doc->>'status') helps)
```

## 2. Concept architecture

```
 query predicate on doc                         planner checks the operator against each index's opclass
 ─────────────────────────                      ──────────────────────────────────────────────────────────
 doc @> jsonb            ─────► GIN jsonb_ops ✔   GIN jsonb_path_ops ✔
 doc ? / ?| / ?& text    ─────► GIN jsonb_ops ✔   GIN jsonb_path_ops ✘
 doc @? / @@ jsonpath    ─────► GIN (either) ✔ only for "accessor chain == constant" clauses
 doc ->> 'k' = text      ─────► B-tree on ((doc ->> 'k')) ✔   GIN on doc ✘
 doc -> 'tags' @> jsonb  ─────► GIN on ((doc -> 'tags')) ✔   (and GIN on doc only if written as doc @> {...})
                                   │
                                   ▼
                 Bitmap Index Scan → Bitmap Heap Scan with Recheck Cond (GIN answers are rechecked on the row)
```
The operator lists come from the GIN built-in operator class table ✅[^gin] and the JSON indexing section ✅[^json]; the arrows for `->>` and for the subtree are the lab's plans ✅[^lab].

## 3. How it works

### 3.1 Storage and comparison
- `jsonb` is stored decomposed in a binary format; it keeps only the last value of a duplicated key and does not keep white space or key order ✅[^json]. Measured: `'{"b":1,"a":2,"b":3}'::jsonb` became `{"a": 2, "b": 3}` while `json` kept the text as typed ✅[^lab].

### 3.2 Containment and existence
- Array element order does not matter for containment; nested structures must match at the same level; an object at the top level does not contain a pair that sits one level down ✅[^json].
- An array contains a primitive value it holds, but a primitive does not contain an array: the exception is not reciprocal ✅[^json].
- `?` looks only at top-level keys and array elements, not at values or nested keys ✅[^json].
- Measured, all eight rules as documented: `[1,2,3] @> [3,1]` true, `[1,2,[1,3]] @> [1,3]` false, `@> [[1,3]]` true, `{"foo":{"bar":"baz"}} @> {"bar":"baz"}` false, `["foo","bar"] @> "bar"` true, `"bar" @> ["bar"]` false, `{"foo":"bar"} ? 'bar'` false, `{"a":{"b":1}} ? 'b'` false ✅[^lab].

### 3.3 Operators and jsonpath
- `->` returns `jsonb`, `->>` returns `text`; both return NULL instead of failing when the structure does not match ✅[^func].
- `@?` asks whether the path returns any item; `@@` returns a predicate's result, and NULL when the result is not a single boolean ✅[^func].
- jsonpath runs in lax mode by default, adapting the data to the path; strict mode raises on structural errors ✅[^func].
- `@?` and `@@` suppress missing-field, wrong-type, datetime and numeric errors; the functions `jsonb_path_exists` and `jsonb_path_match` do so only with `silent => true` ✅[^func]. Measured: the suppressed cases returned NULL, not false (`'{"a":1}' @? 'strict $.b'`, `'{"a":"x"}' @@ '$.a > 1'`), and `jsonb_path_exists('{"a":1}', 'strict $.b')` raised `JSON object does not contain key "b"` ✅[^lab]. A NULL makes `WHERE NOT (doc @? …)` drop that row too ✅[^rerun]: in a T-200 re-run on the same image, with rows `{"a":1}` and `{"b":1}`, `count(*) WHERE NOT (doc @? 'strict $.b')` returned 0, because the row without `b` gave NULL and `NOT NULL` is NULL; `WHERE (doc @? 'strict $.b') IS NOT TRUE` and the lax `WHERE NOT (doc @? '$.b')` (false, not NULL, for a missing key) both returned 1 ✅[^rerun] (Updated on 2026-12-04 from the T-200 re-run, case Q4: this read "A NULL makes `WHERE NOT (doc @? …)` drop that row too (analysis, ours, from SQL's three-valued logic) ⚠️ unverified").

### 3.4 The GIN operator classes
- `jsonb_ops` is the default class for `jsonb` and serves `@>`, `@?`, `@@`, `?`, `?|` and `?&`; `jsonb_path_ops` serves `@>`, `@?` and `@@` only, with better performance for those ✅[^gin].
- `jsonb_path_ops` hashes each value together with the path of keys leading to it, so it cannot tell whether a key exists, and it is usually much smaller than `jsonb_ops` ✅[^json]. Measured: `doc ? 'flag'` scanned the table with only `jsonb_path_ops` present; the containment query read 8 index buffers against 276 for `jsonb_ops`; the indexes were 70,434,816 and 77,422,592 bytes ✅[^lab]. "Much smaller" did not hold for these short documents: 9 % ✅[^lab].
- `jsonb_path_ops` produces no entries for structures holding no values, such as `{"a": {}}`, so a search for one needs a full-index scan ✅[^json]. Measured: the planner chose a sequential scan; forced onto the index, the index returned all 1,000,000 rows, read 8,563 index buffers, and the recheck removed 999,900 ✅[^lab]. `jsonb_ops` answered the same query from 4 index buffers ✅[^lab].
- A GIN answer is rechecked against the row (`Recheck Cond` in every bitmap plan) ✅[^lab].

### 3.5 jsonpath and the index
- From a jsonpath, GIN uses only clauses of the form `accessors_chain == constant`; the chain may use `.key`, `[*]` and `[index]`, and `.*` and `.**` work only with `jsonb_ops` ✅[^json].
- Measured: `@? '$.customer ? (@.tier == "platinum")'` and `@@ '$.status == "refunded"'` used both GIN classes; `@? '$.amount ? (@ > 9990)'` scanned the whole table under both ✅[^lab].

### 3.6 Expression indexes
- An index on `doc` cannot serve `doc -> 'tags' ? 'x'`; an index on the expression `(doc -> 'tags')` can, and is likely smaller and faster ✅[^json].
- Measured: the GIN on `(doc -> 'tags')` was 4,202,496 bytes and served `doc -> 'tags' @> '["t7"]'` from 9 index buffers, but not the same condition written as `doc @> '{"tags":["t7"]}'` ✅[^lab]. The B-tree on `(doc ->> 'status')` (6,987,776 bytes) served `doc ->> 'status' = 'refunded'` and nothing else; neither GIN class served that query ✅[^lab].
- B-tree and hash indexes on the whole `jsonb` value help only for whole-document equality ✅[^json].

### 3.7 Subscripting assignment
- A subscript expression always yields `jsonb`; negative subscripts count from the end ✅[^json]. Measured: `j[-1] = '30'` on `[1,2,3]` gave `[1, 2, 30]`; `pg_typeof(j[0])` was `jsonb` ✅[^lab].
- Assigning past the end of an array appends nulls until the index is reachable ✅[^json]. Measured: `j[5] = '"x"'` on `[1, 2]` gave `[1, 2, null, null, null, "x"]` ✅[^lab].
- A NULL column is treated as an empty object or array, chosen by the subscript's type ✅[^json]. Measured: `j['a'] = '1'` gave `{"a": 1}`; `j[0] = '1'` gave `[1]` ✅[^lab].
- Missing containers along the path are created ✅[^json]. Measured: `j['a'][0]['b'] = '1'` on `{}` gave `{"a": [{"b": 1}]}` ✅[^lab].
- A scalar along the path stops traversal with an error ✅[^json]. Measured on 18.7: `j['a']['b'] = '2'` on `{"a": 1}` failed with `cannot replace existing key` / `The path assumes key is a composite object, but it is a scalar value.` ✅[^lab].
- The assigned value must be valid `jsonb` text ✅[^json]: `= 'not json'` failed with `invalid input syntax for type json` ✅[^lab].

## 4. Worked examples

1,000,000 documents, 200 MB table, the table in cache, parallel query off; buffers are the index node's shared buffers, all hits except the Q5 B-tree's 11, which were reads ✅[^lab]. Corrected on 2026-12-04: this read "everything in cache … buffers are the index node's shared hits"; `out-indexes.txt` shows `Buffers: shared read=11` on the Q5 B-tree index node.

| Query | Rows | No index | GIN `jsonb_ops` | GIN `jsonb_path_ops` | B-tree `(doc->>'status')` + GIN `(doc->'tags')` |
|---|---|---|---|---|---|
| Q1 `@> '{"status":"refunded"}'` | 10,000 | Seq Scan, 25,635 | index 276 | index 8 | Seq Scan |
| Q2 `? 'flag'` | 10,000 | Seq Scan | index 8 | Seq Scan | Seq Scan |
| Q3a `@? '$.customer ? (@.tier == "platinum")'` | 1,000 | Seq Scan | index 546 | index 5 | Seq Scan |
| Q3b `@? '$.amount ? (@ > 9990)'` | 900 | Seq Scan | Seq Scan | Seq Scan | Seq Scan |
| Q4 `@@ '$.status == "refunded"'` | 10,000 | Seq Scan | index 279 | index 8 | Seq Scan |
| Q5 `->> 'status' = 'refunded'` | 10,000 | Seq Scan | Seq Scan | Seq Scan | B-tree, 11 |
| Q6 `@> '{"tags":["t7"]}'` | 20,000 | Seq Scan | index 278 | index 11 | Seq Scan; as `doc->'tags' @> '["t7"]'`: tags GIN, 9 |
| Q7 `@> '{"extra":{}}'` | 100 | Seq Scan | index 4 | Seq Scan (forced: 8,563, all rows rechecked) | Seq Scan |

Every query returned the same count under every index state ✅[^lab]. The low `jsonb_path_ops` buffer counts fit its one-hash-per-path design as §8.14.4 describes it: each index item is one hash of a value and the keys leading to it, so a containment search looks for one very specific item, while `jsonb_ops` indexes each key and value separately and must AND them, which the docs call less specific and slower, especially when many rows contain any one of those items ✅[^json]. Here every document has a `status` key and a `customer.tier`, so the keys of Q1, Q3a and Q4 occur in all 1,000,000 rows (`setup.sql`) ✅[^lab]. The docs speak of specificity and of index size ("usually much smaller"), not of buffer counts; the counts are the lab's ✅[^json] ✅[^lab]. (Updated on 2026-12-04, T-201: the sentence ended "(analysis, ours)" and was marked unverified; the PostgreSQL 18.7 doc source now backs the reasoning.)

## 5. Reference & invariants

| Operator | `jsonb_ops` | `jsonb_path_ops` | B-tree on `(doc->>'k')` | Source |
|---|---|---|---|---|
| `@>` | yes | yes | no | ✅[^gin] ✅[^lab] |
| `?`, `?|`, `?&` | yes | no | no | ✅[^gin] ✅[^lab] (`?` only measured) |
| `@?`, `@@` with `chain == constant` | yes | yes | no | ✅[^json] ✅[^lab] |
| `@?` with a range filter | no | no | no | ✅[^json] ✅[^lab] |
| jsonpath `.*`, `.**` | yes | no | no | ✅[^json] |
| `->> 'k' = text` | no | no | yes | ✅[^lab] |
| Empty structure `{"a": {}}` | indexed | full-index scan | no | ✅[^json] ✅[^lab] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief or pitfall | What is true |
|---|---|
| "A GIN index on the column speeds up any JSONB query" | Only operators in its class; `->>` equality and range filters scanned the table ✅[^lab] |
| "`jsonb_path_ops` is always much smaller" | Usually ✅[^json]; 9 % here, on short documents ✅[^lab] |
| Switching to `jsonb_path_ops` | Key-existence queries lose the index ✅[^gin] ✅[^lab] |
| Writing `doc->>'status' = 'x'` with a GIN index | Rewrite as `doc @> '{"status":"x"}'` or add a B-tree expression index ✅[^lab] |
| An expression index on `(doc->'tags')` | Serves only queries written with `doc -> 'tags'` ✅[^json] ✅[^lab] |
| `NOT (doc @? path)` to find non-matching rows | Suppressed errors give NULL, so those rows are dropped too: 0 rows instead of 1 for `NOT (doc @? 'strict $.b')`; `(doc @? 'strict $.b') IS NOT TRUE` kept the row ✅[^rerun]. Updated on 2026-12-04 from the T-200 re-run, case Q4: this read "Suppressed errors give NULL, so those rows are dropped too (analysis, ours) ⚠️ unverified" |
| `@?` with a predicate-check path (`$.a > 1`) | Predicate checks belong in `@@`, not `@?` ✅[^func] |
| `j['a']['b'] = …` when `a` holds a scalar | Error, and the transaction aborts ✅[^json] ✅[^lab] |
| Assigning a far array index | Silent null padding ✅[^json] ✅[^lab] |
| A busy GIN index's pending list | Searches also scan pending entries; `fastupdate = off` trades write speed for steady reads ✅[^gin]; not measured |

## References
- `research/postgresql/jsonb-indexing-2026-12-04/` ([README](../../research/postgresql/jsonb-indexing-2026-12-04/README.md)) — lab of 2026-12-04: `postgres:18` (18.7, digest `sha256:64c8b0d3…`), 1,000,000 documents; `setup.sql`, `queries.sql`, `indexes.sql`, `q7-forced.sql`, `subscripting.sql`, `run.sh`; outputs `out-setup.txt`, `out-indexes.txt`, `out-q7-forced.txt`, `out-subscripting.txt`, `out-smoke-10k.txt`, `out-env.txt`. [^lab]
- `research/postgresql/jsonb-indexing-2026-12-04/t200-rerun/` ([README](../../research/postgresql/jsonb-indexing-2026-12-04/t200-rerun/README.md)) — lab re-run of 2026-12-04 for T-200, case Q4, on the same `postgres:18` image (18.7, `sha256:64c8b0d3…`), `--network none`: `run.sh`, `q4.sql`; raw output `out/q4.txt` (per-row strict, negated, `IS NOT TRUE` and lax results lines 14–15; counts `0 | 1 | 1` line 21; the `@@` wrong-type case line 27). [^rerun]
- [PostgreSQL 18: 8.14 JSON Types](https://www.postgresql.org/docs/18/datatype-json.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §1–§3.7, §4 (§8.14.4 `jsonb_path_ops` design, re-read on 2026-12-04 in the page's source `doc/src/sgml/json.sgml` at tag REL_18_7, lines 526–537 and 541–568; excerpt `research/_audit/t201-sources-2026-12-04/sys/pg-2-jsonb-path-ops.txt`), §5, §6. [^json]
- [PostgreSQL 18: 9.16 JSON Functions and Operators](https://www.postgresql.org/docs/18/functions-json.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: §1, §3.3, §6. [^func]
- [PostgreSQL 18: 65.4 GIN Indexes](https://www.postgresql.org/docs/18/gin.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §1, §2, §3.4, §5, §6. [^gin]

## Related
- `postgresql/jsonb-index-operator-classes.md` — the reference doc distilled from this deep dive.
- `postgresql/data-model-and-sql.md` — when to store JSONB at all.
- `postgresql/query-performance.md` — reading `EXPLAIN` and choosing indexes in general.
