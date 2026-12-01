# Review report: group `java-b`

Docs: `knowledge/java/{pagination-in-java,measuring-java-work,jdbc-transactions-and-paging,service-lab,decision-map,index}.md`. Work dir: `/tmp/kb-review/work-java-b/`.

## Findings (most severe first)

**JB-1** · `jdbc-transactions-and-paging.md:71` · error · confidence high
- **Claim:** "an anchor of `.123000` is older than both 12 and 11, so both would appear again."
- **What is true:** The next page uses `(at,id) < anchor`. Rows 12 (`.123456`) and 11 (`.123455`) are *newer* than a `.123000` anchor, so the filter excludes them. Page 2 jumps straight to `[10]`: both rows are silently **skipped**, not repeated.
- **Evidence:** I replayed the lab fixture in `postgres:18` (18.7) with psql:
  - exact anchor: `(at,id)<('…01:00:00.123456+00',13) … LIMIT 3` → `12,11,10`
  - truncated anchor: `(at,id)<('…01:00:00.123000+00',13) … LIMIT 3` → `10`
- **Suggested fix:** "Truncating to milliseconds would break the boundary: an anchor of `.123000` is older than both 12 and 11, so `(at, id) < (?, ?)` excludes them and page 2 jumps straight to `[10]`. Both rows are silently skipped."

**JB-2** · `jdbc-transactions-and-paging.md:42` · error · confidence medium-high
- **Claim:** "PostgreSQL's error list has `08007 transaction_resolution_unknown` for that state, but do not assume every network error reports it." This implies some errors do report it.
- **What is true:** With pgJDBC 42.7.8 and PostgreSQL, a lost `commit()` reply comes back as `08006` (`CONNECTION_FAILURE`, "An I/O error occurred while sending to the backend"). Neither the driver nor the server ever raises `08007`.
- **Evidence:**
  - pgJDBC tag `REL42.7.8`:
    - `PSQLState.java:42` only defines `CONNECTION_FAILURE_DURING_TRANSACTION("08007")`, and `:126` only tests for it.
    - `PgConnection.commit()` (`:1000-1010`) → `executeTransactionCommand` → `QueryExecutorImpl.execute`. That method maps every `IOException` to `PSQLState.CONNECTION_FAILURE` (`QueryExecutorImpl.java:396-400`, `:584-587`).
  - `gh api search/code` for `CONNECTION_FAILURE_DURING_TRANSACTION repo:pgjdbc/pgjdbc` finds only `PSQLState.java`.
  - The same search for `ERRCODE_TRANSACTION_RESOLUTION_UNKNOWN repo:postgres/postgres` finds only `src/backend/utils/errcodes.txt`. Code search covers the default branch only.
- **Suggested fix:** "With pgJDBC 42.7.8 a lost reply to `commit()` surfaces as `08006` (I/O error); neither the driver nor PostgreSQL raises `08007 transaction_resolution_unknown`, so treat any class-`08` error from `commit()` as 'outcome unknown'."

**JB-3** · `pagination-in-java.md:77` · gap · confidence high
- **Claim:** The "Lab result" column says "Unknown version → rejected".
- **What is true:** `PagingLab` never tests an unknown version. It tries only `forged`, `"%%%.x"` and `"no-dot"` (`PagingLab.java:112`). An unknown-version token would also need a valid signature, and the lab never builds one. The code would reject such a token at `PagingLab.java:53`, but that was not run.
- **Evidence:** `PagingLab.java:108-120`.
- **Suggested fix:** Either add a signed `v2:` token to the lab's bad-token list, or change the cell to: "Not run; `decode` rejects any signed payload whose first field is not `v1`."

**JB-4** · `measuring-java-work.md:16` and `:54` · gap · confidence high (arithmetic), medium (impact)
- **Claim:**
  - Line 16: "reusing a `HashMap` was the fastest lookup, but rebuilding it to look up one key was slower than scanning the list."
  - Line 54: "rebuilding … was slower than scanning at both sizes."
- **What is true:** JMH's `Error` is the half-width of a 99.9% confidence interval. The intervals from the table:

  | Ids | scan | reuse | build |
  |---:|---|---|---|
  | 32 | [10.6, 24.0] | [2.7, 14.7] | [59.9, 649.1] |
  | 4,096 | [−373, 4,733] | [1.0, 22.6] | [−35,267, 166,243] |

  - At 4,096 ids, every pair overlaps.
  - At 32 ids, reuse vs scan overlaps.
  - Only "build is slower" at 32 ids is separated.
  - The ranking is a ranking of averages, not an established result. TRACKER T-64 is still open.
