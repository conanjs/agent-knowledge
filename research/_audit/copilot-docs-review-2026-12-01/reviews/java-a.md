# java-a review: values-and-errors, types-and-pipelines, synchronization-and-virtual-threads, async-timeouts-and-cancellation

## Findings (most severe first)

**A1** · `knowledge/java/async-timeouts-and-cancellation.md:16` (also line 28) · error
- **Claim:** "`orTimeout` and `Future.get(timeout)` end the **caller's** wait; the task keeps running unless it cooperates with interruption."
- **What is true:** Neither timeout sends an interrupt. A task that checks interruption still keeps running after the timeout. It stops only if something also interrupts it: `cancel(true)` on an interrupt-capable future, or `shutdownNow()`. The two timeouts also differ. `orTimeout` completes the shared future exceptionally for every waiter, so a later result is discarded. `get(timeout)` ends only that one call, and the future stays pending.
- **Evidence:** In a probe on Temurin 21.0.13+9, `pool.submit(task)` ran a task looping on `!Thread.currentThread().isInterrupted()`, and then `get(50, MILLISECONDS)` was called. Output: `get(50ms) -> TimeoutException` and then `200 ms after start, interruption-checking task still running=true isDone=false`. The Future API says `get(timeout)` throws `TimeoutException - if the wait timed out` and says nothing about interrupting. The CompletableFuture API says `orTimeout` "Exceptionally completes this CompletableFuture with a TimeoutException".
- **Suggested fix:** "`orTimeout` and `Future.get(timeout)` only end waiting (`orTimeout` also fails the future for every waiter). Neither interrupts the worker: the task stops early only if someone also calls `cancel(true)` on an interrupt-capable future (or `shutdownNow()`) and the task responds to interruption."
- **Confidence:** high

**A2** · `knowledge/java/async-timeouts-and-cancellation.md:16` (also table row at line 50) · error
- **Claim:** "`cancel(true)` on a `Future` returned by `ExecutorService.submit` does [interrupt the running task]". The table row says "`Future` from `ExecutorService.submit` (a `FutureTask`)".
- **What is true:** Whether `cancel(true)` interrupts depends on the executor. `ForkJoinPool` is an `ExecutorService`. Its `submit` returns a `ForkJoinTask`, and `cancel(true)` on that does **not** interrupt.
- **Evidence:** I ran a probe on 21.0.13+9 for each executor below. It prints the class of the returned future and whether the worker was interrupted:

  | Executor | Future class | Worker interrupted |
  |---|---|---|
  | `ThreadPoolExecutor` | `java.util.concurrent.FutureTask` | `true` |
  | `newVirtualThreadPerTaskExecutor` | `ThreadPerTaskExecutor$ThreadBoundFuture` | `true` |
  | `ScheduledThreadPoolExecutor` | `ScheduledFutureTask` | `true` |
  | `new ForkJoinPool(1).submit(Callable)` | `ForkJoinTask$AdaptedCallable` | `false` |
  | `ForkJoinPool.commonPool()` | `ForkJoinTask$AdaptedCallable` | `false` |
  | `ForkJoinPool.submit(Runnable)` | `AdaptedRunnableAction` | `false` |

  The ForkJoinTask API (21) for `cancel` says: "mayInterruptIfRunning - this value has no effect in the default implementation because interrupts are not used to control cancellation." Only `ForkJoinTask.adaptInterruptible` (since 19) interrupts. The Future API says interruption applies only "when known by the implementation".
- **Suggested fix:** "`cancel(true)` on a `FutureTask`, which is what `ThreadPoolExecutor.submit` and the virtual-thread-per-task executor return, interrupts the running thread. A `ForkJoinPool.submit` task (`ForkJoinTask`) is not interrupted, like `CompletableFuture`."
- **Confidence:** high

**V1** · `knowledge/java/values-and-errors.md:16` · gap (over-broad)
- **Claim:** "Changing a field that takes part in `equals` while the object sits in a `HashSet` makes the set lose it."
- **What is true:** The set loses it in the measured case, but this is not guaranteed. The `Set` contract leaves the behaviour unspecified, as the doc's own line 46 says. When the new value has the same hash code, the set still finds the element.
- **Evidence:** Probe on 21.0.13+9 using the lab's `Tag`, whose `hashCode` is `Objects.hash(name)`: add `"Aa"`, rename it to `"BB"`. Output: `collision rename Aa->BB: contains(tag)=true hash equal=true`. Set API: "The behavior of a set is not specified if the value of an object is changed in a manner that affects equals comparisons while the object is an element in the set."
- **Suggested fix:** "Changing a field that takes part in `equals` while the object sits in a `HashSet` leaves the set's behaviour unspecified; in the lab run the set lost it."
- **Confidence:** high

