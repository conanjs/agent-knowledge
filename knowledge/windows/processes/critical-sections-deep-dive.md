---
schema: deep-dive/v1
topic: windows/processes
status: verified
applies-to: ["Windows Server 2003 SP1 and newer (the documented behaviour; Windows XP is named where it differs)", "Windows 11 Pro 10.0.26300 x64 for the lab results", "ReactOS 0.4.15 source for the code walk"]
last-verified: 2026-12-21
last-updated: 2026-12-21
synthesized-into: []
ranked-sources: true
tags: [windows, critical-section, critical_section, lock, mutex, srw-lock, mutual-exclusion, spin-count, recursion, lock-contention, fairness, lock-convoy, abandoned-mutex, entercriticalsection, tryentercriticalsection, threads, synchronization, reactos]
---

# Critical sections on Windows: a lock in your own memory, and what happens when it is contended

## Summary
**TL;DR:** A critical section (`CRITICAL_SECTION`) is a lock for the threads of **one** process. It is not a kernel object and has no handle: it is 40 bytes of the process's own memory (64-bit Windows) that the program allocates and Windows fills in. Taking and releasing it when nobody else wants it stays in user mode and cost about 19 nanoseconds per pair in the lab, against about 375 for a mutex, which is a kernel object. Only when the lock is already owned does a thread do more: it may first spin (retry in a loop), and then it sleeps in the kernel until the owner leaves; a sleeping waiter used 0.0 ms of processor time in 500 ms. The lock remembers its owner, so the same thread can enter again (recursion) and must leave once per entry. It has no time-out, it does not hand the lock over in arrival order, and it cannot tell that its owner died: a critical section whose owner thread ended stays locked for ever, where a mutex reports `WAIT_ABANDONED`.
**Use this when:** choosing between a critical section, a mutex and a slim reader/writer (SRW) lock; reading a `CRITICAL_SECTION` in a debugger; explaining a hang in `RtlpWaitForCriticalSection`; setting a spin count; or reading C and C++ code on Windows, including libuv, that protects data with `EnterCriticalSection`.
**Depth:** what the lock is and where it lives; every field of the structure with measured values; each function and its options; the uncontended path, recursion, the contended path with spinning and sleeping; how `LockCount` encodes "locked", "a thread was woken" and the number of waiters; ordering and fairness; what goes wrong (owner thread ends, delete while owned, leave without owning, the deadlock time-out, process exit); a code walk through ReactOS's implementation; eight tests measured on Windows 11, with a mutex and an SRW lock next to it; a table for choosing a lock.

## 1. Mental model

### What problem it solves
Two threads that change the same data at the same time corrupt it. A *lock* lets one thread at a time run the code that touches the data; that stretch of code is also called a "critical section", and the Windows object is named after it. "Like a mutex object, a critical section object can be owned by only one thread at a time" ✅[^ms-cs].

### Analogy
A single toilet with an "occupied" sign on the door. You flip the sign yourself when you go in and when you come out: nobody else is involved, so it costs almost nothing. Only when you arrive and the sign says "occupied" do you need help: you may first stand at the door for a moment in case it opens (spinning), and then you sit down in the waiting room and ask the attendant to call you (sleeping in the kernel). A mutex is a toilet where you must ask the attendant for the key every single time, even when it is free. The attendant is the kernel, and asking him is what costs time.

### Words used in this doc

| Word | Plain meaning | Concrete example |
|---|---|---|
| **Owner** | The thread that holds the lock now | `OwningThread=19368` in the lab |
| **Recursion** | The owner taking the same lock again without blocking | `RecursionCount=3` after three entries |
| **Contention** | A thread wants the lock while another owns it | three threads blocked in `EnterCriticalSection` |
| **Spinning** | Retrying in a short loop instead of sleeping at once: "the thread enters a loop, checks to see if the lock is released, and if the lock is not released, the thread goes to sleep" ✅[^ms-cs] | a spin count of 4,000 |
| **Kernel wait** | The thread stops running until the kernel wakes it | a blocked waiter using 0.0 ms of processor time |
| **Fair, FIFO** | Waiters get the lock in the order they arrived (first in, first out) | what a critical section does *not* promise |
| **Abandoned** | The owner thread ended without releasing | a mutex reports it, a critical section cannot ✅[^ms-cs] |
| **Kernel object** | A resource the kernel owns and a process names by a handle; see [handles-and-file-objects-deep-dive.md](handles-and-file-objects-deep-dive.md) | a mutex; not a critical section |

