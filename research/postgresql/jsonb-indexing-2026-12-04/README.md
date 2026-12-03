# JSONB querying and indexing lab, 2026-12-04 (T-131)

Probes behind `[^lab]` in `knowledge/postgresql/jsonb-querying-and-indexing.md` and
`knowledge/postgresql/jsonb-index-operator-classes.md`.

**Setup:** Windows 11 Pro x64, Docker Engine 29.9.2 (Linux engine), container `c1-t131-pg` from the official image
`postgres:18` (`postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`), started with
`shared_buffers=512MB` and `maintenance_work_mem=512MB` so every plan reads from cache. `SELECT version()`:
`PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu`. Functional only: plans use
`EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF)`, so the outputs carry plan shapes, row counts and
buffer counts, not times. Parallel query is off (`max_parallel_workers_per_gather = 0`) to keep plans comparable.

**Data:** 1,000,000 synthetic documents (table 200 MB), for example
`{"id": 100, "tags": ["t0", "t102"], "amount": 1900, "status": "refunded", "customer": {"tier": "standard", "country": "VN"}}`.
1 % have `status = "refunded"`, 1 % a top-level `flag` key, 0.1 % `customer.tier = "platinum"`, 0.01 % an empty
object `"extra": {}`; `tags` holds two of 57 values.

**Downloads:** none beyond the `postgres:18` image (669,597,069 bytes unpacked, shared by all c1 labs).

| File | What it is |
|---|---|
| `setup.sql` | Creates and fills `docs` (`psql -v n=<rows>`), prints `SELECT version()` and sample rows |
| `queries.sql` | Q1–Q7 under `EXPLAIN`, then the result counts of every query |
| `indexes.sql` | Runs `queries.sql` with no index, GIN `jsonb_ops`, GIN `jsonb_path_ops`, then a B-tree on `(doc->>'status')` plus a GIN on `(doc->'tags')`; Q6b; index sizes |
| `q7-forced.sql` | Q7 (`@> '{"extra":{}}'`) with only `jsonb_path_ops` and `enable_seqscan = off` |
| `subscripting.sql` | Subscripting `UPDATE` edge cases (S1–S7), containment and existence rules (C1), error suppression (C2), duplicate keys (C3) |
| `run.sh` | The exact commands |
| `out-smoke-10k.txt` | The 1-minute smoke run of `indexes.sql` on 10,000 documents |
| `out-setup.txt`, `out-indexes.txt`, `out-q7-forced.txt`, `out-subscripting.txt`, `out-env.txt` | Raw outputs of the 1,000,000-document run |

## Results (from `out-indexes.txt`, `out-q7-forced.txt`)

| Query | No index | GIN `jsonb_ops` | GIN `jsonb_path_ops` | B-tree `(doc->>'status')` + GIN `(doc->'tags')` |
|---|---|---|---|---|
| Q1 `doc @> '{"status":"refunded"}'` (10,000 rows) | Seq Scan, 25,635 buffers | Bitmap, index 276 buffers | Bitmap, index 8 buffers | Seq Scan |
| Q2 `doc ? 'flag'` (10,000) | Seq Scan | Bitmap, index 8 | **Seq Scan** (not supported) | Seq Scan |
| Q3a `doc @? '$.customer ? (@.tier == "platinum")'` (1,000) | Seq Scan | Bitmap, index 546 | Bitmap, index 5 | Seq Scan |
| Q3b `doc @? '$.amount ? (@ > 9990)'` (900) | Seq Scan | **Seq Scan** | **Seq Scan** | Seq Scan |
| Q4 `doc @@ '$.status == "refunded"'` (10,000) | Seq Scan | Bitmap, index 279 | Bitmap, index 8 | Seq Scan |
| Q5 `doc ->> 'status' = 'refunded'` (10,000) | Seq Scan | **Seq Scan** | **Seq Scan** | Bitmap on the B-tree, index 11 |
| Q6 `doc @> '{"tags":["t7"]}'` (20,000) | Seq Scan | Bitmap, index 278 | Bitmap, index 11 | Seq Scan (Q6b `doc->'tags' @> '["t7"]'`: Bitmap on the tags GIN, index 9) |
| Q7 `doc @> '{"extra":{}}'` (100) | Seq Scan | Bitmap, index 4 | Seq Scan chosen; forced: index returned all 1,000,000 rows, 8,563 index buffers, 999,900 removed by recheck | Seq Scan |

| Index | Size |
|---|---|
| GIN `jsonb_ops` on `doc` | 77,422,592 bytes (74 MB) |
| GIN `jsonb_path_ops` on `doc` | 70,434,816 bytes (67 MB) |
| B-tree on `(doc->>'status')` | 6,987,776 bytes (6,824 kB) |
| GIN on `(doc->'tags')` | 4,202,496 bytes (4,104 kB) |

## Run

```bash
bash run.sh     # about 2 minutes
```

## Not run

- PostgreSQL 19.0: only the approved `postgres:18` image was used.
- Timings: the brief asked for a functional lab; buffer counts stand in for work done.
- `?|`, `?&`, `.*` and `.**` jsonpath accessors, `fastupdate` and the GIN pending list.
