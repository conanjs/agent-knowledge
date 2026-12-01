# Second-pass review: java (10 files)

## Findings (most severe first)

**J2-1** · `async-timeouts-and-cancellation.md:16` and `:28` · **error** · confidence high
- **Text:** line 16: "it stops early only if someone also calls `cancel(true)` on a future that interrupts, or `shutdownNow()`, **and** the task responds to interruption". Line 28: "It stops early only if something interrupts it (…) **and** the task checks interruption … A timeout interrupts nothing".
- **Problem:** Both lines were added today, and both "only" claims are too broad:
  - §3 of the same doc (line 56) recommends "pass a cancellation signal the task checks". A task that polls its own flag stops early with no interrupt at all.
  - A direct `Thread.interrupt()` is missing from the list of things that interrupt.
  - "A timeout interrupts nothing" is false for `ExecutorService.invokeAll(tasks, timeout)`, which cancels the tasks still unfinished when the timeout expires.
- **Evidence:**
  - Line 56 of the doc itself.
  - ExecutorService (Java SE 21 API, https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html), `invokeAll` with a timeout: "Upon return, tasks that have not completed are cancelled."
  - JDK 21 source (`AbstractExecutorService.java` at tag jdk-21+35, line 313): `futures.get(j).cancel(true)`.
- **Fix:**
  - Line 16: replace "Neither interrupts the worker, so the task keeps running; it stops early only if someone also calls `cancel(true)` on a future that interrupts, or `shutdownNow()`, **and** the task responds to interruption." with "Neither interrupts the worker, so the task keeps running until it ends or something it checks tells it to stop: an interrupt (from `cancel(true)` on a future that interrupts, or from `shutdownNow()`), or a cancellation flag of its own."
  - Line 28: replace "It stops early only if something interrupts it (`cancel(true)` on a future that interrupts, or `shutdownNow()`) **and** the task checks interruption or uses blocking calls that respond to it. A timeout interrupts nothing:" with "It stops early only if something signals it **and** the task checks that signal: an interrupt (`cancel(true)` on a future that interrupts, `shutdownNow()`, `Thread.interrupt()`) seen through `isInterrupted()` or a blocking call that responds to it, or a cancellation flag the task polls (§3). `get(timeout)` and `orTimeout` interrupt nothing (`invokeAll(tasks, timeout)` is different: it cancels the tasks still unfinished at the timeout ✅[^exec]):"
  - Side benefit: this also brings the TL;DR back toward the schema's 2–3 sentences (it now has 4).

