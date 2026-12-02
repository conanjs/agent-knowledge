---
schema: deep-dive/v1
topic: software-design/batch-commands
status: verified
applies-to: ["Node.js 24.22.1 / V8 13.6.233.17-node.58 / macOS arm64 (re-runs also on linux-arm64 in a container)", "PostgreSQL 17 query plans", "node-postgres connection pools"]
last-verified: 2026-12-01
last-updated: 2026-12-01
synthesized-into:
  - { path: software-design/batch-commands/verification-playbook.md, on: 2026-12-01 }
tags: [performance, batching, latency, profiling, ordering, observability]
---

# Optimizing a batch: ordering cost versus the time a user waits

## Summary
**TL;DR:** Finding an order with `indexOf` inside every comparison makes the number of probes grow with both the number of codes and the number of error rows. But saving a few microseconds on a rare branch is very different from cutting a service's response time. Measure sorting, waiting for a connection, running queries and waiting for locks separately before deciding what to change.

**Use this when:** considering switching an array to a `Map`, running several reads concurrently, raising a batch limit, or reviewing a "faster" proposal without knowing what it measured.

**Depth:** three algorithms with the same contract; probe counts and timings at three data sizes; the wait path when reading several sources; telling a database bottleneck from a JavaScript one; how to judge a change.

## 1. Outputs must match before a clock means anything

Suppose the caller sends `ids = ["C","A","B"]` and the checker returns `[B/x, C/y, B/z]` (`B/x` means code `B` with reason `x`). The result must be `[C/y, B/x, B/z]`. `A` missing from the result is correct: that code has no error. Preconditions of the measurement: the codes are unique, every error row belongs to a sent code, and errors of the same code keep their original order. The three approaches in the [measurement code](../../../research/batch-commands/measure.mjs) are all compared with a reference result before any timing. ✅[^1]

| Approach | Actual work | When it does not fit |
|---|---|---|
| `scanSort`: copy, then sort; the comparator finds both positions with `ids.indexOf` | If the sort makes `c` comparisons, there are `2 × c` searches. Each may scan up to `n` codes | Long lists, or this branch runs often |
| `rankSort`: build an `id → position` table, then sort a copy | Builds `n` entries; still `2 × c` lookups, but no scanning from the start | Still sorts, and rebuilds the `n`-entry table on every call |
| `bucketWalk`: group rows by code, then walk `ids` | One pass over `m` rows to group, `n` codes to look up groups, then `m` rows out. Like sorting slips into numbered trays and lifting the trays in order | Memory for the groups. A code outside `ids` is dropped by the sample, so check the precondition or define another policy |

`n` is the number of codes, `m` the number of error rows. ECMAScript requires `Map` access time to grow sublinearly with the number of elements on average; it does **not** promise that each lookup takes constant time. A stable `sort` keeps the relative order of elements that compare equal; it cannot create a business priority if the original order was already wrong. `[...issues].sort(...)` leaves the input array unchanged but does not deep-copy its elements. ✅[^2][^3]

## 2. Measured evidence: counting work and timing are two different measurements

Run on 2026-12-01, Node.js 24.22.1, V8 13.6.233.17-node.58, macOS arm64. Each code has **two** errors, shuffled with seed `17`, because a nearly sorted array can give a different comparison count. Data is built outside the timed region. The timed region includes copying the array and building the table or groups. Each approach is warmed up 6 times, then 9 rounds rotate the order of approaches; the reported value is the median of **9 per-call averages**. The results feed a checksum that is verified, so the calls are not dead code. ✅[^1][^4]

| Codes `n` / errors `m` | Comparisons `c` | Array slots `scanSort` must visit (logical) | `rankSort`: entries built / lookups | Calls per approach per round |
|---:|---:|---:|---:|---:|
| 10 / 20 | 60 | 655 | 10 / 120 | 2,000 |
| 100 / 200 | 1,280 | 129,287 | 100 / 2,560 | 100 |
| 1,000 / 2,000 | 19,265 | 19,288,780 | 1,000 / 38,530 | 2 |

✅ How the slot count works: finding the 4th code (index 3) makes `indexOf` visit 4 slots in a dense-array model; add `index + 1` for both sides of every comparison. This is **not** a count of physical memory reads or CPU cycles. The table below is time, independent of the count. `µs` is microseconds; 1,000 µs = 1 millisecond. [^1]

