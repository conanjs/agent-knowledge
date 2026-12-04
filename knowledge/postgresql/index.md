---
schema: topic-index/v1
kind: topic
topic: postgresql
last-updated: 2026-12-04
---

# PostgreSQL

PostgreSQL for people who write and run applications: from the shape of one SQL row to pagination, query tuning, locks, replication and recovery. Start at the [map by question](field-map.md) or the [rerunnable lab](reproduce-lab.md). The field-guide docs (the map, the application deep dives and the lab guide) use the PostgreSQL 18 manual and note the differences in 19 separately; the three docs on lock modes, isolation levels and advisory locks use the 19 manual and were measured on 16.13–19.0; the doc on transition tables was run on 18.7, and the docs on pipelining, JSONB indexing, client authentication and TLS, collations and testing database code on 18.7 from the `postgres:18` image. Not covered: every cloud-service configuration, and concurrency inside one process (see `concurrency/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [field-map.md](field-map.md) | reference | A path by decision, the counter-cases to test, and a lookup route into all eight parts of the PostgreSQL manual. | verified |
| [data-model-and-sql.md](data-model-and-sql.md) | deep-dive | Keys, nulls, types, time, JSONB, joins, arrays, window functions, CTEs, parameter binding and batch writes. | verified |
| [pagination.md](pagination.md) | deep-dive | Offset and keyset, mixed sort directions and nulls, paging backward, snapshots, changing data and the work done on deep pages. | verified |
| [query-performance.md](query-performance.md) | deep-dive | EXPLAIN, indexes, cache, memory, generic and custom plans, and multi-column statistics with a control run. | verified |
| [transactions-and-locks.md](transactions-and-locks.md) | deep-dive | ACID, read snapshots, contention, locks, retries, and two sessions making the same wrong decision at REPEATABLE READ. | verified |
| [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) | deep-dive | Transaction boundaries and the aborted state, when each isolation level takes its snapshot, two writers on one row at every level, `ON CONFLICT`, serializable failures, retries, timeouts, sequences, `NOTIFY` and two-phase commit; measured on PostgreSQL 16.13, 17.12, 18.3 and 19.0 | verified |
| [locking-deep-dive.md](locking-deep-dive.md) | deep-dive | Table and row lock modes with both conflict tables, the wait queue (a waiting `ALTER TABLE` blocks later readers), deadlock detection, `NOWAIT`, `SKIP LOCKED` and `lock_timeout`, `pg_locks` and `pg_blocking_pids`, lock-wait logging and the shared lock table; measured on PostgreSQL 16.13, 17.12, 18.3 and 19.0 | verified |
| [advisory-locks.md](advisory-locks.md) | concept | Advisory locks on application-chosen identifiers: what counts as the same lock, where lock state lives (`pg_locks`), when locks are released, why lock-then-check needs READ COMMITTED and identifier-ordered locking, `lock_timeout` scope and `55P03`; measured on PostgreSQL 16, 17, 18 and 19 | verified |
| [queues-and-events.md](queues-and-events.md) | deep-dive | SKIP LOCKED, time-limited job claims, outbox and inbox, deduplication and LISTEN/NOTIFY. | verified |
| [replication-and-recovery.md](replication-and-recovery.md) | deep-dive | WAL, read-after-write, logical and physical replication, commit acknowledgement, dump and restore, and point-in-time recovery. | verified |
| [operations-and-migrations.md](operations-and-migrations.md) | deep-dive | Pool budgets, timeouts, roles, row-level security, migrations on a live system, vacuum, monitoring and upgrades. | verified |
| [specialist-sql.md](specialist-sql.md) | deep-dive | Ranges and exclusion, graphs with cycles, text search, partitioning, materialized views, functions, triggers and foreign tables. | verified |
| [statement-transition-tables.md](statement-transition-tables.md) | deep-dive | Summarise one UPDATE with a statement-level trigger and transition tables: two rows, zero rows, unchanged values and savepoint rollback, run on 18.7. | verified |
| [client-authentication-and-tls.md](client-authentication-and-tls.md) | how-to | Order `pg_hba.conf` lines, move MD5 passwords to SCRAM-SHA-256, require TLS with `hostssl`, give clients `sslmode=verify-full`, and check `pg_hba_file_rules` before each reload; 18.7. | verified |
| [client-authentication-deep-dive.md](client-authentication-deep-dive.md) | deep-dive | First-match `pg_hba.conf` rules, password storage and methods, the six `sslmode` values against a private CA (including the silent downgrade), client certificates, failed reloads and the OAuth method of 18; 16 cases on 18.7. | draft |
| [collations-and-text-ordering.md](collations-and-text-ordering.md) | concept | libc, ICU and builtin collations, why a library upgrade can corrupt text indexes, the version-mismatch warning and the `REINDEX`-then-`REFRESH VERSION` repair, and ICU case-insensitive collations; 18.7. | verified |
| [collations-deep-dive.md](collations-deep-dive.md) | deep-dive | Sort order and case mapping under five collations, nondeterministic collations (`LIKE`, `ILIKE`, regex, `UNIQUE`, deduplication, index use) and a simulated version drift with its repair; 18.7. | draft |
| [jsonb-index-operator-classes.md](jsonb-index-operator-classes.md) | reference | Which index serves which JSONB operator (GIN `jsonb_ops`, `jsonb_path_ops`, B-tree and GIN expression indexes), measured sizes and buffers on 1,000,000 documents, and subscripting assignment results; 18.7. | verified |
| [jsonb-querying-and-indexing.md](jsonb-querying-and-indexing.md) | deep-dive | Containment and existence rules, jsonpath and error suppression, both GIN operator classes, expression indexes, seven query shapes under four index states, and subscripting edge cases; 18.7. | draft |
| [pipelining-and-round-trips.md](pipelining-and-round-trips.md) | concept | Pipeline mode: one round trip for many statements, Sync points and implicit transactions, what commits after an error, and why a `COMMIT` counts only when its result arrives; measured on 18.7 with psycopg 3.2.6. | verified |
| [pipelining-deep-dive.md](pipelining-deep-dive.md) | deep-dive | The extended query messages, twelve measured pipeline cases (corrected on 2026-12-04: was "eleven"; the lab has A1, A2, B, C, C2, C3, D1, D2, E, F, G, H) (implicit, explicit, mixed, `CREATE DATABASE`, an unread `COMMIT`, psycopg's API) and the restrictions of pipeline mode, on 18.7. | draft |
| [testing-database-code.md](testing-database-code.md) | how-to | Test CHECK constraints, row-level security policies and triggers with pgTAP and `pg_prove`, force deferred constraints, and clone a template database per run; 18.7, pgTAP 1.3.4. | verified |
| [testing-database-code-deep-dive.md](testing-database-code-deep-dive.md) | deep-dive | pgTAP and `pg_prove` output, what a rollback fixture hides (sequences, deferred keys, other connections), template cloning and its connection rule, Testcontainers from its docs (not run); 18.7. | draft |
| [reproduce-lab.md](reproduce-lab.md) | how-to | Run the PostgreSQL 18.3/19.0 lab from pinned images, read the pass and fail results, and know the limits of what was measured. | verified |

## References
- [PostgreSQL Documentation: Concurrency Control](https://www.postgresql.org/docs/current/mvcc.html) — PostgreSQL Global Development Group, living. Backs: topic scope.
- [PostgreSQL 18 Documentation](https://www.postgresql.org/docs/18/index.html) — PostgreSQL Global Development Group, living. Backs: scope of the field-guide docs.

## Related
- [JDBC: transactions, page boundaries and fetch size](../java/jdbc-transactions-and-paging.md)
- `concurrency/`
- `web-apis/`
