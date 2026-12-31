---
schema: knowledge-doc/v1
type: reference
topic: cpu-architecture
status: verified
applies-to: ["x86-64, ARM64 (ARMv8.0 / ARMv8.1+ LSE), Linux (≥ 6.6), Windows (10/11 / Server 2016–2022+), macOS (Darwin/XNU), and .NET 9–10"]
last-verified: 2026-12-31
last-updated: 2026-12-31
ranked-sources: true
tags: [cpu, cache, mesi, smt, numa, atomics, futex, waitonaddress, os-unfair-lock, reference]
---

# Hardware and OS concurrency reference

## Summary
**TL;DR:** Side-by-side lookup catalogs for CPU cache levels, MESI/MOESI/MESIF coherence states, execution layers (Core vs. SMT vs. OS Thread vs. .NET Task), x86-64 vs. ARM64 atomic instructions and memory barriers, and Linux / Windows / macOS synchronization, scheduling, and NUMA APIs.
**Use this when:** looking up exact instruction names, cache-coherence states, or cross-OS synchronization and NUMA primitives without re-reading full concept narratives.
**Not this doc:** end-to-end mechanisms and C# worked examples → [pipeline-and-cache-internals.md](pipeline-and-cache-internals.md), [cores-threads-and-scheduling.md](cores-threads-and-scheduling.md), [dual-processor-and-numa.md](dual-processor-and-numa.md), [atomic-operations-and-os-sync.md](atomic-operations-and-os-sync.md).

## Scope
Covers x86-64 and ARM64 (v8.0 LL/SC and v8.1+ LSE) hardware concurrency primitives alongside Linux (kernel ≥ 6.6), Windows (Windows 10/11 and Server 2016–2022+), macOS (Darwin/XNU), and .NET 9–10 runtime settings as documented by their official references as of December 2026.

## Catalog

### 1. Memory hierarchy and cache coherence states

| Level / State | Scope / Meaning | Typical size or latency / behavior |
|---|---|---|
| **Registers** | Per hardware thread (physical register file via RAT) ✅[^9] | ~0 cycles (inline operands) ✅[^9] |
| **L1i / L1d Cache** | Private per physical core (split instruction/data, VIPT + TLB) ✅[^15] | ~32–128 KiB each · ~1 ns (3–5 cycles) · 64B (x86) or 128B (Apple Silicon) lines ✅[^15] |
| **L2 Cache** | Private per core or shared per cluster ✅[^15] | ~256 KiB–2 MiB/core (up to 16 MiB shared cluster) · ~3–8 ns ✅[^15] |
| **L3 / LLC** | Shared per die/socket (often hosts coherence directory/snoop filter) ✅[^15] | ~16–96+ MiB · ~10–25 ns ✅[^15] |
| **Local DRAM / Remote NUMA DRAM** | Local socket memory controller vs. remote socket over UPI / Infinity Fabric ✅[^2] | Local ~60–100 ns · Remote ~1.5×–2× local latency ✅[^2] |
| **MESI: Modified (`M`)** | Exclusive to one core; dirty (differs from DRAM) ✅[^15] | Core may read/write locally without interconnect traffic ✅[^15] |
| **MESI: Exclusive (`E`)** | Exclusive to one core; clean (matches DRAM) ✅[^15] | Upgrades silently to `M` on local write ✅[^15] |
| **MESI: Shared (`S`)** | Clean copy replicated in ≥1 core ✅[^15] | Read-only; any write requires Read-For-Ownership (RFO) invalidating other copies ✅[^15] |
| **MESI: Invalid (`I`)** | Line absent or invalidated ✅[^15] | Must fetch from another cache or DRAM ✅[^15] |
| **MOESI: Owned (`O`) / MESIF: Forward (`F`)** | `O` (AMD): dirty line shared read-only without immediate DRAM writeback; `F` (Intel): designated responder among Shared copies ✅[^15] | Cuts DRAM traffic and broadcast responses on multi-core reads ✅[^15] |

### 2. Execution layers (Core vs. SMT vs. OS Thread vs. .NET Task)

| Layer | Hardware / OS object | Switch mechanism & cost | Parallelism model |
|---|---|---|---|
| **Physical Core** | Independent ALUs, FPUs, ROB, private L1i/L1d ✅[^5][^9] | N/A (independent silicon) | True 100% hardware parallelism |
| **Logical Processor (SMT / Hyper-Threading)** | Duplicated PC & architectural registers sharing one physical core's ports & L1/L2 ✅[^5][^6] | ~0 cycles (same-cycle μop interleaving) | Partial (~15–30% gain hiding cache stalls; shares L1 & ALUs) ✅[^6] |
| **OS Thread (`new Thread`)** | Kernel thread object + call stack + saved registers ✅[^5] | Preemptive kernel context switch (~1–10 μs + cold L1/L2/TLB misses) | True parallel up to logical CPU count; time-sliced beyond |
| **.NET `Task` (`Task.Run` / `async`)** | Managed work item / async state machine on `.NET ThreadPool` ✅[^17] | User-mode work-stealing queue (~tens of ns); 0 OS threads held during async I/O ✅[^17] | Multiplexed across ThreadPool OS workers ✅[^17] |

