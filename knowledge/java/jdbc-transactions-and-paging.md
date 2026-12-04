---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["JDBC on Java SE 21", "pgJDBC 42.7.8, default extended query mode", "PostgreSQL 18.7", "Lab runs on Linux arm64 (2026-12-01) and Linux x86-64 (2026-12-02)", "Lab run on Windows 11 x64 native (Smart App Control off): Temurin 21.0.13.1+2 Windows x64, PostgreSQL 18.7 EDB Windows x64 binaries (2026-12-02)"]
last-updated: 2026-12-02
last-verified: 2026-12-02
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-02 }
tags: [jdbc, transactions, idempotency, retry, pagination, keyset, cursor, fetch-size]
---

# JDBC from Java: transaction boundaries, page boundaries and result-set lifetime

## Summary
**TL;DR:** Three separate boundaries: the **connection** owns the transaction; the **last returned key** says where the next HTTP page starts; the **fetch size** tells the driver how to deliver one result set in batches. Setting one does not give you the other two. ✅[^connection][^query][^limit][^lab]

**Use this when:** writing a repository with Java Database Connectivity (JDBC), exporting many rows, investigating duplicate requests, or building "load more" over a database.

**Depth:** one connection per transaction, two sessions racing to insert one key, rollback and retry by SQLSTATE, keyset paging with a microsecond timestamp tie, and fetch-size cursors observed from the server side.

## 1. How many connections does one transaction use?

`request → service → one Connection → several PreparedStatements → commit or rollback → return the connection`. A `Connection` is like one person's desk at the database: two people at two desks do not share unfinished work. JDBC connections start in auto-commit mode; turn it off with `setAutoCommit(false)` when several statements need one decision. A repository that borrows its own connection mid-way writes outside the caller's transaction. The PostgreSQL driver does not make one connection safe for concurrent use by several threads. ✅[^connection][^thread]

Pattern for a connection **this method** borrows (not for code where a framework owns the transaction). `writeRows` only issues SQL on `c`; it sends no email:

```java
try (Connection c = dataSource.getConnection()) {
    c.setAutoCommit(false);
    try {
        writeRows(c);
        c.commit();
    } catch (SQLException | RuntimeException | Error primary) {
        try { c.rollback(); }
        catch (SQLException cleanup) { primary.addSuppressed(cleanup); }
        throw primary;
    }
}
```

Do not use `setAutoCommit(true)` to clean up an open transaction: changing the mode during a transaction **commits** it. End the transaction before closing or returning the connection; JDBC says closing with an active transaction gives implementation-defined results. If the reply to `commit()` is lost, a connection error alone does not tell "not committed" from "committed, reply lost". PostgreSQL's error list has `08007 transaction_resolution_unknown` for that state, but pgJDBC 42.7.8 only declares that code: `commit()` sends `COMMIT` through the same query executor as any statement, which reports an I/O error as `08006` ("An I/O error occurred while sending to the backend"). Treat any class-`08` error from `commit()` as "outcome unknown". Reconcile using a business key from a new connection; do not blindly repeat a payment. This is a design case; the lab did not simulate a network failure. ✅[^connection][^states][^pgjdbc-state][^pgjdbc-conn][^pgjdbc-qe]

## 2. Two valid checks, one write

Table `claim(tenant, ref)` with a composite primary key. Each of two connections sets `READ COMMITTED`, reads 0 rows, waits at a Java barrier for the other, then sends:

```sql
INSERT INTO claim(tenant, ref) VALUES (?, ?) ON CONFLICT (tenant, ref) DO NOTHING
```

`?` marks a JDBC parameter bound with `setInt` and `setString`. One statement reports 1 row, the other 0; after both commits there is one `(1,'K')`. Do **not** read the 0 as "this request was fully done" when two payloads could differ. Record the key, a fingerprint of the content and the result in the same transaction; same key with different content is a business conflict. Reading 0 rows does not lock the "gap" for the next writer. ✅[^insert][^iso][^lab][^x64][^win]