- **Evidence:**
  - JMH 1.37 `jmh-core/.../results/Result.java:127-130`: `getScoreError()` returns `statistics.getMeanErrorAt(0.999)`.
  - No saved JMH output exists under `research/java/`.
- **Suggested fix:** "In this short run the reused map had the lowest average and rebuilding had a higher average than scanning, but JMH's 99.9% intervals overlap for every pair except 'build' at 32 ids, so the run does not establish the ranking at 4,096 ids."

**JB-5** · `measuring-java-work.md:47` (and its own rule at `:59`) · gap · confidence high
- **Claim:** The run description lists JDK, CPUs, memory, forks, heap and iterations, but no garbage collector. Line 59 tells readers to "report JDK, heap, GC, …".
- **What is true:** Under bench.sh's limits (`--cpus=2 --memory=1g`), JDK 21 ergonomics picks the **Serial** collector, not G1. The `buildAndGet` column, which allocates a new map on every operation, therefore includes Serial young-collection pauses.
- **Evidence:** I ran `docker run --cpus=2 --memory=1g eclipse-temurin:21-jdk@sha256:8ad118… java -Xms256m -Xmx256m -XX:+PrintFlagsFinal -version`. Output: `UseSerialGC = true {ergonomic}`, `UseG1GC = false`. `-Xlog:gc` printed `Using Serial`.
- **Suggested fix:** Add: "With these limits JDK 21 selects the Serial collector ergonomically (`UseSerialGC = true {ergonomic}`); add `-XX:+UseG1GC` to `jvmArgsAppend` to measure the usual server default."

**JB-6** · `jdbc-transactions-and-paging.md:75` · gap · confidence high
- **Claim:** "pgJDBC streams through a server-side cursor **only when** … V3, one statement, `TYPE_FORWARD_ONLY`, auto-commit is off and the fetch size is positive."
- **What is true:** The list of necessary conditions is incomplete. Two more apply:
  - The result set must not be holdable.
  - `preferQueryMode` must not be `simple`. In simple mode the driver sends a plain `Q` message and never creates a named portal.
  - Front matter scopes the doc to "default extended query mode", but holdability is not mentioned anywhere.
- **Evidence:**
  - `PgStatement.java:456-459` (REL42.7.8): `if (fetchSize > 0 && !wantsScrollableResultSet() && !connection.getAutoCommit() && !wantsHoldableResultSet()) flags |= QUERY_FORWARD_CURSOR`.
  - `QueryExecutorImpl.java:317-320` (`SIMPLE` → `QUERY_EXECUTE_AS_SIMPLE`) and `:1939-1944` (`sendSimpleQuery`, return before any portal).
  - The default holdability is `CLOSE_CURSORS_AT_COMMIT` (`PgConnection.java:195`).
- **Suggested fix:** "… auto-commit is off, the fetch size is positive (`setFetchSize` or `defaultRowFetchSize`), the result set is not holdable (the default `CLOSE_CURSORS_AT_COMMIT` qualifies), and `preferQueryMode` is not `simple`; otherwise the driver silently reads the whole result at once."

**JB-7** · `jdbc-transactions-and-paging.md:58` · gap · confidence high (source), medium (driver nuance)
- **Claim:** "Batching writes in auto-commit mode does not make the batch atomic." ✅[^query][^connection][^limit]
- **What is true:**
  - None of the three cited pages mentions batches.
  - As a JDBC contract, "no guarantee" is fair. pgJDBC 42.7.8 behaves as follows:
    - It sends a batch with one Sync at the end.
    - PostgreSQL commits or rolls back an implicit transaction at each Sync.
    - So a small batch is in fact all-or-nothing.
    - The driver forces an extra Sync once its reply estimate reaches 64,000 bytes (250 bytes per statement, about 256 statements without result rows). Larger batches are split into several implicit transactions.
