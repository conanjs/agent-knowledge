# java-a fixes (phase 2)

## Applied

**async-timeouts-and-cancellation.md**
- **A1** → lines 16 and 28. The TL;DR now says that `orTimeout` and `get(timeout)` only end waiting, and that neither interrupts the worker. The work stops only if `cancel(true)` on a future that interrupts (or `shutdownNow()`) runs **and** the task responds to interruption. Actor 3 states the same and cites the review run (the task was still running 200 ms after `get(50 ms)` timed out) and `[^exec]`.
- **A2** → line 16, the table at line 50, and a new paragraph after the table.
  - The table row is now "`FutureTask` from `ThreadPoolExecutor.submit`".
  - The new paragraph says the result depends on the future's class. In the review run, `newVirtualThreadPerTaskExecutor` and `ScheduledThreadPoolExecutor` interrupted the worker. `ForkJoinPool.submit`, including the common pool, returns a `ForkJoinTask`, which did not interrupt.
  - Added the ForkJoinTask API reference `[^fjt]`.
- **A3** → line 20 and §2. "measured timeline" is now "asserted timeline", and the heading is "Asserted order". One sentence says the lab asserts order, not times: 50 ms is the configured timeout, and one review run measured 52 ms. The `[^lab]` entry now says "order only, no times".
- **A4** → the table in §4. The restored flag is visible to "code higher up the same call stack", and a `ThreadPoolExecutor` worker clears it before its next task (✅`[^review]`).
- **A5** → line 16. The rule is now "When a JDK blocking method such as `sleep` throws `InterruptedException`, it has already cleared the flag."
- **A6** → §5. ✅`[^future]` now sits right after "the caller knows only that it stopped waiting". The idempotency-key advice is left as unmarked design advice.
- **References:** added `[^fjt]` and a `[^review]` local-artifact entry describing the four probe runs (image 21.0.13+9, date, steps, results).

**values-and-errors.md**
- **V1** → line 16. The TL;DR now says the change "leaves the set's behaviour unspecified; in the lab run the set lost it" (adds `[^async]`). §1 adds the review-run counter-case: renaming `"Aa"` to `"BB"` (same hash code) left `contains(tag)` true (✅`[^review]`).
- **V3** → line 36. "Three decisions" is now "Four decisions", adding "reject negative amounts".
- **V4** → line 36. The compact-constructor claim now cites JLS §8.10.4.2 `[^compact]` (verified: the fields are initialized from the parameters after the body). The Record reference's Backs line no longer lists "compact constructor". Line 44: "must not change while it is a key" now cites the new Map reference `[^map]` (verified wording).
- **V2** → line 38. "which has the same constructor body" is now "which applies the same checks (labels first, with an explicit null check on `amount`)".
- **V5 (partial)** → §4. The close-exception-becomes-primary sentence cited `[^lab]`, which does not test that case. It now has its own ✅`[^resources][^review]` with the run result (primary `last`, suppressed `[first]`).
- **References:** added `[^compact]`, `[^map]` and `[^review]`.

**types-and-pipelines.md**
- **T1** → the references and line 39. `[^gen]` now backs only the `? extends T` source wildcard. Added "More Fun with Wildcards" as `[^super]` (verified: it contains `? super T`), cited at line 39.
- **T2** → line 35. Added one sentence: `case Accept(long id)` is a record pattern, and JEP 440 and JEP 441 are both final in 21 with no preview flag (✅`[^changes]`, the Oracle "Java Language Changes" page for SE 21, verified).
- **T3** → line 57. The modification check now "runs in `next()` (and in the iterator's own `remove()` and `forEachRemaining()`), never in `hasNext()`". Added a `[^review]` entry for the `javap` run.

**synchronization-and-virtual-threads.md**
- **S1** → line 53. Added "and never let it modify the same map" (the CHM `compute` API says the remapping function "must not modify this map").
- **S2** → line 54. The ✅ is split: the unique key keeps `[^db][^jdbc]`. The conditional `UPDATE` now cites the new Transaction Isolation reference `[^iso]` (Read Committed waits, then re-evaluates the `WHERE` clause; verified).
- **S4** → line 16. "the database constraint has to hold the rule" is now "the database has to hold the rule, with a constraint or a conditional update" (adds `[^iso]`).
- **S3** → line 76. "most … no longer pins; some native cases still do" is now "blocking inside `synchronized` no longer pins; the JDK 24 guide lists pinning only while a `native` method or a foreign function runs". Added the Oracle JDK 24 Virtual Threads guide as `[^vt24]` (verified). `[^vt]` is split onto the JDK 21 sentence.

## Not applied
- **V5 (Depth line "each with a run on Java 21"):** I disagree after re-reading. "each" refers to the listed topics, and every topic has a lab run. The one mis-cited sentence was fixed instead (see V5 partial above).
- **Scope:** I did not add a note on detecting pinning on JDK 21 (`-Djdk.tracePinnedThreads`, the JFR event `jdk.VirtualThreadPinned`). No current sentence is wrong without it.
- **JEP 491 wording:** not checked, because openjdk.org returned 403. The existing `[^pin]` was kept, and the changed claim is backed by `[^vt24]`.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` reported 644 docs and `FAIL (6)`. All six FAILs are KB-12 in other groups' files (`java/pagination-in-java.md`, `postgresql/transactions-and-isolation-deep-dive.md`), and none is in my four files. There are no warnings in my files.
