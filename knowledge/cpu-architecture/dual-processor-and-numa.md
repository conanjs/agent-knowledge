---
schema: knowledge-doc/v1
type: concept
topic: cpu-architecture
status: verified
applies-to: ["Dual-socket and multi-socket ccNUMA servers (Intel Xeon UPI, AMD EPYC Infinity Fabric/xGMI), Linux, Windows (Processor Groups), macOS/Apple Silicon UMA, and .NET Server GC"]
last-verified: 2026-12-31
last-updated: 2026-12-31
ranked-sources: true
tags: [dual-processor, multi-socket, numa, ccnuma, upi, infinity-fabric, processor-groups, first-touch, autonuma, dotnet-gc]
---

# Dual-processor systems and NUMA architecture

## Summary
**TL;DR:** Dual-processor (multi-socket) servers do not share one flat pool of RAM at equal speed; they use **ccNUMA (Cache-Coherent Non-Uniform Memory Access)**, where each CPU socket integrates its own local memory controller and DRAM banks and connects to the other socket over a high-speed coherent interconnect (Intel **UPI** or AMD **Infinity Fabric / xGMI**). Every core can still address all memory transparently, but accessing **remote DRAM** or bouncing cache lines across the inter-socket link adds latency and caps bandwidth; getting full speed requires NUMA-aware memory placement (**first-touch** initialization, OS/hardware affinity, Windows **Processor Groups** above 64 logical CPUs, and `.NET` Server GC per-node heaps).
**Use this when:** deploying high-throughput databases, caches, or .NET/JVM/native services on dual-socket servers or high-core chiplet CPUs; diagnosing why doubling CPU sockets yields poor scaling or high interconnect stalls.
**Not this doc:** single-core pipeline and L1/L2/L3 cache lookups → [pipeline-and-cache-internals.md](pipeline-and-cache-internals.md); single-socket OS scheduling → [cores-threads-and-scheduling.md](cores-threads-and-scheduling.md); hardware atomic instructions → [atomic-operations-and-os-sync.md](atomic-operations-and-os-sync.md).

