---
schema: knowledge-doc/v1
type: concept
topic: dotnet/systems-internals
status: verified
applies-to: [".NET 10 (runtime 10.0.12, C# 14)", "x86-64 and ARM64 CPUs", "Windows (IOCP/WaitOnAddress), Linux (epoll/futex/EEVDF), and macOS (kqueue/os_unfair_lock)"]
last-verified: 2026-12-31
last-updated: 2026-12-31
derived-from: [dotnet/systems-internals/csharp-to-silicon-deep-dive.md]
ranked-sources: true
tags: [csharp, atomics, volatile, interlocked, lock, futex, waitonaddress, syscalls, iocp, epoll, threadpool, scheduler]
---

# C# to atomics, schedulers, and the OS kernel

## Summary
**TL;DR:** Concurrency and I/O keywords in C# map cleanly across the **user-mode / kernel-mode boundary**: `Volatile` and `Interlocked` stay 100% in user space—emitting acquire/release accesses, `LOCK XADD`/`LOCK CMPXCHG` (or ARM64 LSE `LDADDAL`/`CASAL`), and `lock or dword ptr [rsp], 0` Store-Buffer drains—while `System.Threading.Lock` drops into an OS futex wait queue (`WaitOnAddress` / `futex` / XNU) only under contention. Meanwhile, `async`/`await` I/O (`RandomAccess.ReadAsync`, sockets) crosses into the kernel once to submit non-blocking DMA to **IOCP / `epoll` / `kqueue`**, freeing the ThreadPool OS thread to run other `Task`s across the three stacked schedulers.
**Use this when:** choosing between `Volatile`, `Interlocked`, `lock`, `new Thread`, `Task.Run`, and `async`/`await`; explaining why blocking `.Result` starves a server while 200 concurrent `await`s barely add a single OS thread.
**Not this doc:** full `.NET 10.0.12` disassembly listings → [csharp-to-silicon-deep-dive.md](csharp-to-silicon-deep-dive.md); raw hardware atomics & OS futexes → `cpu-architecture/atomic-operations-and-os-sync.md`; ThreadPool starvation labs → `dotnet/concurrency/threads-and-the-thread-pool.md`.

## Problem
Without seeing how C# synchronization and I/O cross the CPU Store Buffer and OS kernel boundary, developers make costly mistakes: spinning on plain fields that RyuJIT hoists into registers, packing per-thread counters into one 64-byte cache line (measured **4.22× slower** from MESI false sharing), or wrapping blocking syscalls inside `Task.Run` and choking the ThreadPool under idle CPU ✅[^2][^6][^9][^lab].

## Mental model
**Analogy:** a busy courthouse with three queues.
- **`Volatile` & `Interlocked`** are quick stamps at the lobby desk (**user space, Ring 3**): no judge (**OS kernel**) is bothered, and `Interlocked` rings the brass bell (**full fence**) so every clerk's outbox (**Store Buffer**) empties first.
- **`lock (System.Threading.Lock)`** checks a hallway sign first (user-space atomic CAS). Only if the courtroom is occupied does the clerk hand you a buzzer and ask the bailiff (**kernel `WaitOnAddress` / `futex`**) to let you nap until the room clears.
- **`await` async I/O** drops your filing with the records department (**IOCP / `epoll` + NVMe/NIC DMA**) and walks straight back to serve the next client—never standing frozen in line for milliseconds.

**Artifact:** user-mode vs. kernel-mode crossings for five common C# primitives.

```mermaid
flowchart LR
  subgraph U["User Mode (Ring 3 / EL0) — Zero Syscalls"]
    V["Volatile.Read / Write"] --> SB["Acq/Rel Ordering (No JIT Hoist)"]
    I["Interlocked.*"] --> CPUA["x86 LOCK XADD/CMPXCHG · ARM64 LSE<br/>+ Store Buffer Drain"]
    L1["lock (uncontended)"] --> CAS["1 Atomic CAS on Lock Word"]
    TP[".NET ThreadPool"] --> WS["Global FIFO + Local LIFO Work-Stealing"]
  end

  subgraph K["Kernel Mode (Ring 0 / EL1) — SYSCALL / SVC"]
    L2["lock (contended)"] --> FUT["WaitOnAddress (Win) · futex (Linux) · XNU (macOS)"]
    IO["await RandomAccess / Socket"] --> CP["IOCP (Win) · epoll (Linux) · kqueue (macOS)<br/>+ Hardware DMA Interrupt"]
    SCH["OS Preemptive Scheduler"] --> CORE["Logical CPUs (SMT) → Physical Cores"]
  end

  CAS -.->|Contended| L2
  TP --> SCH
  CP -->|Wake completion| TP
```

## How it works

