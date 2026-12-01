# Second pass, java: fixes applied (all edits in knowledge/java/)

## Applied

**J2-1** → `async-timeouts-and-cancellation.md:16, :28`
- **Line 16 (TL;DR):** the worker now keeps running "until it ends or something it checks tells it to stop". That can be an interrupt (from `cancel(true)` or `shutdownNow()`) or a cancellation flag of the task's own.
- **Line 28:**
  - The "stops early only if" list now names `Thread.interrupt()` and a polled cancellation flag.
  - "A timeout interrupts nothing" is narrowed to `get(timeout)` and `orTimeout`.
  - A new sentence says `invokeAll(tasks, timeout)` cancels unfinished tasks, with `cancel(true)` on JDK 21. Sources: ✅`[^exec]` (API: "Upon return, tasks that have not completed are cancelled") and `[^review]`.
  - The `[^review]` entry gained run (5): `javap` of `AbstractExecutorService.cancelAll` on 21.0.13 shows `iconst_1` and then `Future.cancel`.

**J2-2** → `async-timeouts-and-cancellation.md:5, :16, :54` plus 4 new references (`[^fjp21]`, `[^fjp22]`, `[^fjp25]`, `[^fjt22]`)
- **Line 5 (applies-to):** added the value "JDK 22 ForkJoinPool.submit change noted separately". This changes a value only; no new key.
- **Line 16:** now says "on JDK 21 neither does `cancel(true)` on a `ForkJoinPool.submit` task".
- **Line 54:** adds the note that this is JDK 21 behaviour.
  - At tag `jdk-21+35`, `submit(Callable)` uses `AdaptedCallable`.
  - At `jdk-22+36` and `jdk-25+36`, a call from outside the pool gets `AdaptedInterruptibleCallable`.
  - In the `jdk-22+36` source, its `cancel(true)` interrupts the running worker.
- **References:** raw.githubusercontent.com URLs, because the github.com blob pages returned 503.
- **Tags:** I confirmed that each build tag resolves to the same commit as its `-ga` tag (21, 22 and 25).

**J2-3** → `measuring-java-work.md:54`
- Removed the `TRACKER.md` link and the T-64 id.
- The sentence now reads: "A longer run (longer warm-up and measurement, more forks, a miss-rate parameter) is still to be done."

**J2-4** → `synchronization-and-virtual-threads.md:76`
- Added: "JEP 491 still lists rare cases where blocking pins: loading a class while resolving a symbolic reference, blocking inside a class initializer, and waiting for another thread to initialize a class".
- The `[^pin]` Backs line now names "the remaining pinning cases listed under Future Work".

**J2-5** → `decision-map.md:41`
- The toolchain row now says the docs exercise "one GC-ergonomics check (Serial chosen under a 1 GiB container limit, in measuring Java work)". GC behaviour and NMT stay "from documentation only".

**J2-6** → `decision-map.md:31`
- "`cancel(true)` on both future types" now reads "`cancel(true)` on a `CompletableFuture`, a `FutureTask` and a `ForkJoinPool.submit` task".
- The ✅ count is unchanged (11).

**J2-7** → `measuring-java-work.md:40`, and the `[^gc]` reference at :73
- The GC row now reads: "…then GC is an unlikely cause. Check both, because a mostly concurrent collector such as G1 does some of its expensive work while the application runs."
- The `[^gc]` Backs line now quotes the source's "some expensive work".

**J2-8** → `types-and-pipelines.md:49`
- The text now says the next `next()` call (or the iterator's own `remove()`) throws, and that `hasNext()` does not check.
- The ✅ now also cites `[^review]` (the `javap` run).

**J2-9** → `measuring-java-work.md:41`, and the `[^nmt]` reference at :74
- NMT "does not track native allocations made by third-party native code or by the JDK class libraries". The `[^nmt]` Backs line was updated to match.

**J2-10** → `measuring-java-work.md:80` (`[^gcrun]`) and `jdbc-transactions-and-paging.md:104` (`[^replay]`)
- **Format:** both are now plain "Review re-run, 2026-12-01" entries with no link. Each says the commands were typed by hand, are not saved in the repo, and are not run by `bench.sh` or `JdbcBoundaryLab.java`.
- **`[^gcrun]` content:**
  - The exact commands and their outputs.
  - Added my control run: with `--cpus=2` and no memory limit, the JVM printed `Using G1`.
- **`[^replay]` content:**
  - "the six `feed` rows that `JdbcBoundaryLab.java` inserts, replayed by hand", then the exact `SELECT` and both anchors' results.
  - Added that the result held after inserting row 15.

## Not applied
- None.

## Validator
- `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: **PASS (5 warning(s))**.
- All 5 warnings are outside `knowledge/java/` (KD-6 and DD-4 in ai-agents, documentation and software-design).
- **Footnotes:** in all 10 files, every footnote used has a References entry and every entry is used.
- **Stray references:** no `/tmp`, `TRACKER` or `T-64` text remains in `knowledge/java/`.
- **Repo state:** nothing committed; `git status` is unchanged apart from the edited files under the untracked `knowledge/java/`.