**S1** · `knowledge/java/synchronization-and-virtual-threads.md:53` · gap (missing condition)
- **Claim:** "`ConcurrentHashMap.putIfAbsent` or `compute` on that key; keep the update function short."
- **What is true:** The API adds a hard rule, not only advice to keep it short: the remapping function must not modify the map.
- **Evidence:** ConcurrentHashMap API (21) for `compute`: "The entire method invocation is performed atomically… the computation should be short and simple. The remapping function must not modify this map during computation."
- **Suggested fix:** "`ConcurrentHashMap.putIfAbsent` or `compute` on that key; keep the update function short and never let it modify the same map."
- **Confidence:** high

**T1** · `knowledge/java/types-and-pipelines.md:77` (backs line 39) · gap (source does not say it)
- **Claim:** The reference "Generic Methods… Backs: source and destination wildcards".
- **What is true:** That tutorial page only shows a source wildcard, `copy(List<T> dest, List<? extends T> src)`. It never uses `? super`. The lower-bounded destination wildcard is on the tutorial's "More Fun with Wildcards" page.
- **Evidence:** WebFetch of https://docs.oracle.com/javase/tutorial/extra/generics/methods.html: the string "? super" does not appear. https://docs.oracle.com/javase/tutorial/extra/generics/morefun.html has `writeAll(Collection<T> coll, Sink<? super T> snk)` and explains that "`? super T` denotes an unknown type that is a supertype of `T`".
- **Suggested fix:** Add the reference "[More Fun with Wildcards](https://docs.oracle.com/javase/tutorial/extra/generics/morefun.html) — Oracle Java Tutorials (JDK 8 era). Backs: `? super T` destination wildcard." Narrow `[^gen]` to "Backs: `? extends T` source wildcard."
- **Confidence:** high

**A3** · `knowledge/java/async-timeouts-and-cancellation.md:20, 30–41` · gap (number not from the lab)
- **Claim:** "a measured timeline for `orTimeout`", "## 2. Measured", with the rows "0 ms" and "~50 ms".
- **What is true:** `AsyncLab` checks only the order of events (`finished == false` at the timeout, `true` after `close()`). It records no times, and `run.sh` prints none. The ~50 ms is plausible: my probe measured `orTimeout join threw after 52 ms cause=TimeoutException`. It is still not a lab output.
- **Evidence:** `AsyncLab.java` has no `nanoTime` or `currentTimeMillis` call. The re-run output contains only PASS lines.
- **Suggested fix:** "Asserted order on Java 21 (the lab records no times; 50 ms is the configured timeout)" as the heading note, and replace "Measured" with "Asserted".
- **Confidence:** high

**S2** · `knowledge/java/synchronization-and-virtual-threads.md:54` · gap (source does not say it)
- **Claim:** "Put the rule in the database: a unique key, or `UPDATE … WHERE <condition>` and check the update count ✅[^db][^jdbc]".
- **What is true:** The rule is correct for PostgreSQL under Read Committed. But `[^db]` is the INSERT page, and `JdbcBoundaryLab` tests only `INSERT … ON CONFLICT DO NOTHING`. Neither backs the conditional-UPDATE half.
- **Evidence:** `grep` of `JdbcBoundaryLab.java`: the only UPDATE is `UPDATE feed SET at=…` in the paging test. PostgreSQL 18 "Transaction Isolation" §13.2.1 says the second updater "will wait for the first updating transaction to commit…" and "The search condition of the command (the WHERE clause) is re-evaluated".
- **Suggested fix:** Add the reference "[Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — PostgreSQL Global Development Group, living. Backs: a concurrent `UPDATE` waits and re-checks its `WHERE` clause under Read Committed." and cite it on that cell.
- **Confidence:** high