## 2. Concept architecture

### The structure
The program provides the memory: "Typically, this is done by simply declaring a variable of type CRITICAL_SECTION." ✅[^ms-cs] It "must also not modify the object, but must treat it as logically opaque", and the object "cannot be moved or copied" ✅[^ms-init-spin]. Microsoft's debugger documentation shows the fields, as type `RTL_CRITICAL_SECTION` ✅[^ms-dbg].

| Field | Meaning | Measured on Windows 11 x64 ✅[^lab] |
|---|---|---|
| `DebugInfo` | pointer to a debugging record | — |
| `LockCount` | the lock state in one number (§3.5) | -1 when free, -2 when owned with no waiter |
| `RecursionCount` | "the number of times that the owning thread has called EnterCriticalSection" ✅[^ms-dbg] | 0, 1, 3 |
| `OwningThread` | the owner's thread identifier | the thread id of the caller; 0 when free |
| `LockSemaphore` | what waiters sleep on | 0 until the first thread had to wait, then `0xFFFFFFFFFFFFFFFF` |
| `SpinCount` | the spin count in the low 24 bits, flags in the top byte (§3.4) | `0xFA0` (4,000) when 4,000 was asked for; `0x20007D0` (2,000, and the flag `0x02`) with plain `InitializeCriticalSection` |

The lab filled 64 bytes with a marker and initialised a critical section in them: the last byte that changed was at offset 39, so the structure is 40 bytes on this system ✅[^lab].

### The functions and their options

| Function | What it does | Default, limits |
|---|---|---|
| `InitializeCriticalSection` | prepares the structure ✅[^ms-cs] | — |
| `InitializeCriticalSectionAndSpinCount(cs, n)` | the same, with a spin count | "always succeeds" since Windows Vista; on a single-processor system "the spin count is ignored and the critical section spin count is set to 0" ✅[^ms-init-spin] ✅[^ms-cs] |
| `InitializeCriticalSectionEx(cs, n, flags)` | the same, with flags | the one documented flag, `CRITICAL_SECTION_NO_DEBUG_INFO`: "created without debug information" ✅[^ms-init-ex] |
| `EnterCriticalSection` | takes the lock; "waits indefinitely for ownership" when it is owned ✅[^ms-cs] | no time-out parameter |
| `TryEnterCriticalSection` | takes the lock if it is free or already owned by the caller; "returns immediately, regardless of whether it obtained ownership" ✅[^ms-tryenter] | nonzero when entered, zero when another thread owns it ✅[^ms-tryenter] |
| `LeaveCriticalSection` | gives one entry back | must be called "once for each time that it entered" ✅[^ms-enter] |
| `SetCriticalSectionSpinCount(cs, n)` | changes the spin count | "returns the previous spin count" ✅[^ms-setspin] |
| `DeleteCriticalSection` | releases what initialising allocated | afterwards the object "can no longer be used for synchronization" ✅[^ms-enter] |

### Three locks side by side

| | Critical section | Mutex | SRW lock |
|---|---|---|---|
| Scope | "only by the threads of a single process" ✅[^ms-cs] | any process that has a handle; can be named ✅[^ms-mutex] | "cannot be shared across processes" ✅[^ms-srw] |
| Is a kernel object with a handle | no | yes ✅[^ms-mutex] | no |
| Size | 40 bytes (measured) ✅[^lab] | a handle | "the size of a pointer" ✅[^ms-srw] |
| Same thread may take it again | yes ✅[^ms-cs] | yes ✅[^ms-mutex] | no: exclusive mode "cannot be acquired recursively" ✅[^ms-srw] |
| Readers in parallel | no | no | yes, shared mode ✅[^ms-srw] |
| Time-out on waiting | no ✅[^ms-cs] | yes, "the wait functions accept a specified time-out interval" ✅[^ms-cs] | no |
| Knows that its owner died | no: "there is no way to tell whether a critical section has been abandoned" ✅[^ms-cs] | yes: `WAIT_ABANDONED` ✅[^ms-mutex] | no |
| Order of waiters | no first-come order ✅[^ms-cs] | "Do not assume a first-in, first-out (FIFO) order." ✅[^ms-mutex] | "neither fair nor FIFO" ✅[^ms-srw] |