| Signal | Decision |
|---|---|
| `23505` unique violation | Separate the expected business key from other constraints. Lab: insert `temp`, then a duplicate `K`, get `23505`, roll back: `temp` is gone and `K` remains once. Do not retry forever on input that will always fail. ✅[^retry][^lab] |
| `40001` serialization failure; `40P01` deadlock | Retry `40001` as a **new transaction** that recomputes everything it read; consider the same for deadlocks. Bound attempts and time; do not hold a connection while backing off. Move side effects outside the retried block (an outbox table) when needed. ✅[^retry] |
| Many child rows | One `SELECT` per parent costs one round trip each. Batch the query or join; page the **parents** first, then attach children. In auto-commit mode a batch is not guaranteed to be all-or-nothing: pgJDBC 42.7.8 ends a batch with one Sync, and PostgreSQL commits everything before a Sync as one implicit transaction, but the driver forces an extra Sync when its estimate of buffered replies reaches 64,000 bytes (or cannot be made), so a larger batch commits in parts. Turn auto-commit off when the batch must be atomic. ✅[^query][^connection][^limit][^pgjdbc-qe][^protocol] |

## 3. From `ResultSet` to a page

Fixture for tenant 1: ids `14, 13, 12` share the timestamp `01:00:00.123456Z`. Order by two non-null keys `at DESC, id DESC`; `id` is unique. The first page has no anchor; later pages add `(at, id) < (?, ?)`. A separate parameter limits the query to **n+1** rows; `n` is checked against `1..100`, a policy of the example, not a PostgreSQL limit. The tenant comes from the authenticated context; `ORDER BY` is one fixed template, never text from the request. ✅[^query][^limit][^row][^lab][^x64][^win]

| Steps on two connections | Result with `n = 2` |
|---|---|
| A reads the first page, one row ahead | reads `14, 13, 12`; **returns `14, 13`**; token from `(at, 13)`, not from 12 |
| B inserts a newer 15 and commits | offset page 2 repeats **13**; keyset gives **`[12, 11]`** and keeps 12 from the tie |
| A continues from 11 | **`[10]`**, no further token |
| B moves 11's time ahead of 14; A re-reads after 13 | **`[12, 10]`**: 11 jumped over the boundary. A token is not a snapshot |

The lab reads `timestamptz` with `getObject(..., OffsetDateTime.class)` and binds the anchor with `setObject`, keeping **123456 microseconds**. Truncating to milliseconds would break the boundary: an anchor of `.123000` is older than both 12 and 11, so `(at, id) < (?, ?)` excludes them and page 2 jumps straight to `[10]`; both rows are skipped without any error. ✅[^replay] Keep `bigint` keys exact when serialising the token too. For a frozen export, use one controlled snapshot or materialise the export; do not hold a connection open while a user decides to click "next". Backward paging, nullable keys and mixed sort directions are covered on the SQL side in [the PostgreSQL pagination deep dive](../postgresql/pagination.md); in-memory paging and token signing are in [pagination in Java code](pagination-in-java.md). ✅[^query][^iso][^lab]

## 4. Fetch size: check on the server, not in a getter

`LIMIT` bounds **the rows the query returns**. `setFetchSize(7)` does not bound the total. pgJDBC streams through a server-side cursor only when the connection uses protocol V3, the statement is one statement, the result set is `TYPE_FORWARD_ONLY` and not holdable (`HOLD_CURSORS_OVER_COMMIT` turns it off; the driver default is `CLOSE_CURSORS_AT_COMMIT`), auto-commit is off, the fetch size is positive, and `preferQueryMode` is not `simple`; otherwise it silently reads the whole result at once. Even with batched fetching, `list.add(row)` for every row keeps everything in memory. ✅[^query][^driver][^pgjdbc-stmt][^pgjdbc-conn][^pgjdbc-qe]