**T2** · `knowledge/java/types-and-pipelines.md:29–35, 74` · gap
- **Claim:** `case Accept(long id) ->` "On Java 21, without preview flags", backed only by JEP 441.
- **What is true:** Deconstructing a record in a `case` is a record pattern, which is JEP 440 (final in 21). JEP 441 covers `switch` patterns. Both are final in 21, so the claim holds, but the citation does not cover the feature the code uses.
- **Evidence:** Oracle "Java Language Changes" for 21: Record Patterns (JEP 440) "is permanent in this release… can be used in any program compiled for Java SE 21 without enabling preview features". Pattern Matching for switch (JEP 441) has the same wording. String Templates (430), Unnamed Patterns and Variables (443) and Unnamed Classes (445) are preview. The lab compiled with `javac --release 21` and no `--enable-preview`.
- **Suggested fix:** Add the reference "[JEP 440: Record Patterns](https://openjdk.org/jeps/440) — OpenJDK, 2023. Backs: record deconstruction in `case`, final in Java 21." and cite it at line 35.
- **Confidence:** high

**S3** · `knowledge/java/synchronization-and-virtual-threads.md:76` · nit
- **Claim:** "JDK 24 (JEP 491) reworked monitors so most `synchronized` blocking no longer pins; some native cases still do."
- **What is true:** The JDK 24 Oracle guide lists only two pinning cases: a native method and a foreign function. "Most" is vague. Another KB doc, `knowledge/performance/code-review/problem-classes.md:81`, states it precisely ("only native methods and foreign functions"), so the two docs read differently.
- **Evidence:** JDK 24 Virtual Threads guide (https://docs.oracle.com/en/java/javase/24/core/virtual-threads.html): "A virtual thread is pinned when it runs a native method or a foreign function". The JDK 21 guide lists "inside a synchronized block or method" as well. A run on 21.0.13 with `-Djdk.tracePinnedThreads=short` printed `reason:MONITOR … <== monitors:1`.
- **Suggested fix:** "JDK 24 (JEP 491) lets virtual threads block inside `synchronized` without pinning; the JDK 24 guide lists pinning only while a native method or foreign function runs."
- **Confidence:** medium. I could not open JEP 491 itself because openjdk.org returned 403, so any extra cases in the JEP (for example class initialisers) are unchecked.

**A4** · `knowledge/java/async-timeouts-and-cancellation.md:63` · nit
- **Claim:** "`Thread.currentThread().interrupt(); return/throw` | Restores the flag so callers and pool shutdown can see it".
- **What is true:** Callers higher up the same stack can see the flag. A `ThreadPoolExecutor` worker clears it before the next task, and the flag does not start or affect a shutdown.
- **Evidence:** Probe on 21.0.13+9 with a one-thread pool: task 1 restores the interrupt flag, then task 2 checks it. Output: `next task on same worker sees interrupt flag=false pool isShutdown=false poolSize=1`.
- **Suggested fix:** "Restores the flag so code higher up the same call stack sees the stop request".
- **Confidence:** medium

**A5** · `knowledge/java/async-timeouts-and-cancellation.md:16` · nit
- **Claim:** "A caught `InterruptedException` has already cleared the thread's interrupt flag."
- **What is true:** JDK blocking methods document this (for example `Thread.sleep`: "The interrupted status of the current thread is cleared when this exception is thrown"). It is a convention of those methods, not a property of the exception: any code can `throw new InterruptedException()`.
- **Suggested fix:** "When a JDK blocking method such as `sleep`, `wait` or `await` throws `InterruptedException`, it has already cleared the interrupt flag."
- **Confidence:** medium

**S4** · `knowledge/java/synchronization-and-virtual-threads.md:16` · nit
- **Claim:** "A lock inside one JVM protects nothing in another process; there the database constraint has to hold the rule."
- **What is true:** The doc's own table (line 54) also offers a conditional `UPDATE … WHERE` with a count check, and that is not a constraint. "Has to" is narrower than the body.
- **Suggested fix:** "…there the rule has to live where every writer meets, such as a database constraint or a conditional update."
- **Confidence:** medium

**V2** · `knowledge/java/values-and-errors.md:38` · nit
- **Claim:** "the lab's `Order(labels, amount)` record, which has the same constructor body".
- **What is true:** The lab's body differs in two ways. It copies `labels` first, then `amount`, and it adds `Objects.requireNonNull(amount)`. The behaviour is the same for the tested inputs. When both arguments are bad, a different exception is thrown first.
- **Suggested fix:** "…which applies the same three checks (in a different order, with an explicit null check on `amount`)".
- **Confidence:** high

**V3** · `knowledge/java/values-and-errors.md:36` · nit
- **Claim:** "Three decisions belong to this example's business rules…"
- **What is true:** The code also rejects negative amounts (`IllegalArgumentException`) and a `null` amount (`NullPointerException`). My probe of the doc's own `AmountWithLabels` printed `negative -> IAE` and `null amount -> NPE`.
- **Suggested fix:** "Four decisions belong to this example's business rules: accept `2` and `2.0` as `2.00`, reject any value that cannot be kept exactly at two decimals, reject negative amounts, and reject `null` labels or amount."
- **Confidence:** high

**V4** · `knowledge/java/values-and-errors.md:44, 36, 74` · nit (sources do not say it)
- **Claim 1 (line 44):** "Fields used by `equals` and `hashCode` must not change while it is a key ✅[^object]". The `Object` page states only the hash-code consistency contract. The "must not change while a key" rule is in the `Map` and `Set` pages ("The behavior of a set is not specified if the value of an object is changed…").
- **Claim 2 (lines 36 and 74):** "[^record]… Backs: … compact constructor". The Record API page does not mention compact constructors (WebFetch: "The page does not mention compact constructors"). JLS §8.10.4 does.
- **Suggested fix:** Cite `[^set]` on line 44. Change the Record reference's "Backs" to "shallow immutability, accessors" and add JLS §8.10.4 (https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.10.4) for compact constructors.
- **Confidence:** high

**T3** · `knowledge/java/types-and-pipelines.md:57` · nit
- **Claim:** "`hasNext()` is just `cursor != size` and the modification check runs only in `next()`".
- **What is true:** `hasNext()` is as described. `checkForComodification` is also called by `Itr.remove()` and `forEachRemaining()`. A for-each loop calls only `hasNext()` and `next()`, so the conclusion holds.
- **Evidence:** `javap -c -p 'java.util.ArrayList$Itr'` on 21.0.13: `checkForComodification` is called from `next()`, `remove()` and `forEachRemaining(...)`. `hasNext` reads `cursor` and `ArrayList.size` only.
- **Suggested fix:** "…and the modification check runs in `next()` (and `remove()`), never in `hasNext()`".
- **Confidence:** high

**A6** · `knowledge/java/async-timeouts-and-cancellation.md:68` · nit
- **Claim:** The idempotency-key and reconciliation design advice is marked ✅[^future].
- **What is true:** The Future API supports only "the wait timed out". The rest is design reasoning, which the doc's own lookup convention marks as advice, not a ✅ source claim.
- **Suggested fix:** Keep ✅[^future] on "the caller knows only that it stopped waiting" and present the idempotency-key sentence as conditional design advice without the ✅ marker.
- **Confidence:** medium

**V5** · `knowledge/java/values-and-errors.md:20` · nit
- **Claim:** "each with a run on Java 21".
- **What is true:** Three statements have no lab run: `new BigDecimal(0.1)`, the throw from `ONE.divide(3)`, and "close exception becomes primary when the body succeeds". I ran all three and they are correct:
  - `new BigDecimal(0.1) = 0.1000000000000000055511151231257827021181583404541015625`
  - `1/3 -> ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.`
  - `primary=last suppressed=[first]`
- **Suggested fix:** "most with a run on Java 21; the rest are from the API and JLS".
- **Confidence:** high

## Checked and correct

**Lab re-run** (mode `core`): I copied the folder to `/tmp/kb-review/work-java-a/` and ran the run.sh javac/java steps in `eclipse-temurin:21-jdk` (21.0.13+9, plain tag instead of the digest) with `--network none` (container `kbrev-java-a-core`).
- Result: all PASS lines match the docs. Every value the docs quote matches:
  - `id:7`, `reason:closed` and `[0.5, 1, 2]`
  - eager fallback 1, lazy fallback 0
  - length 3 and 2 code points; `addExact` overflow
  - `["ready","done"]`
  - `orTimeout` failed while the task was still running, and `close()` waited
  - both `cancel(true)` cases; interrupt flag cleared, restored, then cleared again
  - the CME, the silent skip `[a,b]` → `[a,c]`, and `removeIf`
  - `OBSERVED boxed 128 identity with default flags: false`
  - mutated key: size 1, neither value found
  - copied list `["new"]`, shared `StringBuilder` showing `"AB"`
  - BigDecimal `compareTo` 0 but `equals` false; equal `Order` records; `2.005` rejected
  - fixed clock → expired
  - suppressed `last`, then `first`
  - forced interleaving: volatile 1, atomic 2
  - 1 of 24 reservations
- Extra probes (same image, `--network none`):
  - `Reject(null)` → `reason:null`; `label(null)` → NPE
  - HashMap 2 keys vs TreeMap 1 key for `2.0` and `2.00`
  - a stream returned from inside `try` → `IllegalStateException: source already consumed or closed`
  - `-Djdk.tracePinnedThreads=short` shows `reason:MONITOR` on 21
  - `jfr metadata` lists `jdk.VirtualThreadPinned` on 21
  - `-XX:AutoBoxCacheMax=1000` makes boxed `128 == 128` true, which is consistent with the doc's "default flags" qualifier
- Containers were removed (`--rm`; none left).

**values-and-errors.md** (about 22 claims checked). Confirmed:
- Record is "shallowly immutable", the accessor returns the field value, and `equals` uses `Objects.equals` for reference components.
- `List.copyOf` throws NPE on null and keeps mutable elements; `unmodifiableList` is a view.
- BigDecimal: `equals` checks value and representation; `BigDecimal(0.1)` holds the exact binary value; `divide` throws on non-terminating results.
- JLS §5.1.7: identity is guaranteed for constant expressions in −128..127, with no guarantee for other values.
- JLS §14.20.3: resources close in reverse order; a close exception is suppressed when the body threw and becomes the primary exception when the body completed normally.
- Optional is intended for "no result".

**types-and-pipelines.md** (about 20 claims). Confirmed:
- "Java SE 21 without preview features" holds: record patterns (JEP 440) and switch patterns (JEP 441) are final in 21, sealed classes are final since 17, and `List.getFirst` (sequenced collections) is final in 21. No preview feature is used, and the code compiled without `--enable-preview`.
- A `switch` on `null` throws NPE.
- `distinct` is stable on ordered streams.
- `peek` may be skipped.
- `reduce` needs an identity value and an associative function; `anyMatch` short-circuits.
- `Files.lines` needs to be closed.
- `HashMap` gives no ordering guarantee.
- The ArrayList fail-fast behaviour is best effort.

**synchronization-and-virtual-threads.md** (about 18 claims). Confirmed:
- JLS §17.4.4/§17.4.5 wording: unlock → subsequent lock; volatile write → subsequent read in synchronization order. The one-writer publish example is valid.
- The forced interleaving is deterministic because of the barrier.
- `LongAdder.sum` is "NOT an atomic snapshot", and the class suits statistics, not synchronization control.
- `compute` is atomic.
- JEP 444 / JDK 21 guide: pinning inside `synchronized` on 21; "never pool virtual threads"; use `Semaphore` to limit concurrency.
- Unbounded `ThreadPoolExecutor` queues can grow.
- Read Committed re-checks the `WHERE` clause.

**async-timeouts-and-cancellation.md** (about 16 claims). Confirmed:
- `CompletableFuture.cancel`: "mayInterruptIfRunning - this value has no effect in this implementation because interrupts are not used to control processing" (quoted correctly).
- Only one completer wins.
- `orTimeout` exists since 9.
- `ExecutorService.close()` exists since 19, does an orderly shutdown and waits.
- `shutdownNow` is best effort via interrupt.
- `Thread.sleep` clears the flag when it throws; `interrupted()` clears it; `isInterrupted()` does not.
- `FutureTask.cancel(true)` interrupts.

**Other KB docs:** `java/decision-map.md` rows 6–7 and `java/service-lab.md:47` are consistent with this group. `performance/code-review/problem-classes.md:81` on pinning does not contradict these docs; it is more precise (see S3). No conflicting Java claims were found in the dotnet, go or rust docs.

## Not checked
- **JEP pages (openjdk.org, JEP 441, 444 and 491):** WebFetch got HTTP 403, so the JEP wording is unchecked. For JEP 441 and 444 I used Oracle's Java 21 "Java Language Changes" page and the JDK 21 Virtual Threads guide instead. For JEP 491 I used the JDK 24 guide. Any extra pinning cases in JEP 491's text are unverified.
- **JdbcBoundaryLab ("two connections, exactly 1 row"):** not re-run, because it needs a download of pgJDBC 42.7.8, which is not in ~/.m2, ~/.gradle or ~/Library/Caches. I only read the source: it uses `INSERT … ON CONFLICT (tenant,ref) DO NOTHING` after two empty pre-checks behind a barrier, which is consistent with the doc's description.
- **JLS 14.20.3:** checked via the reverse-order sentence and the 14.20.3.1 translation. I did not open the JLS for the extended form (§14.20.3.2).