## 3. How it works

### 3.1 The free path: no kernel
Microsoft describes the advantage as "a slightly faster, more efficient mechanism for mutual-exclusion synchronization (a processor-specific test and set instruction)" ✅[^ms-cs]: taking a free lock is one atomic instruction on a word of the structure, in the calling thread, with no system call. Measured for one thread and one lock, per pair of calls ✅[^lab].

| Lock | Take + release | After taking off the cost of the two calls themselves (about 4 ns) |
|---|---|---|
| Critical section | 18.7, 18.8, 21.5 ns (three runs) | about 15 to 18 ns |
| SRW lock, exclusive | 14.9, 15.0, 14.9 ns | about 11 ns |
| Mutex | 381.2, 375.3, 374.2 ns | about 371 to 377 ns |

The mutex pair is two system calls (`WaitForSingleObject`, `ReleaseMutex`) even when nobody else wants it; that is the factor of about 20.

### 3.2 Ownership and recursion
"When a thread owns a critical section, it can make additional calls to EnterCriticalSection or TryEnterCriticalSection without blocking its execution. This prevents a thread from deadlocking itself while waiting for a critical section that it already owns." ✅[^ms-cs] The structure counts the entries, and the lock is released only by the matching last `LeaveCriticalSection` ✅[^ms-enter]. Measured: after two `Enter` and one `TryEnter` by one thread, `RecursionCount` was 3 and `LockCount` still -2; a `TryEnter` from another thread returned false; after three `Leave` the fields were back to free ✅[^lab].

### 3.3 The contended path: spin, then sleep
1. If the lock is owned by another thread, the caller first spins, when a spin count is set and the machine has more than one processor: it "spins dwSpinCount times before performing a wait operation on a semaphore that is associated with the critical section. If the critical section becomes free during the spin operation, the calling thread avoids the wait operation." ✅[^ms-cs]
2. Otherwise it waits in the kernel until the owner leaves. A waiter that was blocked for about 510 ms used 0.0 ms of processor time, with the default spin count and with 4,000 ✅[^lab]: the spinning is over in far less than a millisecond, and after that the thread does not run.
3. While it waits, it occupies no completion-port slot: a thread of an I/O completion port that blocked in `EnterCriticalSection` let a second thread of the port take the next packet at once, although the port's concurrency value was 1 ✅[^lab]. The rule behind it is in [io-completion-ports-deep-dive.md](../io-completion-ports-deep-dive.md) §3.6.

### 3.4 Spin count: what it is for
Spinning pays when the lock is held for a very short time and another processor will release it within a few hundred instructions; sleeping and waking cost much more than that. "You can improve performance significantly by choosing a small spin count for a critical section of short duration. For example, the heap manager uses a spin count of roughly 4,000 for its per-heap critical sections." ✅[^ms-init-spin]

Measured, four threads taking and releasing one lock in a tight loop for one second, three runs ✅[^lab].

| Lock | Acquisitions per second, all four threads | Spread between the four threads in run 1 |
|---|---|---|
| Critical section, default spin count | 5.68, 5.90, 5.97 million | 1.31 to 1.54 million |
| Critical section, spin count 4,000 | 6.09, 6.03, 6.26 million | 1.37 to 1.64 million |
| SRW lock, exclusive | 32.6, 33.1, 33.3 million | 7.36 to 8.90 million |
| Mutex | 289, 291, 291 thousand | 72,281 to 72,551 |

The first row needs a note. The lab asked for a spin count of 0 there, but that is not what it got. A second program (the fix-up lab) read the `SpinCount` field after each kind of request; the values were the same in three runs ✅[^lab-fix].