| `n` | `scanSort` | `rankSort` | `bucketWalk` |
|---:|---:|---:|---:|
| 10 | 2.43 µs | 2.02 µs | 1.00 µs |
| 100 | 652.35 µs | 73.56 µs | 12.36 µs |
| 1,000 | 119,140.65 µs | 1,579.19 µs | 226.63 µs |

✅ This is **one run**, not a threshold for switching algorithms or a performance promise. At `n=10`, `scanSort` ranged 2.29–5.31 µs and `rankSort` 1.65–3.52 µs: in that run the ranges overlap. At `n=1,000`, `scanSort` alone ranged 55,979.71–220,560.38 µs. The script prints min/median/max so readers do not compare one tidy number across two machines. A second run on the same machine gave identical counts but different medians. No network, lock or database is involved in this measurement. [^1] Ten later re-runs with the same Node and V8 versions gave the same counts: eight on macOS arm64 (five full runs, three read only for the `n=10` line) and two full runs on linux-arm64 in the `node:24.22.1-bookworm-slim` container. Timings varied: at `n=10` the two ranges overlapped in three of the ten, and the `scanSort` median was higher than the `rankSort` median every time, by 0.18–0.68 µs (0.50–0.68 µs on macOS; 0.18 µs in one container run and 0.50–0.60 µs in the other); at `n=1,000` the `scanSort` median was 47,451.34–73,287.57 µs in the seven full re-runs. The order `scanSort` > `rankSort` > `bucketWalk` held in every run, at every size read. ✅[^10]

**Sample decision:** if a batch has at most 10 codes and sorting only happens on the refusal branch, first measure how often that branch runs and the real size of `m`. A *hypothetical* example: 1 sort per 100 requests, saving a flat 2 µs each time, averages `1 × 2 / 100 = 0.02 µs per request`. Do not infer the latency of the slowest requests from this average. If the data is already produced in `ids` order, the cheapest and clearest option may be **not to sort at all**.

## 3. Why running two reads at once may not reduce the wait

**Three actors:** the service starts two reads, via read functions; the connection *pool* lends free connections; the database runs the queries. `Promise.all([readA(), readB()])` observes two promises that the two calls already returned; it does not provide connections. With a normal node-postgres client, queries on **one** connection run one after another; several connections allow waits to overlap but do not guarantee the server has spare capacity. ✅[^5][^6]

```text
service: read input → A ──→ wait for connection → query ──┐
                      B ──→ wait for connection → query ──┴→ decide → write transaction
```

1. **Service:** two independent reads, illustrated as 20 ms and 30 ms when a connection is free immediately (`ms` is milliseconds). Run one after the other, this part takes `20 + 30 = 50 ms`.
2. **Pool → store:** with two free connections and no other contention, the ideal overlap takes `max(20,30) = 30 ms`, not 25 ms. If only one free connection serves both, query time is still about 50 ms. This is arithmetic, **not service data**.
3. **Service:** if A fails first, the combined promise may reject while B is still running. The test uses a manually opened gate to observe B finishing afterwards. Stopping work needs a cancellation path supported by the library doing the work; a client-side deadline does not roll back changes in the store. ✅[^5][^7]

A batched read passes a list of keys to the store instead of reading one key at a time. Do not equate "one repository call" with "one SQL statement": a function may read several tables, and an object mapper may issue several statements. Check a query counter at the connection boundary, the shape of the returned data and the order of reassembly before crediting a `Map` with the gain. A batched query that returns several rows per code also increases transferred data and the memory used for grouping.

## 4. From symptom to measurement, then to a fix