### 1. From C# `Volatile` and `Interlocked` to Store Buffers and cache locks
- **`Volatile.Read`/`Write`:** prevent RyuJIT from hoisting a field into a CPU register across loop iterations and emit acquire/release ordering (`MOV` on x86-64 TSO; `LDAR`/`STLR` on ARM64) ✅[^2].
- **`Interlocked.Increment` / `CompareExchange` / `MemoryBarrier`:** in `.NET 10.0.12` on x86-64, RyuJIT emits `lock xadd qword ptr [rcx], rax`, `lock cmpxchg dword ptr [rcx], edx`, and `lock or dword ptr [rsp], 0` (draining the core's Store Buffer on its own hot L1d stack slot without contending on shared lines) ✅[^1][^2][^lab]. On ARMv8.1+ (Apple Silicon / Graviton), RyuJIT emits single-instruction LSE atomics (`LDADDAL`/`CASAL`) and `DMB ISH`.
- **False sharing across C# threads:** incrementing adjacent `long[4]` slots from 4 `Parallel.For` threads requires exclusive MESI ownership of the same 64-byte cache line on every write—measured **1006.5 ms** unpadded vs. **238.3 ms** with `[StructLayout(LayoutKind.Explicit, Size = 128)]` (**4.22× slower**) ✅[^6][^lab].

### 2. How `lock (System.Threading.Lock)` bridges user space and the OS kernel
In .NET 9+, `lock` on a `System.Threading.Lock` lowers to `EnterScope()` / `Dispose()` ✅[^3]:
- **Fast path (uncontended):** a single atomic CAS flips the lock state in user memory—zero syscalls.
- **Slow path (contended):** spins briefly (emitting `PAUSE`/`YIELD`), then transitions into the kernel wait primitive (`WaitOnAddress` / kernel wait on Windows ✅[^5], `futex(2)` on Linux ✅[^4], or XNU wait queues alongside `os_unfair_lock` semantics on macOS ✅[^7]) so the OS scheduler puts the thread to sleep and assigns the core to another runnable thread.

### 3. Syscalls, async I/O (`IOCP` / `epoll`), and the 3-level scheduler stack
- **Sync vs. Async I/O:** synchronous `File.Read` invokes a syscall (`SYSCALL`/`SVC`) and blocks the OS thread in kernel mode until storage DMA finishes. Asynchronous `RandomAccess.ReadAsync` ✅[^10] or `Socket.ReceiveAsync` submits an async descriptor to **I/O Completion Ports (IOCP)** on Windows ✅[^8] or **`epoll(7)`** on Linux ✅[^11] (`kqueue` on macOS) and immediately returns the OS thread to the `.NET ThreadPool` ✅[^9]. When DMA finishes, a hardware interrupt wakes the kernel completion queue, which schedules the C# continuation onto an available pool worker.
- **Three schedulers in concert:**
  1. **Level 2 (`.NET ThreadPool`):** pulls `Task`s from its global FIFO queue and per-worker LIFO work-stealing queues (keeping recently touched data warm in L1/L2), adding OS workers via hill-climbing / 500 ms starvation gate only when needed ✅[^9].
  2. **Level 1 (OS Kernel Scheduler):** preemptively schedules OS threads onto logical CPUs via timer interrupts and I/O wakeups (Windows 0–31 strict priorities + boosts; Linux EEVDF lag + virtual deadlines; macOS QoS + P/E-core steering).
  3. **Level 3 (CPU Core Scheduler):** interleaves ready μops from SMT hardware threads across execution ports every nanosecond.

## Worked example
Trace an ASP.NET Core endpoint executing an asynchronous file/socket read and updating a request metric across **200 concurrent requests**:

```csharp
// Per-worker padded counter avoids MESI ping-pong; async I/O holds 0 OS threads while waiting
byte[] buf = ArrayPool<byte>.Shared.Rent(4096);
int read = await RandomAccess.ReadAsync(fileHandle, buf, fileOffset);
Interlocked.Increment(ref _totalRequests); // 1 user-space LOCK XADD (or shard per thread under extreme load)
```

1. **Before `await`:** ThreadPool Worker #3 (running on Logical CPU 4) invokes `RandomAccess.ReadAsync`, issuing one non-blocking kernel submission bound to Windows IOCP ✅[^8][^10] (or Linux `epoll` ✅[^11]).
2. **During NVMe DMA:** Worker #3 does **not** block; it pops the next queued HTTP request from its local LIFO queue. In the `.NET 10.0.12` lab, running **200 concurrent async waits** moved `ThreadPool.ThreadCount` only from **6 → 7** ✅[^9][^lab].
3. **DMA completion interrupt:** NVMe writes the 4 KiB page into RAM via DMA and raises an interrupt; the kernel signals IOCP, waking an idle pool worker to run the continuation and execute `lock xadd` for `_totalRequests` without ever taking an OS mutex ✅[^1][^8].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Calling `.Result` or `.Wait()` on an uncompleted `Task` inside a ThreadPool worker | Server latency climbs sharply even at low CPU utilization | Holds an OS thread sleeping in the kernel; the pool's 500 ms starvation gate injects replacement OS threads slowly ✅[^9] |
| Updating one shared `Interlocked` counter from 12 cores in a tight loop | Throughput drops dramatically versus per-thread accumulation | Every `LOCK XADD` forces exclusive MESI cache-line transfers across cores ✅[^6] |
| Unaligned `Interlocked` field crossing a 64-byte boundary via `[FieldOffset]` | Severe system-wide stall (or `SIGBUS` on Linux with `split_lock_detect=fatal`) | Forces an x86 hardware **bus lock** spanning two cache lines ✅[^6] |
| Passing `System.Threading.Lock` typed as `object` to `lock (obj)` | Silently uses slower `Monitor` path instead of `Lock.EnterScope()` | `lock` lowering is chosen from the expression's static compile-time type ✅[^3] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **`async`/`await` + IOCP/`epoll`** | Scales to tens of thousands of concurrent I/O operations on ~`ProcessorCount` OS threads ✅[^8][^9][^11] | Small state-machine allocation when operations complete asynchronously; infectious `async` call chain |
| **User-space `Interlocked` vs. `System.Threading.Lock`** | `Interlocked` avoids lock state and kernel wait queues for 1–2 words ✅[^1] | Complex multi-field invariants require `Lock` (which still stays zero-syscall when uncontended ✅[^3]) |
| **Thread-local / padded counters + periodic merge** | Eliminates MESI false sharing and cross-core atomic contention ✅[^6][^lab] | Slightly stale global totals between merges; extra 128B padding per worker |

## Takeaways
- Keep I/O asynchronous (`RandomAccess.ReadAsync`, `Socket` async APIs) all the way up so hardware DMA completes through IOCP/`epoll`/`kqueue` without pinning ThreadPool OS threads. [rule-candidate]
- Use `Volatile` for single-flag visibility, `Interlocked` for single-word atomic transitions (and full store-load fences), and a private `readonly System.Threading.Lock` for multi-field critical sections. [rule-candidate]
- Separate hot per-thread writable slots by 128 bytes (or accumulate in stack locals) to prevent MESI false sharing across cores. [rule-candidate]

## Verification status
- Verified: 25 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- `dotnet/systems-internals/csharp-to-silicon-deep-dive.md` — source deep dive with live RyuJIT x86-64 disassembly and measurements.
- Host lab measurement, 2026-12-31 — `.NET 10.0.12` (`C# 14`, Release build, Windows 11 x64, 12 logical CPUs). [^lab]
- [Interlocked Class (System.Threading)](https://learn.microsoft.com/en-us/dotnet/api/system.threading.interlocked) — Microsoft Learn, living. Rank 1. Backs: How it works §1; Worked example; Trade-offs. [^1]
- [.NET Memory Model](https://github.com/dotnet/runtime/blob/main/docs/design/specs/Memory-model.md) — .NET Runtime team, living. Rank 1. Backs: Problem; How it works §1. [^2]
- [System.Threading.Lock Class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.lock) — Microsoft Learn, living. Rank 1. Backs: How it works §2; Edge cases; Trade-offs. [^3]
- [futex(2) — fast user-space locking](https://man7.org/linux/man-pages/man2/futex.2.html) — Linux man-pages project, living. Rank 1. Backs: How it works §2. [^4]
- [WaitOnAddress function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-waitonaddress) — Microsoft Learn, living. Rank 1. Backs: How it works §2. [^5]
- [Bus lock detection and handling (x86)](https://docs.kernel.org/arch/x86/buslock.html) — Linux Kernel documentation, living. Rank 1. Backs: Problem; How it works §1; Edge cases; Trade-offs. [^6]
- [os_unfair_lock](https://developer.apple.com/documentation/os/os_unfair_lock) — Apple Developer Documentation, living. Rank 1. Backs: How it works §2. [^7]
- [I/O Completion Ports (Win32)](https://learn.microsoft.com/en-us/windows/win32/fileio/i-o-completion-ports) — Microsoft Learn, living. Rank 1. Backs: How it works §3; Worked example; Trade-offs. [^8]
- [The managed thread pool](https://learn.microsoft.com/en-us/dotnet/standard/threading/the-managed-thread-pool) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §3; Worked example; Edge cases; Trade-offs. [^9]
- [RandomAccess Class (System.IO)](https://learn.microsoft.com/en-us/dotnet/api/system.io.randomaccess) — Microsoft Learn, living. Rank 1. Backs: How it works §3; Worked example. [^10]
- [epoll(7) — I/O event notification facility](https://man7.org/linux/man-pages/man7/epoll.7.html) — Linux man-pages project, living. Rank 1. Backs: How it works §3; Worked example; Trade-offs. [^11]

## Related
- [From C# to silicon (deep dive)](csharp-to-silicon-deep-dive.md) — full RyuJIT disassembly of `Interlocked` and `MemoryBarrier`.
- [C# to CPU, memory, and caches](csharp-cpu-memory-and-caches.md) — stack vs. heap, SIMD, and NUMA first-touch.
- [C# to GPU, pixels, media, and hardware I/O](csharp-gpu-and-hardware-io.md) — PCIe DMA, GPU queues, video engines, and audio clocks.
- `cpu-architecture/atomic-operations-and-os-sync.md` and `cpu-architecture/cores-threads-and-scheduling.md` — deeper hardware and OS scheduling details.