## Problem
Software written under the single-socket SMP ("all RAM is equidistant") mental model suffers hidden cliffs on dual-processor machines: a main thread allocates and populates a giant in-memory index on Socket 0 (pinning 100% of physical pages to Node 0's RAM), then worker threads on Socket 1 hammer that data across the inter-socket link—saturating UPI/Infinity Fabric and running slower than on a single socket; meanwhile, on Windows servers with >64 logical processors, unaware processes can get trapped inside a single 64-CPU **Processor Group**, leaving the second processor completely idle ✅[^1][^3][^4][^5].

## Mental model
**Analogy:** two twin office towers (**Socket 0** and **Socket 1**) joined by a skybridge (**Intel UPI / AMD Infinity Fabric**).
- Each tower has its own workers (**cores**), local filing room (**local DRAM**), and reception desk (**memory controller + I/O PCIe lanes**).
- Any worker in Tower B *can* request a folder stored in Tower A's filing room—security even guarantees nobody edits two copies at once (**ccNUMA hardware cache coherence**)—but walking across the skybridge takes ~1.5×–2× longer, and if 64 workers rush the bridge at once, the bridge jams.
- **First-touch allocation** means a blank folder gets filed permanently in whichever tower's worker first writes on it.

**Artifact:** dual-socket ccNUMA topology vs. single-socket UMA.

```mermaid
flowchart LR
  subgraph S0["Socket 0 (NUMA Node 0)"]
    C0["Cores 0..N-1 + Private L1/L2"]
    L30["Shared L3 + Coherence Directory / Home Agent"]
    MC0["Integrated Memory Controller 0"]
    RAM0["Local DRAM Bank 0<br/>(Fast local hop)"]
    PCI0["Local PCIe / NVMe / NIC"]
    C0 <--> L30 <--> MC0 <--> RAM0
    L30 <--> PCI0
  end

  subgraph S1["Socket 1 (NUMA Node 1)"]
    C1["Cores N..2N-1 + Private L1/L2"]
    L31["Shared L3 + Coherence Directory / Home Agent"]
    MC1["Integrated Memory Controller 1"]
    RAM1["Local DRAM Bank 1<br/>(Fast local hop)"]
    PCI1["Local PCIe / NVMe / NIC"]
    C1 <--> L31 <--> MC1 <--> RAM1
    L31 <--> PCI1
  end

  L30 <==>|"Coherent Interconnect<br/>Intel UPI · AMD Infinity Fabric (xGMI)<br/>Remote DRAM + Directory Snoops"| L31
```

## How it works

### 1. From SMP to ccNUMA (and chiplet sub-NUMA)
In classic **Symmetric Multiprocessing (SMP)**, all CPUs shared one central memory bus at uniform latency, which hit a severe bandwidth wall beyond a handful of cores ✅[^2]. Modern dual-processor servers solve this with **ccNUMA (Cache-Coherent NUMA)** ✅[^1]:
- Each physical socket ("cell" or **NUMA node**) contains its own CPU cores, L3 cache, integrated memory controllers wired directly to local DIMMs, and local PCIe lanes (for NVMe SSDs, NICs, and GPUs) ✅[^1][^2].
- Sockets link via point-to-point coherent interconnects—**Intel Ultra Path Interconnect (UPI)** on multi-socket Xeon systems and **AMD Infinity Fabric (xGMI)** on multi-socket EPYC systems.
- **NUMA inside a single socket:** modern high-core chiplet CPUs (such as AMD EPYC with multiple Core Complex Dies, or Intel Xeon Sub-NUMA Clustering) can expose **multiple NUMA nodes per physical socket** (e.g., NPS2/NPS4) because crossing between chiplets on one package also has non-uniform latency.
- **Unified Memory contrast (Apple Silicon):** dual-die Apple Silicon Ultra packages bond two dies via a high-bandwidth silicon interposer (UltraFusion) behind one Unified Memory pool exposed to macOS without traditional discrete-socket NUMA APIs, though cross-die latency still exists internally.

### 2. Directory-based cache coherence across sockets
Broadcast snooping (asking every single core on every miss) collapses at 64–256+ cores across two sockets. Dual-processor ccNUMA systems maintain hardware coherence using **Directory-Based Coherence** (Home Agents / Snoop Filters):
- Each physical address range belongs to a **Home Node** (the socket whose memory controller owns that DRAM).
- The Home Node's **directory / snoop filter** tracks which socket currently caches each 64-byte line. When Socket 1 requests an address owned by Socket 0, it contacts Socket 0's Home Agent directly, which either reads local DRAM or sends a targeted snoop/invalidation only to the core holding the dirty copy—eliminating global broadcasts while still incurring inter-socket round-trip latency for contended shared cache lines.
- **Remote atomic & false-sharing amplification:** a single contended lock or `Interlocked.Increment` shared by cores on both Socket 0 and Socket 1 forces continuous cross-socket coherence round trips over UPI/Infinity Fabric—degrading throughput dramatically compared with same-socket contention.

### 3. OS NUMA behavior: Linux vs. Windows
- **Linux (`numa(7)` & `docs.kernel.org/mm/numa.html`):**
  - Exposes NUMA nodes and distances (observable via `numactl --hardware` and `/proc/<pid>/numa_maps`) and syscalls `set_mempolicy(2)`, `mbind(2)`, `migrate_pages(2)`, and `move_pages(2)` ✅[^1][^2].
  - **First-Touch Policy (default):** calling `malloc`/`mmap` only reserves virtual addresses; the physical RAM page is allocated on the NUMA node of the **first CPU core that page-faults (writes/reads) that page**.
  - **AutoNUMA (Automatic NUMA Balancing):** periodically unmaps pages to trigger hinting faults and migrates heavily remote pages (or threads) toward each other—helpful for NUMA-unaware apps, but low-latency/HPC workloads often disable it and pin processes statically per node via `numactl --cpunodebind=0 --membind=0`.
- **Windows (NUMA Support & Processor Groups):**
  - Historically limited thread affinity masks to 64 bits; to support dual-socket machines with **>64 logical processors**, Windows organizes CPUs into **Processor Groups** (each up to 64 logical processors) ✅[^3][^4].
  - Each NUMA node is assigned wholly inside a group (or split into smaller nodes if its own capacity exceeds 64 logical processors) ✅[^3]. Processes can hint a preferred node via `PROC_THREAD_ATTRIBUTE_PREFERRED_NODE` ✅[^3].
  - Prior to Windows 11 / Windows Server 2022, processes were confined to a single Processor Group by default unless explicitly opt-in ✅[^4].

### 4. Dual-processor & NUMA behavior in .NET / C#
- **Server GC (`System.GC.Server: true`):** creates dedicated GC heaps and GC threads affinitized to processors across NUMA nodes so threads allocate into their **local node's GC heap** without crossing sockets for every `new` allocation ✅[^5].
- **>64 Logical Processors on Windows:** on older Windows / .NET versions, Server GC and ThreadPool stayed inside one 64-CPU group unless `System.GC.CpuGroup` (`DOTNET_GCCpuGroup=1`) and `DOTNET_Thread_UseAllCpuGroups=1` were enabled ✅[^5]; starting with **.NET 7 on Windows 11 / Windows Server 2022**, .NET automatically spans all CPU groups by default ✅[^5].

## Worked example
Consider a dual-socket Linux server (**Socket 0: CPUs 0–31 + 128 GiB DRAM; Socket 1: CPUs 32–63 + 128 GiB DRAM**) running a C# analytics service processing a **4 GiB `double[]`** (536,870,912 elements):

```csharp
// Anti-pattern: Single-threaded initialization on Node 0 → 100% of pages land in Node 0 DRAM!
double[] data = GC.AllocateUninitializedArray<double>(536_870_912);
for (int i = 0; i < data.Length; i++)
    data[i] = InitValue(i); // First-touch happens on 1 thread (Socket 0)

// Later: Parallel scan across all 64 cores (Socket 0 AND Socket 1)
Parallel.For(0, 64, worker => ProcessSlice(data, worker));
```

1. **What happens in the anti-pattern:**
   - All 4 GiB of physical pages fault onto **Socket 0's local DRAM** during the single-threaded init loop.
   - During `Parallel.For`, the 32 workers on Socket 0 read local DRAM at full memory-controller bandwidth, while the 32 workers on Socket 1 pull their 2 GiB slice **across the inter-socket UPI/Infinity Fabric link**, stalling on remote latency and contending with Socket 0's memory controller.
2. **NUMA-friendly fix (parallel first-touch or per-node sharding):**
   - Initialize each slice in parallel with the same worker partitioning used during processing (so workers on Socket 1 first-touch and fault their own 2 GiB slice into **Socket 1's local DRAM**), **or** run two independent NUMA-pinned service instances (`numactl --cpunodebind=0 --membind=0` and `numactl --cpunodebind=1 --membind=1`) so each instance enjoys 100% local RAM, local L3, and zero cross-socket lock contention.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Single global hot counter (`Interlocked.Increment`) updated by 128 cores across 2 sockets | Throughput collapses far worse than on 1 socket | Every update must transfer exclusive cache-line ownership across the inter-socket UPI/Infinity Fabric directory |
| PCIe NVMe or 100 GbE NIC plugged into Socket 0's PCIe slots, processed by threads pinned to Socket 1 | Network/storage throughput drops and latency rises | DMA traffic must traverse the inter-socket interconnect from Socket 0's PCIe root complex to Socket 1's cores/RAM ✅[^1] |
| Running .NET with `System.GC.CpuGroup=true` on legacy Windows Server 2019 without `DOTNET_Thread_UseAllCpuGroups=1` | GC uses both sockets, but ThreadPool worker threads stay capped to 1 Processor Group (≤64 logical CPUs) | GC group configuration and ThreadPool group distribution are separate runtime knobs ✅[^5] |
| Allocating more memory on Node 0 than Node 0's physical RAM (with `membind`) | Allocation fails or triggers swap/OOM even though Node 1 has free RAM | Strict NUMA binding refuses remote spillover; default local/preferred policies spill to remote nodes instead ✅[^2] |
| AutoNUMA active during a latency-critical trading/real-time workload | Periodic micro-stutters from hinting page faults and page copies | AutoNUMA temporarily clears page-table permissions to sample access locality |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **One multi-socket process (spanning all NUMA nodes)** | Single shared address space; large in-memory working sets fit in combined RAM | Cross-socket coherence/lock contention, remote DRAM penalties, careful first-touch & GC tuning needed ✅[^1][^5] |
| **One process pinned per NUMA node (shared-nothing sharding)** | 100% local DRAM, local L3, zero cross-socket locks or GC pauses | Requires inter-process/network sharding and duplicates read-only metadata per node ✅[^2] |
| **Interleaved memory policy (`numactl --interleave=all`)** | Spreads read-mostly shared tables evenly across all memory controllers, avoiding single-controller saturation ✅[^2] | ~50% of accesses are remote on a 2-socket box; worse than true local placement for partitionable data |

## Takeaways
- Never assume dual-socket memory is uniform: keep threads, memory allocations, and PCIe I/O devices on the **same NUMA node** whenever workloads can be partitioned. [rule-candidate]
- On Linux/Windows NUMA servers, avoid single-threaded initialization of large shared buffers if multiple sockets will compute on them—use parallel first-touch or per-node sharded instances. [rule-candidate]
- Eliminate cross-socket shared write hotspots (global locks, single atomic counters): aggregate per-thread/per-node and merge periodically. [rule-candidate]
- On Windows dual-socket servers with >64 logical CPUs, verify that both the OS (Windows 11 / Server 2022+) and runtime (`.NET 7+` or explicit `System.GC.CpuGroup` + `DOTNET_Thread_UseAllCpuGroups`) span all Processor Groups. [rule-candidate]

## Verification status
- Verified: 18 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- [What is NUMA?](https://docs.kernel.org/mm/numa.html) — Linux Kernel documentation, living. Rank 1. Backs: Problem; How it works §1, §3; Edge cases; Trade-offs. [^1]
- [numa(7) — overview of Non-Uniform Memory Architecture](https://man7.org/linux/man-pages/man7/numa.7.html) — Linux man-pages project, living. Rank 1. Backs: How it works §1, §3; Edge cases; Trade-offs. [^2]
- [NUMA Support](https://learn.microsoft.com/en-us/windows/win32/procthread/numa-support) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §3. [^3]
- [Processor Groups](https://learn.microsoft.com/en-us/windows/win32/procthread/processor-groups) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §3. [^4]
- [Garbage collector config settings (.NET)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/garbage-collector) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §4; Edge cases; Trade-offs. [^5]

## Related
- [CPU execution pipeline, cache internals, and C# behind the scenes](pipeline-and-cache-internals.md) — private caches and MESI coherence inside one socket.
- [Cores, hardware threads, OS threads, and multi-level scheduling](cores-threads-and-scheduling.md) — how OS schedulers and the .NET ThreadPool map work onto cores.
- [Atomic operations and cross-OS synchronization](atomic-operations-and-os-sync.md) — why contended atomics scale poorly across NUMA links.
- [Hardware and OS concurrency reference](hardware-and-os-concurrency-reference.md) — cross-OS NUMA and synchronization API comparison.