| Symptom | Measurement that separates causes | Change worth trying; counter-example |
|---|---|---|
| Time grows with batch size | Tag spans with batch-size buckets, query counts and row counts; see which segment grows | If query count grows with the number of codes, try a batched read. If query count is flat but rows grow sharply, check the join |
| Deadlines exceeded under concurrency | Separate time queued for a connection, waiting for locks, holding the transaction, and processing in the application | Keep transactions short; set a total budget. More connections may only move the queue into the database |
| Suspect an index is ignored | On comparable test data, read `EXPLAIN (ANALYZE, BUFFERS)` for a **SELECT**: compare estimated and actual `rows`, loop counts and blocks | `ANALYZE` **really executes** the statement. Do not apply it blindly to writes; estimated cost is not milliseconds ✅[^8] |
| Average is fine, some users are very slow | Measure the whole call and each segment; keep p50 (the middle value) and p95 (the value 95% of completed calls stay under), sample counts, errors and deadlines | Do not add per-segment p95s to estimate the whole-call p95: the slow samples in two segments may come from different requests |
| Metrics storage keeps growing | Count label combinations; track errors by a bounded set of kinds, request counts and durations | Prefer `phase=lookup` or `outcome=refused`; never use customer IDs, seat codes or email addresses as labels. Each label combination creates another time series ✅[^9] |

**Acceptance criteria for a proposal:** pin the same input, the same ordered result and the same error rate; rerun on a representative mix of batch sizes and concurrency. If you only showed fewer probes inside a function, report exactly that ("fewer probes"), not "the service is faster". Without load data, the honest conclusion is to keep the change as a hypothesis.

## References
- [measure.mjs](../../../research/batch-commands/measure.mjs) — three implementations, the data generator, the independent counter and the timer; the numbers above are from the stated run. [^1]
- [ECMAScript Language Specification: Keyed Collections](https://tc39.es/ecma262/multipage/keyed-collections.html) — Ecma TC39, living. Backs: what the standard requires of `Map`. [^2]
- [Array.prototype.sort()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort) — MDN, living; [Indexed Collections](https://tc39.es/ecma262/multipage/indexed-collections.html#sec-array.prototype.sort) — Ecma TC39, living. Backs: stability, in-place mutation; no specific algorithm mandated. [^3]
- [Performance measurement APIs](https://nodejs.org/docs/latest-v24.x/api/perf_hooks.html#performancenow) — Node.js 24.x manual. Backs: `performance.now()` returns millisecond timestamps. [^4]
- [Promise.all()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all) — MDN, living; [contract.test.mjs](../../../research/batch-commands/contract.test.mjs) — the remaining-task test. [^5]
- [Pooling](https://node-postgres.com/features/pooling) — node-postgres, living. Backs: borrowing/returning connections and execution on one connection. [^6]
- [Deadlines](https://grpc.io/docs/guides/deadlines/) and [Status Codes](https://grpc.io/docs/guides/status-codes/) — gRPC, living. Backs: client-side budgets, the server's duty to stop work, `DEADLINE_EXCEEDED` even when a state change completed. [^7]
- [EXPLAIN](https://www.postgresql.org/docs/17/sql-explain.html) — PostgreSQL 17 manual. Backs: estimates, execution and buffers. [^8]
- [Instrumentation](https://prometheus.io/docs/practices/instrumentation/) and [Metric and label naming](https://prometheus.io/docs/practices/naming/) — Prometheus, living. Backs: request/error/duration metrics, the cost of labels, no user IDs, email addresses or other unbounded values as labels. [^9]
- [measure.mjs](../../../research/batch-commands/measure.mjs), unchanged — review re-runs on 2026-12-01, all Node.js 24.22.1 / V8 13.6.233.17-node.58. First review: two full runs and three runs read for the `n=10` line on macOS arm64, and one full run in the `node:24.22.1-bookworm-slim` container (linux-arm64). Second review: three full runs on macOS arm64 (`n=10` medians `scanSort` 2.34, 2.36, 2.35 µs against `rankSort` 1.66, 1.73, 1.68 µs, ranges apart; `n=1,000` `scanSort` medians 47,698.48, 47,676.71, 53,093.48 µs) and one full run in the same container with `--network none` and the lab folder mounted read-only (`n=10` medians 2.26 against 2.08 µs, ranges 2.22–7.73 and 1.84–2.46 µs overlapping; `n=1,000` `scanSort` median 47,451.34 µs). Counts identical to §2 in every run. Backs: §2 re-run ranges. [^10]

## Related
- [Benchmarking methodology](../../performance/measurement/benchmarking-methodology.md) · [latency and optimization learning path](../../performance/learning-path.md).
- [Rerun the measurement](verification-playbook.md) · [batch ordering rules](validation-and-error-contracts.md).
