---
schema: deep-dive/v1
topic: cpp/concurrency
status: verified
applies-to: ["C++11 to C++26 (C++ working draft as published at eel.is, fetched 2026-12-09)", "C++ Core Guidelines, section CP (fetched 2026-12-09)", "Google C++ Style Guide (targets C++20)", "Clang ThreadSanitizer and Thread Safety Analysis documentation (fetched 2026-12-09)", "Abseil 20250814.1"]
last-updated: 2026-12-09
last-verified: 2026-12-09
synthesized-into: []
tags: [cpp, concurrency, data-race, mutex, lock, condition-variable, atomics, memory-order, jthread, threadsanitizer, thread-safety-analysis, abseil]
ranked-sources: true
---

# Sharing data between threads in C++

## Summary
**TL;DR:** In C++, two potentially concurrent conflicting accesses to the same memory location, at least one not atomic and neither happening before the other, are a data race, and any data race is undefined behaviour ✅[^draft-races]. The C++ Core Guidelines, the Google C++ Style Guide and Abseil answer with the same toolkit: share less writable data, guard what is shared with a mutex held through a scoped (RAII) lock object, take several mutexes in one deadlock-avoiding call, join threads instead of detaching them, and wait on condition variables with a predicate. ThreadSanitizer finds races at run time on the paths a test executes; Clang Thread Safety Analysis checks `GUARDED_BY` annotations at compile time.
**Use this when:** you write or review C++ code where more than one thread touches the same data; you choose between `std::mutex`, `std::atomic`, `std::jthread`, `std::async` and Abseil's `absl::Mutex`; you set up ThreadSanitizer or Thread Safety Analysis; you need the rule id behind a review comment.
**Depth:** the standard's definitions (memory location, conflict, data race, happens-before), how mutexes, threads, condition variables, atomics and futures give ordering, the Core Guidelines CP rules with their reasons and enforcement, the Google and Abseil rules, the two Clang tools and their limits, deadlock causes, five misconceptions, and where the sources disagree. No code was run: the research harness has no C++ runtime, so every behaviour stated here rests on the cited pages.

Abbreviations used: RAII = Resource Acquisition Is Initialization, the C++ idiom of acquiring a resource in a constructor and releasing it in the destructor; TSan = ThreadSanitizer; UB = undefined behaviour; CP = the "Concurrency and parallelism" section of the C++ Core Guidelines.

## 1. Mental model

### The problem
Threads are hard to rule out: the Core Guidelines' CP.1 says it is hard to be certain concurrency is not used now or will not be used later, code gets reused, and libraries that use no threads may be called from parts of a program that do ✅[^cg]. So any writable data that two threads can reach is a candidate for a data race, and a data race is not a slightly wrong value but undefined behaviour (§2, and §6 for what that means in practice).

### The thesis
A mutex does not protect lines of code; it protects data and the invariants that tie that data together. Abseil's guide says data structures manipulated while the mutex is held, and their invariants, are said to be protected by the mutex; the holder must re-establish the invariant before it releases the mutex, and a thread that does not hold the mutex cannot assume the invariant holds, because the holder may be changing the state at that moment ✅[^absl]. The cheapest fix is not to share at all: CP.3 says that if you do not share writable data you cannot have a data race, and less sharing means fewer chances to forget synchronization and fewer waits on locks ✅[^cg].

### Analogy
A shared cash drawer in a shop has one key. The key does not guard the act of opening the drawer; it guards the promise "the cash matches the till roll". A clerk holding the key may count coins with the drawer half-sorted, but must leave it matching before handing the key back. Anyone who peeks without the key may see a half-done count. Making each coin "atomic" (no one can steal half a coin) does not make the drawer match the till roll.