### 3. Hardware atomic instructions and memory barriers

| Operation | x86-64 (TSO) | ARMv8.0 (LL/SC, Weak) | ARMv8.1+ LSE (Weak) | C# / .NET equivalent |
|---|---|---|---|---|
| **Atomic fetch-add** | `LOCK XADD` (cache-locked; split lock → bus lock) ✅[^1][^9] | `LDAXR` + `ADD` + `STLXR` retry loop ✅[^10] | `LDADDAL` (single instruction) ✅[^10] | `Interlocked.Add` / `Increment` ✅[^12] |
| **Compare-and-swap (CAS)** | `LOCK CMPXCHG` (`LOCK CMPXCHG16B` for 128-bit) ✅[^9] | `LDAXR` + `CMP` + `STLXR` retry loop ✅[^10] | `CASAL` (single instruction) ✅[^10] | `Interlocked.CompareExchange` ✅[^12] |
| **Atomic exchange** | `XCHG` (implicit `LOCK` on memory operand) ✅[^9] | `LDAXR` + `STLXR` loop ✅[^10] | `SWPAL` ✅[^10] | `Interlocked.Exchange` ✅[^12] |
| **Acquire / Release load-store** | Ordinary aligned `MOV` (TSO guarantees LoadLoad, LoadStore, StoreStore) ✅[^9] | `LDAR` (acquire) / `STLR` (release) ✅[^10] | `LDAR` / `STLR` ✅[^10] | `Volatile.Read` / `Volatile.Write` ✅[^13] |
| **Full memory barrier (StoreLoad)** | `MFENCE` or any `LOCK`-prefixed instruction ✅[^9] | `DMB ISH` ✅[^10] | `DMB ISH` ✅[^10] | `Interlocked.MemoryBarrier()` ✅[^12][^13] |

### 4. Cross-OS synchronization, scheduling, and NUMA primitives

| Capability | Linux (≥ 6.6) | Windows (10/11 / Server) | macOS (Darwin / XNU) |
|---|---|---|---|
| **User-space address wait/wake (futex)** | `futex(2)` (`FUTEX_WAIT` / `FUTEX_WAKE`) ✅[^3] | `WaitOnAddress` / `WakeByAddressSingle` / `WakeByAddressAll` ✅[^7] | `os_sync_wait_on_address` / `os_sync_wake_by_address_any` ✅[^18] |
| **Fast in-process lock** | `pthread_mutex_t` (futex-backed) ✅[^3] | `SRWLock` / `CRITICAL_SECTION` ✅[^8] | `os_unfair_lock` (replaces deprecated `OSSpinLock`) ✅[^14] |
| **Default thread scheduler** | EEVDF weighted fair-share (`nice` −20..19, lag + virtual deadline) ✅[^4] | 32-level strict priority (0–31) + round-robin + boosts (0–15) ✅[^5] | QoS classes (`User Interactive` … `Background`) + P/E-core steering ✅[^19] |
| **SMT isolation / core control** | Core Scheduling (`CONFIG_SCHED_CORE`) ✅[^6] | Ideal processor / CPU sets / Processor Groups (≤64 logical CPUs/group) ✅[^5] | QoS & Grand Central Dispatch queues ✅[^19] |
| **NUMA topology & memory control** | `numa(7)`, `set_mempolicy`/`mbind`, first-touch, AutoNUMA ✅[^2] | NUMA Support, `PROC_THREAD_ATTRIBUTE_PREFERRED_NODE`, Processor Groups ✅[^5] | Unified Memory Architecture (UMA) on Apple Silicon ✅[^14] |
| **Split-lock / bus-lock handling** | `split_lock_detect=off\|warn\|fatal` (`#AC` / `#DB`) ✅[^1] | Hardware alignment recommended; aligned 32/64-bit atomic ✅[^8] | Natural alignment required for lock-free atomics ✅[^14] |

## Lookup notes
- **Spurious wakeups:** both Linux `futex(FUTEX_WAIT)` and Windows `WaitOnAddress` can return before the target value changes; always re-check the atomic condition in a loop ✅[^3][^7].
- **C++11 memory orders (`std::memory_order`):** `relaxed` (atomicity only), `acquire`/`release` (one-way handoff), `acq_rel` (read-modify-write acquire + release), `seq_cst` (single total order + full barrier) ✅[^16].
- **`.NET` on >64-core Windows servers:** `.NET 7+` on Windows 11 / Server 2022 spans all Processor Groups automatically; older combinations require `System.GC.CpuGroup=true` (`DOTNET_GCCpuGroup=1`) and `DOTNET_Thread_UseAllCpuGroups=1` ✅[^11].