- **Evidence:**
  - `QueryExecutorImpl.java:558-579` (one `sendSync()` after the loop), `:520-521` (`MAX_BUFFERED_RECV_BYTES = 64000`, `NODATA_QUERY_RESPONSE_SIZE_BYTES = 250`), `:1499-1501` ("Forcing Sync, receive buffer full").
  - PostgreSQL 18 protocol-flow: Sync "causes the backend to close the current transaction if it's not inside a BEGIN/COMMIT transaction block ('close' meaning to commit if no error, or roll back if error)".
  - Not run: needs the jar.
- **Suggested fix:** "JDBC does not promise that a batch in auto-commit mode is all-or-nothing; pgJDBC 42.7.8 sends it as one implicit transaction only until its reply-size estimate forces an extra Sync (about 256 statements), so turn auto-commit off when the batch must be atomic." Cite pgJDBC source or protocol-flow.

**JB-8** · `measuring-java-work.md:40` · gap · confidence medium
- **Claim:** "No matching pause, no 'GC caused it'."
- **What is true:** This is too broad. Concurrent collectors can slow requests without a stop-the-world pause, because they do GC work on CPU the application needs. That matters most in a 2-CPU container.
- **Evidence:** JDK 21 "Available Collectors": "Mostly concurrent collectors perform some expensive work concurrently to the application."
- **Suggested fix:** "No matching pause and no concurrent-GC CPU use in the same window: then GC is an unlikely cause."

**JB-9** · `pagination-in-java.md:79` · gap · confidence high
- **Claim:** This ✅ sentence covers "does not authorise access … apply tenant and permission filters again … keep the sort and filter … in its payload". It cites only `[^base64][^digest]`.
- **What is true:** Neither the Base64 page nor the MessageDigest page says anything about authorisation or what a token must bind to. The lab token binds only `v1:<at>:<id>` (`PagingLab.java:39`). The advice also says nothing about key rotation or expiry: `v1` is a format version, not a key id.
- **Suggested fix:** Split the sentence. Keep ✅ only for "Base64 is an encoding". Back the binding advice with the PostgreSQL pagination deep dive (`../postgresql/pagination.md` §token), and add: "include a key id if the secret rotates."

**JB-10** · `pagination-in-java.md:64` · gap · confidence high
- **Claim:** "a row whose sort key changes can still jump over the boundary" ✅[^lab], where `[^lab]` is `PagingLab.java`.
- **What is true:** PagingLab never changes a sort key. The case was shown in `JdbcBoundaryLab.java:73-74` ("mutable sort key can hide 11").
- **Suggested fix:** Cite the JDBC doc or `JdbcBoundaryLab.java` for that sentence.

**JB-11** · `pagination-in-java.md:20` · gap · confidence high
- **Claim:** "The database side (SQL row comparison, indexes, fetch size) is in [JDBC transactions and paging]."
- **What is true:** The JDBC doc has no index content: `grep -i index` finds nothing. The index (`CREATE INDEX feed_page …`) is in `knowledge/postgresql/pagination.md:36`.
- **Suggested fix:** "The database side (SQL row comparison, fetch size) is in [JDBC transactions and paging](…); the supporting B-tree index is in [the PostgreSQL pagination deep dive](../postgresql/pagination.md)."

**JB-12** · `measuring-java-work.md:79` and `:62` · nit · confidence high
- **Claim:**
  - Line 79: "core.sql — re-run 2026-12-01 on PostgreSQL 18.7".
  - Line 62: "can be re-run from the PostgreSQL lab guide".
- **What is true:**
  - The guide's runner pins 18.3 and 19.0 digests (`reproduce-lab.md:20,25,29`), and `verification.md` records 18.3 and 19.0 only.
  - There is no saved 18.7 output.
  - My 18.7 re-run matched: 50,020 vs 20.
- **Suggested fix:** "re-run on 18.7 by piping `core.sql` lines 1–11 and 50–72 into `psql` in `postgres:18`; the lab guide's runner (18.3, 19.0) gives the same counts."

**JB-13** · `pagination-in-java.md:35` · nit · confidence high
- **Claim:** "this sequential stream over a random-access list".
- **What is true:** `CountingList` extends `AbstractList` and does not implement `RandomAccess`. When I tried `instanceof RandomAccess` on it, javac rejected it as an incompatible type. A variant that does implement `RandomAccess` also made 990,010 `get()` calls, so the count is unaffected.
- **Suggested fix:** "over an `AbstractList` with O(1) `get` (a `RandomAccess` variant gave the same 990,010)".

