---
schema: knowledge-doc/v1
type: concept
topic: cpu-architecture
status: verified
applies-to: ["Multi-core SMT CPUs (x86-64, ARM64), Windows, Linux (EEVDF), macOS (XNU/QoS), and .NET ThreadPool"]
last-verified: 2026-12-31
last-updated: 2026-12-31
ranked-sources: true
tags: [cpu-cores, smt, hyper-threading, logical-processors, os-threads, context-switch, scheduler, eevdf, threadpool, csharp]
---

# Cores, hardware threads, OS threads, and multi-level scheduling

## Summary
**TL;DR:** "Thread" means completely different things at four stacked layers: a **physical core** owns real execution hardware (ALUs, FPUs, private L1 caches); **SMT / Hyper-Threading** splits one physical core into 2 **logical processors (hardware threads)** by duplicating registers with zero hardware switch cost (~15–30% extra throughput, sharing L1 and ALUs); an **OS thread** is a kernel-scheduled context switched via timer interrupts and register saves (thousands of cycles); and a **.NET `Task`** is a lightweight work item multiplexed onto OS workers by a user-mode work-stealing ThreadPool. Real multi-threaded C# code runs through all three schedulers simultaneously.
**Use this when:** deciding how many worker threads or parallel tasks to spawn, diagnosing why 2× logical CPUs does not give 2× speed, understanding OS context-switch overhead, or explaining why `await` scales far beyond thread-per-request designs.
**Not this doc:** deep Windows priority tables → `windows/processes/scheduling-and-priorities.md`; Linux EEVDF formulas → `linux/processes/cpu-scheduling.md`; .NET ThreadPool starvation labs → `dotnet/concurrency/threads-and-the-thread-pool.md`.

## Problem
Conflating physical cores, SMT logical processors, OS threads, and async tasks produces common scaling mistakes: spawning hundreds of CPU-bound OS threads that thrash L1/L2 caches with context switches, expecting Hyper-Threading to double SIMD/compute throughput, or blocking `.NET ThreadPool` threads on synchronous I/O and starving an otherwise idle CPU ✅[^1][^3][^6].

## Mental model
**Analogy:** a four-bay auto repair shop (**4 physical cores**).
- **SMT / Hyper-Threading (8 logical processors):** each bay installs two clipboards (**duplicated register files**) and lets two cars pull up, sharing the same hydraulic lift and wrench set (**ALUs, FPUs, L1 cache**). While mechanic A waits for a part from the warehouse (**DRAM cache miss**), mechanic B immediately uses the lift on car B—zero setup time, boosting shop output by ~15–30%, never 2× when both need the exact same wrench at once.
- **OS Thread (`new Thread`):** a customer's work order tracked by the shop manager (**OS kernel scheduler**). Swapping a car off the lift mid-repair to put another car on (**OS context switch**) takes real time and scatters tools.
- **.NET `Task` + ThreadPool:** a stack of small repair tickets distributed across the shop's mechanics via local trays (**work-stealing queues**); if a ticket is waiting on an overnight parts shipment (**`await` async I/O**), the mechanic puts the ticket on a hook and immediately works another car instead of standing idle beside the lift.

**Artifact:** the four execution layers and three stacked schedulers running C# code.

```mermaid
flowchart TB
  subgraph L4["Layer 4 · Application / Runtime (.NET)"]
    TASKS["10,000 C# Tasks / async state machines"]
    TP["Level 2 Scheduler: .NET ThreadPool<br/>Global FIFO + Per-Worker Local LIFO Work-Stealing + Hill Climbing"]
    TASKS --> TP
  end

  subgraph L3["Layer 3 · OS Kernel"]
    OST["OS Threads (own stacks + saved register contexts)"]
    OSCHED["Level 1 Scheduler: Windows (0–31 Priority) · Linux (EEVDF) · macOS (XNU QoS)<br/>Preemptive timer interrupts + I/O wakeups + Context Switches"]
    OST --> OSCHED
  end

  subgraph L2["Layer 2 · CPU Logical Processors (SMT / Hyper-Threading)"]
    LP["Logical CPUs (duplicated PC & architectural registers, ~0-cycle interleaving)"]
  end

  subgraph L1["Layer 1 · Physical Silicon Cores"]
    CORE["Physical Cores (ALUs, FPUs, ROB, private L1i/L1d)<br/>Level 3 Scheduler: Out-of-Order Issue Queue + SMT Port Arbiter"]
  end

  TP --> OST
  OSCHED --> LP --> CORE
```

