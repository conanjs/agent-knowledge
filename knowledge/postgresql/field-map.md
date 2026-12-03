---
schema: knowledge-doc/v1
type: reference
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "PostgreSQL 19 release notes"]
last-updated: 2026-12-03
last-verified: 2026-12-01
derived-from: [postgresql/data-model-and-sql.md, postgresql/pagination.md, postgresql/query-performance.md, postgresql/transactions-and-locks.md, postgresql/queues-and-events.md, postgresql/replication-and-recovery.md, postgresql/operations-and-migrations.md, postgresql/specialist-sql.md]
tags: [learning-path, reference, code-review, architecture, coverage]
---

# PostgreSQL knowledge map by engineering decision

## Summary
**TL;DR:** Start from the question you need to answer, then pick the doc with the matching example and test. The second table gives a lookup route into all eight parts of the manual, including the parts this guide does not test itself.

**Use this when:** planning a learning path, reviewing a change that touches the database, or finding the official source before you promise a guarantee.

## Scope
The deep dives cover PostgreSQL for building and running applications. Each statement rests on one kind of evidence: **lab** means a result already run on synthetic data; **manual** means behaviour checked against the official documentation; **design** means a choice drawn from those two kinds of evidence, not a default and not a vendor's promise. PostgreSQL 18 is the base manual. Differences in 19 are noted separately only where they change a conclusion already written (the `WAIT` command, sequence synchronization through logical replication, `ON CONFLICT DO SELECT`); this is not a full sweep of the 19 release notes. ✅[^manual][^release]

## Catalog

| Learning order / question to ask in a review | Read and practise | Evidence to ask for in a real change |
|---|---|---|
| 1. What does one row stand for? Who keeps it unique? | [Types, constraints and SQL](data-model-and-sql.md) | The table-definition statements; the cases for null, duplicates and several customers (tenants); the shape of the rows before and after a join. |
| 2. Show the next page, or rebuild a fixed list? | [Pagination](pagination.md) | A unique order; the first, last and backward pages; equal timestamps; inserts and deletes between pages; the plan on deep pages. |
| 3. Waiting on a lock, a wrong estimate, or reading too much? | [Plans and indexes](query-performance.md) | Representative parameters, `EXPLAIN`, rows and loops, buffers, and a measurement from the application side. |
| 4. Can two writes that are each valid alone be wrong together? | [Transactions and locks](transactions-and-locks.md); [advisory locks](advisory-locks.md) | Two independent backends, checked after both commits; both cooperating writers and writers that do not follow the convention. |
| 5. Committed but not yet sent, or sent twice: what then? | [Queues and events](queues-and-events.md) | Stop each side before and after the acknowledgement; check the deduplication key and the order per entity. |
| 6. Does "synced" mean durably written, or visible? | [Replication and recovery](replication-and-recovery.md) | The replay position, a fresh read on the right standby, recovery to a known data point. |
| 7. How do I change the schema while the old application version still works? | [Connections, privileges, operations and migrations](operations-and-migrations.md) | A test with an ordinary role, the locks the DDL takes, old and new versions running side by side, a plan to recover the data. |
| 8. Does the problem have a special structure? | [Ranges, recursion, text search, partitioning, materialized views](specialist-sql.md) | Bookings that touch or overlap, a graph with cycles, data rolling into a new month, reads before and after a refresh. |

