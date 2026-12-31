---
schema: knowledge-doc/v1
type: concept
topic: cpu-architecture
status: verified
applies-to: ["x86-64 and ARM64 CPUs, C#/.NET (Interlocked, Lock), C/C++11 atomics, Linux (futex), Windows (WaitOnAddress, SRWLock), and macOS (os_unfair_lock, os_sync_wait_on_address)"]
last-verified: 2026-12-31
last-updated: 2026-12-31
ranked-sources: true
tags: [atomics, lock-prefix, split-lock, lse, ll-sc, cas, memory-order, futex, waitonaddress, srwlock, os-unfair-lock, interlocked]
---

# Atomic operations and cross-OS synchronization: silicon to Windows, Linux, and macOS

## Summary
**TL;DR:** An **atomic operation** executes as an indivisible unit across all CPU cores without intermediate values being observed: on **x86-64**, `LOCK`-prefixed instructions (`LOCK XADD`, `LOCK CMPXCHG`) lock a single cache line via MESI (falling back to a catastrophic system-wide **bus lock** on unaligned split locks); on **ARM64**, older **LL/SC** retry loops (`LDAXR`/`STLXR`) are superseded by **ARMv8.1 LSE** single-instruction atomics (`LDADDAL`, `CASAL`). Modern OS kernels—**Linux (`futex`)**, **Windows (`WaitOnAddress` / `SRWLock`)**, and **macOS (`os_unfair_lock` / `os_sync_wait_on_address`)**—all build fast locks by attempting a zero-syscall user-space atomic CAS first and dropping into a kernel wait queue only under contention.
**Use this when:** understanding what `Interlocked`, C++ `std::atomic`, or a `lock` actually executes on x86-64 vs. ARM64; choosing between lock-free atomics and OS mutexes; comparing low-level synchronization primitives across Windows, Linux, and macOS.
**Not this doc:** C# `lock`, `Monitor`, `SemaphoreSlim`, and `Mutex` API usage → `dotnet/concurrency/locks-and-interlocked.md`; .NET reordering labs → `dotnet/concurrency/memory-model.md`.

## Problem
Developers treat atomics either as "free magic" or as mysterious black boxes: assuming `count++` is atomic (losing updates), misaligning an atomic variable across a 64-byte cache-line boundary (triggering x86 split-lock bus locks that stall the entire server), spinning endlessly in user space (causing priority inversion on macOS/mobile), or ignoring how ARM64's weaker memory ordering and LL/SC vs. LSE instructions differ from x86-64 ✅[^1][^3][^6][^10].

## Mental model
**Analogy:** a bank vault turnstile backed by a waiting lounge.
- **Plain read-modify-write (`count++`):** two clerks read the ledger (`41`), walk to their desks, calculate `42`, and both overwrite `42`—one deposit vanishes.
- **Hardware atomic (`LOCK XADD` / `LDADDAL`):** an indivisible mechanical counter bolted to the ledger—no clerk can slip between read and write, enforced by the cache coherence controller holding exclusive ownership of that 64-byte line.
- **Futex / `WaitOnAddress` / `os_sync_wait_on_address`:** the fast-path turnstile sits in the lobby (**user space**). If the vault is free, one atomic CAS clicks the latch open with **zero call to the building manager (OS kernel)**. Only if someone else is already inside does the thread ask the manager (**syscall**) to put it to sleep in the waiting lounge until the holder rings the wake bell.

**Artifact:** layered stack from language atomics down to x86-64/ARM64 silicon and OS kernel wait primitives.

```mermaid
flowchart TB
  LANG["Language / Runtime Layer<br/>C# Interlocked · System.Threading.Lock · C++ std::atomic"]

  subgraph FAST["Uncontended Fast Path (100% User Space, 0 Syscalls)"]
    X86["x86-64: LOCK XADD / LOCK CMPXCHG<br/>(Cache locking via MESI; TSO + full barrier)"]
    ARM["ARM64: ARMv8.1 LSE (LDADDAL / CASAL)<br/>or ARMv8.0 LL/SC loop (LDAXR / STLXR)"]
  end

  subgraph SLOW["Contended Slow Path (Kernel Wait Queue)"]
    LIN["Linux: futex(2)<br/>FUTEX_WAIT / FUTEX_WAKE"]
    WIN["Windows: WaitOnAddress<br/>WakeByAddressSingle / All · SRWLock"]
    MAC["macOS (XNU): os_unfair_lock<br/>os_sync_wait_on_address / wake"]
  end

  LANG -->|Try atomic CAS| FAST
  FAST -->|CAS failed / busy| SLOW
  SLOW -->|Owner releases + wakes| FAST
```

## How it works