| Request | `SpinCount` field | Low 24 bits | Top byte |
|---|---|---|---|
| `InitializeCriticalSection` | `0x20007D0` | 2,000 | `0x02` |
| `InitializeCriticalSectionAndSpinCount(0)` | `0x20007D0` | 2,000 | `0x02` |
| `InitializeCriticalSectionAndSpinCount(n)` for n = 1, 100, 2,000, 4,000 and 16,777,215 | n | n | `0x00` |
| `InitializeCriticalSectionEx(4000, 0)` | `0xFA0` | 4,000 | `0x00` |
| `InitializeCriticalSectionEx(4000, 0x01000000)` (the flag `CRITICAL_SECTION_NO_DEBUG_INFO`) | `0x1000FA0` | 4,000 | `0x01` |
| plain initialisation, then `SetCriticalSectionSpinCount(0)` (it returned 2000) | `0x2000000` | 0 | `0x02` |
| then `SetCriticalSectionSpinCount(4000)` (it returned 0) | `0x2000FA0` | 4,000 | `0x02` |

What the table shows:

1. **Asking for 0 at initialisation gives Windows' own default.** The field then holds 2,000 and the flag `0x02`, exactly as after plain `InitializeCriticalSection`. Every other number is stored as asked, without the flag. So the first row of the table above is "what Windows 11 chooses", not "no spinning".
2. **The top byte holds flags, the low 24 bits hold the count.** The flag given to `InitializeCriticalSectionEx` appeared in the top byte. `SetCriticalSectionSpinCount` changed only the low part, kept the flag, and returned the old low part.
3. **Only locks with the flag `0x02` had their count changed by Windows.** After one second of contention the low part had moved from 0 to 100, 103 and 100 (three runs) ✅[^lab-fix], and from 2,000 to 1,999 in the first lab ✅[^lab]. It does not always move: in the fix-up lab the default lock still read `0x20007D0` after its second. The lock without the flag never changed: it stayed `0xFA0` ✅[^lab-fix]. Microsoft's pages do not describe this flag. ReactOS's header gives the value `0x02000000` the name `RTL_CRITICAL_SECTION_FLAG_DYNAMIC_SPIN` ✅[^reactos-winnt], which fits what was measured; how Windows picks the new count was not found in any source.

The fix-up lab also ran the four-thread loop with the spin count really set to 0 ✅[^lab-fix]. Its loop is not the first lab's, so compare its rows with each other only.

| Setting | Acquisitions per second, all four threads, three runs |
|---|---|
| default (2,000 with the flag) | 7.00, 7.65, 7.24 million |
| 4,000 asked at initialisation | 7.25, 7.15, 7.27 million |
| default, then `SetCriticalSectionSpinCount(0)` | 15.21, 14.92, 15.30 million |

With four threads fighting for a lock that is held for a few nanoseconds, less spinning gave about twice the throughput on this machine. This is one loop on one machine, not a rule: measure the real workload before changing a spin count.

### 3.5 `LockCount`: one number, three facts
Since Windows Server 2003 SP1 the field packs three things ✅[^ms-dbg].

| Bits | Meaning |
|---|---|
| lowest bit | "If this bit is 0, the critical section is locked; if it is 1, the critical section is not locked." |
| next bit | "If this bit is 0, then a thread has been woken for this lock; if it is 1, no thread has been woken." |
| the rest | "the ones-complement of the number of threads waiting for the lock" |

Worked from the lab's values ✅[^lab]: -1 is all bits set: not locked, nobody woken, 0 waiting. -2 clears the lowest bit: locked, 0 waiting. -6, -10 and -14 were read with one, two and three threads blocked: each waiter lowers the value by 4. Microsoft's own example is -22: locked, no thread woken, five waiting ✅[^ms-dbg].

In Windows XP and Windows 2000 the same field meant something else: it "starts at -1 for an unlocked critical section. Each call of EnterCriticalSection increments this value", so 5 meant one owner and five waiters ✅[^ms-dbg]. A debugger note or an old article about `LockCount` must be read with the Windows version in mind.

### 3.6 Who gets the lock next
"Starting with Windows Server 2003 with Service Pack 1 (SP1), threads waiting on a critical section do not acquire the critical section on a first-come, first-serve basis. This change increases performance significantly for most code." ✅[^ms-cs] Before that, waiters were queued and "generally acquire the critical section in the order in which they were added to the queue", and "if threads are added to this queue at a fast enough rate, performance can be degraded because of the time it takes to awaken each waiting thread" ✅[^ms-cs]. Strict hand-over in arrival order means the lock sits unused while the chosen thread is being woken; letting any running thread take a free lock keeps it busy.

The price is stated on the same page: "some applications depend on first-in, first-out (FIFO) ordering and may perform poorly or not at all on current versions of Windows (for example, applications that have been using critical sections as a rate-limiter)" ✅[^ms-cs].