| PG18 manual part | Topics to look up next, with example questions | Coverage in this guide |
|---|---|---|
| I. Tutorial | Cluster, database, schema, table; setup and the first query. ✅[^tutorial] | A fixture rebuilt from scratch in the [lab guide](reproduce-lab.md). It does not replace a beginner's book that walks through each statement. |
| II. The SQL Language | Syntax, DDL/DML, types and casts, operators, functions, queries, indexes, MVCC, text search, parallel query. ✅[^sql] | Deep dives cover the application side; look up the full list of functions and operator classes in the manual. |
| III. Server Administration | Installation, roles, authentication, configuration, locale/collation (the rules for comparing text), monitoring, maintenance, HA (high availability), WAL, JIT (compiling at run time) and the PostgreSQL regression test suite. ✅[^admin] | Covers migrations, row-level security, replication and recovery. Cross-region TLS, machine sizing, peak load and production failover need tests in their own environment. |
| IV. Client Interfaces | libpq, large objects, SQL embedded in C, and `information_schema`. When you need portable metadata, tell the standard views apart from PostgreSQL's own catalogs. ✅[^client] | Covers the rules for parameters and connections; does not test every third-party ORM, driver or pooler. |
| V. Server Programming | Functions, triggers, event triggers, rules, procedural languages, SPI (the interface extension code uses to call into the server), background workers, logical decoding and archive modules. ✅[^server] | Trigger and volatility patterns and CDC (change data capture) are cited to sources; no lab writes an extension in C. |
| VI. Reference | The syntax and variants of each SQL command, client tools and server programs (`psql`, `pg_dump`, `pg_restore`, `postgres`, `pg_ctl`). ✅[^ref] | The commands used can be rerun; check the tool version before you apply them to another server. |
| VII. Internals | Parser → the rule system (*rewrite*) → planner → executor; protocol, catalogs, page layout, TOAST (how large values are stored), access methods, transaction internals. ✅[^internals][^overview][^toast] | Covers how to read planner output and what MVCC implies; the executor source, the wire format and access-method design are further reading. |
| VIII. Appendixes | SQLSTATE codes, reserved keywords, standard conformance, limits, the bundled modules and release notes. ✅[^appendix] | The docs name specific error codes; do not assume an older version has a feature recorded in a newer release. |

## Lookup notes
Judge a proposal by **the case that makes it wrong**: the query is right on the first page, but the anchor holds a null; the table-owner role sees the right rows, but the application role does not; the replica has received the WAL, but has not replayed it. Pick another strategy if the user's contract does not accept the result in that case. Multi-region failover, real load, outside extensions and every vendor configuration are **outside what was measured**; this is not "all of PostgreSQL tested".

## Takeaways
- When you need the exact syntax or conditions of one major version, look it up in the manual pinned to that version; when you need the real plan or latency of an application, take that application's data and test it.

## Verification status
- Verified: 9 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- [PostgreSQL 18.7 Documentation](https://www.postgresql.org/docs/18/index.html) — PostgreSQL Global Development Group, living. Backs: scope. [^manual]
- [Release 19](https://www.postgresql.org/docs/19/release-19.html) — same author, 2026. Backs: the version boundary. [^release]
- [Tutorial](https://www.postgresql.org/docs/18/tutorial.html) — same author, living. Backs: part I. [^tutorial]
- [The SQL Language](https://www.postgresql.org/docs/18/sql.html) — same author, living. Backs: part II. [^sql]
- [Server Administration](https://www.postgresql.org/docs/18/admin.html) — same author, living. Backs: part III. [^admin]
- [Client Interfaces](https://www.postgresql.org/docs/18/client-interfaces.html) — same author, living. Backs: part IV. [^client]
- [Server Programming](https://www.postgresql.org/docs/18/server-programming.html) — same author, living. Backs: part V. [^server]
- [Reference](https://www.postgresql.org/docs/18/reference.html) — same author, living. Backs: part VI. [^ref]
- [Internals](https://www.postgresql.org/docs/18/internals.html) — same author, living. Backs: part VII. [^internals]
- [Overview of PostgreSQL Internals](https://www.postgresql.org/docs/18/overview.html) — same author, living. Backs: the stages a statement goes through. [^overview]
- [TOAST](https://www.postgresql.org/docs/18/storage-toast.html) — same author, living. Backs: large values. [^toast]
- [Appendixes](https://www.postgresql.org/docs/18/appendixes.html) — same author, living. Backs: part VIII. [^appendix]

## Related
- [Topic index](index.md)
- [Rerun the scenarios](reproduce-lab.md)