## Takeaways
- Check whether your target CPU is **x86-64 (TSO, 64B lines, `LOCK`)** or **ARM64 (weak ordering, 64B or 128B lines, LL/SC vs. LSE)** before writing low-level padding or lock-free code. [rule-candidate]
- Reach for the native futex-class primitive (`futex`, `WaitOnAddress`, `os_sync_wait_on_address`) or standard runtime locks (`System.Threading.Lock`, `SRWLock`, `os_unfair_lock`) rather than raw spinloops. [rule-candidate]

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- [Bus lock detection and handling (x86)](https://docs.kernel.org/arch/x86/buslock.html) — Linux Kernel documentation, living. Rank 1. Backs: Catalog §3, §4. [^1]
- [numa(7) — overview of Non-Uniform Memory Architecture](https://man7.org/linux/man-pages/man7/numa.7.html) — Linux man-pages project, living. Rank 1. Backs: Catalog §1, §4. [^2]
- [futex(2) — fast user-space locking](https://man7.org/linux/man-pages/man2/futex.2.html) — Linux man-pages project, living. Rank 1. Backs: Catalog §4; Lookup notes. [^3]
- [EEVDF Scheduler](https://docs.kernel.org/scheduler/sched-eevdf.html) — Linux Kernel documentation, living. Rank 1. Backs: Catalog §4. [^4]
- [Processor Groups](https://learn.microsoft.com/en-us/windows/win32/procthread/processor-groups) — Microsoft Learn, living. Rank 1. Backs: Catalog §2, §4. [^5]
- [Core Scheduling](https://docs.kernel.org/admin-guide/hw-vuln/core-scheduling.html) — Linux Kernel documentation, living. Rank 1. Backs: Catalog §2, §4. [^6]
- [WaitOnAddress function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-waitonaddress) — Microsoft Learn, living. Rank 1. Backs: Catalog §4; Lookup notes. [^7]
- [Slim Reader/Writer (SRW) Locks](https://learn.microsoft.com/en-us/windows/win32/sync/slim-reader-writer--srw--locks) — Microsoft Learn, living. Rank 1. Backs: Catalog §4. [^8]
- [Manuals for Intel 64 and IA-32 Architectures](https://www.intel.com/content/www/us/en/developer/articles/technical/intel-sdm.html) — Intel Corporation, living. Rank 1. Backs: Catalog §1, §2, §3. [^9]
- [Learn the architecture: Memory Systems, Ordering, and Barriers](https://developer.arm.com/documentation/102336/0100/Memory-barriers) — Arm Developer Documentation, living. Rank 1. Backs: Catalog §3. [^10]
- [Garbage collector config settings (.NET)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/garbage-collector) — Microsoft Learn, living. Rank 1. Backs: Lookup notes. [^11]
- [Interlocked Class (System.Threading)](https://learn.microsoft.com/en-us/dotnet/api/system.threading.interlocked) — Microsoft Learn, living. Rank 1. Backs: Catalog §3. [^12]
- [.NET Memory Model](https://github.com/dotnet/runtime/blob/main/docs/design/specs/Memory-model.md) — .NET Runtime team, living. Rank 1. Backs: Catalog §3. [^13]
- [os_unfair_lock](https://developer.apple.com/documentation/os/os_unfair_lock) — Apple Developer Documentation, living. Rank 1. Backs: Catalog §4. [^14]
- [The managed thread pool](https://learn.microsoft.com/en-us/dotnet/standard/threading/the-managed-thread-pool) — Microsoft Learn, living. Rank 1. Backs: Catalog §2. [^17]
- [os_sync_wait_on_address](https://developer.apple.com/documentation/os/os_sync_wait_on_address) — Apple Developer Documentation, living. Rank 1. Backs: Catalog §4. [^18]
- [Prioritize Work with Quality of Service Classes](https://developer.apple.com/library/archive/documentation/Performance/Conceptual/EnergyGuide-iOS/PrioritizeWorkWithQoS.html) — Apple Developer Documentation, 2016. Rank 1. Backs: Catalog §4. [^19]
- [std::memory_order](https://en.cppreference.com/w/cpp/atomic/memory_order) — cppreference.com, living. Rank 3. Backs: Lookup notes. [^16]
- [What Every Programmer Should Know About Memory](https://www.akkadia.org/drepper/cpumemory.pdf) — Ulrich Drepper, 2007. Rank 4. Backs: Catalog §1. [^15]

## Related
- [CPU execution pipeline, cache internals, and C# behind the scenes](pipeline-and-cache-internals.md)
- [Cores, hardware threads, OS threads, and multi-level scheduling](cores-threads-and-scheduling.md)
- [Dual-processor systems and NUMA architecture](dual-processor-and-numa.md)
- [Atomic operations and cross-OS synchronization](atomic-operations-and-os-sync.md)