### 1. Hardware atomics on x86-64: `LOCK` prefix, cache locking, and split locks
Simple aligned 32-bit reads/writes (and aligned 64-bit reads/writes on 64-bit platforms) are atomic by themselves, but compound read-modify-write (`count++`) is three separate steps (`LOAD`, `ADD`, `STORE`) and races under concurrency ✅[^4][^6].
- **`LOCK` prefix (`LOCK XADD`, `LOCK CMPXCHG`, `LOCK CMPXCHG16B`):** guarantees atomicity across all cores and acts as a full memory barrier (draining the core's Store Buffer) ✅[^8].
- **Cache locking (fast path):** on modern x86-64 CPUs, if the target operand lies completely inside one Write-Back cache line, the core acquires exclusive MESI ownership locally and locks only that cache line—other cores keep working freely on other lines ✅[^1].
- **Split locks and bus locks (catastrophic fallback):** if an atomic operand **crosses two cache lines** (unaligned **split lock**) or targets non-Write-Back memory, the CPU asserts a system-wide **bus lock**—thousands of cycles slower and stalling every other core on the machine ✅[^1]. Modern Linux kernels detect split/bus locks via hardware `#AC` / `#DB` exceptions (`split_lock_detect=warn|fatal`) and throttle or terminate offending user tasks ✅[^1].

### 2. Hardware atomics on ARM64: LL/SC vs. ARMv8.1 LSE & weak ordering
Unlike x86-64's Total Store Order (TSO), ARM64 has a **weakly ordered** memory model requiring explicit acquire/release instructions (`LDAR`, `STLR`) or barrier instructions (`DMB ISH`) to order ordinary loads and stores ✅[^9][^10]. ARM64 supports two atomic mechanisms:
- **ARMv8.0 LL/SC (`LDAXR` / `STLXR`):** Load-Acquire Exclusive reserves the cache line in a local exclusive monitor; Store-Release Exclusive succeeds only if no other core touched the line meanwhile—otherwise software must loop and retry. Under heavy multi-core contention, competing LL/SC loops repeatedly invalidate each other's reservations, causing livelock and interconnect thrashing.
- **ARMv8.1+ LSE (Large System Extensions — `LDADDAL`, `CASAL`, `SWPAL`):** single-instruction atomic read-modify-write operations with built-in Acquire (`A`) and Release (`L`) semantics (used on modern ARM64 servers and Apple Silicon) that execute directly in the cache/interconnect without software retry loops, scaling dramatically better across many cores.

### 3. Memory ordering models & lock-free patterns (C# & C/C++11)
C++11 / C11 formalize the memory-order spectrum shared across modern languages ✅[^10]:
- **`relaxed`:** guarantees atomicity of the single variable only—no cross-variable ordering.
- **`acquire` (on loads) / `release` (on stores):** one-way barriers for producer-consumer handoffs (C# `Volatile.Read` / `Volatile.Write` ✅[^7]).
- **`acq_rel` / `seq_cst`:** bidirectional ordering; **`seq_cst`** (and every C# `Interlocked` method ✅[^5][^7]) enforces a full memory fence so stores drain before later loads.
- **CAS loops & the ABA problem:** `Interlocked.CompareExchange(ref loc, next, expected)` updates `loc` only if it still equals `expected` ✅[^5]. In lock-free pointer structures, if Thread A reads pointer `A`, pauses while Thread B changes `A → B → A` (reusing freed memory at address `A`), Thread A's CAS falsely succeeds even though the underlying state changed (**ABA problem**), solved using tagged version counters (e.g., 128-bit `CMPXCHG16B`) or safe memory reclamation (hazard pointers / epochs).

### 4. How Linux, Windows, and macOS build blocking locks on atomics
Spinning in a tight user-space CAS loop burns 100% CPU and can deadlock via **priority inversion** if a high-priority thread spins waiting for a preempted low-priority lock holder. Every major OS therefore pairs user-space atomics with a kernel wait queue on an address:

- **Linux — `futex(2)`:** operates on a 32-bit aligned integer ("futex word") in user-space memory ✅[^2]. Acquiring an uncontended lock is a single atomic CAS in user space (zero syscalls). Only on contention does the thread call `futex(uaddr, FUTEX_WAIT, expected, ...)`, which atomically re-verifies `*uaddr == expected` inside the kernel (preventing lost wakeups) before sleeping until the holder updates `*uaddr` and invokes `FUTEX_WAKE` ✅[^2]. `glibc` `pthread_mutex_t`, Rust `Mutex`, and .NET CoreCLR on Linux all build on `futex`.
- **Windows — `WaitOnAddress` & `SRWLock`:**
  - **`WaitOnAddress` / `WakeByAddressSingle` / `WakeByAddressAll`:** Windows's direct futex counterpart (1, 2, 4, or 8 bytes)—atomically compares `*Address` to an undesired value and sleeps in the kernel if equal, without allocating a kernel `HANDLE` ✅[^3]. Because spurious wakeups are explicitly allowed, callers must re-check the value in a loop ✅[^3].
  - **`SRWLock` (Slim Reader/Writer Lock):** lightweight in-process pointer-sized lock supporting concurrent shared readers or one exclusive writer, using user-space atomics plus kernel wait fallback (shared acquisitions must not be recursive) ✅[^4].
- **macOS (Darwin / XNU) — `os_unfair_lock` & `os_sync_wait_on_address`:**
  - **`os_unfair_lock`:** replaced deprecated `OSSpinLock` specifically to eliminate priority-inversion livelocks on Darwin/Apple Silicon; uses a fast user-space atomic path and parks contended waiters in XNU kernel wait queues with lock-ownership priority donation ✅[^11].
  - **`os_sync_wait_on_address`:** Apple's public low-level address wait/wake API (alongside `os_sync_wake_by_address_any`/`all`), providing futex-style waiting on arbitrary memory words for custom synchronization primitives ✅[^12].

## Worked example
Compare **lock-free CAS** vs. **blocking `lock`** in C# on x86-64 and ARM64 across OSes:

```csharp
// 1. Lock-free atomic capped increment via CAS loop
int TryAddCapped(ref int balance, int delta, int cap)
{
    int current, next;
    do
    {
        current = Volatile.Read(ref balance);
        if (current + delta > cap) return current;
        next = current + delta;
    } while (Interlocked.CompareExchange(ref balance, next, current) != current);
    return next;
}

// 2. Blocking critical section via .NET 9+ System.Threading.Lock
private readonly Lock _gate = new();
void UpdateComplexState()
{
    using (_gate.EnterScope()) { /* multi-field mutation */ }
}
```

1. **`TryAddCapped` (100% user space):**
   - On **x86-64**, `Interlocked.CompareExchange` compiles to `LOCK CMPXCHG [rcx], edx` (single cache-locked instruction + full fence ✅[^1][^5]).
   - On **ARM64 (LSE)**, RyuJIT emits `CASAL` (single atomic instruction with acquire-release ordering); on older ARMv8.0 without LSE, it emits an `LDAXR`/`STLXR` retry loop.
   - Zero OS syscalls, regardless of whether running on Windows, Linux, or macOS.
2. **`UpdateComplexState` (`_gate.EnterScope()`):**
   - **Uncontended fast path:** performs one atomic CAS on the lock's state word in user space—completes in nanoseconds with zero kernel transition.
   - **Contended slow path:** after brief adaptive spinning (emitting `PAUSE` on x86-64 / `YIELD` on ARM64), the .NET runtime parks the OS thread using the host OS's wait primitive (`WaitOnAddress`/kernel wait on Windows ✅[^3], `futex` on Linux ✅[^2], or XNU wait queue on macOS ✅[^11][^12]) so another runnable thread can use the CPU core.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Atomic operand misaligned across a 64-byte cache-line boundary on x86-64 (e.g., via `FieldOffset` or packed structs) | Thousands-of-cycles system-wide stall, kernel log throttling, or `SIGBUS` under `split_lock_detect=fatal` | Hardware must acquire a global **bus lock** spanning two cache lines ✅[^1] |
| Assuming `WaitOnAddress` or `futex(FUTEX_WAIT)` only returns when signaled | Subtle race bug where thread proceeds while condition is still false | Both OS APIs permit **spurious wakeups**; callers must always re-check the predicate inside a `while` loop ✅[^2][^3] |
| Using a pure user-space spinlock on macOS/iOS (`OSSpinLock`) | Severe hang or battery drain under heterogeneous QoS / P-core + E-core scheduling | A high-priority spinner starves a lower-priority lock holder from ever running to release the lock; use `os_unfair_lock` ✅[^11] |
| Recursive shared acquisition of Windows `SRWLock` | Deadlock when a writer arrives between the first and second shared acquire | Shared-mode `SRWLock` is explicitly non-recursive ✅[^4] |
| Heavy contention on a single `Interlocked` variable across 64+ cores / 2 NUMA sockets | Throughput drops worse than a batched or sharded design | Every atomic RMW requires exclusive MESI ownership transfer across the interconnect; shard per-core instead |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **Single-variable hardware atomic (`Interlocked` / `std::atomic`)** | Zero syscalls, never blocks or deadlocks, nanosecond uncontended latency ✅[^5][^6] | Limited to 1–2 words; CAS loops retry under contention; vulnerable to ABA on pointers |
| **Futex-backed OS lock (`Lock`, `SRWLock`, `pthread_mutex`, `os_unfair_lock`)** | Zero-syscall uncontended fast path + CPU-friendly sleeping and priority handling under contention ✅[^2][^4][^11] | Contended wakeups incur kernel context-switch overhead (microseconds) |
| **ARMv8.1 LSE vs. ARMv8.0 LL/SC** | Single-instruction hardware atomics avoid retry storms on high-core-count servers | Requires ARMv8.1+ silicon (or runtime dispatch, which modern .NET/GCC/LLVM emit) |

## Takeaways
- Always keep atomic variables **naturally aligned** (never crossing a 64-byte cache-line boundary) to stay on fast cache locking and avoid catastrophic x86 split-lock bus locks. [rule-candidate]
- Prefer futex-style OS locks (`System.Threading.Lock`, `SRWLock`, `pthread_mutex_t`, `os_unfair_lock`) over hand-rolled user-space spinlocks to prevent CPU burn and priority inversion. [rule-candidate]
- Wrap every `WaitOnAddress`, `futex`, or `os_sync_wait_on_address` wait in a `while` loop that re-validates the atomic condition against spurious wakeups. [rule-candidate]
- Use `Interlocked` / `std::atomic` for simple single-variable state transitions and low-contention counters; shard counters per thread/core under high contention. [rule-candidate]

## Verification status
- Verified: 28 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- [Bus lock detection and handling (x86)](https://docs.kernel.org/arch/x86/buslock.html) — Linux Kernel documentation, living. Rank 1. Backs: Problem; How it works §1; Worked example; Edge cases. [^1]
- [futex(2) — fast user-space locking](https://man7.org/linux/man-pages/man2/futex.2.html) — Linux man-pages project, living. Rank 1. Backs: How it works §4; Worked example; Edge cases; Trade-offs. [^2]
- [WaitOnAddress function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-waitonaddress) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §4; Worked example; Edge cases. [^3]
- [Slim Reader/Writer (SRW) Locks](https://learn.microsoft.com/en-us/windows/win32/sync/slim-reader-writer--srw--locks) — Microsoft Learn, living. Rank 1. Backs: How it works §1, §4; Edge cases; Trade-offs. [^4]
- [Interlocked Class (System.Threading)](https://learn.microsoft.com/en-us/dotnet/api/system.threading.interlocked) — Microsoft Learn, living. Rank 1. Backs: How it works §3; Worked example; Trade-offs. [^5]
- [Interlocked Variable Access (Win32)](https://learn.microsoft.com/en-us/windows/win32/sync/interlocked-variable-access) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §1; Trade-offs. [^6]
- [.NET Memory Model](https://github.com/dotnet/runtime/blob/main/docs/design/specs/Memory-model.md) — .NET Runtime team, living. Rank 1. Backs: How it works §3. [^7]
- [Manuals for Intel 64 and IA-32 Architectures](https://www.intel.com/content/www/us/en/developer/articles/technical/intel-sdm.html) — Intel Corporation, living. Rank 1. Backs: How it works §1. [^8]
- [Learn the architecture: Memory Systems, Ordering, and Barriers](https://developer.arm.com/documentation/102336/0100/Memory-barriers) — Arm Developer Documentation, living. Rank 1. Backs: How it works §2. [^9]
- [os_unfair_lock](https://developer.apple.com/documentation/os/os_unfair_lock) — Apple Developer Documentation, living. Rank 1. Backs: How it works §4; Worked example; Edge cases; Trade-offs. [^11]
- [os_sync_wait_on_address](https://developer.apple.com/documentation/os/os_sync_wait_on_address) — Apple Developer Documentation, living. Rank 1. Backs: How it works §4; Worked example. [^12]
- [std::memory_order](https://en.cppreference.com/w/cpp/atomic/memory_order) — cppreference.com, living. Rank 3. Backs: Problem; How it works §2, §3. [^10]

## Related
- [CPU execution pipeline, cache internals, and C# behind the scenes](pipeline-and-cache-internals.md) — Store Buffers, MESI coherence, and cache lines underneath atomic instructions.
- [Cores, hardware threads, OS threads, and multi-level scheduling](cores-threads-and-scheduling.md) — what happens when a contended lock parks an OS thread.
- [Dual-processor systems and NUMA architecture](dual-processor-and-numa.md) — why cross-socket atomic contention amplifies latency over UPI/Infinity Fabric.
- [Hardware and OS concurrency reference](hardware-and-os-concurrency-reference.md) — side-by-side x86-64/ARM64 and Linux/Windows/macOS tables.
- `dotnet/concurrency/locks-and-interlocked.md` and `dotnet/concurrency/memory-model.md` — C# lock lowerings, `Interlocked` benchmarks, and store-buffer lab tests.
