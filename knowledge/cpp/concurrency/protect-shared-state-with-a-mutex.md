---
schema: knowledge-doc/v1
type: how-to
topic: cpp/concurrency
status: verified
applies-to: ["C++ Core Guidelines, Clang Thread Safety Analysis and ThreadSanitizer docs, Abseil synchronization guide, as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, concurrency, mutex, lock-guard, scoped-lock, condition-variable, deadlock, thread-safety-analysis, threadsanitizer, core-guidelines]
ranked-sources: true
---

# Protect shared state with a mutex

## Summary
**TL;DR:** Share as little writable data as you can, keep each mutex next to the data it guards, and lock only through named RAII (resource acquisition is initialization) guard objects, never plain `lock()`/`unlock()` ✅[^cg]. Then check the result twice: at compile time with Clang's Thread Safety Analysis (`-Wthread-safety`), which has no run-time overhead ✅[^tsa], and at run time with ThreadSanitizer (`-fsanitize=thread`), which detects data races at a typical 5x-15x slowdown ✅[^tsan].
**Use this when:** you add a mutex to a class, review code that locks one, chase a deadlock, or set up a build that checks locking.
**Not this doc:** what a data race is and why it is undefined behaviour → [data-races-and-shared-state.md](data-races-and-shared-state.md); the full list of concurrency rules and library facilities (threads, atomics, futures) → [concurrency-rules-and-facilities.md](concurrency-rules-and-facilities.md).

## Goal & prerequisites
**End state:** every piece of shared writable data has one mutex declared beside it, every lock is taken through a named guard object, the code compiles without `-Wthread-safety` warnings, and the tests run under ThreadSanitizer without a report.

**Prerequisites:**
- The C++ Core Guidelines' CP section ("Concurrency and parallelism"); the rule ids below (CP.3, CP.20 …) are its ids ✅[^cg].
- C++17 for `std::scoped_lock`; the Core Guidelines call that form "better, but C++17 only" ✅[^cg].
- Clang, for both checks. Thread Safety Analysis is a Clang C++ language extension ✅[^tsa]; its example macros erase the attributes when another compiler is used ✅[^tsa].
- A mutex type the analysis understands: it works with any threading library, but it "does require that the threading API be wrapped in classes and methods which have the appropriate annotations" ✅[^tsa]. The Clang page gives a `mutex.h` with such a `Mutex`, a `MutexLocker` guard and the macros ✅[^tsa].
- A platform ThreadSanitizer supports: Android, Darwin, FreeBSD, Linux or NetBSD (the page lists architectures for Android, Darwin and Linux; FreeBSD and NetBSD have none listed); support for 32-bit platforms "is problematic and is not planned" ✅[^tsan].

## Steps
1. **Decide what is shared, and reduce it (CP.3).** The rule is "Minimize explicit sharing of writable data"; its reason: "If you don't share writable data, you can't have a data race." ✅[^cg] Less sharing also means less chance to forget to synchronize and less chance to wait on a lock ✅[^cg]. Data that is immutable can be shared safely without locking: "You can't have a data race on a constant." ✅[^cg] Whatever is left after this step is what the mutex has to guard.
2. **Declare the mutex together with the data it guards, and say so (CP.50).** The rule: "Define a mutex together with the data it guards. Use `synchronized_value<T>` where possible" ✅[^cg]. Its reason: it "should be obvious to a reader that the data is to be guarded and how", which lowers the chance that the wrong mutex, or no mutex, is locked ✅[^cg]. Say it in a form the compiler checks: `GUARDED_BY` is an attribute on data members that declares the member is protected by the given capability (the analysis' word for a lock, most commonly a mutex) ✅[^tsa]. On a helper that expects its caller to hold the lock, put `REQUIRES`: the calling thread must have exclusive access on entry, and still have it on exit ✅[^tsa].
3. **Lock only through an RAII object (CP.20).** The rule: "Use RAII, never plain `lock()`/`unlock()`"; it avoids errors from unreleased locks, because sooner or later someone forgets the `unlock()`, places a `return` before it, or throws an exception ✅[^cg].
4. **Give the guard a name (CP.44).** "An unnamed local object is a temporary that immediately goes out of scope." ✅[^cg] In the guideline's example `lock_guard<mutex> {m2};` locks and at once unlocks `m2`, and `unique_lock<mutex>(m1);` declares a new local variable called `m1` and locks nothing ✅[^cg].
5. **Take several mutexes in one call (CP.21).** Use `std::lock()` or `std::scoped_lock` to acquire multiple mutexes, "to avoid deadlocks on multiple mutexes" ✅[^cg]. With `scoped_lock<mutex, mutex> lck(m1, m2);` in one thread and `(m2, m1)` in another, the two writers still disagree on the order, "but order no longer matters" ✅[^cg].
6. **Never call unknown code while holding a lock (CP.22).** The rule names a callback as the example; its reason: "If you don't know what a piece of code does, you are risking deadlock." ✅[^cg] The unknown function might call back into the locking function and deadlock on the same mutex, or lock a different mutex and not return in a reasonable time ✅[^cg].
7. **Wait on a condition variable only with a condition (CP.42).** "A wait without a condition can miss a wakeup or wake up simply to find that there is no work to do." ✅[^cg] Pass the predicate to `wait`, as the guideline's queue does with `cond.wait(lck, [this] { return !q.empty(); });` ✅[^cg].
8. **Keep the critical section short (CP.43).** The rule is "Minimize time spent in a critical section", because the less time a mutex is held, the less chance another thread has to wait, and suspending and resuming threads is expensive ✅[^cg]. Do it by adding a block around the part that needs the lock; calling `lock()` and `unlock()` by hand instead "compromises safety and violates the use RAII rule" ✅[^cg].
9. **Join the threads that use the data; do not detach them (CP.25, CP.26).** The Core Guidelines prefer `gsl::joining_thread` (GSL = Guidelines support library) over `std::thread`: it joins at the end of its scope, and detached threads are hard to monitor ✅[^cg]. Their enforcement note suggests `gsl::joining_thread` or C++20 `std::jthread` ✅[^cg]. CP.26 is "Don't `detach()` a thread": detaching makes it harder to monitor and communicate with the thread, and the usually superior alternative is to control its lifetime by placing it in a scope outside its point of creation ✅[^cg].

Steps 2, 3, 4, 7 and 8 in one class (illustrative, not run):
```cpp
#include <condition_variable>
#include <deque>
#include <mutex>

class JobQueue {
public:
    void push(int job) {
        std::lock_guard<std::mutex> lck{mtx_};      // steps 3, 4: a named RAII guard
        jobs_.push_back(job);
        ready_.notify_one();
    }
    int pop() {
        int job;
        {                                           // step 8: the block is the critical section
            std::unique_lock<std::mutex> lck{mtx_};
            ready_.wait(lck, [this] { return !jobs_.empty(); });   // step 7: wait with a condition
            job = jobs_.front();
            jobs_.pop_front();
        }
        return job;
    }
private:
    std::mutex mtx_;                  // step 2: guards jobs_
    std::condition_variable ready_;
    std::deque<int> jobs_;
};
```

Step 2 in the form the compiler checks, with the `Mutex`, `MutexLocker` and macros of the Clang page's `mutex.h` (illustrative, not run):
```cpp
#include "mutex.h"

class Counter {
public:
    void add(int n) { MutexLocker lck(&mu_); addLocked(n); }
private:
    void addLocked(int n) REQUIRES(mu_) { total_ += n; }   // caller must hold mu_
    Mutex mu_;
    int total_ GUARDED_BY(mu_);                            // read or write needs mu_
};
```

## Verify
| Check | Command | Expected result |
|---|---|---|
| Every access to guarded data holds its mutex (static) | `clang -c -Wthread-safety example.cpp`, the Clang page's own command ✅[^tsa] | No thread-safety warning. In the page's example the analysis warns about a write to a `GUARDED_BY` member without the lock, a function that fails to unlock, and a call to a `REQUIRES` function without the lock ✅[^tsa] |
| No data race in the paths the tests run (dynamic) | Compile and link with `-fsanitize=thread`; add `-O1` or higher for reasonable performance and `-g` for file names and line numbers, as in `clang -fsanitize=thread -g -O1 tiny_race.c` ✅[^tsan]. Then run the tests | No report. On a detected bug the program prints an error message to stderr; the page's sample starts `WARNING: ThreadSanitizer: data race` ✅[^tsan] |
| The test run fails when a race is found | `echo $?` after the instrumented run | Not 66: the default `exitcode` when an error is found is 66, "unlike other sanitizers" ✅[^tsan] |

What the flags and names are:
- `-Wthread-safety` is an umbrella flag. It turns on `-Wthread-safety-attributes`, `-Wthread-safety-analysis` (the core analysis), `-Wthread-safety-precise`, `-Wthread-safety-reference` and `-Wthread-safety-pointer` ✅[^tsa]. `-Wthread-safety-negative` and `-Wthread-safety-beta` are off by default ✅[^tsa].
- The Clang page strongly advises defining macros for the attributes ✅[^tsa]. Its `mutex.h` maps `GUARDED_BY(...)` to `__attribute__((guarded_by(...)))`, `REQUIRES(...)` to `requires_capability`, `CAPABILITY(x)` to `capability(x)` and `SCOPED_CAPABILITY` to `scoped_lockable` ✅[^tsa]. Older macro names (`EXCLUSIVE_LOCKS_REQUIRED` for `REQUIRES`, `LOCKS_EXCLUDED` for `EXCLUDES`, `LOCKABLE` for `CAPABILITY`) are still in use ✅[^tsa].
- The attributes only control the analysis' assumptions and warnings; they do not affect generated code or run-time behaviour ✅[^tsa]. They are part of a function's formal interface and "should always go in the header" ✅[^tsa].
- ThreadSanitizer's stated cost: typical slowdown about 5x-15x and typical memory overhead about 5x-10x ✅[^tsan]. Run-time flags go in the `TSAN_OPTIONS` environment variable, for example `TSAN_OPTIONS="history_size=7 halt_on_error=1" ./myprogram`; `halt_on_error` (default false) exits after the first reported error ✅[^tsan].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Two threads hang, each holding one mutex and waiting for the other | The mutexes are taken in a different order in each thread; the Core Guidelines call that pattern "asking for deadlock" ✅[^cg] | Take them together with `std::lock()` or `std::scoped_lock` (CP.21) ✅[^cg]. To have the compiler check an order, declare it with `ACQUIRED_BEFORE` or `ACQUIRED_AFTER` on the mutex declarations ✅[^tsa]. ThreadSanitizer's `detect_deadlocks` flag is true by default ✅[^tsan] |
| A thread hangs inside a callback or virtual call made under a lock | The called code tried to lock the same mutex again (CP.22) ✅[^cg] | Do not call it under the lock. The Core Guidelines add that such a problem "can often be solved by using a `recursive_mutex`", and if the callback, as is likely, operates on the object, its invariant must hold before the call ✅[^cg]. `EXCLUDES` declares that a caller must not hold a capability, and is used to prevent this deadlock ✅[^tsa] |
| A consumer thread waits forever | `wait` without a condition: another thread consumed the notification (CP.42) ✅[^cg] | Pass a predicate to `wait` (step 7) |
| Code after a guard runs unlocked | The guard has no name, so it is a temporary (CP.44) ✅[^cg] | Name the guard (step 4) |
| `-Wthread-safety` says a mutex is not held on every path, in code that locks under an `if` | The analysis has no conditionally held locks: it must know at every program point whether a lock is held, so such code gives spurious warnings ✅[^tsa] | Restructure so the lock is held unconditionally in its block. `NO_THREAD_SAFETY_ANALYSIS` is the page's escape hatch for functions that are thread-safe but too complicated for the analysis; the page says it should be placed on the function definition (in the .cc or .cpp file), not on the declaration in the header, because it is not part of the function's interface ✅[^tsa] |
| No warning for unlocked access in a constructor or destructor | The analysis does no checking inside constructors and destructors ✅[^tsa] | Review those bodies by hand |
| A warning that a mutex is not unlocked, although a helper object unlocks it | The analysis is strictly intra-procedural and does not inline calls; it relies only on declared attributes ✅[^tsa] | Annotate functions that acquire or release without doing both with `ACQUIRE` / `RELEASE` ✅[^tsa]; the page's function-pointer cleanup pattern "is simply not supported" ✅[^tsa] |
| A false positive when two pointers point to the same mutex | The analysis does not track pointer aliases ✅[^tsa] | `-Wthread-safety-precise` "can be disabled for code which has a lot of aliases" ✅[^tsa] |
| An attribute cannot name another class's private mutex | Attributes follow normal C++ access restrictions ✅[^tsa] | A fake getter marked `RETURN_CAPABILITY(mu)`; the page says the pattern is discouraged because it violates encapsulation, but is sometimes necessary ✅[^tsa] |
| ThreadSanitizer misses a race, or reports one that is not there | Some code, such as a pre-compiled dynamic library, was not compiled with `-fsanitize=thread` ✅[^tsan] | Compile all code with the flag, which ThreadSanitizer "generally requires"; the page points to the `ignore_interceptors_accesses` and `ignore_noninstrumented_modules` run-time options as workarounds ✅[^tsan] |
| `FATAL: ThreadSanitizer can not mmap the shadow memory` | On Linux, ASLR (address space layout randomization) is disabled; GDB (the GNU debugger) disables it by default ✅[^tsan] | `gdb -ex 'set disable-randomization off' --args ./a.out` ✅[^tsan] |
| The instrumented binary does not link statically, or is proposed for production | Libc/libstdc++ static linking is not supported, and the runtime "is not meant to be linked against production executables" ✅[^tsan] | Keep ThreadSanitizer builds dynamic and for testing only |

**Abseil's advice, as that project's own rules** (they describe `absl::Mutex`, which Google uses instead of `std::mutex` ✅[^absl]):
- Lock through the `MutexLock` wrapper, which uses RAII to acquire the mutex and release it when it goes out of scope ✅[^absl].
- Every data object that requires protection from a mutex "should have an annotation `GUARDED_BY`", and every mutex "should have a complementary comment" naming the variables and non-obvious invariants it protects ✅[^absl].
- Whenever a thread can hold two mutexes concurrently, one or both "should be annotated with `ACQUIRED_BEFORE` or `ACQUIRED_AFTER`" ✅[^absl]. Abseil says of its annotations that "this mechanism is not foolproof", but it catches many common mutex usage errors ✅[^absl].
- For waiting, Abseil generally prefers its conditional critical sections (`Mutex::Await()`, `Mutex::LockWhen()` with a `Condition`) because separate condition variables have "proven to be error prone" ✅[^absl].
- `absl::Mutex` has its own deadlock detector for mutexes acquired in an inconsistent order, enabled only when the application is compiled in debug mode and the flag `-synch_deadlock_detection` is non-zero: it keeps an acquired-before graph and generates an error when it detects a cycle (a potential deadlock) ✅[^absl]. Abseil states it "can detect deadlock risks that even Clang's Thread Sanitizer misses" ✅[^absl], that it adds significant overhead, and that it "should not be enabled in production binaries" ✅[^absl].

## Takeaways
- Declare each mutex beside the data it guards and mark the data `GUARDED_BY` that mutex. [rule-candidate]
- In application code, do not call `lock()` or `unlock()` by hand (CP.20); take every lock through a named guard object. [rule-candidate]
- When one thread needs two or more mutexes at once, take them in one `std::scoped_lock` (or `std::lock()`) instead of one after the other, unless a declared lock order (`ACQUIRED_BEFORE`) is checked instead. [rule-candidate]
- Do not call callbacks or virtual functions while a lock is held. [rule-candidate]
- Every condition-variable `wait` gets a predicate. [rule-candidate]
- The static analysis and ThreadSanitizer cover different gaps: the first skips constructors, destructors and aliases; the second only sees instrumented code. Run both.

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), isocpp, living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 1–9 (CP.3, CP.20, CP.21, CP.22, CP.25, CP.26, CP.42, CP.43, CP.44, CP.50); Troubleshooting. [^cg]
- [Thread Safety Analysis](https://clang.llvm.org/docs/ThreadSafetyAnalysis.html) — The Clang Team, living. Rank 1. Backs: Summary; Goal & prerequisites; Step 2; Verify; Troubleshooting (the analysis' known limitations). [^tsa]
- [ThreadSanitizer](https://clang.llvm.org/docs/ThreadSanitizer.html) — The Clang Team, living. Rank 1. Backs: Summary; Goal & prerequisites; Verify; Troubleshooting (ThreadSanitizer's limitations). [^tsan]
- [Synchronization guide](https://abseil.io/docs/cpp/guides/synchronization) — Abseil (Google), living. Rank 1. Backs: Troubleshooting (Abseil's own mutex advice). [^absl]
- `research/cpp/sources-2026-12-09/cache/` — the saved text of the four pages, as read on 2026-12-09 (local artifact, not a fact source).

## Related
- [data-races-and-shared-state.md](data-races-and-shared-state.md) — what a data race is and what counts as shared state.
- [concurrency-rules-and-facilities.md](concurrency-rules-and-facilities.md) — the concurrency rules and library facilities as a catalog.
- [Concurrency subtopic](index.md) and [C++ best practices and style guides](../index.md).
- [Resource management](../resource-management/index.md) — RAII, the idiom the lock guards rely on.
- [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — the other sanitizers and compiler checks.