**JB-14** · `pagination-in-java.md:76` · nit · confidence high
- **Claim:** "`isEqual`'s running time depends only on the length of its first argument".
- **What is true:** In the Java SE 21 docs this appears under "Implementation Note", not in the method's specification.
- **Suggested fix:** "the JDK 21 implementation note says its running time depends only on the length of the first argument".

**JB-15** · `pagination-in-java.md:66` · nit · confidence high
- **Claim:** The definition of weakly consistent ("do not throw `ConcurrentModificationException` and may or may not show changes") is cited to `[^skiplist]`.
- **What is true:** The ConcurrentSkipListSet page says only "Iterators and spliterators are weakly consistent." The definition is on the `java.util.concurrent` package summary.
- **Suggested fix:** Add that page as a reference.

**JB-16** · `service-lab.md:56` · nit · confidence high
- **Claim:** The symptom "No Java version printed".
- **What is true:** `run.sh` prints `java --version` only in `core` and `all` (`run.sh:11`). In `jdbc` mode no Java version line is ever printed (`run.sh:43-47`), even when everything works.
- **Suggested fix:** "No Java version printed (`core` or `all`)".

**JB-17** · `service-lab.md:61` · nit · confidence medium
- **Claim:** "remove only the lab containers you can identify".
- **What is true:** `run.sh` and `bench.sh` start containers without `--name`, so the only way to identify them is by image.
- **Suggested fix:** "find them with `docker ps -a --filter ancestor=<pinned image>` and remove only those."

**JB-18** · `jdbc-transactions-and-paging.md:26` · nit (KB-7) · confidence medium
- **Claim:** "`writeRows` only issues SQL on `c`; it sends no email".
- **What is true:** "It sends no email" reads like an answer to a chat question.
- **Suggested fix:** "`writeRows` only issues SQL on `c` and has no effects outside the database:".

**JB-19** · `index.md:26`, `service-lab.md:73` · nit (checklist e) · confidence high
- **Claim:** The reference titles "Java Platform, Standard Edition 21 Documentation" and "pgJDBC 42.7.8 release".
- **What is true:** The page titles are "JDK 21 Documentation" and "PostgreSQL JDBC Driver 42.7.8 Released".
- **Suggested fix:** Use the page titles.

## Checked and correct

**pagination-in-java.md** (about 24 claims)
- Labs re-run: the `run.sh core` steps, run as `docker run --name kbrev-java-b-core --network none … eclipse-temurin:21-jdk@sha256:8ad118…` (Temurin 21.0.13+9). All PagingLab lines match the doc:
  - `OBSERVED get() calls: stream skip/limit=990010, subList copy=10`
  - first page `[14,13]`
  - offset repeats 13
  - keyset `[12,11]`
  - the token survives deletion of its anchor row
  - last page `[10]`
  - forged, non-Base64 and malformed tokens rejected
- Confirmed in the API docs:
  - `int` wrap to −1,794,967,296
  - `multiplyExact` throws on `int` overflow
  - `skip(n)` throws `IllegalArgumentException` for negative `n` (also re-run)
  - the `skip` API note (cheap on sequential pipelines, expensive on ordered parallel ones)
  - `subList` becomes undefined after a structural change; ArrayList's `subList` threw CME in my run
  - `tailSet(e, false)` is strict
  - TreeSet: equality by comparator, log(n), not synchronized
  - Base64 URL decoder rejects characters outside the alphabet (`%%%` → "Illegal base64 character 25")
  - the HMAC-SHA256 token construction matches the lab code

**measuring-java-work.md** (about 20 claims)
- PracticesLab checks (`equal results: 12502500 comparisons vs 5000 map gets…`, `JFR file contains measured work counters`) are covered by the core re-run above. `jfr summary` shows `lab.LookupWork 1 17`, and `jfr print` shows `linearComparisons = 12502500`, `mapGets = 5000`.
- 12,502,500 = 5000·5001/2.
- The bench settings in the doc match `LookupBench.java` and `bench.sh`:
  - 2 forks, 2×300 ms warm-up, 3×300 ms measurement (6 samples per cell)
  - `-Xms256m -Xmx256m`, `-t 1`, `--cpus=2 --memory=1g`, `--network none`
  - stride 31 visits every position
  - results are returned to JMH, so there is no dead-code elimination
