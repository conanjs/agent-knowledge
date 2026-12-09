---
schema: knowledge-doc/v1
type: reference
topic: cpp/concurrency
status: verified
applies-to: ["C++ Core Guidelines, living document dated Jun 14, 2026, as read on 2026-12-09", "Google C++ Style Guide as read on 2026-12-09", "Abseil synchronization guide as read on 2026-12-09", "Clang ThreadSanitizer and Thread Safety Analysis docs (in-progress release) as read on 2026-12-09", "GCC warning options manual as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, concurrency, threads, mutex, data-race, core-guidelines, thread-sanitizer, thread-safety-analysis, abseil, thread-local]
ranked-sources: true
---

# C++ concurrency rules and checking tools: catalog

## Summary
**TL;DR:** The C++ Core Guidelines list 33 numbered concurrency rules (CP.1 to CP.201), and several of them have "???" where the enforcement or example should be ✅[^cg]. The Google C++ Style Guide adds rules for `thread_local` and static variables ✅[^google], and Abseil's synchronization guide gives advice for `absl::Mutex` ✅[^absl]. Two Clang tools check the result: ThreadSanitizer finds data races at run time with `-fsanitize=thread` ✅[^tsan], and Thread Safety Analysis warns at compile time with `-Wthread-safety` ✅[^tsa].
**Use this when:** you need the exact rule id, its strength ("never", "prefer", "don't") and its stated reason before citing it in a review or a team standard, or the flag, cost and limits of the two checking tools.
**Not this doc:** what a data race is and common misconceptions → [data-races-and-shared-state.md](data-races-and-shared-state.md); guarding one piece of shared state step by step → [protect-shared-state-with-a-mutex.md](protect-shared-state-with-a-mutex.md).

## Scope
- **Covered:** every numbered CP ("Concurrency and parallelism") rule in the C++ Core Guidelines as saved on 2026-12-09; the Google C++ Style Guide rules that mention threads; the advice in Abseil's synchronization guide; ThreadSanitizer (TSan) and Clang Thread Safety Analysis.
- **Company-neutral reading:** a Google or Abseil row is that project's own rule with its own reason, not a universal answer. The Abseil guide says of `absl::Mutex` that it is not necessarily meant to compete with `std::mutex` ✅[^absl].
- **Strength column:** the verb the source uses in the rule title or sentence ("never", "don't", "prefer", "use", "minimize", "should", "must").
- **Enforcement column:** what the guide's own "Enforcement" paragraph says. "???" is the guide's own placeholder; "none stated" means the rule has no Enforcement paragraph.
- **State of the source:** the Core Guidelines say of their own concurrency section that it "needs a lot of work" and that they expect some library-related guidance to change significantly over time ✅[^cg].
- **Abbreviations:** RAII = resource acquisition is initialization (a resource is taken in a constructor and released in the destructor); TSan = ThreadSanitizer; ASLR = address space layout randomization.
- **No code was run** for this doc. Every row was read in a saved copy of the source page.

## Catalog

### Core Guidelines: general rules (CP.1 to CP.9)

| Rule | Strength | Stated reason | Enforcement the guide states |
|---|---|---|---|
| CP.1: assume your code will run as part of a multi-threaded program | assume | It is hard to be certain concurrency is not used now or later; code gets reused. Applies most urgently to library code, least to stand-alone applications. Exception: code that is never run in a multi-threaded environment ✅[^cg] | none stated |
| CP.2: avoid data races | avoid | Unless you do, "nothing is guaranteed to work and subtle errors will persist" ✅[^cg] | "Some is possible, do at least something"; static tools often have many false positives and run-time tools often have a significant cost |
| CP.3: minimize explicit sharing of writable data | minimize | If you do not share writable data, you cannot have a data race; less sharing also means less waiting on locks ✅[^cg] | ??? |
| CP.4: think in terms of tasks, rather than threads | think | A thread is an implementation concept; a task is an application notion, and application concepts are easier to reason about ✅[^cg] | ??? |
| CP.8: don't try to use `volatile` for synchronization | don't | `volatile` does not provide atomicity, does not synchronize between threads and does not prevent instruction reordering. Alternative: atomic types, or a mutex for more complicated cases ✅[^cg] | none stated |
| CP.9: whenever feasible use tools to validate your concurrent code | use (whenever feasible) | Compile-time checking, run-time checks and testing are less effective at finding concurrency errors than errors in sequential code. The rule names static thread-safety annotations (Clang and some older GCC versions) and Clang's Thread Sanitizer ✅[^cg] | The application builder chooses which support tools are valuable |

### Core Guidelines: threads and locks (CP.20 to CP.50)

| Rule | Strength | Stated reason | Enforcement the guide states |
|---|---|---|---|
| CP.20: use RAII, never plain `lock()`/`unlock()` | never | Avoids errors from unreleased locks ✅[^cg] | Flag calls of member `lock()` and `unlock()`. ??? |
| CP.21: use `std::lock()` or `std::scoped_lock` to acquire multiple mutexes | use | To avoid deadlocks on multiple mutexes; the example calls `scoped_lock` "better, but C++17 only" ✅[^cg] | Detect the acquisition of multiple mutexes: undecidable in general, easy for common simple cases |
| CP.22: never call unknown code while holding a lock (for example a callback) | never | If you do not know what a piece of code does, you risk deadlock ✅[^cg] | Flag calling a virtual function, or a callback, with a non-recursive mutex held |
| CP.23: think of a joining thread as a scoped container | think | If a thread joins, pointers to objects in the thread's scope and its enclosing scopes can be passed safely ✅[^cg] | Ensure `joining_thread`s don't `detach()`; then the usual lifetime and ownership enforcement applies |
| CP.24: think of a thread as a global container | think | If a thread is detached, only pointers to static and free-store objects can be passed safely; even static objects might race with their destruction at program end ✅[^cg] | Flag attempts to pass local variables to a thread that might `detach()` |
| CP.25: prefer `gsl::joining_thread` over `std::thread` | prefer | A `joining_thread` joins at the end of its scope; detached threads are hard to monitor ✅[^cg] | Flag uses of `std::thread`; suggest `gsl::joining_thread` or C++20 `std::jthread`; warn if it is not obvious whether a thread joins or detaches |
| CP.26: don't `detach()` a thread | don't | Detaching makes it harder to monitor and communicate with the thread, and harder (though not impossible) to ensure it completed as expected ✅[^cg] | Flag `detach()` |
| CP.31: pass small amounts of data between threads by value, rather than by reference or pointer | pass by value | A small amount of data is cheaper to copy than to share with a locking mechanism; copying gives unique ownership and removes the possibility of data races. The guide adds that defining "small amount" precisely is impossible ✅[^cg] | ??? |
| CP.32: to share ownership between unrelated threads use `shared_ptr` | use | For unrelated threads that share free-store memory that must be deleted, a `shared_ptr` (or equivalent) is the only safe way to ensure proper deletion ✅[^cg] | ??? |
| CP.40: minimize context switching | minimize | "Context switches are expensive." The example is "???" ✅[^cg] | ??? |
| CP.41: minimize thread creation and destruction | minimize | Thread creation is expensive; if the system has a good thread pool or message queue, use it ✅[^cg] | ??? |
| CP.42: don't wait without a condition | don't | A wait without a condition can miss a wakeup, or wake up only to find there is no work ✅[^cg] | Flag all waits without conditions |
| CP.43: minimize time spent in a critical section | minimize | The less time a mutex is held, the less chance another thread has to wait; thread suspension and resumption are expensive ✅[^cg] | Impossible in general. Flag "naked" `lock()` and `unlock()` |
| CP.44: remember to name your `lock_guard`s and `unique_lock`s | remember | An unnamed local object is a temporary that immediately goes out of scope ✅[^cg] | Flag all unnamed `lock_guard`s and `unique_lock`s |
| CP.50: define a mutex together with the data it guards; use `synchronized_value<T>` where possible | define / use where possible | It should be obvious to a reader that the data is guarded and how; this lowers the chance of locking the wrong mutex or none ✅[^cg] | "??? Possible?" |

### Core Guidelines: coroutines, message passing, lock-free and others (CP.51 to CP.201)

| Rule | Strength | Stated reason | Enforcement the guide states |
|---|---|---|---|
| CP.51: do not use capturing lambdas that are coroutines | do not | Captured variables are accessed as freed memory after the first suspension point, even for reference-counted smart pointers and copyable types ✅[^cg] | Flag a lambda that is a coroutine and has a non-empty capture list |
| CP.52: do not hold locks or other synchronization primitives across suspension points | do not | A significant risk of deadlock; and if the coroutine completes on a different thread from the one that acquired the lock, that is undefined behaviour ✅[^cg] | Flag all lock guards that are not destructed before a coroutine suspends |
| CP.53: parameters to coroutines should not be passed by reference | should not | After the first suspension point the synchronous part has returned, so parameters passed by reference are dangling ✅[^cg] | Flag all reference parameters to a coroutine |
| CP.60: use a `future` to return a value from a concurrent task | use | A future keeps the usual function-call return semantics; there is no explicit locking, and both value return and exception return are handled simply. Example and note are "???" ✅[^cg] | ??? |
| CP.61: use `async()` to spawn concurrent tasks | use | Avoid raw threads and raw promises where possible. The guide adds that `std::async` "is not perfect": it does not use a thread pool, so it might fail from resource exhaustion; even then, prefer your own future-returning factory function over raw promises ✅[^cg] | ??? |
| CP.100: don't use lock-free programming unless you absolutely have to | don't, unless you absolutely have to | It is error-prone and needs expert-level knowledge of language features, machine architecture and data structures. Exception: atomic variables used with the default sequentially consistent memory model (`memory_order_seq_cst`). Alternative: lock-free data structures from a library ✅[^cg] | none stated |
| CP.101: distrust your hardware/compiler combination | distrust | The low-level hardware interfaces used by lock-free code are among the hardest to implement well and have the most subtle portability problems ✅[^cg] | Have strong rules for re-testing after any change in hardware, operating system, compiler and libraries |
| CP.102: carefully study the literature | study | Apart from atomics and a few other standard patterns, lock-free programming is an expert-only topic: "Become an expert before shipping lock-free code for others to use" ✅[^cg] | none stated (a reading list follows) |
| CP.110: do not write your own double-checked locking for initialization | do not | Since C++11, static local variables are initialized in a thread-safe way; `std::call_once` achieves the same. Use either instead ✅[^cg] | "??? Is it possible to detect the idiom?" |
| CP.111: use a conventional pattern if you really need double-checked locking | use | Double-checked locking is easy to get wrong ✅[^cg] | "??? Is it possible to detect the idiom?" |
| CP.200: use `volatile` only to talk to non-C++ memory | only | `volatile` refers to objects shared with non-C++ code or hardware that does not follow the C++ memory model ✅[^cg] | Flag `volatile T` local and data members: `atomic<T>` was almost certainly intended |
| CP.201: "??? Signals" | placeholder | The title is a placeholder; the body is one note that it might be worth reminding how little is async-signal-safe ✅[^cg] | none |

### Core Guidelines: placeholder subsections

| Subsection | What the saved page holds |
|---|---|
| CP.par: Parallelism | The rule summary is "???" twice, then two unnumbered items: prefer the standard-library parallel algorithms where appropriate, and use algorithms designed for parallelism ✅[^cg] |
| CP.vec: Vectorization | A short description, then a rule summary of "???" twice; no numbered rule ✅[^cg] |
| CP.mess: Message passing | CP.60 and CP.61, then unnumbered items "message queues" and "messaging libraries" and two open "???" questions about `std::async` ✅[^cg] |
| CP.free: Lock-free programming | CP.100 to CP.111; three unnumbered items sit between CP.102 and CP.110 (how and when to use atomics, avoid starvation, use a lock-free data structure rather than hand-crafting one), and one follows CP.111 (how and when to compare and swap) ✅[^cg] |

### Google C++ Style Guide: rules that mention threads

| Rule | Strength | Stated reason | Enforcement the guide names |
|---|---|---|---|
| `thread_local` variables at class or namespace scope are initialized with a true compile-time constant (no dynamic initialization) | must | Outside a function they are subject to the same initialization-order issues as static variables ✅[^google] | They must be annotated with `constinit` (or `constexpr`, which "should be rare") |
| `thread_local` over other mechanisms for defining thread-local data | prefer / should be preferred | Thread-local data is inherently safe from races, and `thread_local` is the only standard-supported way of creating it ✅[^google] | none stated |
| For `thread_local` variables, trivial types, or types that provably run no user-provided code at destruction | prefer | They are destroyed whenever a thread exits; a destructor that refers to an already-destroyed `thread_local` gives a hard-to-diagnose use-after-free ✅[^google] | none stated; the guide says the property "is hard to enforce" |
| Objects with static storage duration are forbidden unless trivially destructible | forbidden unless | Among the reasons: threads not joined at exit may access such objects after their destructor has run ✅[^google] | none stated; rule of thumb: the declaration, taken alone, could be `constexpr` |
| All of a class's `const` operations are safe to invoke concurrently with each other; otherwise the class is clearly documented as "thread-unsafe" | should / must | The guide states it among its `const` rules and gives no separate reason there ✅[^google] | none stated |
| A class comment documents the synchronization assumptions the class makes; for a class used from multiple threads, take extra care to document the rules and invariants | document | So the reader knows how and when to use the class ✅[^google] | none stated |

### Abseil synchronization guide: `absl::Mutex` advice

| Advice | Strength | Stated reason | Check the guide names |
|---|---|---|---|
| `absl::Mutex` instead of `std::mutex` | "within Google, we use"; for others "consider" | It adds conditional critical sections, built-in deadlock detection and reader-writer locking ✅[^absl] | none |
| Three client rules: a thread that acquires a `Mutex` later releases it; it does not release one it does not hold; it does not acquire an exclusive lock it already holds | must | To prevent concurrent access to the protected resource and to avoid deadlock; the mutex is not re-entrant ✅[^absl] | Deadlock detection (below) also reports a mutex released by a thread that does not hold it |
| The `MutexLock` wrapper, which acquires in its constructor and releases at scope exit (RAII) | offered ("to make … easier") | Forgetting to acquire and release locks often leads to errors ✅[^absl] | none |
| Conditional critical sections (`Condition`, `Mutex::Await()`, `Mutex::LockWhen()`) over separate condition variables (`CondVar`) | generally prefer | Separate condition variables have "proven to be error prone". Exception: in rare cases with threads waiting on distinctly different conditions, several `CondVar`s may be more efficient ✅[^absl] | none |
| With a `CondVar`: call `Signal()` or `SignalAll()` inside the critical section that makes the condition true | should | The guide calls the `while` loop around `Wait()` "mandatory", to recheck the condition after waking ✅[^absl] | none |
| Use a `Mutex` as a simple mutex first; add reader locks only when you know there is lock contention and writes are infrequent | recommend | Most locks are not contended enough for reader locks to matter, and a mistaken mutation inside a reader critical section "can lead to subtle race conditions" ✅[^absl] | none |
| Annotate every data object that needs a mutex with `GUARDED_BY` | should | The annotations name which mutex guards which variable, and the constraints are checked at compile time; the guide says the mechanism "is not foolproof" ✅[^absl] | Thread annotations in `base/thread_annotations.h` |
| When a thread can hold two mutexes at once, annotate one or both with `ACQUIRED_BEFORE` or `ACQUIRED_AFTER` | should | An inconsistent acquisition order may result in deadlock ✅[^absl] | Thread annotations; deadlock detection |
| Annotate or comment each routine with the mutexes that must and must not be held on entry | should; "We strongly recommend" | Implementers can edit a routine without reading its call sites, and callers can use it without reading its body ✅[^absl] | Thread annotations |
| Deadlock detection: on only in debug mode with the flag `-synch_deadlock_detection` non-zero (1 prints each lock-order error, 2 aborts on the first) | should not be enabled in production binaries | It "introduces significant overhead" ✅[^absl] | `Mutex::AssertHeld()` and `Mutex::AssertReaderHeld()`, not recommended for production code |
| Atomic operations | should avoid | The rules for applying them properly "are quite complicated" ✅[^absl] | none |
| `absl::call_once()` for one-time initialization in a multi-threaded process | offered | Runs the function at most once across all threads; other callers wait for it to finish ✅[^absl] | none |

### Tool: ThreadSanitizer

| Item | What the tool's own page states |
|---|---|
| What it detects | Data races; it is a compiler instrumentation module plus a run-time library ✅[^tsan] |
| Flag | Compile and link with `-fsanitize=thread`; add `-O1` or higher for reasonable performance and `-g` for file names and line numbers in warnings ✅[^tsan] |
| Slowdown | Typically about 5x to 15x ✅[^tsan] |
| Memory overhead | Typically about 5x to 10x; at default settings 5x plus 1 MB per thread, with 3x (less accurate) and 9x (more accurate) settings available ✅[^tsan] |
| Supported platforms | Android aarch64, x86_64; Darwin arm64, x86_64; FreeBSD; Linux aarch64, x86_64, powerpc64, powerpc64le; NetBSD. Support for 32-bit platforms "is problematic and is not planned" ✅[^tsan] |
| Limit: partial instrumentation | It generally requires all code to be compiled with the flag; with uninstrumented code (such as pre-compiled dynamic libraries) it may miss races or report false positives ✅[^tsan] |
| Limit: linking | Static linking of libc or libstdc++ is not supported, and non-position-independent executables are not supported ✅[^tsan] |
| Limit: address space | It maps (but does not reserve) a lot of virtual address space, so tools like `ulimit` may not work as expected; on Linux, disabling ASLR may make it fail to allocate shadow memory ✅[^tsan] |
| Status and production use | "ThreadSanitizer is in beta stage"; its runtime is not meant to be linked against production executables ✅[^tsan] |
| Run-time flags | Set in the `TSAN_OPTIONS` environment variable; `detect_deadlocks` defaults to true, and the default exit code on an error is 66 ✅[^tsan] |
| Turning it off for one function | The function attribute `no_sanitize("thread")` disables instrumentation of plain (non-atomic) loads and stores in that function ✅[^tsan] |
| GCC's ThreadSanitizer | GCC's manual says ThreadSanitizer does not support `std::atomic_thread_fence` and can report false positives; `-Wno-tsan` disables the warning about such unsupported features ✅[^gcc] |

### Tool: Clang Thread Safety Analysis

| Item | What the tool's own page states |
|---|---|
| What it is | A C++ language extension that warns about potential race conditions; completely static (compile time), with no run-time overhead ✅[^tsa] |
| Flag | `-Wthread-safety`, an umbrella for `-Wthread-safety-attributes`, `-analysis`, `-precise`, `-reference` and `-pointer`; `-Wthread-safety-negative` and `-Wthread-safety-beta` are off by default ✅[^tsa] |
| Macros | The attributes do not affect generated code or run-time behaviour; users are "strongly advised" to define macros for them, and the page's `mutex.h` gives example definitions ✅[^tsa] |
| `GUARDED_BY(mu)` | On a data member: the member is protected by the capability; reads need shared access, writes need exclusive access. `PT_GUARDED_BY` protects the data a pointer or smart pointer points to ✅[^tsa] |
| `REQUIRES(mu)`, `REQUIRES_SHARED(mu)` | The calling thread must hold the capability (exclusively for `REQUIRES`) on entry and still hold it on exit. Earlier names: `EXCLUSIVE_LOCKS_REQUIRED`, `SHARED_LOCKS_REQUIRED` ✅[^tsa] |
| `ACQUIRE(mu)`, `RELEASE(mu)` | `ACQUIRE`: the capability must not be held on entry and is held on exit. `RELEASE`: it must be held on entry and is no longer held on exit ✅[^tsa] |
| `EXCLUDES(mu)` | The caller must not hold the capability; used to prevent deadlock. It is optional and "can easily produce false negatives". Earlier name: `LOCKS_EXCLUDED` ✅[^tsa] |
| `ACQUIRED_BEFORE`, `ACQUIRED_AFTER` | On mutex declarations: the order in which mutexes must be acquired, to prevent deadlock ✅[^tsa] |
| `SCOPED_CAPABILITY` | On classes that do RAII-style locking: acquire in the constructor, release in the destructor ✅[^tsa] |
| `NO_THREAD_SAFETY_ANALYSIS` | Turns checking off for one function: an escape hatch for code that is deliberately thread-unsafe, or thread-safe but too complicated for the analysis ✅[^tsa] |
| Where attributes go | In the header: attributes in the `.cpp` file are not visible outside the translation unit, "which leads to false negatives and false positives" ✅[^tsa] |
| Limitation: lexical scope | A mutex must be declared before it is used in an attribute (use before declaration is fine within a single class) ✅[^tsa] |
| Limitation: private mutexes | Attributes follow C++ access rules, so a private mutex can leak into the public interface of a class ✅[^tsa] |
| Limitation: no conditionally held locks | The analysis must know at every program point whether a lock is held; code where a lock might be held gives spurious warnings ✅[^tsa] |
| Limitation: constructors and destructors | No checking inside them; each is treated as if annotated `NO_THREAD_SAFETY_ANALYSIS` ✅[^tsa] |
| Limitation: no inlining | The analysis is strictly intra-procedural and relies only on a function's declared attributes ✅[^tsa] |
| Limitation: no alias analysis | Pointer aliases are not tracked, so two pointers to the same mutex can give false positives ✅[^tsa] |

## Lookup notes
- **ThreadSanitizer cost is stated two ways.** Clang's own page says about 5x to 15x slowdown and 5x to 10x memory ✅[^tsan]. Core Guidelines CP.9 says "memory (5-10x in most cases) and CPU slowdown (2-20x)" ✅[^cg]. The Catalog uses Clang's figures because the page belongs to the tool's own project; quote the source you actually rely on.
- **What a ThreadSanitizer run proves.** CP.9 says a reported problem is effectively always an actual data race, but the tool "can only identify races seen in a given execution", and recommends it for integration tests, canary pushes and unit tests that use multiple threads ✅[^cg].
- **What static annotations miss.** CP.9 says static annotation can present false negatives: cases that should have been caught but were allowed ✅[^cg].
- **Open question within one source: when Abseil's deadlock detector is on.** One paragraph says it is enabled by default in most non-opt build modes; the Deadlock Detection section says it is enabled only in debug mode with `-synch_deadlock_detection` non-zero ✅[^absl]. Both can hold if the flag defaults to non-zero in debug builds, but the page does not give the flag's default. Check your build before relying on it.
- **Old and new annotation names.** The Abseil guide writes `EXCLUSIVE_LOCKS_REQUIRED`, `SHARED_LOCKS_REQUIRED` and `LOCKS_EXCLUDED` ✅[^absl]; Clang's page lists those as the previous names of `REQUIRES`, `REQUIRES_SHARED` and `EXCLUDES` ✅[^tsa].
- **⚖️ open conflict: plain lock and unlock (both Rank 1).** CP.20 says never use plain `lock()`/`unlock()` ✅[^cg]. The Abseil guide says its client rules are best followed by bracketing a region with matching `Lock()` and `Unlock()` calls in the same procedure, and adds that much Google code uses `MutexLock` ✅[^absl]. Neither source comments on the other; each rule binds only its own project's code.
- **⚖️ open conflict: atomics (both Rank 1).** CP.100's exception says atomic variables can be used "simply and safely" with the default sequentially consistent memory model ✅[^cg]; the Abseil guide lists the complicated rules for atomics as a reason "you should avoid atomics" ✅[^absl].
- **Waiting on a condition: two answers to the same risk.** CP.42 says do not wait without a condition ✅[^cg]; Abseil generally prefers `Condition` so that the client writes neither the `while` loop nor the `Signal()` call ✅[^absl].
- **A "???" enforcement is not "no tool exists".** The saved clang-tidy check list contains checks named `cppcoreguidelines-avoid-capturing-lambda-coroutines`, `cppcoreguidelines-avoid-reference-coroutine-parameters`, `cppcoreguidelines-no-suspend-with-lock`, `modernize-use-scoped-lock`, `bugprone-unused-raii`, `bugprone-spuriously-wake-up-functions` and `concurrency-mt-unsafe` ✅[^tidy]. The list page gives names only; which CP rule each check enforces is not stated there, so read the check's own page before citing it as the enforcement of a rule.
- **Standard-library names, from a community wiki (Rank 5).** cppreference lists `std::jthread` as C++20, "`std::thread` with support for auto-joining and cancellation", and `std::scoped_lock` as C++17, a "deadlock-avoiding RAII wrapper for multiple mutexes" ✅[^cppref]. These match the versions CP.25 and CP.21 give.

## Takeaways
- Cite a Core Guidelines concurrency rule with its id and its own verb: "never" (CP.20, CP.22), "don't" (CP.8, CP.26, CP.42, CP.100) and "prefer" (CP.25) are not the same strength. [rule-candidate]
- Before promising automated enforcement of a CP rule, read its Enforcement paragraph: the Enforcement column of the Catalog shows which rules have "???" there.
- Run ThreadSanitizer on tests that use several threads, with every library instrumented, and keep its runtime out of production executables. [rule-candidate]
- Put thread-safety attributes in headers and expect false positives around conditionally held locks and aliased mutexes.
- Treat Google's `thread_local` rules and Abseil's `absl::Mutex` advice as those projects' choices, each with its stated reason.

## Verification status
- Verified: 106 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, living. Rank 1. Backs: Summary; Scope; Catalog, all CP rules and placeholder subsections; Lookup notes. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Summary; Catalog, Google rules. [^google]
- [Synchronization Library](https://abseil.io/docs/cpp/guides/synchronization) — Abseil (Google), living. Rank 1. Backs: Summary; Scope; Catalog, Abseil advice; Lookup notes. [^absl]
- [ThreadSanitizer](https://clang.llvm.org/docs/ThreadSanitizer.html) — LLVM Project, Clang documentation, living. Rank 1. Backs: Summary; Catalog, ThreadSanitizer; Lookup notes. [^tsan]
- [Thread Safety Analysis](https://clang.llvm.org/docs/ThreadSafetyAnalysis.html) — LLVM Project, Clang documentation, living. Rank 1. Backs: Summary; Catalog, Thread Safety Analysis; Lookup notes. [^tsa]
- [Options to Request or Suppress Warnings](https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html) — GCC, Free Software Foundation, living. Rank 1. Backs: Catalog, ThreadSanitizer (`-Wno-tsan`). [^gcc]
- [clang-tidy: Clang-Tidy Checks](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — LLVM Project, Extra Clang Tools documentation, living. Rank 1. Backs: Lookup notes, check names. [^tidy]
- [Concurrency support library](https://en.cppreference.com/w/cpp/thread) — cppreference.com (community wiki), living. Rank 5. Backs: Lookup notes, standard-library names. [^cppref]
- `research/cpp/sources-2026-12-09/cache/` — the saved text of the pages above, read on 2026-12-09.

## Related
- [data-races-and-shared-state.md](data-races-and-shared-state.md) — the model behind these rules and the common misconceptions.
- [protect-shared-state-with-a-mutex.md](protect-shared-state-with-a-mutex.md) — the steps for guarding one piece of shared state.
- [Concurrency subtopic](index.md) and [C++ best practices and style guides](../index.md).
- [Resource management](../resource-management/index.md) — RAII and `shared_ptr`, which CP.20 and CP.32 rely on.
- [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — the other sanitizers.
- [Style guides](../style-guides/index.md) — how the Core Guidelines, the Google guide and clang-tidy relate.