Concrete artifact (the shape every source in this doc recommends, written with Abseil's annotation macro):

```cpp
class Account {
 public:
  void Deposit(int amount) {
    absl::MutexLock lock(mu_);   // RAII: unlocks at scope exit
    balance_ += amount;
    history_.push_back(amount);  // invariant: balance_ == sum(history_)
  }
 private:
  absl::Mutex mu_;               // protects balance_, history_
  int balance_ ABSL_GUARDED_BY(mu_) = 0;
  std::vector<int> history_ ABSL_GUARDED_BY(mu_);
};
```

### Scope
In scope: threads, locks, condition variables, atomics and memory orders in outline, futures, the style-guide rules about them, and the tools that check them. Out of scope: coroutines, parallel algorithms and executors, the design of lock-free data structures, undefined behaviour in general, and the formal memory model beyond the definitions in §2. The cross-language view of shared state, false sharing, Rust's atomics and Go's memory model have their own docs (see Related).

## 2. Concept architecture

### The standard's vocabulary
- **Memory location:** the storage of one scalar object that is not a bit-field, or of the largest contiguous sequence of non-zero-length bit-fields ✅[^cppref-mm]. Two threads writing two different `int` members of one struct touch two memory locations, so they do not conflict.
- **Conflict:** two evaluations conflict if one modifies a memory location (or starts or ends an object's lifetime there) and the other reads or modifies that location (or starts or ends a lifetime in overlapping storage) ✅[^draft-races].
- **Data race:** two actions are potentially concurrent when different threads perform them (or, unsequenced, when at least one runs in a signal handler); an execution contains a data race if it has two potentially concurrent conflicting actions, at least one not atomic, and neither happens before the other, and any such data race results in undefined behaviour ✅[^draft-races].
- **Synchronization operation and happens-before:** the library marks some atomic operations and mutex operations as synchronization operations, each an acquire, a release, or both; A happens before B if A is sequenced before B, A synchronizes with B, or A happens before some X that happens before B ✅[^draft-races].
- **Capability:** Clang Thread Safety Analysis calls what a mutex grants a capability; a thread cannot access a protected resource without it, and a capability is held either exclusively (one thread, needed to write) or shared (many threads, enough to read) ✅[^tsa].
- **Thread-safe type:** Abseil calls types that behave correctly whatever the order, scheduling or interleaving of their operations thread-safe ✅[^absl].

### The standard library's parts
cppreference's thread-support index marks `std::thread`, `std::mutex`, `std::lock_guard`, `std::unique_lock`, `std::condition_variable`, `std::atomic`, `std::future` and `std::async` as C++11, `std::shared_mutex` and `std::scoped_lock` as C++17, and `std::jthread`, `std::stop_token` and `std::stop_source` as C++20 ✅[^cppref-thread].

| Part | Role | Relates to |
|---|---|---|
| `std::thread`, `std::jthread` | run a function on a new thread; `jthread` adds a stop token and joins itself | joined or detached by their owner |
| `std::mutex`, `std::shared_mutex` | grant exclusive (or shared) ownership | owned through a lock object |
| `std::lock_guard`, `std::unique_lock`, `std::scoped_lock` | RAII lock objects | `condition_variable` waits through a `unique_lock` |
| `std::condition_variable` | lets a thread sleep until another notifies it | always used with a mutex and a predicate on protected state |
| `std::atomic<T>` | single-object operations with no data race | memory orders decide what else they make visible |
| `std::future`, `std::async` | carry one result (value or exception) from a task to its caller | `async` creates the shared state the `future` reads |
| `std::stop_source`, `std::stop_token` | ask a running operation to stop | `jthread` owns a stop source |

## 3. How it works

### A mutex orders memory, it does not only exclude
For data-race purposes `lock()` and `unlock()` behave as atomic operations, the lock and unlock operations on one mutex appear in a single total order, `lock()` blocks until ownership is obtained, and prior `unlock()` calls on the same mutex synchronize with it ✅[^draft-thread]. The standard's informal note says that a release operation on A makes the releasing thread's earlier side effects on other memory locations visible to threads that later perform an acquire (or consume) operation on A ✅[^draft-races]. Step by step: thread 1 writes `balance_`, unlocks (release); thread 2 locks the same mutex (acquire); thread 1's unlock synchronizes with thread 2's lock, so the write happens before thread 2's read, and the two accesses are not a data race.

### Threads: start, stop, join
1. Destroying a `std::thread` that is still joinable calls `terminate()`; the standard's note says implicitly detaching or joining in the destructor can cause difficult-to-debug correctness (detach) or performance (join) bugs encountered only when an exception is thrown. `join()` blocks until the thread completes, and that completion synchronizes with `join()`'s return; after `detach()` the object no longer represents the still-running thread.
2. `std::jthread` has the functionality of `thread` plus providing a `stop_token` to the new thread, making stop requests and joining automatically; if the jthread is joinable, its destructor calls `request_stop()` and then `join()` ✅[^draft-thread].

### Several mutexes at once
`scoped_lock`'s constructor does nothing for zero mutexes, calls `m.lock()` for one, and calls `std::lock(m...)` for several. `std::lock` locks all its arguments through an unspecified sequence of `lock()`, `try_lock()` and `unlock()` calls that does not result in deadlock, and if one of those calls throws, it unlocks the arguments it had locked ✅[^draft-thread].

### Waiting on a condition variable
`wait(lock)` atomically unlocks the mutex and blocks; when unblocked it relocks the mutex before returning; it unblocks on `notify_one()`, `notify_all()`, or spuriously. `wait(lock, pred)` is specified as `while (!pred()) wait(lock);` ✅[^draft-thread]. The predicate loop is what makes a spurious or stolen wakeup harmless (§4.4).

### Atomics and memory orders (outline)
- By default every library atomic operation is sequentially consistent; an extra `std::memory_order` argument relaxes that. `memory_order_relaxed` guarantees only the operation's atomicity; an acquire load makes visible all writes that other threads released to the same atomic variable, and a release store makes the thread's earlier writes visible to threads that acquire the same variable;
  `memory_order_acq_rel` makes a read-modify-write both an acquire and a release; `memory_order_seq_cst` adds a single total order in which all threads see all modifications; `memory_order_consume` is marked deprecated in C++26 ✅[^cppref-mo].
- The standard limits the seq_cst promise: `memory_order::seq_cst` ensures sequential consistency only for a program that is free of data races and uses exclusively seq_cst atomic operations, and any weaker ordering invalidates it unless extreme care is used ✅[^draft-thread].

### Futures and `std::async`
Calling `async` synchronizes with the invocation of `f`, and `f`'s completion is sequenced before the shared state becomes ready. With the default launch policy `async` may choose `launch::deferred`, so the function may run only at `get()`, on the calling thread, with no concurrency. Releasing a shared state does not block, except that it may block when the state was created by `std::async`, is not ready yet, and this was the last reference ✅[^draft-thread].

### How the two Clang tools see races
- ThreadSanitizer is a compiler instrumentation module plus a run-time library that detects data races ✅[^tsan]. It only finds races that happen at run time, so it cannot find races on code paths that are not executed; with incomplete test coverage its manual suggests running an instrumented binary under a realistic workload ✅[^tsan-wiki].
- Thread Safety Analysis is completely static (compile time) with no run-time overhead; it is not inter-procedural, so what a caller must hold has to be declared on the callee ✅[^tsa].

## 4. Worked examples

### 4.1 Two mutexes taken in opposite orders (CP.21)
```cpp
// thread 1                          // thread 2
lock_guard<mutex> lck1(m1);          lock_guard<mutex> lck2(m2);
lock_guard<mutex> lck2(m2);          lock_guard<mutex> lck1(m1);
```
Thread 1 holds `m1` and waits for `m2`; thread 2 holds `m2` and waits for `m1`; neither can proceed. The Core Guidelines call this "asking for deadlock", and with `scoped_lock<mutex, mutex> lck1(m1, m2);` in thread 1 and `scoped_lock<mutex, mutex> lck2(m2, m1);` in thread 2 the two writers still disagree on the order, but order no longer matters ✅[^cg].

### 4.2 A race ThreadSanitizer reports
The ThreadSanitizer manual's `simple_race.cc` has two pthreads, one running `Global++` and one `Global--` on a global `int`, built with `clang++ simple_race.cc -fsanitize=thread -fPIE -pie -g`; the run prints `WARNING: ThreadSanitizer: data race`, a `Write of size 4` by thread T1 at `simple_race.cc:8`, the `Previous write of size 4` by thread T2 at `simple_race.cc:13`, where each thread was created, and ends with `ThreadSanitizer: reported 1 warnings` ✅[^tsan-wiki].

### 4.3 Thread Safety Analysis on a guarded member
```cpp
class BankAccount {
 private:
  Mutex mu;
  int balance GUARDED_BY(mu);
  void depositImpl(int amount) { balance += amount; }            // warning
  void withdrawImpl(int amount) REQUIRES(mu) { balance -= amount; } // OK
 public:
  void withdraw(int amount) { mu.Lock(); withdrawImpl(amount); }  // warning
};
```
Compiled with `clang -c -Wthread-safety`, Clang's example warns that `depositImpl` cannot write `balance` without locking `mu`, accepts `withdrawImpl` because its caller must hold `mu`, and warns that `withdraw` fails to unlock `mu` ✅[^tsa].

### 4.4 Waiting with a predicate (CP.42)
```cpp
void Sync_queue<T>::get(T& val) {
  unique_lock<mutex> lck(mtx);
  cond.wait(lck, [this] { return !q.empty(); }); // prevent spurious wakeup
  val = q.front();
  q.pop_front();
}
```
In the Core Guidelines' bad version, `cv.wait(lock)` without a condition "might block forever": if another thread consumes thread 1's notification, thread 2 can wait forever. With the predicate, a thread that wakes to find the queue empty goes straight back to waiting ✅[^cg].

## 5. Reference & invariants

### 5.1 C++ Core Guidelines, section CP
| Rule | What it says | Reason and enforcement the guideline gives |
|---|---|---|
| CP.1–CP.4 | Assume your code will run as part of a multi-threaded program; avoid data races; minimize explicit sharing of writable data; think in terms of tasks rather than threads | CP.4: a thread is an implementation concept, a task an application notion, and application concepts are easier to reason about ✅[^cg] |
| CP.8, CP.9 | Don't try to use `volatile` for synchronization; whenever feasible use tools to validate your concurrent code | CP.9 names static annotation (Clang) and dynamic tools (ThreadSanitizer) and says TSan can only identify races seen in a given execution ✅[^cg] |
| CP.20 | Use RAII, never plain `lock()`/`unlock()` | Avoids errors from unreleased locks (a forgotten unlock, an early return, an exception); enforcement: flag calls of member `lock()` and `unlock()` ✅[^cg] |
| CP.21 | Use `std::lock()` or `std::scoped_lock` to acquire multiple mutexes | To avoid deadlocks on multiple mutexes; `scoped_lock` is called better, but C++17 only ✅[^cg] |
| CP.22 | Never call unknown code while holding a lock (e.g., a callback) | Risks deadlock, or delays if the callee locks another mutex; re-entry on the same object can often be solved with `recursive_mutex`, if the object's invariant holds before the call; enforcement: flag virtual calls and callbacks made with a non-recursive mutex held ✅[^cg] |
| CP.23–CP.26 | Think of a joining thread as a scoped container; think of a thread as a global container; prefer `gsl::joining_thread` over `std::thread`; don't `detach()` a thread | A joining thread may safely get pointers to objects in its scope and enclosing scopes; a detached thread only to static and free-store objects; a `joining_thread` joins at the end of its scope; enforcement flags uses of `std::thread`, suggesting `gsl::joining_thread` or C++20 `std::jthread`, and flags `detach()` ✅[^cg] |
| CP.31 | Pass small amounts of data between threads by value, rather than by reference or pointer | Copying a small amount of data is cheaper than sharing it under a lock and eliminates the possibility of data races ✅[^cg] |
| CP.42 | Don't wait without a condition | A wait without a condition can miss a wakeup or wake up to find no work; enforcement: flag all waits without conditions ✅[^cg] |
| CP.43, CP.44 | Minimize time spent in a critical section; remember to name your `lock_guard`s and `unique_lock`s | Shrink the critical section with a block scope, not manual `unlock()`; an unnamed `lock_guard` is a temporary that locks and immediately unlocks, and `unique_lock<mutex>(m1);` declares a new default-constructed lock that locks nothing; enforcement: flag all unnamed `lock_guard`s and `unique_lock`s ✅[^cg] |
| CP.50 | Define a mutex together with the data it guards; use `synchronized_value<T>` where possible | Makes it obvious which data is guarded, lowering the chance of locking the wrong mutex or none; `synchronized_value` is a WG21 proposal, not yet standard ✅[^cg] |
| CP.60, CP.61 | Use a future to return a value from a concurrent task; use `async()` to spawn concurrent tasks | A future keeps call-return semantics with no explicit locking and handles both values and exceptions; avoid raw threads and raw promises where possible ✅[^cg] |
| CP.100–CP.102 | Don't use lock-free programming unless you absolutely have to; distrust your hardware/compiler combination; carefully study the literature | Lock-free code is error-prone and needs expert knowledge; CP.100's exception: atomic variables can be used simply and safely as long as you use the sequentially consistent order, which is the default; CP.101's enforcement: strong re-testing rules for any change of hardware, OS, compiler or libraries ✅[^cg] |
| CP.110, CP.111 | Do not write your own double-checked locking for initialization; use a conventional pattern if you really need double-checked locking | Since C++11 static local variables are initialized thread-safely, so use them or `std::call_once` ✅[^cg] |

The CP section describes itself as unfinished and expects its library-related guidance to change; check the live page before quoting a rule.

### 5.2 Google C++ Style Guide
- Objects with static storage duration are forbidden unless they are trivially destructible; function-local statics may use dynamic initialization. `thread_local` variables at class or namespace scope must be initialized with a true compile-time constant, enforced with `constinit` (or, rarely, `constexpr`); `thread_local` should be preferred over other ways of defining thread-local data ✅[^google].
- All of a class's `const` operations should be safe to invoke concurrently with each other; if that is not feasible, the class must be clearly documented as "thread-unsafe"; class comments should document the synchronization assumptions the class makes ✅[^google].

### 5.3 Abseil synchronization guide and `absl::Mutex`
- Clients of `Mutex` must release every mutex they acquire, may not release a mutex they do not hold, and may not try to acquire an exclusive lock on a mutex they already hold; like `std::mutex`, `absl::Mutex` is not re-entrant. Every global or member that requires mutex protection should carry `GUARDED_BY` naming its mutex, each mutex should have a comment listing what it protects, and whenever a thread can hold two mutexes at once, one or both should be annotated `ACQUIRED_BEFORE` or `ACQUIRED_AFTER`, because an inconsistent acquisition order may deadlock ✅[^absl].
- Conditional critical sections (`Condition`, `Await()`, `LockWhen()`) are generally preferred over separate condition variables, which have proven error prone; reader locks should be introduced only when you know you have lock contention and that writes are infrequent ✅[^absl].
- In `mutex.h` at tag 20250814.1, `lock()` is the primary method, `Lock()` is an inline forward to it, and `MutexLock`'s constructor takes a `Mutex&` and calls `mu.lock()` ✅[^absl-mutex].

### 5.4 Standard invariants
- Calling `lock()` on a `mutex`, `timed_mutex`, `shared_mutex` or `shared_timed_mutex` requires that the calling thread does not own it; the standard notes that a thread calling `lock()` on a mutex it owns can deadlock. The behaviour is undefined if a program destroys a mutex owned by any thread, if a thread terminates while owning a mutex, or if the lockable object of a `lock_guard` does not exist for the guard's whole lifetime; initializing a `std::atomic` is not an atomic operation, and an access that races with that construction is undefined behaviour ✅[^draft-thread].

### 5.5 ThreadSanitizer
- Compile and link with `-fsanitize=thread`; add `-O1` or higher for reasonable performance and `-g` for file names and line numbers in reports ✅[^tsan].
- Typical memory overhead is about 5x–10x (5x plus 1 MB per thread at default settings); static linking of libc/libstdc++ is not supported; `-fsanitize=thread` makes Clang act as if `-fPIE`/`-pie` were given; all code should be built with the flag, since uninstrumented code such as pre-compiled dynamic libraries can make TSan miss races or report false positives. The runtime is a bug-detection tool not meant to be linked into production executables; run-time flags go in `TSAN_OPTIONS`, `detect_deadlocks` defaults to true, and the default exit code on an error is 66 ✅[^tsan].

### 5.6 Clang Thread Safety Analysis
- `-Wthread-safety` is an umbrella flag for `-Wthread-safety-attributes`, `-Wthread-safety-analysis` and `-Wthread-safety-precise`; `GUARDED_BY` on a data member requires shared access to read and exclusive access to write, and `PT_GUARDED_BY` protects the data a pointer or smart pointer points to; `REQUIRES` means the caller must hold the capability exclusively on entry and on exit; `ACQUIRE` and `RELEASE` mark functions that acquire without releasing, or release ✅[^tsa].
- `EXCLUDES` (the caller must not hold the capability) is optional, so a missing one gives no warning and can cause false negatives; attributes belong in the header, since attributes only in the `.cpp` file lead to false negatives and false positives; Clang's sample `mutex.h` enables the attributes only when compiling with Clang. Known limitations: code where a lock is conditionally held gives false positives, constructors and destructors are not checked, calls are not inlined (the analysis is strictly intra-procedural), and pointer aliases are not tracked, so two pointers to one mutex can give false positives ✅[^tsa].

## 6. Trade-offs, pitfalls & misconceptions

### Misconception 1: "`volatile` makes a shared variable thread-safe"
**Wrong.** In C++, `volatile` does not provide atomicity, does not synchronize between threads and does not prevent compiler or hardware reordering; the Core Guidelines say it has nothing to do with concurrency, and in CP.8's example declaring the shared counter `free_slots` volatile leaves the data race in place, so two threads might still get the same value ✅[^cg]. **Harm:** two callers can be handed the same pool slot, and the race is undefined behaviour (§2). **Instead:** use atomic types where other languages use `volatile`, and a mutex for more complicated cases ✅[^cg]. **When the belief holds:** cppreference (Rank 3) notes that Visual Studio, with default settings, gives volatile writes release and volatile reads acquire semantics, so volatiles may be used for inter-thread synchronization there, while `/volatile:iso` restores standard behaviour and is the default when targeting ARM ✅[^cppref-mo]. That is one compiler's extension; the Core Guidelines (Rank 1) govern portable code.

### Misconception 2: "If every member is `std::atomic`, the data structure is thread-safe"
**Wrong.** No source states this belief in these words; what the sources say refutes it. A mutex protects invariants that span several fields (§1), and Abseil warns that operations on "thread-safe" types are not necessarily synchronization operations: when you read a value another thread wrote, you cannot assume the write happened before the read ✅[^absl]. Pushing onto a linked stack needs two changes, the new node's `next` and the head, and these two changes need to happen atomically together, which the ACCU article does with a compare-and-swap loop on the head ✅[^accu]. **Harm:** CP.100's lock-free insert on an `atomic<Link*>` head with `compare_exchange_weak` still has a bug, related to the ABA problem, that "would be really hard to find through testing" ✅[^cg]; atomics are easy to misuse and their bugs are hard to catch, since code can run in production for years before they show. **Instead:** protect related fields with one mutex; the same article says mutexes are generally easier than atomics and that for most projects higher-level concurrency primitives are the right choice, after measuring ✅[^accu].

### Misconception 3: "A data race only gives a stale or slightly wrong value"
**Wrong.** Any data race is undefined behaviour (§2). CP.2's example: with a race on `val`, a compiler may implement a `switch` as a five-entry jump table, so a value outside 0..4 jumps to an address that could be anywhere in the program; "all bets are off", and it can be a security risk ✅[^cg]. KDAB's example: for a plain `int` counter the compiler may keep the count in a register and store it once, so two threads counting `c1` and `c2` leave `c2` instead of `c1 + c2`, and this is allowed because concurrent access would be a data race, thus undefined behaviour ✅[^kdab]. **Harm:** wrong totals, wild jumps, exploitable control flow. **Instead:** treat every potentially concurrent, non-atomic, conflicting access as a data race, even on MSVC; KDAB says there is no such thing as a "benign" data race ✅[^kdab].

### Misconception 4: "Double-checked locking works without atomics"
**Wrong.** CP.111 says double-checked locking is easy to mess up, that `volatile` does not make the first check thread-safe, and its good version makes the flag `atomic<bool>` ✅[^cg]. **Harm:** without a synchronizes-with relationship there is no guarantee that the writes made in the singleton's constructor are visible to a second thread even when the pointer itself is, and the first thread's lock does not help because the second thread takes no lock ✅[^preshing]: the second thread can use a half-built object. **Instead:** use a function-local static or `std::call_once` (CP.110, §5.1). Preshing (Rank 6) adds that the static-initializer form did not work in Visual Studio 2012 SP4 and only works with compilers that fully comply with that part of C++11 ✅[^preshing].

### Misconception 5: "`shared_ptr` is thread-safe, so the object it points to is"
**Wrong.** cppreference says member functions may be called concurrently on different `shared_ptr` objects, even copies sharing one object, without extra synchronization, but unsynchronized access to the same `shared_ptr` object with any non-const member call is a data race, which `std::atomic<shared_ptr>` can prevent ✅[^cppref-sp]. What is thread-safe is the reference count: a reader comment on GotW #103 by Bartosz Milewski says `shared_ptr` provides thread-safe reference counting and the object in it must implement its own synchronization ✅[^gotw-comments]. **Harm:** two threads mutating the pointee through their own copies race on it, which is undefined behaviour (§2). **Instead:** guard the pointee with its own mutex (or make it immutable), and use `std::atomic<shared_ptr>` only for swapping the pointer itself.

### Deadlock causes
- Lock-order inversion (§4.1). The Core Guidelines note that in real code mutexes are rarely named to show the intended order and are not always acquired on consecutive lines ✅[^cg].
- Calling unknown code under a lock (CP.22), re-locking a non-recursive mutex you own (§5.4), and waiting without a predicate (§4.4).

### Detached and unjoined threads
- Even objects with static storage duration can race with a detached thread that runs until the end of the program, because it may run concurrently with their destruction ✅[^cg]. The Google guide gives the same risk as a reason to avoid non-trivially-destructible statics: threads not joined at exit may access objects after their destructors have run ✅[^google].
- `gsl::joining_thread` and `std::jthread` are not the same: a `gsl::joining_thread` only joins at the end of its scope (CP.23–CP.26, §5.1), while `std::jthread`'s destructor first calls `request_stop()` and then joins (§3).

### A future that blocks in its destructor
The standard notes that a future obtained from `async` and moved outside the local scope can block in its destructor until the shared state is ready ✅[^draft-thread]. Two Rank 6 readings differ: Scott Meyers (2013) argues that any future holding the last reference to a shared state from `std::async` must block, so nothing is special about the future type; a reader comment signed Herb Sutter on that post replies that the blocking applies only to futures returned from `std::async` with `launch::async` ✅[^meyers]. The Rank 1 text in §3 frames the condition on the shared state created by `std::async`, and states the "as if joined" wait for the async launch policy; read it there rather than either blog.

### Sources that disagree or simplify
- **Data race definition.** The Core Guidelines give an informal "in a nutshell" version (two threads access the same object concurrently without synchronization, at least one writing) ✅[^cg]; cppreference words it as one evaluation modifying and the other reading or modifying a memory location, at least one not atomic, with no happens-before between them ✅[^cppref-mo]. Both omit conditions in the working draft (Rank 1, §2): potentially concurrent actions, lifetime start and end as conflicts, and the signal-handler case. Use them as summaries, the draft as the definition.
- **Happens-before.** cppreference defines it through "sequenced-before" or "inter-thread happens before" (a relation that includes consume-based ordering) ✅[^cppref-mo]; the current working draft (Rank 1, §2) uses only sequenced before, synchronizes with, and transitivity. cppreference describes earlier standards' wording; the draft governs.
- **Is the default seq_cst the safe choice?** CP.100 (Rank 1, §5.1) says atomics are simple and safe with the default seq_cst order, and the draft adds that this holds only for data-race-free programs that use seq_cst exclusively (§3). The ACCU article (Rank 4) recommends choosing the appropriate weaker order instead, calling seq_cst often a sign that the reasoning was not finished ✅[^accu]. That advice holds for experts who do the full reasoning; it loses to the Rank 1 guidance for everyone else.
- **ThreadSanitizer's optimization level and platforms.** The sanitizers wiki manual says to add `-O2` (Clang's page, §5.5, says `-O1` or higher, which `-O2` satisfies), and its platform list says it was last updated in December 2018, relates to Clang, and may differ for GCC ✅[^tsan-wiki]; for current platforms use Clang's page.
- **Which compiler implements the annotations.** Abseil's guide says it uses GCC's attributes to implement `EXCLUSIVE_LOCKS_REQUIRED`, `SHARED_LOCKS_REQUIRED` and `LOCKS_EXCLUDED` ✅[^absl]; Clang's docs (Rank 1 for Clang's analysis, §5.6) enable the attributes only under Clang and list those names as the previous names of `REQUIRES`, `REQUIRES_SHARED` and `EXCLUDES`. The guide's wording is older than the Clang renaming.
- **`absl::Mutex` spelling.** The guide's examples use `Lock()`/`Unlock()` and `MutexLock l(&lock_)` ✅[^absl]; `mutex.h` at 20250814.1 makes `lock()` primary and keeps `Lock()` as a forward (§5.3). Both spellings compile at that tag; new code can follow the header.