In the lab, three threads that began to wait 150 ms apart got the lock in arrival order in all three runs ✅[^lab]. That is what happened in a quiet test, not a promise: "There is no guarantee about the order in which waiting threads will acquire ownership of the critical section." ✅[^ms-enter]

### 3.7 What goes wrong

| Event | Documented result | Measured |
|---|---|---|
| The owner thread ends without leaving | "the state of the critical section is undefined" ✅[^ms-enter] | the fields stayed "locked, owner = the dead thread's id"; `TryEnterCriticalSection` from another thread returned false ✅[^lab] |
| The same with a mutex | the next waiter gets it with `WAIT_ABANDONED`, a sign that "an error has occurred and that any shared resource being protected by the mutex object is in an undefined state" ✅[^ms-mutex] | `WaitForSingleObject` returned `0x80` ✅[^lab] |
| Deleting it while it is owned | "the state of the threads waiting for ownership of the deleted critical section is undefined" ✅[^ms-delete] | not tested |
| Leaving without owning | "an error occurs that may cause another thread using EnterCriticalSection to wait indefinitely" ✅[^ms-leave] | not tested |
| Using it after `DeleteCriticalSection` | "memory corruption and other unexpected errors can occur" ✅[^ms-delete] | not tested |
| Initialising it twice | "results in undefined behavior" ✅[^ms-init-spin] | not tested |
| A wait that lasts very long | `EnterCriticalSection` "can raise EXCEPTION_POSSIBLE_DEADLOCK … if a wait operation on the critical section times out"; the interval is a registry value. "Do not handle a possible deadlock exception; instead, debug the application." ✅[^ms-enter] | not tested |
| The process is exiting | "if a call to EnterCriticalSection would block, it will instead terminate the process immediately" ✅[^ms-enter] | not tested |

A hang on a critical section shows in a debugger as a stack with `RtlpWaitForCriticalSection` near the top; the owner is found from the `OwningThread` field, and the chain of owners is followed "until either a loop is found or the final thread is not waiting" ✅[^ms-dbg-timeout].

### 3.8 A code walk through one implementation: ReactOS
ReactOS is an open-source system that implements the Windows interfaces. Its code is **not** Windows' code, and it implements the *older* `LockCount` meaning (the Windows XP one of §3.5). It is shown because it makes the three paths readable ✅[^reactos-cs].

| Step | ReactOS code | What it does |
|---|---|---|
| Initialise | `RtlInitializeCriticalSectionEx` | `LockCount = -1`, `RecursionCount = 0`, `OwningThread = 0`, `LockSemaphore = 0`; the spin count is kept only when there is more than one processor |
| Enter, free | `RtlEnterCriticalSection` | `InterlockedIncrement(&LockCount)` gives 0: the caller owns it, sets `OwningThread` and `RecursionCount = 1`. One atomic instruction, no system call |
| Enter, owned by the caller | the same function | the increment gives a value above 0 and `OwningThread` is the caller: `RecursionCount++` |
| Enter, owned by another | `RtlpWaitForCriticalSection` | creates an event object on first need and stores its handle in `LockSemaphore`; then waits on it. If no event could be created, `LockSemaphore` is set to an invalid-handle marker and the thread waits on a process-wide "keyed event" instead, with the address of the critical section as the key |
| A wait that times out | the same function | raises an exception with the code `STATUS_POSSIBLE_DEADLOCK` |
| Leave | `RtlLeaveCriticalSection` | `RecursionCount--`; when it reaches 0, clears the owner and decrements `LockCount`; if the result is not -1, somebody waits, and one waiter is woken (`RtlpUnWaitCriticalSection`) |
| Try | `RtlTryEnterCriticalSection` | one atomic compare-and-swap of `LockCount` from -1 to 0; no waiting |
| Delete | `RtlDeleteCriticalSection` | closes the event handle in `LockSemaphore`, if one was created |

On Windows 11 the lab read `LockSemaphore` as `0xFFFFFFFFFFFFFFFF` (the invalid-handle value) as soon as the first thread had to wait, and it stayed so ✅[^lab]. In ReactOS's code that value means "wait on the keyed event, no event object of my own" ✅[^reactos-cs]. Whether Windows 11 uses it for the same purpose was not checked here.