## How it works

### 1. Physical cores vs. logical processors (SMT / Hyper-Threading)
Windows and Linux both expose a three-level hardware hierarchy: a **physical processor (socket/package)** contains multiple **physical cores**, and each core exposes one or more **logical processors (hardware threads)** ✅[^1][^5]:
- **Physical core:** holds independent execution units (ALUs, FPUs/SIMD), a Reorder Buffer, and private L1i/L1d caches. Modern hybrid CPUs (such as Intel Core hybrid and Apple Silicon) also combine high-IPC **Performance cores (P-cores)** with compact, power-saving **Efficiency cores (E-cores)**.
- **Simultaneous Multithreading (SMT / Intel Hyper-Threading):** duplicates only the per-thread **architectural state** (program counter, architectural registers, interrupt state) while sharing the core's execution ports and L1/L2 caches. In true SMT, the core's hardware scheduler can issue μops from *both* logical processors in the **same clock cycle** with **zero hardware switch cost**, hiding cache-miss and branch-misprediction stalls—typically adding ~15–30% throughput rather than 100%, because compute-heavy or cache-heavy sibling threads contend for the same ALUs and L1 cache ✅[^5].
- **Cross-HT security isolation:** because sibling SMT threads share microarchitectural buffers (L1 cache, fill buffers), untrusted workloads sharing a core face side-channel risks (such as MDS and L1TF). Linux **Core Scheduling (`CONFIG_SCHED_CORE`)** lets userspace group trusted tasks so mutually untrusted workloads never co-schedule on sibling hardware threads of the same core ✅[^5].