⚖️ open conflict — **ThreadSanitizer's typical slowdown.** Clang's ThreadSanitizer page (Rank 1) gives a typical slowdown of about 5x–15x ✅[^tsan]. The sanitizers project's C++ manual (Rank 1) gives execution time increases of 2–20x for a typical program ✅[^tsan-wiki]. Both agree on 5x–10x memory. No other Rank 1 source settles the slowdown; measure your own test suite.

⚖️ open conflict — **Is `absl::Mutex` deadlock detection on by default?** The guide's feature list (Rank 1) says the deadlock detector is enabled by default in most non-opt build modes and can find deadlock risks that ThreadSanitizer misses ✅[^absl]. The guide's own Deadlock Detection section (Rank 1) says the detection is enabled only in debug mode with the flag `-synch_deadlock_detection` non-zero, and that it builds an acquired-before graph and reports cycles ✅[^absl]. The header at 20250814.1 says only "in debug mode, and when the feature has been enabled globally", and no saved source states the default mode. Both sides agree it should not run in production.

## References
- [Working Draft, Programming Languages — C++: [intro.races] Data races](https://eel.is/c++draft/intro.races) — C++ standards committee (WG21) working draft, unofficial HTML rendering at eel.is, living (fetched 2026-12-09). Rank 1. Backs: Summary, §2 definitions, §3 release/acquire note. [^draft-races]
- [Working Draft, Programming Languages — C++: [thread] Concurrency support library](https://eel.is/c++draft/thread) — C++ standards committee (WG21) working draft, unofficial HTML rendering at eel.is, living (fetched 2026-12-09). Rank 1. Backs: §3 mutex, thread, jthread, lock, condition-variable, seq_cst and future semantics; §5.4; §6 future destructor. [^draft-thread]
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (eds.), Standard C++ Foundation, living (fetched 2026-12-09). Rank 1. Backs: §1, §4.1, §4.4, §5.1, §6. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living (fetched 2026-12-09). Rank 1. Backs: §5.2, §6 unjoined threads. [^google]
- [ThreadSanitizer](https://clang.llvm.org/docs/ThreadSanitizer.html) — LLVM Project, Clang documentation, living (fetched 2026-12-09). Rank 1. Backs: §3, §5.5, §6 slowdown. [^tsan]
- [ThreadSanitizerCppManual](https://github.com/google/sanitizers/wiki/ThreadSanitizerCppManual) — google/sanitizers project wiki, 2020 (last edited 2020-03-05). Rank 1. Backs: §3, §4.2, §6. [^tsan-wiki]
- [Thread Safety Analysis](https://clang.llvm.org/docs/ThreadSafetyAnalysis.html) — LLVM Project, Clang documentation, living (fetched 2026-12-09). Rank 1. Backs: §2 capability, §3, §4.3, §5.6. [^tsa]
- [Synchronization guide](https://abseil.io/docs/cpp/guides/synchronization) — Abseil, living (fetched 2026-12-09). Rank 1. Backs: §1, §2 thread-safe type, §5.3, §6. [^absl]
- [absl/synchronization/mutex.h at 20250814.1](https://raw.githubusercontent.com/abseil/abseil-cpp/20250814.1/absl/synchronization/mutex.h) — Abseil, 2025. Rank 1. Backs: §5.3 method names. [^absl-mutex]
- [Concurrency support library](https://en.cppreference.com/w/cpp/thread) — cppreference.com, living (fetched 2026-12-09). Rank 3. Backs: §2 standard versions. [^cppref-thread]
- [std::memory_order](https://en.cppreference.com/w/cpp/atomic/memory_order) — cppreference.com, living (fetched 2026-12-09). Rank 3. Backs: §3 memory orders, §6 volatile and definitions. [^cppref-mo]
- [Memory model](https://en.cppreference.com/w/cpp/language/memory_model) — cppreference.com, living (fetched 2026-12-09). Rank 3. Backs: §2 memory location. [^cppref-mm]
- [std::shared_ptr](https://en.cppreference.com/w/cpp/memory/shared_ptr) — cppreference.com, living (fetched 2026-12-09). Rank 3. Backs: §6 misconception 5. [^cppref-sp]
- [A Race is a Race is a Race is UB](https://kdab.com/a-race-is-a-race-is-a-race-is-ub) — Marc Mutz, KDAB, 2017. Rank 4. Backs: §6 misconception 3. [^kdab]
- [In an Atomic World](https://www.accu.org/journals/overload/32/182/teodorescu/) — Lucian Radu Teodorescu, ACCU Overload 32(182), 2024. Rank 4. Backs: §6 misconception 2, seq_cst trade-off. [^accu]
- [Double-Checked Locking is Fixed In C++11](https://preshing.com/20130930/double-checked-locking-is-fixed-in-cpp11) — Jeff Preshing, 2013. Rank 6. Backs: §6 misconception 4. [^preshing]
- [std::futures from std::async aren't special!](https://scottmeyers.blogspot.com/2013/03/stdfutures-from-stdasync-arent-special.html) — Scott Meyers, 2013, with reader comments. Rank 6. Backs: §6 future destructor readings. [^meyers]
- [Reader comments on GotW #103: Smart Pointers, Part 1](https://herbsutter.com/2012/01/20/gotw-103-smart-pointers-part-1-difficulty-310/#comments) — readers, 2012. Rank 6. Backs: §6 misconception 5, one comment. [^gotw-comments]

## Related
- [C++ best practices and style guides](../index.md) — the C++ topic.
- [Shared state and data races](../../concurrency/shared-state-and-data-races.md) — the same problem in Go, Rust, Python and TypeScript.
- [Structured concurrency](../../concurrency/structured-concurrency.md) — owned task scopes and joins, the idea behind "prefer joining threads".
- [False sharing](../../performance/hardware/false-sharing.md) — why two threads writing neighbouring data can be slow even without a race.
- [Atomics and memory ordering in Rust](../../rust/concurrency/atomics-and-memory-ordering.md) — the same memory orders from Rust's side.
- [Go memory model and data races](../../go/concurrency/memory-model-and-data-races.md) — another language's memory model and race detector.