## 4. Worked examples

### 4.1 One lock, four threads: the fields at each step
Read from test T2 and T3 of the lab (run 1; thread ids differ between runs) ✅[^lab].

| # | Event | `LockCount` | Read as | `RecursionCount` | `OwningThread` | `LockSemaphore` |
|---|---|---|---|---|---|---|
| 1 | initialised | -1 | not locked, 0 waiting | 0 | 0 | 0 |
| 2 | main thread enters | -2 | locked, 0 waiting | 1 | 19368 | 0 |
| 3 | main thread enters twice more | -2 | locked, 0 waiting | 3 | 19368 | 0 |
| 4 | another thread tries (`TryEnter`) | -2 | — the call returned false | 3 | 19368 | 0 |
| 5 | main thread leaves twice | -2 | locked, 0 waiting | 1 | 19368 | 0 |
| 6 | thread W1 calls `Enter` and blocks | -6 | locked, 1 waiting | 1 | 19368 | `0xFFFF…FFFF` |
| 7 | W2 blocks | -10 | locked, 2 waiting | 1 | 19368 | `0xFFFF…FFFF` |
| 8 | W3 blocks | -14 | locked, 3 waiting | 1 | 19368 | `0xFFFF…FFFF` |
| 9 | main thread leaves; W1, W2, W3 enter and leave in turn | -1 | not locked, 0 waiting | 0 | 0 | `0xFFFF…FFFF` |

Rows 6 to 8 are a second critical section in the lab (test T3), with the same owner thread; they are joined here into one story.

### 4.2 The lab: eight tests on Windows 11
`CritSecLab.cs` is one C# file that calls the Win32 functions directly and reads the structure's memory to show it. It ran three times on Windows 11 Pro 10.0.26300 x64 with 12 logical processors ✅[^lab].

| Test | What it does | Result |
|---|---|---|
| T1 | initialises in marked memory; reads the fresh state; changes the spin count; deletes | 40 bytes touched; fresh state `LockCount` -1, owner 0; `SetCriticalSectionSpinCount(100)` returned 4000; after `DeleteCriticalSection` every field read 0 |
| T2 | one thread enters three times; another tries | §4.1 rows 2 to 5 |
| T3 | three threads block on an owned lock, 150 ms apart | `LockCount` -6, -10, -14; they got the lock in the order W1, W2, W3 in all three runs |
| T4 | a thread blocked for about 510 ms | 0.0 ms of processor time used while blocked, with both spin settings |
| T5 | one thread, 5,000,000 take-and-release pairs (500,000 for the mutex) | §3.1 |
| T6 | four threads, one lock, one second | §3.4; in every case the shared counter equalled the sum of the threads' own counts, so no update was lost |
| T7 | a thread ends while it owns the lock | §3.7 rows 1 and 2 |
| T8 | completion port with concurrency value 1; two port threads; each takes a packet and then calls `EnterCriticalSection` on a lock the main thread holds for 405 ms | both threads got their packets at 0 ms; both entered at 404 to 405 ms |

Two details of T6. The mutex gave almost equal shares to the four threads (72,281 to 72,551 in run 1), while the critical section and the SRW lock did not (1.31 to 1.54 million; 7.36 to 8.90 million). And the mutex did about 290,000 acquisitions per second against about 5.9 million for the critical section and 33 million for the SRW lock. The numbers include the cost of calling from C# (about 4 ns per pair of calls), which is the same for all four.

## 5. Reference & invariants

### Choosing a lock

| Need | Use | Why |
|---|---|---|
| Protect data inside one process, the same thread may re-enter | critical section | recursive, user-mode when free ✅[^ms-cs] |
| Protect data inside one process, never re-entered, many readers | SRW lock | pointer-sized, shared mode; "do not detect incorrect recursive use" ✅[^ms-srw] |
| Lock across processes | mutex | "For similar synchronization between the threads of different processes, use a mutex object." ✅[^ms-init-spin] |
| Wait with a time-out | mutex | only the wait functions take one ✅[^ms-cs] |
| Detect an owner that died | mutex | `WAIT_ABANDONED` ✅[^ms-mutex] |
| Strict first-come order | none of the three | build it with events, as the page on critical sections suggests ✅[^ms-cs] |