**J2-2** · `async-timeouts-and-cancellation.md:16` and `:54` · **gap** (the conclusion does not say which JDK it holds for) · confidence high
- **Text:** "neither does `cancel(true)` on a `ForkJoinPool.submit` task" (line 16). "`ForkJoinPool.submit`, including on the common pool, returns a `ForkJoinTask`, whose `mayInterruptIfRunning` has no effect by default; its worker was not interrupted." (line 54)
- **Problem:** This is true on JDK 21, but it changed in JDK 22. From JDK 22, `submit` called from outside the pool wraps the task in an interruptible task, and `cancel(true)` then interrupts the worker. The TL;DR states it as a rule with no version. The sibling doc on synchronization calls out its JDK 24 change; this doc does not, so a reader on JDK 25 LTS is misled.
- **Evidence:**
  - At jdk-21+35, `ForkJoinPool.submit(Callable)` is `poolSubmit(true, new ForkJoinTask.AdaptedCallable<T>(task))`.
  - At jdk-22+36 (https://raw.githubusercontent.com/openjdk/jdk/jdk-22%2B36/src/java.base/share/classes/java/util/concurrent/ForkJoinPool.java, lines 3177–3184), it is `(Thread.currentThread() instanceof ForkJoinWorkerThread) ? new ForkJoinTask.AdaptedCallable<T>(task) : new ForkJoinTask.AdaptedInterruptibleCallable<T>(task)`. The same holds at jdk-25+36.
  - In `ForkJoinTask.java` at jdk-22+36, `InterruptibleTask.cancel` (lines 1651–1656) calls `t.interrupt()` on the runner when `mayInterruptIfRunning` is true.
  - My JDK 21.0.13 run reproduced the doc: classes `ForkJoinTask$AdaptedCallable` and `$AdaptedRunnableAction`, worker not interrupted.
- **Fix:**
  - Line 16: "…and on JDK 21 neither does `cancel(true)` on a `ForkJoinPool.submit` task;…"
  - Line 54: append "This is JDK 21 behaviour: from JDK 22, `ForkJoinPool.submit` called from a thread outside the pool returns an interruptible task (`ForkJoinTask.AdaptedInterruptibleCallable`), whose `cancel(true)` interrupts the worker. ✅[^fjp22]"
  - Add this reference: `- [ForkJoinPool.java at jdk-22+36](https://github.com/openjdk/jdk/blob/jdk-22%2B36/src/java.base/share/classes/java/util/concurrent/ForkJoinPool.java) — OpenJDK, JDK 22 source. Backs: external \`submit\` returns an interruptible task from JDK 22. [^fjp22]`

**J2-3** · `measuring-java-work.md:54` · **gap** (broken reference, private identifier) · confidence high
- **Text:** "A longer re-run is tracked as T-64 in [TRACKER.md](../../TRACKER.md)."
- **Problem:** `TRACKER.md` is excluded from git by `.git/info/exclude:7:/TRACKER.md`. Once the doc is committed, the link points to a file that is not in the repository, and "T-64" is an ID from a local, private tracker. No other doc under `knowledge/` links `TRACKER.md`. The validator passes only because the file exists on this machine.
- **Evidence:** `git check-ignore -v TRACKER.md` prints `.git/info/exclude:7:/TRACKER.md`, and `git ls-files TRACKER.md` prints nothing.
- **Fix:** Replace the sentence with: "A longer re-run (longer warm-up and measurement, more forks, a miss-rate parameter) has not been done yet."

**J2-4** · `synchronization-and-virtual-threads.md:76` · **gap** (an "only" without its exceptions) · confidence high
- **Text:** "JDK **24** (JEP 491) reworked monitors so blocking inside `synchronized` no longer pins; the JDK 24 guide lists pinning only while a `native` method or a foreign function runs."
- **Problem:** The sentence describes the guide accurately. But JEP 491, which this same line cites as `[^pin]`, names other cases where blocking still pins on 24. A reader comes away thinking only native code pins. The phase-2 fixer could not check this because openjdk.org returned 403 (see java-a-fixes.md, "Not applied").
- **Evidence:** JEP 491 (https://openjdk.org/jeps/491), Future Work: "There are a few remaining cases, unrelated to the synchronized keyword, in which a virtual thread cannot unmount when blocking". The cases are: resolving a symbolic reference while loading a class, blocking inside a class initializer, and waiting for a class to be initialized by another thread. The JDK 24 guide (https://docs.oracle.com/en/java/javase/24/core/virtual-threads.html) says: "A virtual thread is pinned when it runs a native method or a foreign function", which confirms the guide half of the sentence.
- **Fix:** After "…a foreign function runs" insert "; JEP 491 still lists rare cases where blocking pins: loading a class while resolving a symbolic reference, blocking inside a class initializer, and waiting for another thread to initialize a class ✅[^pin]".

**J2-5** · `decision-map.md:41` · **nit** (the map is stale after today's edits) · confidence high
- **Text:** "Compiling, JFR and one JMH run are exercised; GC and NMT are from documentation only."
- **Problem:** Today `measuring-java-work.md:47` gained a measured GC check (`-XX:+PrintFlagsFinal` under `--cpus=2 --memory=1g` shows Serial selected ergonomically), so "GC … documentation only" is no longer exact.
- **Fix:** "Compiling, JFR, one JMH run and one GC-ergonomics check (Serial chosen under a 1 GiB container limit) are exercised; GC behaviour and NMT are from documentation only."

**J2-6** · `decision-map.md:31` · **nit** · confidence medium
- **Text:** "`cancel(true)` on both future types."
- **Problem:** The async deep dive now shows three future classes with two behaviours: `CompletableFuture`, `FutureTask`, and `ForkJoinPool.submit`'s `ForkJoinTask`. "Both" still matches its §3 table, but undersells the new paragraph.
- **Fix:** "`cancel(true)` on a `CompletableFuture`, a `FutureTask` and a `ForkJoinPool.submit` task."

**J2-7** · `measuring-java-work.md:40` · **nit** (changed line) · confidence medium
- **Text:** "…then GC is an unlikely cause, because mostly concurrent collectors do expensive work while the application runs."
- **Problem:**
  - The source says "some expensive work".
  - The "because" clause explains why concurrent work must also be checked, not why GC is unlikely, so it reads as a non-sequitur.
- **Evidence:** Available Collectors, JDK 21 (https://docs.oracle.com/en/java/javase/21/gctuning/available-collectors.html): "Mostly concurrent collectors perform some expensive work concurrently to the application."
- **Fix:** "No matching pause and no concurrent GC work on the same CPUs in that window: then GC is an unlikely cause. Check both, because a mostly concurrent collector such as G1 does some of its expensive work while the application runs. ✅[^gc]"

**J2-8** · `types-and-pipelines.md:49` · **nit** (unchanged content, now contradicted by the edited line 57) · confidence high
- **Text:** "a structural change not made through the iterator should make the next iterator call throw `ConcurrentModificationException`"
- **Problem:** Line 57, as edited today, says `hasNext()` never checks. `hasNext()` is an iterator call, and in the second row of the table it returned false without throwing.
- **Fix:** "…should make the next `next()` call (or the iterator's own `remove()`) throw `ConcurrentModificationException`; `hasNext()` does not check."

**J2-9** · `measuring-java-work.md:41` · **nit** (unchanged) · confidence high
- **Text:** "does not cover all native allocation by user code"
- **Problem:** The text understates the gap: NMT also skips the JDK class libraries' native allocations.
- **Evidence:** Native Memory Tracking, JDK 21 (https://docs.oracle.com/en/java/javase/21/vm/native-memory-tracking.html): "NMT does not track memory allocations for third-party native code and Oracle Java Development Kit (JDK) class libraries."
- **Fix:** "does not track native allocations made by third-party native code or by the JDK class libraries".

**J2-10** · `measuring-java-work.md:80` (`[^gcrun]`) and `jdbc-transactions-and-paging.md:104` (`[^replay]`) · **nit** · confidence medium
- **Text:** "[bench.sh container limits, re-checked](…/bench.sh)" and "[JdbcBoundaryLab.java fixture replayed in psql](…/JdbcBoundaryLab.java)".
- **Problem:** The links point at scripts that do not contain the commands described (`-XX:+PrintFlagsFinal`, the `psql` replay). Like the `[^review]` entries in the other docs, these are runs whose commands are not saved in the repository.
- **Fix:** Use the same plain form as the other entries, with no link. For example: "- Review re-run, 2026-12-01 (commands not saved in the repo) — `eclipse-temurin:21-jdk` 21.0.13+9 with `--cpus=2 --memory=1g`: … [^gcrun]". Do the same for `[^replay]`.

## Verified

Every changed claim below was re-checked against its source or by a re-run. Unless noted, the result agrees with the doc.

| File | Changed claims verified | How |
|---|---:|---|
| values-and-errors.md | 7 | See below |
| types-and-pipelines.md | 5 | See below |
| synchronization-and-virtual-threads.md | 5 | See below; J2-4 adds a missing exception |
| async-timeouts-and-cancellation.md | 12 | See below; J2-1 and J2-2 |
| pagination-in-java.md | 8 | See below |
| measuring-java-work.md | 14 | See below; J2-3 and J2-7 |
| jdbc-transactions-and-paging.md | 11 | See below |
| service-lab.md | 2 | See below |
| index.md | 1 | See below |
| decision-map.md | unchanged | Consistency with the seven deep dives, see below |

**values-and-errors.md**
- **Set and Map wording:** confirmed in the SE 21 Set and Map javadoc ("behavior … is not specified").
- **JLS §8.10.4.2:** "After the last statement … has completed normally, all component fields … are implicitly initialized to the values of the corresponding formal parameters".
- **The lab's `Order` record:** the code matches "labels first, `requireNonNull(amount)`, negative check", so "Four decisions" is right.
- **Re-run, `Aa` renamed to `BB`:** `contains(tag)=true` and the hash codes are equal.
- **Re-run, try-with-resources:** with a body that completes normally and both `close()` methods throwing, the primary is `last` and suppressed is `[first]`.
- **Record javadoc:** says "shallowly immutable" and never mentions "compact", so dropping "compact constructor" from that reference was justified.

**types-and-pipelines.md**
- **Java Language Changes, SE 21:** Record Patterns and Pattern Matching for switch are both "permanent in this release".
- **Wildcard tutorials:** "More Fun with Wildcards" contains `? super T`. "Generic Methods" has no `super T` (0 matches), so narrowing `[^gen]` was justified.
- **`javap -c -p 'java.util.ArrayList$Itr'` on 21.0.13:** `checkForComodification` is called from `next`, `remove` and `forEachRemaining`; `hasNext` reads only `ArrayList.size`.

**synchronization-and-virtual-threads.md**
- **ConcurrentHashMap javadoc:** "The remapping function must not modify this map during computation".
- **PostgreSQL 18, transaction isolation:** the second updater "will wait…" and "The search condition of the command (the WHERE clause) is re-evaluated".
- **JDK 24 guide:** wording confirmed.
- **JEP 444:** pinning in `synchronized` on 21 confirmed.

**async-timeouts-and-cancellation.md**
- **API wording, all confirmed:**
  - `Future.cancel`: "(when known by the implementation)".
  - `ForkJoinTask.cancel`: "no effect in the default implementation".
  - `CompletableFuture.cancel` and `orTimeout`.
  - `Thread.sleep` clears the flag.
  - `ExecutorService.close` is "Since: 19".
- **Re-run on 21.0.13+9:**
  - `get(50 ms)` throws `TimeoutException`, and the task has `isDone=false` at 200 ms.
  - `cancel(true)` interrupts for `FutureTask`, for `ThreadPerTaskExecutor$ThreadBoundFuture` (javap: extends FutureTask) and for `ScheduledFutureTask`. It does not interrupt for `ForkJoinTask$AdaptedCallable`, on both `new ForkJoinPool(1)` and the common pool, or for `$AdaptedRunnableAction`.
  - The next task on the same TPE worker sees `isInterrupted=false`.
  - `orTimeout` `join()` failed after 61 ms in my run; the doc's "52 ms in one run" is scoped as one run.

**pagination-in-java.md**
- **Lab source:** `CountingList extends AbstractList` and does not implement `RandomAccess`. `JdbcBoundaryLab` lines 73–74 return `[12, 10]`.
- **java.util.concurrent package doc:** the weakly-consistent wording is confirmed.
- **MessageDigest SE 21 implementation note:** "calculation time depends only on the length of digesta".
- **"Not run" row:** correct; `decode` checks the signature before the version.
- **AIP-158:** "must not provide any form of authorization" and "all other parameters … must match".
- **Linked doc:** `../postgresql/pagination.md` exists and covers the B-tree index, backward paging, nulls and mixed directions.

**measuring-java-work.md**
- **JMH 1.37 source:** `Result.getScoreError()` = `getMeanErrorAt(0.999)`, which is a t-distribution half-width.
- **Interval arithmetic:** all six intervals and the overlap statements recomputed correctly.
- **Re-run in `eclipse-temurin:21-jdk`** with `--cpus=2 --memory=1g` and `-Xms256m -Xmx256m`: `UseSerialGC = true {ergonomic}`, `UseG1GC = false`, `-Xlog:gc` prints `Using Serial`. With 2 CPUs and no memory limit it prints `Using G1`, so the memory limit is the cause.
- **`core.sql` lines 1–11 and 50–72 piped into `postgres:18` (18.7):** PASS, then `Index Only Scan` with `actual rows=50020.00`, 0 heap fetches, versus `actual rows=20.00`, 0 heap fetches.
- **Lab guide:** `verification.md` records 50.020 / 20 on 18.3 and 19.0, and `reproduce-lab.md` pins 18.3 and 19.0.

**jdbc-transactions-and-paging.md** (pgJDBC raw source at REL42.7.8)
- **`08007`:** `PSQLState` declares `CONNECTION_FAILURE_DURING_TRANSACTION("08007")`, used only inside `isConnectionError`. A GitHub code search (master) finds it only in `PSQLState.java`.
- **`commit()` path:** `commit()` → `executeTransactionCommand` → `getQueryExecutor().execute`. `IOException` becomes `PSQLState.CONNECTION_FAILURE` with "An I/O error occurred while sending to the backend."
- **Batch Syncs:**
  - The batch path sends one `sendSync()` after the loop. `MAX_BUFFERED_RECV_BYTES = 64000`.
  - `flushIfDeadlockRisk` forces a Sync when batching is disallowed (the estimate cannot be made) or the buffer limit is reached.
  - In auto-commit, `PgStatement` sets `QUERY_SUPPRESS_BEGIN` (line 875).
- **PostgreSQL 18 Message Flow:** "each Sync ordinarily causes an implicit COMMIT".
- **Cursor conditions:**
  - `rsHoldability = CLOSE_CURSORS_AT_COMMIT` is the default.
  - Cursor mode needs `fetchSize > 0 && !wantsScrollableResultSet() && !getAutoCommit() && !wantsHoldableResultSet()`.
  - Under preferQueryMode `SIMPLE`, `updateQueryMode` sets `QUERY_EXECUTE_AS_SIMPLE`, and `sendOneQuery` then uses `sendSimpleQuery`.
- **`psql` 18.7 replay of the lab's `feed` rows:** anchor `.123456` gives `12,11,10`; anchor `.123000` gives `10`, also with row 15 present.

**service-lab.md**
- `run.sh jdbc` never runs `java --version`.
- The release page title is "PostgreSQL JDBC Driver 42.7.8 Released".

**index.md**
- The only change is a reference title, now "JDK 21 Documentation", which matches the page title "JDK 21 Documentation - Home".

**decision-map.md** (unchanged): consistency with the seven deep dives after today's edits
- Rows 1–5, 7, 8 and 10 still agree. For example, row 10's "reconcile an unknown commit" matches the new class-`08` guidance, and row 5 covers "constraint or conditional update".
- Two small stale spots: J2-5 (line 41) and J2-6 (line 31).
- The ✅ count is 11, and front-matter, `derived-from` and `synthesized-into` agree both ways.

**Labs and commands re-run** (lab copy in `/tmp/kb-review/work2-java/`; containers named `kbrev2-java-*`, all removed)
- **`run.sh core`:** exit 0 on Temurin 21.0.13+9 (pinned digest matches the local image). It printed 36 `PASS`, 2 `OBSERVED` (`990010/10`, `boxed 128 identity … false`) and a `lab.LookupWork 1` event line. This matches service-lab Verify and every core claim in the deep dives.
- **One Java probe** covering the review-run claims of values, async and types.
- **javap** on the JDK classes above.
- **GC ergonomics** check.
- **Two `psql` 18.7 replays.**
- **Validator:** `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` passes, with 5 warnings, none in `knowledge/java/`.
- **Links:** all 80 distinct URLs in the 10 files return HTTP 200.
- **Footnotes:** in every file, each footnote used has a References entry and each entry is used.

**KB-13** (every removed line checked): every `-` line was wrong, unverifiable, or narrowed into a sourced replacement. Nothing correct was lost.
- values: "Three decisions" and "same constructor body" were wrong.
- types: the Record and Generic Methods "Backs" lines were overclaimed.
- sync: "the database constraint" and "some native cases" were too narrow or vague; replaced.
- async:
  - The `ExecutorService.submit` rule was wrong for `ForkJoinPool`.
  - "A caught InterruptedException" was overbroad.
  - "measured timeline": the lab asserts order only.
  - "pool shutdown can see it" was wrong (a `ThreadPoolExecutor` worker clears the flag).
- pagination:
  - "indexes" are not in the JDBC doc.
  - "random-access list" was wrong (the list does not implement `RandomAccess`).
  - "Unknown version → rejected" was never run.
  - `[^lab]` for the keyset jump was the wrong lab.
- measuring:
  - "was the fastest / was slower": the error bars do not support it.
  - "No matching pause, no GC" ignored concurrent GC work.
- jdbc:
  - "both would appear again" was wrong; the replay shows they are skipped.
  - "may read the whole result": the source shows it always does.
  - "does not make the batch atomic" was replaced by the precise Sync rule.
- service-lab and index: wording and title only.

## Not checked
- **`run.sh jdbc` and `bench.sh`:** not run, because both need JAR downloads. The `jdbc` 9-PASS count was checked only by counting the `check(...)` calls in `JdbcBoundaryLab.java`. The JMH table values (`354.5 ± 294.6` etc.) have no saved raw output in the repository, so only their arithmetic was checked. Both runs are tracked locally as T-98 and T-64.
- **`pnpm run verify-before-commit` and `validate-docs-urls`:** not run. I ran the validator script directly and did my own `curl` status checks instead.
- **`openjdk/jdk21u` `ArrayList.java` blob:** the GitHub page returns 200, but I checked the behaviour with `javap` on 21.0.13, not by reading that page.
- **Other JDK releases:** I did not check whether any of the other JDK 21 behaviours (for example `CompletableFuture.cancel`, `ExecutorService.close`) changed after 21, apart from the `ForkJoinPool.submit` change in J2-2.
