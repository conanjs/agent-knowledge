---
schema: knowledge-doc/v1
type: concept
topic: cpp/concurrency
status: verified
applies-to: ["C++ working draft, [intro.races], as read on 2026-12-09", "C++ Core Guidelines dated Jun 14, 2026", "Google C++ Style Guide, Abseil synchronization guide, Clang documentation and cppreference as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, concurrency, data-race, undefined-behavior, mutex, raii, volatile, atomic, thread-local, core-guidelines]
ranked-sources: true
---

# Data races and shared state in C++

## Summary
**TL;DR:** In C++ a data race is not a "stale read": the working draft says any data race results in undefined behaviour (UB) ✅[^draft], and the C++ Core Guidelines' rule CP.2 ("Avoid data races") gives the reason that otherwise "nothing is guaranteed to work" ✅[^cg]. The Core Guidelines' model is to assume multi-threaded use (CP.1), share as little writable data as possible (CP.3), and guard what is shared with a mutex held through a resource acquisition is initialization (RAII) lock (CP.20) ✅[^cg].
**Use this when:** you review or write C++ code where two threads can reach the same object, or you must explain why `volatile`, "it is only a counter" or "`shared_ptr` is thread-safe" is not an answer.
**Not this doc:** the rule-by-rule catalog and the standard facilities → [concurrency-rules-and-facilities.md](concurrency-rules-and-facilities.md); the steps to add a mutex → [protect-shared-state-with-a-mutex.md](protect-shared-state-with-a-mutex.md); data races in Go, Rust, Python and TypeScript → [shared state and data races](../../concurrency/shared-state-and-data-races.md); slow but correct sharing of a cache line → [false sharing](../../performance/hardware/false-sharing.md).

## Problem
Code that is correct with one thread can break when a second thread arrives. The Core Guidelines show a function that caches its last result in two `static` variables: it "works perfectly in a single-threaded environment", and in a multi-threaded one the two statics result in data races and thus undefined behaviour ✅[^cg].

Three things make this hard:

- **It is not visible at the call site.** CP.2 notes that local static variables are a common source of data races, and shows a race on data that lives on the stack ✅[^cg].
- **The result is not bounded.** CP.2 shows a `switch` on a variable another thread can change: a compiler that does not know the variable can change most likely builds a jump table with five entries, and a value outside the range makes execution jump to an address that could be anywhere in the program ✅[^cg].
- **Testing finds it late.** CP.9 says compile-time checking, run-time checks and testing are less effective at finding concurrency errors than at finding errors in sequential code ✅[^cg].

## Mental model
**Analogy:** a paper ledger shared by several clerks, kept in a drawer with one key. The key guards the ledger (the data), not the act of writing (the code): any clerk who wants to read or change a line takes the key first, by whatever route they came. C++ adds one twist: the compiler is like a planner who arranges each clerk's work on the promise that nobody touches the ledger without the key. If one clerk breaks the promise, the plan itself is void, so the damage is not limited to one wrong line.

**The term "memory location"** is the unit a race is counted in. cppreference defines it as the storage of a scalar object that is not a bit-field, or the largest contiguous sequence of bit-fields of non-zero length ✅[^cppref-mm].

**Artifact:** the smallest racy function, quoted from CP.2 ✅[^cg]:

```cpp
int get_id()
{
    static int id = 1;
    return id++;   // read, add, write back: three steps on one shared memory location
}
```

The comment is added here. CP.2 calls the increment "an example of a data race" ✅[^cg].

## How it works

**The definition, in three layers of the working draft:**

1. **Conflict.** Two expression evaluations conflict if one of them modifies a memory location, or starts or ends the lifetime of an object in it, and the other reads or modifies the same memory location, or starts or ends the lifetime of an object whose storage overlaps it ✅[^draft].
2. **Potentially concurrent.** Two actions are potentially concurrent if different threads perform them (a second case covers signal handlers) ✅[^draft].
3. **Data race.** An execution contains a data race if it contains two potentially concurrent conflicting actions, at least one of which is not atomic, and neither happens before the other, except for a special case for signal handlers (see Edge cases). "Any such data race results in undefined behavior" ✅[^draft].

The Core Guidelines give the same idea "in a nutshell": two threads can access the same object concurrently without synchronization, and at least one is a writer, meaning it performs a non-`const` operation ✅[^cg].

**"Happens before"** is the ordering that removes a race. Evaluation A happens before B if A is sequenced before B, or A synchronizes with B, or the relation holds through a third evaluation ✅[^draft]. The library specially identifies a number of atomic operations and operations on mutexes as synchronization operations ✅[^draft].

**How a mutex creates that order (4 actors):**

- **Thread A** — its job: change the shared data, via a lock on the mutex.
- **Thread B** — its job: read or change the same data, via a lock on the same mutex.
- **The mutex** — its job: put every lock and unlock into one order, via its acquire and release operations.
- **The shared data** — its job: hold the state and its invariant, via one or more memory locations.

```
Thread A:  lock(m) ── write data ── unlock(m)
                                        │  release ... synchronizes with ... acquire
                                        ▼
Thread B:                            lock(m) ── read data ── unlock(m)
```

1. Thread A (lock): acquires the mutex. A note in the draft says a call that acquires a mutex performs an acquire operation on the locations comprising the mutex, and a call that releases it performs a release operation on the same locations ✅[^draft].
2. Thread A (write, then unlock): the write is sequenced before the unlock in A's own thread.
3. The mutex (ordering): all operations on a given mutex occur in a single total order, and each acquisition "reads the value written" by the last release ✅[^draft].
4. Thread B (lock, then read): informally, a release operation forces prior side effects on other memory locations to become visible to threads that later perform an acquire operation on the same mutex ✅[^draft]. A's write now happens before B's read, so the definition of a data race no longer matches.

The payoff the draft states: a program that correctly uses mutexes and `memory_order::seq_cst` atomic operations to prevent all data races, and uses no other synchronization operations, behaves as if its threads' operations were simply interleaved. This is called sequential consistency, and it applies only to data-race-free programs ✅[^draft].

**What a mutex protects: data, not code.** CP.50 says to define a mutex together with the data it guards, because it should be obvious to a reader that the data is guarded and how; this lowers the chance of locking the wrong mutex or none ✅[^cg]. Abseil's guide uses the same framing: data structures manipulated under a mutex, and their invariants, are said to be protected by the mutex ✅[^absl]. Clang's Thread Safety Analysis turns the framing into an attribute: `GUARDED_BY` on a data member declares that the member is protected by the given capability ✅[^tsa].

**Why the lock is an RAII object.** CP.20 is "Use RAII, never plain `lock()`/`unlock()`"; its reason is that this avoids nasty errors from unreleased locks, because sooner or later someone forgets the `unlock()`, adds a `return`, or throws an exception ✅[^cg].

**The Core Guidelines' model around the definition:**

| Rule | What it says | Stated reason |
|---|---|---|
| CP.1 | Assume that your code will run as part of a multi-threaded program | It is hard to be certain concurrency is not used now or will not be later; code gets reused. The rule applies most urgently to library code and least urgently to stand-alone applications ✅[^cg] |
| CP.2 | Avoid data races | "Unless you do, nothing is guaranteed to work and subtle errors will persist" ✅[^cg] |
| CP.3 | Minimize explicit sharing of writable data | If you don't share writable data, you can't have a data race; less sharing also means less chance to forget to synchronize and less waiting on a lock ✅[^cg] |
| CP.4 | Think in terms of tasks, rather than threads | A thread is an implementation concept; a task is an application notion, and application concepts are easier to reason about ✅[^cg] |
| CP.8 | Don't try to use `volatile` for synchronization | In C++ `volatile` does not provide atomicity, does not synchronize between threads and does not prevent instruction reordering ✅[^cg] |
| CP.9 | Whenever feasible use tools to validate your concurrent code | Subtle concurrency errors can have dramatically bad effects, including memory corruption, deadlocks and security vulnerabilities ✅[^cg] |

CP.3 adds that immutable data can be shared safely and efficiently with no locking: "You can't have a data race on a constant" ✅[^cg]. The full catalog, with enforcement and tool checks, is in [concurrency-rules-and-facilities.md](concurrency-rules-and-facilities.md).

**What Abseil's guide adds, as Abseil's advice:**

- Four ways to deal with memory access issues: make the shared resource private or read-only, turn access into message passing with copies, lock access, or use atomic operations. On the last one it says the rules for applying atomics properly are quite complicated, "which is one of many reasons you should avoid atomics" ✅[^absl].
- A mutex guards an invariant, not only single writes: the programmer is required to re-establish the invariant before releasing the mutex, and a thread that does not hold the mutex cannot assume the invariant is true ✅[^absl].
- Clients of `absl::Mutex` must obey three rules: each acquire is later followed by a release; a thread may not release a mutex it does not hold; a thread may not acquire an exclusive lock on a mutex it already holds ✅[^absl].
- Its `MutexLock` wrapper uses RAII to acquire the mutex and release it automatically when it goes out of scope ✅[^absl].

**What the Google C++ Style Guide adds, as Google's rule, about `thread_local`:** the guide says to prefer `thread_local` over other ways of defining thread-local data, and that a `thread_local` variable at class or namespace scope must be initialized with a true compile-time constant and must be annotated with `constinit` (or `constexpr`, which should be rare) ✅[^google]. Its stated benefit is that thread-local data is inherently safe from races, because only one thread can ordinarily access it ✅[^google]. CP.1 lists marking state `thread_local` instead of `static` as one of several ways to make such code thread-safe ✅[^cg].

## Worked example
One trace of `get_id()` from the Mental model, with the example's own start value `id = 1`. It follows the second failure CP.2 describes: threads A and B load `id` and increment it simultaneously, and both get the same ID ✅[^cg]. Illustrative, not run; because the behaviour is undefined, this is one possible outcome and not a guaranteed one.

| Step | Thread A | Thread B | `id` in memory |
|---|---|---|---|
| 1 | loads `id` → 1 | | 1 |
| 2 | | loads `id` → 1 | 1 |
| 3 | stores 2, returns 1 | | 2 |
| 4 | | stores 2, returns 1 | 2 |

Two callers hold ID 1, and two calls advanced the counter by only one. CP.2's first failure is worse: A is switched out after its load, other threads create hundreds of IDs, and A then writes back its old read plus one ✅[^cg].

Against the definition: both threads modify the memory location of `id`, different threads perform the two actions, neither action is atomic, and nothing orders them. That is a data race, so the behaviour is undefined ✅[^draft].

**Fix A, a mutex defined next to the data and held by an RAII lock (CP.50, CP.20).** Illustrative, not run:

```cpp
#include <mutex>

int get_id()
{
    static std::mutex m;   // guards id
    static int id = 1;
    std::scoped_lock lock{m};
    return id++;           // one thread at a time; unlocked on every exit path
}
```

**Fix B, an atomic.** CP.8 shows the same repair on a counter: with `atomic<int>` the operation is atomic, rather than a read-increment-write sequence where another thread can get in between ✅[^cg]. Illustrative, not run:

```cpp
#include <atomic>

int get_id()
{
    static std::atomic<int> id{1};
    return id++;
}
```

CP.8's advice on choosing: use atomic types where another language would use `volatile`, and use a mutex for more complicated examples ✅[^cg]. The steps for Fix A on a real class are in [protect-shared-state-with-a-mutex.md](protect-shared-state-with-a-mutex.md).

## Edge cases

| Case | What happens | Why |
|---|---|---|
| Misconception: "`volatile` makes it thread-safe" | The data race is still there | CP.8: `volatile` "simply has nothing to do with concurrency" in C++; CP.200 keeps it for memory shared with non-C++ code or hardware that does not follow the C++ memory model ✅[^cg] |
| Misconception: "a race only gives a stale value" | Any outcome is permitted, including a wild jump | The draft makes every data race undefined behaviour, and notes that most single-threaded program transformations stay possible exactly because a program that would notice them has undefined behaviour ✅[^draft]. CP.2: "all bets are off", and the stray jump can be a security risk ✅[^cg] |
| Misconception: "make each variable atomic and the structure is thread-safe" | No data race, yet the logic can still be wrong | Abseil's example: two counters that are each thread-safe, where one thread assumes the first was updated because it saw the second; unless the operations are also synchronization operations, that check may fail ✅[^absl]. An invariant such as `a + b == 0` holds only on state observed within a single critical section ✅[^absl] |
| Misconception: "double-checked locking works with a `volatile` flag instead of an atomic" | The first, unlocked check is not thread-safe | CP.111: `volatile` does not make the first check thread-safe; its good example makes the flag `atomic<bool>` ✅[^cg]. CP.110 says not to write your own double-checked locking for initialization: since C++11 static local variables are initialized in a thread-safe way, and `std::call_once` serves the same purpose ✅[^cg] |
| Misconception: "`shared_ptr` is thread-safe, so the object is" | Only the pointer's own bookkeeping is covered | cppreference words the guarantee for `shared_ptr` member functions called on different `shared_ptr` objects, even when they are copies sharing ownership; unsynchronized access to the same `shared_ptr` object through a non-const member function is a data race ✅[^cppref-sp]. The managed object follows the ordinary rule above |
| Writing the same value that is already there | Still a conflict | A draft note: a modification can conflict even if it does not alter the value of any bits ✅[^draft] |
| Two threads write neighbouring bit-fields | They can share one memory location, so they conflict | In cppreference's example the adjacent bit-fields `b` and `c` are one memory location, while a `char` member next to them is another ✅[^cppref-mm] |
| Two threads write different members in separate memory locations | No conflict by definition | A draft note says compiler transformations that introduce assignments to a potentially shared memory location that the abstract machine would not modify are generally precluded, including a member assignment that overwrites adjacent members in separate memory locations ✅[^draft]. It can still be slow: see [false sharing](../../performance/hardware/false-sharing.md) |
| Relaxed atomic operations | No data race, but no ordering either | A draft note: "relaxed" atomic operations are not synchronization operations even though they cannot contribute to data races ✅[^draft]. CP.100 says atomics can be used simply and safely as long as you use the default, sequentially consistent `memory_order_seq_cst` ✅[^cg] |
| Code "known" never to run multi-threaded | CP.1's stated exception, with a warning | Such code has often ended up in a multi-threaded program years later; it should be clearly labelled and ideally come with compile-time or run-time enforcement ✅[^cg] |
| `volatile std::sig_atomic_t` and a signal handler | Two accesses to the same non-bit-field object of that type are not a data race if both occur in the same thread, even if one or more occurs in a signal handler | The draft's special case for signal handlers ✅[^draft] |

## Trade-offs

| Option | Gains | Costs |
|---|---|---|
| Do not share: locals, values, immutable data (CP.3) | No data race is possible on unshared or constant data, and there is no lock to wait on ✅[^cg] | In CP.1's refactoring the concern is delegated upward to the caller, who decides how many instances exist ✅[^cg] |
| `thread_local` | Inherently safe from races ✅[^google] | Google's listed drawbacks: effectively global variables with all their drawbacks other than lack of thread-safety; memory scales with the number of running threads in the worst case; use-after-free during thread exit when destructors are complex ✅[^google] |
| Mutex with an RAII lock | Protects data together with its invariants ✅[^absl] | Waiting on a lock (CP.3) ✅[^cg]; `absl::Mutex`, like `std::mutex`, is not re-entrant, so re-acquiring a held mutex self-deadlocks ✅[^absl] |
| Atomics | A single operation becomes atomic (CP.8) ✅[^cg] | CP.100: lock-free programming is error-prone and requires expert-level knowledge; don't use it unless you absolutely have to ✅[^cg]. Abseil: avoid atomics ✅[^absl] |
| Static checking (Clang Thread Safety Analysis) | Completely static, with no run-time overhead ✅[^tsa] | CP.9: like many static tools it can present false negatives ✅[^cg] |
| Dynamic checking (ThreadSanitizer) | CP.9: a reported problem is effectively always an actual data race ✅[^cg] | It only identifies races seen in a given execution ✅[^cg]. Clang's own page gives a typical slowdown of about 5x-15x and memory overhead of about 5x-10x ✅[^tsan]; CP.9 quotes 5-10x memory in most cases and a 2-20x CPU slowdown ✅[^cg]. The two Rank 1 sources differ on the slowdown; this doc follows the tool's own page, the project's documentation, over CP.9's secondary quote |

## Takeaways
- Treat any unsynchronized access to shared data where at least one side writes as undefined behaviour, not as a tolerable glitch. [rule-candidate]
- First try not to share writable data (CP.3); share constants freely. [rule-candidate]
- Declare the mutex next to the data it guards (CP.50) and take it only through an RAII lock (CP.20). [rule-candidate]
- Never use `volatile` for synchronization (CP.8); use an atomic type where another language would use `volatile`, and a mutex for more complicated cases. [rule-candidate]
- Do not write your own double-checked locking for initialization (CP.110); use a static local variable or `std::call_once`. [rule-candidate]
- Validate concurrent code with tools whenever feasible (CP.9); CP.2 notes that using multiple tools can catch more problems than a single one.

## Verification status
- Verified: 74 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ working draft: Data races \[intro.races\]](https://eel.is/c++draft/intro.races) — ISO C++ committee working draft, HTML rendering at eel.is, living. Rank 1. Backs: Summary; How it works, definition and mutex ordering; Worked example; Edge cases. [^draft]
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), 2026. Rank 1. Backs: CP.1, CP.2, CP.3, CP.4, CP.8, CP.9, CP.20, CP.50, CP.100, CP.110, CP.111, CP.200 in every section. [^cg]
- [Synchronization Library](https://abseil.io/docs/cpp/guides/synchronization) — Abseil (Google), living. Rank 1. Backs: How it works, Abseil's advice; Edge cases; Trade-offs. [^absl]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: How it works, `thread_local`; Trade-offs. [^google]
- [Thread Safety Analysis](https://clang.llvm.org/docs/ThreadSafetyAnalysis.html) — Clang (LLVM project), living. Rank 1. Backs: How it works, `GUARDED_BY`; Trade-offs. [^tsa]
- [ThreadSanitizer](https://clang.llvm.org/docs/ThreadSanitizer.html) — Clang (LLVM project), living. Rank 1. Backs: Trade-offs, overhead figures. [^tsan]
- [Memory model](https://en.cppreference.com/w/cpp/language/memory_model) — cppreference.com, living. Rank 3. Backs: Mental model, memory location; Edge cases, bit-fields. [^cppref-mm]
- [std::shared_ptr](https://en.cppreference.com/w/cpp/memory/shared_ptr) — cppreference.com, living. Rank 3. Backs: Edge cases, `shared_ptr`. [^cppref-sp]
- `research/cpp/sources-2026-12-09/` — the saved page texts these claims were checked against (`cache/`, and `extra/data-races-and-shared-state/` for the working draft).

## Related
- [Concurrency subtopic](index.md) and [C++ best practices and style guides](../index.md).
- [concurrency-rules-and-facilities.md](concurrency-rules-and-facilities.md) — the catalog of concurrency rules and standard facilities.
- [protect-shared-state-with-a-mutex.md](protect-shared-state-with-a-mutex.md) — the steps to guard one piece of shared state.
- [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — what undefined behaviour lets a compiler do, and the sanitizers.
- [Resource management](../resource-management/index.md) — RAII, the idiom behind lock guards.
- [Concurrency (language-neutral)](../../concurrency/index.md) and [shared state and data races](../../concurrency/shared-state-and-data-races.md) — the same problem in Go, Rust, Python and TypeScript.
- [Performance](../../performance/index.md) and [false sharing](../../performance/hardware/false-sharing.md) — when correctly separated data is still slow.