Test: `SELECT … FROM generate_series(1,25)`, fetch size 7, in both modes. After the first row, a second statement on the same session queries `pg_cursors` for named portals whose text starts with the marked query. A portal is the server's read position in a result. ✅[^view][^lab][^x64][^win]

| Only auto-commit differs | Named portals for the query while reading | Sum of the 25 values |
|---|---:|---:|
| `false` | 1 | 325 |
| `true` | 0 | 325 |

This shows the portal exists in the stated configuration; it is **not** a count of network packets or bytes of memory. Close the `ResultSet` and statement and end the transaction before returning the connection. If each batch takes minutes to process, consider keyset checkpoints across short transactions, accepting that the snapshot contract changes. ✅[^query][^view][^iso]

## References
- [Connection](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html) — Oracle, Java SE 21. Backs: auto-commit default, mode change commits, close with an active transaction. [^connection]
- [Using the Driver in a Multithreaded or a Servlet Environment](https://jdbc.postgresql.org/documentation/thread/) — pgJDBC, living. Backs: no concurrent use of one connection. [^thread]
- [Issuing a Query and Processing the Result](https://jdbc.postgresql.org/documentation/query/) — pgJDBC, living. Backs: binding, cursor conditions, Java time mapping. [^query]
- [Initializing the Driver](https://jdbc.postgresql.org/documentation/use/) — pgJDBC, living. Backs: connection URL and properties. [^driver]
- [INSERT](https://www.postgresql.org/docs/18/sql-insert.html) — PostgreSQL Global Development Group, living. Backs: `ON CONFLICT`, row counts. [^insert]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — same publisher, living. Backs: snapshots per statement and per transaction. [^iso]
- [Serialization Failure Handling](https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html) — same publisher, living. Backs: SQLSTATEs and what to retry. [^retry]
- [PostgreSQL Error Codes](https://www.postgresql.org/docs/18/errcodes-appendix.html) — same publisher, living. Backs: `08007`. [^states]
- [LIMIT and OFFSET](https://www.postgresql.org/docs/18/queries-limit.html) — same publisher, living. Backs: unique order, skipped rows still computed. [^limit]
- [Row and Array Comparisons](https://www.postgresql.org/docs/18/functions-comparisons.html) — same publisher, living. Backs: row-value comparison. [^row]
- [pg_cursors](https://www.postgresql.org/docs/18/view-pg-cursors.html) — same publisher, living. Backs: protocol-level portals and lifetime. [^view]
- [Message Flow](https://www.postgresql.org/docs/18/protocol-flow.html) — same publisher, living. Backs: Sync commits or rolls back an implicit transaction. [^protocol]
- [PSQLState.java](https://github.com/pgjdbc/pgjdbc/blob/REL42.7.8/pgjdbc/src/main/java/org/postgresql/util/PSQLState.java) — pgJDBC, tag REL42.7.8, 2025. Backs: `08006` and `08007` are declared; `08007` is only declared and tested, not raised. [^pgjdbc-state]
- [PgConnection.java](https://github.com/pgjdbc/pgjdbc/blob/REL42.7.8/pgjdbc/src/main/java/org/postgresql/jdbc/PgConnection.java) — pgJDBC, tag REL42.7.8, 2025. Backs: default holdability `CLOSE_CURSORS_AT_COMMIT`; `commit()` runs `COMMIT` through the query executor. [^pgjdbc-conn]
- [PgStatement.java](https://github.com/pgjdbc/pgjdbc/blob/REL42.7.8/pgjdbc/src/main/java/org/postgresql/jdbc/PgStatement.java) — pgJDBC, tag REL42.7.8, 2025. Backs: cursor fetch needs fetch size > 0, a non-scrollable and non-holdable result set and auto-commit off. [^pgjdbc-stmt]
- [QueryExecutorImpl.java](https://github.com/pgjdbc/pgjdbc/blob/REL42.7.8/pgjdbc/src/main/java/org/postgresql/core/v3/QueryExecutorImpl.java) — pgJDBC, tag REL42.7.8, 2025. Backs: `simple` mode sends no named portal; I/O errors become `08006`; one Sync per batch, extra Sync at a 64,000-byte reply estimate. [^pgjdbc-qe]
- [JdbcBoundaryLab.java](../../research/java/service-practices/JdbcBoundaryLab.java) — fixture, statements and assertions for two independent sessions. [^lab]
- Review re-run, 2026-12-01 (statements typed by hand into `psql`, not saved in the repo; `JdbcBoundaryLab.java` does not run this query) — PostgreSQL 18.7 (`postgres:18`, Linux arm64): the six `feed` rows that `JdbcBoundaryLab.java` inserts, replayed by hand into the same `feed(tenant_id, at, id)` table, then `SELECT id FROM feed WHERE tenant_id=1 AND (at,id)<(anchor,13) ORDER BY at DESC,id DESC LIMIT 3`. Anchor `2026-01-01 01:00:00.123456+00` returned `12,11,10`; anchor `2026-01-01 01:00:00.123000+00` returned only `10`, also after adding the lab's newer row 15. Backs: a millisecond anchor skips rows. [^replay]
- Lab run on Linux x86-64, 2026-12-02 08:05–08:07 UTC (`bash research/java/service-practices/run.sh jdbc`, twice) — Windows 11 x64 host, Docker Desktop 29.9.2 linux/amd64 engine. The script's pinned image digests resolved to their amd64 variants: Temurin 21.0.13.1+2 and PostgreSQL 18.7 (`Debian 18.7-1.pgdg13+5`). pgJDBC 42.7.8 downloaded from Maven Central: its SHA-1 matched Central's `.sha1` file and its SHA-256 matched the script's pin (Central serves no `.sha256` for this file). Both runs printed `pgJDBC 42.7.8; PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5)` and all nine `PASS` lines the lab asserts, as on arm64: first page `[14,13]` with a microsecond anchor, the offset page repeating 13, keyset `[12,11]`, last page `[10]` with no token, `[12,10]` after 11's time moved, named portals 1 and 0 with sum 325 each, one claim from two empty pre-checks, and `23505` then a rollback that left no `temp` row. Every printed value matches §2–§4. Programs and outputs: [`research/windows-lab-2026-12/jvm-go/`](../../research/windows-lab-2026-12/jvm-go/README.md). Backs: §2–§4 on x86-64. [^x64]
- Lab run on Windows 11 x64 native (Smart App Control off), 2026-12-02 16:47 UTC, twice — the same machine as [^x64], no container: `javac --release 21` and `java` from the Temurin 21.0.13.1+2 Windows x64 zip (SHA-256 matched Adoptium's published value and its GPG signature verified with the Adoptium key `3B04D753C9050D9A5D343F39843C48A565F8F04B`), and PostgreSQL 18.7 from EDB's Windows x64 zip `postgresql-18.7-2` (SHA-256 matched EDB's `.sha256`; `postgres.exe` Authenticode-signed by EnterpriseDB), started as the user with `initdb -U postgres -A trust -E UTF8 --locale=en-US` and `pg_ctl` on `127.0.0.1:5432`, where `JdbcBoundaryLab.java` connects. The `practices` database and the `lab_app` role were created with the same `psql` statements as `run.sh`; the same pgJDBC 42.7.8 JAR (SHA-256 as pinned). Both runs printed `pgJDBC 42.7.8; PostgreSQL 18.7` and the same nine `PASS` lines as the Linux runs; the only difference is the version string, which has no `(Debian ...)` build suffix. Programs and outputs: [`research/windows-lab-2026-12/native-java/`](../../research/windows-lab-2026-12/native-java/README.md). Backs: §2–§4 on native Windows x64. [^win]

## Related
- [Pagination in Java code](pagination-in-java.md)
- [Running the lab](service-lab.md)