### 2. OS threads and preemptive context switching
An **OS thread** (created explicitly via C# `new Thread(...)` or managed inside the `.NET ThreadPool`) is the smallest unit scheduled by the kernel. Each OS thread carries a call stack (typically 1 MiB reserved by default on Windows), a kernel thread control block, and a saved register context.
- **How preemption works:** a periodic hardware timer interrupt (or a blocking syscall, lock contention, or I/O completion) traps the core into kernel mode. The OS scheduler saves the outgoing thread's registers (`RIP`, `RSP`, general-purpose and vector registers), picks the next runnable thread, loads its registers (and switches address space `CR3` if changing processes), and returns to user mode.
- **True cost of a context switch:** saving/restoring registers takes ~1–3 μs directly, but the **indirect cost**—cold L1/L2 caches, evicted branch-predictor history, and TLB misses when the new thread starts running—adds thousands of stalled cycles.

### 3. How Windows, Linux, and macOS schedulers differ
- **Windows:** strict **32-level priority scheduler (0–31)** combining process priority class and thread priority level (default normal = 8; Realtime = 16–31). Highest ready priority runs immediately (preempting lower levels) and shares round-robin within a level; levels 0–15 receive temporary **dynamic priority boosts** on foreground input or wait completion that decay by 1 per quantum ✅[^2].
- **Linux (EEVDF, since Linux 6.6):** weighted fair-share scheduler driven by `nice` (−20..19). Each runnable thread tracks **lag** (difference between its fair share and actual CPU received); only **eligible** threads (`lag ≥ 0`) compete, and the one with the **earliest virtual deadline** runs next, improving responsiveness for latency-sensitive short bursts ✅[^4]. Real-time policies (`SCHED_FIFO`, `SCHED_RR`, `SCHED_DEADLINE`) outrank normal tasks.
- **macOS (Darwin / XNU):** schedules threads using **Quality of Service (QoS)** classes (`User Interactive`, `User Initiated`, `Utility`, `Background`), guiding both thread priority and energy-aware core placement (steering high-QoS interactive work to P-cores and background work to E-cores) ✅[^7].

### 4. Level 2 scheduling inside .NET: `Task` and the ThreadPool
Multiplexing thousands of concurrent operations onto OS threads directly would exhaust memory and thrash the OS scheduler. Instead, .NET runs a **managed ThreadPool** on top of OS threads ✅[^6]:
- **Target worker count:** ramps lazily up to `Environment.ProcessorCount` (logical CPUs), then uses a **hill-climbing controller** plus a **500 ms starvation gate** to inject extra OS threads only when queued work stalls ✅[^6].
- **Work-stealing queues:** external `Task.Run` items enter a **global FIFO queue**, whereas child tasks spawned by a pool worker enter that worker's **local LIFO queue**—keeping recently accessed memory hot in that core's L1/L2 cache—while idle workers steal from the opposite (FIFO) end of busy workers' queues ✅[^6].
- **Async I/O holds zero threads:** `await` on socket/file I/O registers an OS completion notification (Windows IOCP, Linux `epoll`, macOS `kqueue`) and immediately frees the pool thread to execute other ready tasks.

## Worked example
Trace a C# service running on a **4 physical cores / 8 logical processors (2-way SMT)** server handling two workloads:

```csharp
// Workload A: CPU-bound parallel computation
Parallel.For(0, 8, new ParallelOptions { MaxDegreeOfParallelism = 8 }, i => ComputeHeavy(i));

// Workload B: 1,000 concurrent HTTP/DB calls
await Task.WhenAll(Enumerable.Range(0, 1000).Select(id => FetchRowAsync(id)));
```

1. **Workload A (`Parallel.For`, 8 CPU-bound tasks):**
   - `.NET ThreadPool` dispatches 8 worker OS threads (matching `Environment.ProcessorCount = 8` ✅[^6]).
   - The OS scheduler places 1 thread on each of the 8 logical processors (2 sibling threads per physical core).
   - If `ComputeHeavy` is memory-bound (frequent L3/DRAM misses), SMT fills idle execution cycles on each core with the sibling thread, yielding ~25% higher total throughput than 4 threads. If `ComputeHeavy` is dense AVX2 floating-point math already saturating the FPU ports, 8 threads contend on the 4 physical cores' FPUs and gain almost nothing over 4 threads.
2. **Workload B (1,000 concurrent `await FetchRowAsync` calls):**
   - Only a handful of ThreadPool OS threads kick off the 1,000 async sockets and immediately return to idle—**0 OS threads are blocked waiting for the network**.
   - As database replies arrive, OS I/O completion events wake a ThreadPool worker to run each continuation from its work-stealing queue, avoiding 1,000 OS thread stacks (~1 GiB reserved virtual memory on Windows) and massive context-switch thrashing.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Blocking ThreadPool threads with `.Result`, `.Wait()`, or `Thread.Sleep` | Latency spikes while CPU stays mostly idle (**thread-pool starvation**) | Blocked OS threads sleep in the kernel while occupying pool slots; the pool injects replacements slowly via its starvation detector ✅[^6] |
| Running 64 CPU-bound threads on an 8-logical-CPU machine | Throughput drops below 8 threads and tail latency balloons | Excessive preemptive OS context switches flush L1/L2 caches and TLBs without adding any physical execution ports |
| Two untrusted multi-tenant workloads sharing an SMT core | Potential microarchitectural side-channel leakage (MDS / L1TF) | Sibling hardware threads share L1 cache and internal buffers; Linux `CONFIG_SCHED_CORE` prevents untrusted co-scheduling ✅[^5] |
| Enabling Linux Core Scheduling when active threads ≤ half of logical CPUs | Can perform slightly worse than disabling SMT | Synchronizing scheduling decisions across sibling hardware threads adds overhead when the system is lightly loaded ✅[^5] |
| Pinning a thread to an E-core on a hybrid CPU (or marking latency-critical work `Background` QoS on macOS) | Single-thread latency degrades unexpectedly | Hybrid schedulers steer low-priority/background work to lower-clock Efficiency cores ✅[^7] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **SMT / Hyper-Threading enabled** | ~15–30% higher aggregate throughput on mixed/memory-bound server loads at ~0 hardware switch cost | Shared L1/L2 and execution ports add tail-latency jitter; cross-HT security exposure ✅[^5] |
| **Dedicated `new Thread` / `LongRunning`** | Isolated OS thread that never starves the ThreadPool; custom priority or affinity ✅[^6] | Per-thread stack allocation and OS scheduling/context-switch overhead |
| **`.NET ThreadPool` + `async`/`await`** | Scales to tens of thousands of concurrent I/O operations on ~`ProcessorCount` OS threads with hot LIFO locality ✅[^6] | Blocking synchronously inside pool callbacks causes pool-wide starvation ✅[^6] |

## Takeaways
- Size CPU-bound parallelism to physical cores (or logical processors after measuring whether SMT helps or contends on your workload), not arbitrary large thread counts. [rule-candidate]
- Use `async`/`await` for I/O-bound concurrency so OS threads never block in kernel wait queues; reserve dedicated OS threads (`LongRunning`) for long-lived blocking work. [rule-candidate]
- Remember that OS thread context switches cost far more in **cold L1/L2 caches and TLB misses** than in raw register-save time. [rule-candidate]

## Verification status
- Verified: 19 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- [Processor Groups](https://learn.microsoft.com/en-us/windows/win32/procthread/processor-groups) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §1. [^1]
- [Scheduling Priorities](https://learn.microsoft.com/en-us/windows/win32/procthread/scheduling-priorities) — Microsoft Learn, living. Rank 1. Backs: How it works §3. [^2]
- [NUMA Support](https://learn.microsoft.com/en-us/windows/win32/procthread/numa-support) — Microsoft Learn, living. Rank 1. Backs: Problem. [^3]
- [EEVDF Scheduler](https://docs.kernel.org/scheduler/sched-eevdf.html) — Linux Kernel documentation, living. Rank 1. Backs: How it works §3. [^4]
- [Core Scheduling](https://docs.kernel.org/admin-guide/hw-vuln/core-scheduling.html) — Linux Kernel documentation, living. Rank 1. Backs: How it works §1; Edge cases; Trade-offs. [^5]
- [The managed thread pool](https://learn.microsoft.com/en-us/dotnet/standard/threading/the-managed-thread-pool) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §4; Worked example; Edge cases; Trade-offs. [^6]
- [Prioritize Work with Quality of Service Classes](https://developer.apple.com/library/archive/documentation/Performance/Conceptual/EnergyGuide-iOS/PrioritizeWorkWithQoS.html) — Apple Developer Documentation, 2016. Rank 1. Backs: How it works §3; Edge cases. [^7]

## Related
- [CPU execution pipeline, cache internals, and C# behind the scenes](pipeline-and-cache-internals.md) — what happens inside a single core once a thread is scheduled.
- [Dual-processor systems and NUMA architecture](dual-processor-and-numa.md) — scaling beyond one socket and >64 logical processors.
- [Atomic operations and cross-OS synchronization](atomic-operations-and-os-sync.md) — how blocked OS threads sleep and wake via futex / `WaitOnAddress` / `os_sync_wait_on_address`.
- `windows/processes/scheduling-and-priorities.md`, `linux/processes/cpu-scheduling.md`, and `dotnet/concurrency/threads-and-the-thread-pool.md` — deeper OS-specific and .NET lab measurements.
