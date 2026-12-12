# Plan: C++ concurrency (sharing data between threads)

Run: `research/cpp/concurrency-2026-12-09` · written 2026-12-09 · status: awaiting V's approval
Master plan: `research/cpp/research-plan.md` (section 4, row `concurrency`).

## Question

How should C++ code share data between threads? What a data race is and that it is undefined behaviour (as an official or near-official source states it); what the C++ Core Guidelines section CP rules say; the standard library facilities (`std::thread`, `std::jthread` and stop tokens, `std::mutex`, `std::lock_guard`, `std::unique_lock`, `std::scoped_lock`, `std::shared_mutex`, `std::condition_variable`, `std::atomic` and memory orders in outline, `std::future`, `std::async`); what the Google C++ Style Guide and Abseil's synchronization guide say; how races and lock misuse are found (ThreadSanitizer, Clang Thread Safety Analysis); deadlock causes and lock ordering; and the common misconceptions.

The deep dive feeds three typed docs later: a concept (data races, shared state, what a lock protects), a reference (rule catalog and standard facilities: which guide states each rule, its modal verb, what enforces it) and a how-to (protect shared state with a mutex, check it with ThreadSanitizer and Thread Safety Analysis).

## Sub-questions per profile

| Profile | What it must find |
|---|---|
| `taxonomy` | The exact terms the standard and the guides use, each with its definition: data race, conflicting evaluations, happens-before, memory location, undefined behaviour (for races), mutex, lock (RAII lock types), lock ordering, deadlock, condition variable and spurious wakeup, atomic object, memory order (`seq_cst`, `acquire`, `release`, `acq_rel`, `relaxed`, `consume`), stop token / stop source, thread-compatible versus thread-safe (Google/Abseil wording), capability (Clang Thread Safety Analysis wording). Also which Core Guidelines rule ids (CP.n) name which rule, and which C++ standard version introduced each facility. |
| `ground-truth` | What the official and near-official sources state, with modal verb, rule id and stated reason: the data race definition and its undefined behaviour (cppreference memory model, or the standard draft); Core Guidelines CP rules (CP.1 assume multi-threaded, CP.2 avoid data races, CP.3 minimize sharing of writable data, CP.4 tasks not threads, CP.8 no `volatile` for synchronization, CP.20 RAII never plain `lock()`/`unlock()`, CP.21 `std::lock`/`std::scoped_lock`, CP.22 no unknown code under a lock, CP.23–CP.26 joining threads, `detach()`, CP.42 wait with a condition, CP.100–CP.111 lock-free rules incl. double-checked locking); the facilities' contracts from cppreference (what each type guarantees, the version it arrived in, what `jthread` adds: auto-join and stop token); Google guide rules (`thread_local`, static and global variables, any thread-safety rule it states). |
| `practitioner` | How the rules are applied and enforced: ThreadSanitizer (what it detects, how to enable it, stated slowdown and memory overhead, supported platforms, limits such as only races on executed paths), Clang Thread Safety Analysis (`-Wthread-safety`, `GUARDED_BY`, `REQUIRES`, `ACQUIRE`/`RELEASE`, annotated mutex types, its stated limits), Abseil's synchronization guide (`absl::Mutex`, `absl::MutexLock`, conditions, its annotations, its advice on lock ordering and deadlock detection), and clang-tidy checks for concurrency if a source names them. |
| `pitfall` | What people believe that is wrong, what it breaks and what to do instead, each with a source: `volatile` makes code thread-safe; making each variable atomic makes a data structure thread-safe; a data race only gives a stale value; double-checked locking works without atomics; `shared_ptr` is thread-safe so the pointed-to object is; plus deadlock causes (lock order inversion, calling unknown code under a lock), waiting on a condition variable without a predicate (lost and spurious wakeups), `detach()` and dangling references, and `std::async` future destructor blocking if a source states it. |

## Out of scope, and what the knowledge base already covers

Out of scope (a mention at most): coroutines, parallel algorithms and executors; lock-free data structure design (only the Core Guidelines' rules about when not to go lock-free); undefined behaviour in general (the `cpp/undefined-behavior-and-safety` run covers it); the formal memory model beyond an outline of the memory orders; running code (no C++ runtime in the harness: behaviour claims rest on the saved sources, and the doc says so).

Already covered, link in `## Related` rather than repeat:
- `knowledge/concurrency/shared-state-and-data-races.md`: cross-language data races (Go, Rust, Python, TypeScript).
- `knowledge/concurrency/structured-concurrency.md`: owned task scopes, joins (relevant to "prefer joining threads").
- `knowledge/performance/hardware/false-sharing.md`: false sharing.
- `knowledge/rust/concurrency/atomics-and-memory-ordering.md`: atomics and memory orders (Rust uses the C++20 orderings).
- `knowledge/go/concurrency/memory-model-and-data-races.md`: the Go memory model and the race detector.
- `knowledge/cpp/index.md`: the C++ topic.

## Settings

- `topic:` `cpp/concurrency` (folder exists, empty index).
- `MODE`: `full-verified`. `CAP`: 4 sources per profile.
- Probes: none. The harness has no C++ runtime (`c` is gcc 13.2.1 for C only), so no claim is backed by a probe.
- Fetch failures: a page that refuses `fetch-source.mjs` is not retried and no archived copy is used; it is listed in the report.
- Ranks: none of the seed hosts has a rule in `source-ranks.json`; they are tier B and the judge ranks them. The report lists the judge's ranks and proposes rules; none is added.

## Seeds per profile (candidates; workers confirm URL and rank)

| Profile | Seeds |
|---|---|
| `taxonomy` | https://en.cppreference.com/w/cpp/language/memory_model ; https://en.cppreference.com/w/cpp/thread ; https://en.cppreference.com/w/cpp/atomic/memory_order |
| `ground-truth` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (section CP only: save once, search the saved text for the CP rules, quote exact lines; never read whole) ; https://en.cppreference.com/w/cpp/thread ; https://google.github.io/styleguide/cppguide.html (`thread_local`, Static and Global Variables) |
| `practitioner` | https://clang.llvm.org/docs/ThreadSanitizer.html ; https://clang.llvm.org/docs/ThreadSafetyAnalysis.html ; https://abseil.io/docs/cpp/guides/synchronization |
| `pitfall` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (CP.8, CP.110, CP.100–CP.102, CP.22, CP.42; same page, saved once) ; https://en.cppreference.com/w/cpp/memory/shared_ptr (thread-safety note) ; https://en.cppreference.com/w/cpp/atomic/memory_order |

One page is one source whichever worker saves it; the Core Guidelines and cppreference pages are shared across profiles.

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers × ~135k (CAP 4) | ~540k |
| Judge round 1, ~80 claims × ~2,600 | ~210k |
| Up to 2 patch rounds (worst case) | +~420k |
| Orchestrator (reading passages, writing, scripts) | ~150k |
| **Total** | **~0.9M with one judge round; ~1.3M worst case** |
