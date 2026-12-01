# java-b fixes (Phase 2)

Five docs changed: pagination-in-java, measuring-java-work, jdbc-transactions-and-paging, service-lab and index. decision-map was not changed: it had no findings. Front-matter dates are still 2026-12-01. Nothing was committed.

## Applied
- **JB-1** → `jdbc-transactions-and-paging.md:71`
  - Now says a `.123000` anchor makes `(at, id) < (?, ?)` exclude rows 12 and 11, so page 2 jumps to `[10]` and the rows are skipped, not repeated.
  - Added ✅[^replay]: the lab fixture replayed in psql on PostgreSQL 18.7 on 2026-12-01. The anchor values and results are described in References.
- **JB-2** → `jdbc-transactions-and-paging.md:42`
  - Now says pgJDBC 42.7.8 only declares `08007`. `commit()` goes through the query executor, which reports I/O errors as `08006`. Readers should treat any class-08 error from `commit()` as "outcome unknown".
  - New references to `PSQLState.java`, `PgConnection.java` and `QueryExecutorImpl.java` at tag REL42.7.8.
- **JB-7** → `jdbc-transactions-and-paging.md:58`
  - Replaced "batching in auto-commit is not atomic" with what actually happens. There is no guarantee. pgJDBC ends a batch with one Sync, and PostgreSQL commits up to each Sync as one implicit transaction. The driver forces an extra Sync at a 64,000-byte reply estimate (or when it cannot estimate), so a larger batch commits in parts. Advice kept: turn auto-commit off when the batch must be atomic.
  - Added `[^pgjdbc-qe]` and `[^protocol]` (PostgreSQL 18 "Message Flow").
- **JB-6** → `jdbc-transactions-and-paging.md:75`
  - Added two cursor conditions: the result set must not be holdable (the default is `CLOSE_CURSORS_AT_COMMIT`), and `preferQueryMode` must not be `simple`.
  - "may read" became "silently reads", which is the pgJDBC docs' wording.
  - Added `[^pgjdbc-stmt]`, `[^pgjdbc-conn]` and `[^pgjdbc-qe]`.
- **JB-4** → `measuring-java-work.md:16`, `:54`
  - No new numbers. The TL;DR now says "lowest average" and "higher average", and that the 99.9% error bars clearly separate only "rebuilding is slower" at 32 ids.
  - §3 now states that JMH's Error is a 99.9% confidence half-width, and lists the intervals worked out from the existing table, with what they do and do not support.
  - §3 also points to T-64 in TRACKER.md for the longer re-run.
  - Added `[^jmherr]`: JMH 1.37 `Result.java`.
- **JB-5** → `measuring-java-work.md:47`
  - Added that bench.sh's limits make JDK 21 pick the Serial collector, so the "build" column ran under Serial.
  - Added `[^gcrun]`, which records the 2026-12-01 PrintFlagsFinal check (`UseSerialGC = true {ergonomic}`).
- **JB-8** → `measuring-java-work.md:40`
  - "No matching pause, no GC caused it" now also requires no concurrent GC work on the same CPUs.
  - Added ✅[^gc], and widened the Available Collectors "Backs" line to cover this.
- **JB-12** → `measuring-java-work.md:62`, `:79`
  - The lab-guide sentence now says the guide's runner pins 18.3 and 19.0.
  - The `[^sql]` reference now records my 18.7 re-run (lines 1–11 and 50–72; 50,020 vs 20 rows, Index Only Scan, 0 heap fetches) and that the guide recorded the same counts on 18.3 and 19.0.
- **JB-3** → `pagination-in-java.md:77`
  - The "Unknown version → rejected" lab-result cell now says "Not run: the lab has no correctly signed token with another version; `decode` rejects any payload whose first field is not `v1`".
- **JB-9** → `pagination-in-java.md:79`
  - Split the sentence:
    - "Base64 is an encoding" now cites `[^base64][^lab]`.
    - The authorisation and binding advice now cites the new `[^aip]` (AIP-158: tokens give no authorization; the other arguments must match) and `[^lab]`. It also says the lab token binds only `v1:<at>:<id>` and uses a constant key.
  - `[^digest]` moved to the `isEqual` row of the table.
- **JB-10** → `pagination-in-java.md:64`
  - The "keyset is not a snapshot" claim now cites the new `[^jdbclab]` (JdbcBoundaryLab), and adds its `[12, 10]` result.
- **JB-11** → `pagination-in-java.md:20`
  - Indexes are no longer said to be in the JDBC doc. The text now links to `../postgresql/pagination.md` for the B-tree index.
- **JB-13** → `pagination-in-java.md:35`
  - "Over a random-access list" became "over this `AbstractList`, whose `get` is constant time but which does not implement `RandomAccess`".
- **JB-14** → `pagination-in-java.md:76`
  - The `isEqual` timing is now attributed to the "JDK 21 implementation note". The reference's "Backs" line was updated to match.
- **JB-15** → `pagination-in-java.md:66`
  - Added `[^concpkg]` (java.util.concurrent package summary), which is the page that defines weakly consistent iterators.
- **JB-16** → `service-lab.md:56`
  - The troubleshooting symptom now reads "`core` or `all` printed no Java version (`jdbc` never prints one)". The ✅ count is still 8.
- **JB-19** → `service-lab.md:73`, `index.md:26`
  - Reference titles now match the pages: "PostgreSQL JDBC Driver 42.7.8 Released" and "JDK 21 Documentation".

## Not applied
- **JB-17** (`service-lab.md:61`, unnamed containers):
  - The current text is not wrong.
  - Adding a `docker ps --filter ancestor=` command would only be an addition.
- **JB-18** (`jdbc-transactions-and-paging.md:26`, "it sends no email"):
  - Reads oddly but is not wrong or misleading.
  - Changing it is style only.
- **JB-9, scope part** (add a key id for secret rotation): new design advice that widens the scope, so not applied.
- **JB-4, new numbers:** none added, as instructed; T-64 covers the longer re-run.

## Validator
- `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`:
  - Result: 644 docs, 61 deep dives, 182 indexes.
  - There are no FAILs or warnings in `knowledge/java/`.
  - The 3 FAILs are all KB-12 in `postgresql/transactions-and-isolation-deep-dive.md`, which belongs to another group.
- Diffs against `/tmp/kb-backup-2026-12-01/java/` were checked:
  - pagination +11/−7 lines
  - measuring +9/−5
  - jdbc +10/−4
  - service-lab 2 lines changed
  - index 1 line changed
  - decision-map unchanged