### Invariants
- A critical section is memory of the process; it has no handle and cannot leave the process ✅[^ms-cs].
- One `LeaveCriticalSection` per successful `EnterCriticalSection` or `TryEnterCriticalSection` ✅[^ms-enter].
- The structure must stay where it is and must be deleted before it is initialised again ✅[^ms-init-spin].
- A free critical section read `LockCount` -1, `RecursionCount` 0 and `OwningThread` 0 on Windows 11 ✅[^lab].

## 6. Trade-offs, pitfalls & misconceptions

| Case | What happens | Why |
|---|---|---|
| A thread is killed (`TerminateThread`) or exits while it owns a critical section | every later `EnterCriticalSection` on it waits for ever | no abandonment detection (§3.7) ✅[^ms-cs] ✅[^lab] |
| Using a critical section as a turn-taking device (two threads alternating) | one thread can take it many times in a row | no arrival order since Windows Server 2003 SP1 (§3.6) ✅[^ms-cs] |
| "Asking for a spin count of 0 at initialisation means no spinning" | on the lab machine the field then read `0x20007D0`: 2,000 and the flag `0x02`, Windows' default | only `SetCriticalSectionSpinCount(0)` after initialisation set the count to 0 (§3.4) ✅[^lab-fix] |
| Reading `LockCount` as "number of waiters" | wrong on current Windows; -2 means "locked, nobody waits" | the encoding changed after Windows XP (§3.5) ✅[^ms-dbg] |
| Copying a structure that contains a `CRITICAL_SECTION` | the copy is not a valid lock | it "cannot be moved or copied" ✅[^ms-init-spin] |
| Putting a critical section in shared memory to lock between processes | does not work | it "can be used only by the threads of a single process" ✅[^ms-cs] |
| Catching `EXCEPTION_POSSIBLE_DEADLOCK` and going on | hides a real deadlock | "instead, debug the application" ✅[^ms-enter] |
| Holding the lock across slow work (I/O, a call into unknown code) | every other thread that needs it sleeps; with a completion port, more port threads start to run | §3.3 point 3 ✅[^lab] |
| Expecting the recursion of a critical section from an SRW lock | the thread deadlocks with itself | exclusive SRW locks are not recursive ✅[^ms-srw] |
| "A mutex is just a slower critical section" | it also works across processes, has a time-out and reports an abandoned owner | §2 table |

### What this doc does not show
- The code of Windows' own implementation: §3.8 is ReactOS and uses the older `LockCount` meaning.
- What the value of `LockSemaphore` means on Windows 11, and how Windows changes the spin count of a lock that carries the flag `0x02`: the labs report the values only.
- Behaviour under real contention patterns of an application, on other processor counts, or on other Windows versions: one machine, short synthetic loops.
- Condition variables, `WaitOnAddress` and the C++ and .NET lock types built on these primitives.

### Takeaways
- A critical section is cheap because the free case never enters the kernel; a mutex always does.
- It trusts its users completely: it has no time-out, no order and no way to notice a dead owner.
- Keep the locked stretch short, never end or kill a thread inside it, and release on every path out.
- Read `LockCount` with the Windows version in mind: -1 free, -2 owned, and 4 less for each waiter.

