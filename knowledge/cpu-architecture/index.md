---
schema: topic-index/v1
kind: topic
topic: cpu-architecture
last-updated: 2026-12-31
---

# CPU architecture, multi-socket NUMA, scheduling, and atomics

How modern CPUs execute code and coordinate across cores, sockets, and operating systems—bridging silicon microarchitecture to managed languages such as C#/.NET: superscalar out-of-order pipelines (BPU, μop decode, RAT register renaming, ROB, execution ports, Load/Store Buffers), set-associative caches (`Tag | Index | Offset`), TLB/VIPT, hardware prefetchers, and MESI/MOESI/MESIF coherence; physical cores (including hybrid P/E-cores) vs. SMT/Hyper-Threading logical processors vs. OS threads vs. .NET Tasks across three stacked scheduling layers; dual-processor ccNUMA systems (Intel UPI, AMD Infinity Fabric/xGMI, directory coherence, first-touch, AutoNUMA, Windows Processor Groups >64 logical CPUs, and .NET Server GC); and hardware-to-OS atomic operations (x86-64 `LOCK`/split-lock bus locks, ARM64 LL/SC vs. ARMv8.1 LSE, C/C++11 & .NET memory orders, Linux `futex`, Windows `WaitOnAddress`/`SRWLock`, and macOS `os_unfair_lock`/`os_sync_wait_on_address`).

Recommended reading order: `pipeline-and-cache-internals.md` → `cores-threads-and-scheduling.md` → `dual-processor-and-numa.md` → `atomic-operations-and-os-sync.md`, keeping `hardware-and-os-concurrency-reference.md` open for quick lookup. Not covered: lab benchmarks of individual C loops (see `performance/hardware/`), GPU graphics pipelines (see `media-and-rendering/`), and language-specific high-level concurrency APIs (see `dotnet/concurrency/`, `go/`, `rust/`, `concurrency/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [pipeline-and-cache-internals.md](pipeline-and-cache-internals.md) | concept | Superscalar out-of-order execution (BPU, decode, RAT, ROB, execution ports, Store Buffers), set-associative caches, TLB/VIPT, prefetchers, MESI/MOESI/MESIF coherence, and C# `struct[]` vs. `class[]` behind the scenes | verified |
| [cores-threads-and-scheduling.md](cores-threads-and-scheduling.md) | concept | Physical cores (P/E-cores) vs. SMT/Hyper-Threading logical processors vs. OS threads vs. .NET Tasks, context-switch costs, and three-level scheduling across Windows, Linux EEVDF, macOS QoS, and the .NET ThreadPool | verified |
| [dual-processor-and-numa.md](dual-processor-and-numa.md) | concept | Dual-processor and multi-socket ccNUMA systems: Intel UPI and AMD Infinity Fabric/xGMI, directory coherence, local vs. remote DRAM, Linux first-touch and AutoNUMA, Windows Processor Groups (>64 CPUs), and .NET Server GC | verified |
| [atomic-operations-and-os-sync.md](atomic-operations-and-os-sync.md) | concept | Hardware atomics on x86-64 (`LOCK`, cache locking vs. split-lock bus locks) and ARM64 (LL/SC vs. ARMv8.1 LSE), memory ordering, CAS/ABA, and cross-OS user-space locks (Linux `futex`, Windows `WaitOnAddress`/`SRWLock`, macOS `os_unfair_lock`/`os_sync_wait_on_address`) | verified |
| [hardware-and-os-concurrency-reference.md](hardware-and-os-concurrency-reference.md) | reference | Side-by-side lookup catalogs for cache levels, MESI/MOESI/MESIF states, core/SMT/thread/task layers, x86-64 vs. ARM64 atomic instructions, and Linux/Windows/macOS sync and NUMA APIs | verified |

## References
- [What is NUMA?](https://docs.kernel.org/mm/numa.html) — Linux Kernel documentation, living. Backs: topic scope (ccNUMA architecture).
- [Bus lock detection and handling (x86)](https://docs.kernel.org/arch/x86/buslock.html) — Linux Kernel documentation, living. Backs: topic scope (hardware atomics and split locks).
- [Processor Groups](https://learn.microsoft.com/en-us/windows/win32/procthread/processor-groups) — Microsoft Learn, living. Backs: topic scope (Windows cores, logical processors, and multi-socket scaling).
- [.NET Memory Model](https://github.com/dotnet/runtime/blob/main/docs/design/specs/Memory-model.md) — .NET Runtime team, living. Backs: topic scope (managed memory ordering).

## Related
- `performance/hardware/` — lab-measured cache latency, branch prediction, and false sharing benchmarks.
- `dotnet/concurrency/` — .NET ThreadPool, memory model, and synchronization primitives labs.
- `dotnet/runtime/jit-tiering-and-aot.md` — RyuJIT Tier 0/1 compilation and Dynamic PGO.
- `linux/processes/cpu-scheduling.md` and `windows/processes/scheduling-and-priorities.md` — OS scheduler details.
- `media-and-rendering/hardware-coordination.md` — CPU coordinating with RAM, PCIe, GPU, storage, audio, and display hardware.