- Source wording confirmed:
  - HashMap constant time
  - `Recording` and `jfr summary`
  - JMH Sample 08 (DCE; returned results go to Blackholes) and Sample 12 (profile mixing, forking)
  - JMH README at tag 1.37 exists
  - G1 "meet a pause-time goal … while achieving high throughput"
  - NMT is a command-line option and does not track third-party native code
  - EXPLAIN ANALYZE executes the query; loops × rows
- Re-ran `core.sql` lines 1–11 and 50–72 on `postgres:18` (18.7): PASS; `Index Only Scan … actual rows=50020.00` vs `rows=20.00`, Heap Fetches 0. Match.

**jdbc-transactions-and-paging.md** (about 25 claims)
- Connection javadoc:
  - auto-commit is the default
  - `setAutoCommit` during a transaction commits it (pgJDBC `PgConnection.java:946-952` does the same)
  - `close` with an active transaction is implementation-defined
- pgJDBC is not thread safe (pgJDBC thread page).
- The four documented cursor conditions are listed correctly. Sum 325, and the portal count logic matches pgJDBC source (named portal `C_n` only with `QUERY_FORWARD_CURSOR`).
- `pg_cursors` lists Bind-message portals, which live until the end of the transaction.
- Row comparison is left to right; OFFSET rows are still computed.
- Retry advice for 40001, 40P01 and 23505 matches PostgreSQL 18 §13.5. The SQLSTATE names match the PostgreSQL 18 Appendix A.
- The transaction snippet compiles with `javac --release 21 -Xlint:all`.
- I replayed the lab SQL in psql on 18.7. The page sequence `14,13,12` → offset `13` → `[12,11]` → `[10]` → after the update `[12,10]` matches.
- Two-session `ON CONFLICT DO NOTHING` race on 18.7: B saw 0 in its pre-check, waited 1.26 s, `INSERT 0 0`, final count 1.
- 23505 + rollback leaves `temp` = 0, `K` = 1. Match.
- No contradiction with `knowledge/postgresql/*` (pagination, transactions-and-isolation retry table, locking) or `knowledge/performance/*`.

**service-lab.md** (about 18 claims)
- Commands, image digests (both present locally: temurin 21.0.13+9, postgres:18 = 18.7), loopback-only PostgreSQL, `--network container:`, non-superuser role, no host port, cleanup traps, four checksummed JMH jars, and `all` excludes bench: all checked against `run.sh` and `bench.sh`.
- Verify section: 36 PASS, 2 OBSERVED and 1 `lab.LookupWork` event match my re-run.
- `jdbc` = 9 PASS matches the check count in `JdbcBoundaryLab.java` (5 + 2 + 2).
- Every quoted output line matches the lab labels.

**decision-map.md** (about 16 claims)
- All 10 catalog rows agree with the seven deep dives and their labs.
- Cited sources say what they back: Record "shallowly immutable", BigDecimal `2.0` ≠ `2.00`, ArrayList fail-fast best effort, CompletableFuture `mayInterruptIfRunning` has no effect, JEP 444 "not faster threads", JEP 441 delivered in 21.
- The "lookup only" branches point to live official pages (JLS SE 21 index, Java SE 21 API index, JDK 21 docs), plus `../postgresql/field-map.md`, which exists. They are consistent with TRACKER T-65.
- ✅ count of 11 is correct.

**index.md** (about 10 claims)
- Summaries match each doc. The links exist.

## Not checked
- `run.sh jdbc` was not re-run: it needs a download of `postgresql-42.7.8.jar`, and none is on disk (`~/.m2`, `~/.gradle`, `~/Library/Caches`, `~/workspace`). I checked its SQL by psql replay and its driver behaviour from pgJDBC REL42.7.8 source instead. The pgJDBC portal count (1 vs 0) itself was not observed.
- `bench.sh` was not re-run: it needs downloads of jmh-core and jmh-generator-annprocess 1.37, jopt-simple 5.0.4 and commons-math3 3.6.1. There is no saved JMH output in the repo, so the table values in `measuring-java-work.md:51-52` cannot be compared with anything. I checked only the settings and the confidence-interval arithmetic.
- The SHA-256 values pinned in `run.sh` and `bench.sh` were not verified: that needs the jars.
- JDBC 4.3 specification text on batch commit behaviour was not opened: it is a PDF behind a JCP download.