## References
- [Critical Section Objects](https://learn.microsoft.com/en-us/windows/win32/sync/critical-section-objects) — Microsoft Learn, living. Rank 1. Backs: what a critical section is, single process, no abandonment detection, no time-out, recursion, spinning, the change of ordering in Windows Server 2003 SP1 and its reason, the memory is the process's. [^ms-cs]
- [EnterCriticalSection function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-entercriticalsection) — Microsoft Learn, living. Rank 1. Backs: one leave per entry, no ordering guarantee, a terminated owner, the possible-deadlock exception, process exit. [^ms-enter]
- [TryEnterCriticalSection function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-tryentercriticalsection) — Microsoft Learn, living. Rank 1. Backs: returns at once; the return values. [^ms-tryenter]
- [LeaveCriticalSection function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-leavecriticalsection) — Microsoft Learn, living. Rank 1. Backs: leaving without ownership. [^ms-leave]
- [InitializeCriticalSectionAndSpinCount function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-initializecriticalsectionandspincount) — Microsoft Learn, living. Rank 1. Backs: always succeeds since Windows Vista, opaque and not movable, initialising twice, the spin count and the heap manager's value, a mutex for other processes. [^ms-init-spin]
- [InitializeCriticalSectionEx function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-initializecriticalsectionex) — Microsoft Learn, living. Rank 1. Backs: the flag `CRITICAL_SECTION_NO_DEBUG_INFO`. [^ms-init-ex]
- [SetCriticalSectionSpinCount function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-setcriticalsectionspincount) — Microsoft Learn, living. Rank 1. Backs: returns the previous spin count. [^ms-setspin]
- [DeleteCriticalSection function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-deletecriticalsection) — Microsoft Learn, living. Rank 1. Backs: deleting while owned; use after deletion. [^ms-delete]
- [Mutex Objects](https://learn.microsoft.com/en-us/windows/win32/sync/mutex-objects) — Microsoft Learn, living. Rank 1. Backs: named and shared between processes, recursion, no FIFO order, `WAIT_ABANDONED`. [^ms-mutex]
- [Slim Reader/Writer (SRW) Locks](https://learn.microsoft.com/en-us/windows/win32/sync/slim-reader-writer--srw--locks) — Microsoft Learn, living. Rank 1. Backs: single process, pointer size, shared and exclusive mode, no recursion, not fair. [^ms-srw]
- [Displaying a Critical Section](https://learn.microsoft.com/en-us/windows-hardware/drivers/debugger/displaying-a-critical-section) — Microsoft Learn (Windows debugger), living. Rank 1. Backs: the fields of `RTL_CRITICAL_SECTION`; the meaning of `LockCount` in Windows XP and since Windows Server 2003 SP1; the -22 example. [^ms-dbg]
- [Critical Section Time Outs](https://learn.microsoft.com/en-us/windows-hardware/drivers/debugger/critical-section-time-outs) — Microsoft Learn (Windows debugger), living. Rank 1. Backs: `RtlpWaitForCriticalSection` on the stack; following the chain of owners. [^ms-dbg-timeout]
- [`sdk/lib/rtl/critical.c` at 0.4.15-release](https://github.com/reactos/reactos/blob/0.4.15-release/sdk/lib/rtl/critical.c) — ReactOS project source. Rank 1. For claims about ReactOS only. Backs: §3.8. [^reactos-cs]
- Lab [`research/windows/handles-and-critical-sections-lab-windows/`](../../../research/windows/handles-and-critical-sections-lab-windows/README.md): `CritSecLab.cs` and `critsec-output-1.txt` to `critsec-output-3.txt` (the program's source and the source list are also in [`research/windows/handles-and-critical-sections-2026-12-21/`](../../../research/windows/handles-and-critical-sections-2026-12-21/README.md)); Windows 11 Pro 10.0.26300 x64, 12 logical processors, .NET Framework C# compiler 14.8, three runs, 2026-12-21. Rank 1 (primary measurement). Backs: every measured value in §2 to §6. [^lab]
- [`sdk/include/xdk/winnt_old.h` at 0.4.15-release](https://github.com/reactos/reactos/blob/0.4.15-release/sdk/include/xdk/winnt_old.h) — ReactOS project source. Rank 1. For claims about ReactOS only. Backs: the name `RTL_CRITICAL_SECTION_FLAG_DYNAMIC_SPIN` for the value `0x02000000`. [^reactos-winnt]
- Lab [`research/windows/fixup-lab-windows/`](../../../research/windows/fixup-lab-windows/README.md): `FixupLab.cs`, tests T2 and T3, and `fixup-output-1.txt` to `fixup-output-3.txt`; Windows 11 Pro 10.0.26300 x64, 12 logical processors, three runs, 2026-12-21. Rank 1 (primary measurement). Backs: the `SpinCount` field table and the second throughput table of §3.4. [^lab-fix]

## Related
- [handles-and-file-objects-deep-dive.md](handles-and-file-objects-deep-dive.md) — kernel objects and handles, which a mutex has and a critical section does not.
- [../io-completion-ports-deep-dive.md](../io-completion-ports-deep-dive.md) — why a port thread that blocks on a lock lets another thread run.
- [processes-threads-and-handles.md](processes-threads-and-handles.md) — threads and the other ways to run work concurrently.
- [scheduling-and-priorities.md](scheduling-and-priorities.md) — how the scheduler picks the thread that runs next.
