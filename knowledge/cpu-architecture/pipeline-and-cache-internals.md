---
schema: knowledge-doc/v1
type: concept
topic: cpu-architecture
status: verified
applies-to: ["Modern superscalar out-of-order CPUs (x86-64 and ARM64) and managed runtimes such as .NET / C# (RyuJIT)"]
last-verified: 2026-12-31
last-updated: 2026-12-31
ranked-sources: true
tags: [cpu, microarchitecture, out-of-order, pipeline, rob, store-buffer, cache, set-associative, tlb, mesi, csharp, ryujit]
---

# CPU execution pipeline, cache internals, and C# behind the scenes

## Summary
**TL;DR:** A modern CPU core executes machine instructions **speculatively and out of order** across multiple parallel execution ports—using branch prediction, μop decoding, register renaming (RAT), a Reorder Buffer (ROB), and Load/Store Buffers—while retiring results strictly in program order so single-threaded software sees sequential semantics. Because DRAM is ~100× slower than a core cycle, multi-level set-associative caches (L1i/L1d, L2, L3), TLBs, hardware prefetchers, and MESI/MOESI/MESIF coherence protocols dominate real-world speed; in C#, how RyuJIT lowers `struct[]` vs. `class[]`, branches, and `Volatile` directly determines whether the pipeline flies or stalls.
**Use this when:** reasoning about why code with identical Big-O runs 4×–10× faster or slower on real silicon; tracing how C# code maps through Roslyn and RyuJIT onto CPU pipelines, store buffers, and cache lines.
**Not this doc:** lab-measured cache-latency and false-sharing benchmarks → `performance/hardware/memory-hierarchy-and-caches.md` and `performance/hardware/false-sharing.md`; physical cores vs. SMT and OS schedulers → [cores-threads-and-scheduling.md](cores-threads-and-scheduling.md); multi-socket NUMA → [dual-processor-and-numa.md](dual-processor-and-numa.md).

## Problem
Treating a CPU as a simple "fetch-execute one line at a time" machine makes real performance and concurrency bugs inexplicable: why a `PointClass[]` loop stalls orders of magnitude more than a `PointStruct[]` loop, why an unsorted `if` slows down a tight loop several-fold, why two threads updating neighboring array elements thrash each other without locks, and why a core can observe its own writes before other cores do ✅[^1][^3][^6].

## Mental model
**Analogy:** an automated restaurant kitchen with a strict head chef at the pass.
- **Front-End (Branch Predictor & Decode):** waiters peek at the dining room and guess the next orders before guests finish speaking, breaking complex dishes into tiny standard prep tickets (**μops**).
- **Out-of-Order Core (RAT, Issue Queues, Execution Ports):** multiple line cooks (ALUs, FPUs, load/store units) grab any ticket whose ingredients are already on the counter—even if an earlier order is still waiting on a runner fetching ingredients from the basement (**DRAM**). Each cook uses fresh clean bowls (**physical registers**) so two tickets never fight over the same bowl name.
- **Store Buffer & ROB Retirement:** finished plates sit on a warming shelf (**Store Buffer**) and leave the kitchen in exact ticket order at the pass (**Reorder Buffer**). If a waiter guessed a guest's order wrong (**branch misprediction**), the head chef bins every speculative ticket after that guess before any wrong plate reaches a table.

**Artifact:** the three-zone out-of-order CPU pipeline connected to its cache and coherence hierarchy.

```mermaid
flowchart TB
  subgraph FE["1. In-Order Front-End"]
    BPU["Branch Predictor (BPU)"] --> FETCH["Fetch (L1i)"] --> DEC["Decode → μops / μop Cache"]
  end

  subgraph OOO["2. Out-of-Order Execution Engine"]
    RAT["Register Rename (RAT)<br/>16–32 arch → 200+ phys regs"]
    RS["Reservation Stations / Issue Queues"]
    PORTS["Parallel Execution Ports<br/>ALUs · AGUs · FPU / SIMD"]
    LS["Load Buffer & Store Buffer<br/>(Store-to-Load Forwarding)"]
    RAT --> RS --> PORTS <--> LS
  end

  subgraph BE["3. In-Order Back-End"]
    ROB["Reorder Buffer (ROB)<br/>In-order commit / mispredict flush"]
  end

  subgraph MEM["4. Cache & Coherence Subsystem"]
    L1["L1d (VIPT + TLB) · 64B/128B lines"]
    L2["L2 Cache + Hardware Prefetcher"]
    L3["Shared L3 / LLC + MESI/MOESI/MESIF"]
    DRAM["Main RAM (DRAM)"]
    L1 <--> L2 <--> L3 <--> DRAM
  end

  DEC --> RAT
  RAT --> ROB
  PORTS --> ROB
  LS <--> L1
```

## How it works

### 1. Inside a single superscalar out-of-order core
Modern high-IPC x86-64 and ARM64 cores extract **Instruction-Level Parallelism (ILP)** by overlapping dozens to hundreds of instructions simultaneously ✅[^5]:
1. **Branch Prediction, Fetch, and Decode:** the **BPU** predicts branch directions and target addresses so the front-end can fetch instruction bytes from **L1i** continuously. Decoders split complex instructions into uniform internal **μops** (hot loops often replay directly from a **μop Cache** to save power and front-end latency) ✅[^5].
2. **Register Renaming (RAT):** eliminates false Write-After-Write (WAW) and Write-After-Read (WAR) dependencies caused by having only 16 architectural integer registers on x86-64 (31 on ARM64) by mapping each write to a fresh entry in a large physical register file ✅[^5].
3. **Dynamic Scheduling & Parallel Execution Ports:** renamed μops wait in **Reservation Stations / Issue Queues** and dispatch out of order to specialized execution ports (integer ALUs, memory Address Generation Units, floating-point and SIMD/AVX/NEON vector units) the moment their inputs are ready ✅[^5].
4. **Load/Store Buffers & Store-to-Load Forwarding:** executed stores buffer inside the core's **Store Buffer** until retirement so speculative writes never corrupt memory. A younger load from the same address receives the value directly from the Store Buffer (**store forwarding**), which is why a thread always sees its own writes immediately while other cores may not yet see them ✅[^2][^3].
5. **In-Order Retirement (ROB):** the **Reorder Buffer** commits instructions strictly in original program order—releasing physical registers and allowing committed Store Buffer entries to drain into L1d—or flushes all younger speculative work immediately on a branch misprediction or page fault ✅[^5].

### 2. Multi-level set-associative caches, TLB, and prefetchers
Because DRAM latency (~60–150 ns) dwarfs core cycle time (<0.5 ns), CPUs layer increasingly large, slower caches (L1i/L1d → L2 → shared L3/LLC) that transfer memory strictly in fixed **cache lines** (**64 bytes** on x86-64, **128 bytes** on Apple Silicon) ✅[^6].
- **Set-associative addressing (`Tag | Index | Offset`):** each address splits into a **Block Offset** (byte within the 64B/128B line), a **Set Index** (selects one cache set), and a **Tag** (compared in parallel across all *N* ways in that set to detect hit/miss) ✅[^6].
- **Virtual Memory & TLB (VIPT):** software generates virtual addresses that must map to physical RAM frames via page tables. The **Translation Lookaside Buffer (TLB)** caches recent page translations; L1 caches are typically **Virtually Indexed, Physically Tagged (VIPT)** so the set index lookup overlaps in parallel with TLB address translation ✅[^6].
- **Hardware Prefetchers:** monitor cache-miss streams and proactively fetch upcoming sequential or fixed-stride cache lines from DRAM into L2/L1 before the core requests them ✅[^6].

### 3. Multi-core cache coherence (MESI, MOESI, MESIF)
Each core has private L1 and (usually) private L2 caches. Hardware coherence keeps all cores observing a consistent view of every cache line ✅[^1][^6]:
- **MESI:** every cached line is **Modified** (dirty, exclusive to this core), **Exclusive** (clean, only here), **Shared** (clean, replicated in other caches), or **Invalid** (stale) ✅[^6].
- **MOESI (AMD) & MESIF (Intel):** extend MESI with **Owned** (share a dirty line across cores without flushing to DRAM first) or **Forward** (designate one Shared holder to serve future read requests) ✅[^6].
- **Write ownership cost:** before writing *any* byte in a Shared or Invalid line, a core must issue a **Read-For-Ownership (RFO)** to invalidate all other cores' copies—which turns independent writes inside the same cache line into severe **false sharing** ✅[^1].

### 4. How C# / .NET code maps onto this hardware
C# source compiles via **Roslyn** to platform-independent **IL**, and **RyuJIT** compiles hot methods at runtime from quick **Tier 0** through **Instrumented Tier 0** to fully optimized **Tier 1 with Dynamic PGO** (see `dotnet/runtime/jit-tiering-and-aot.md`). Every high-level C# choice translates directly into hardware effects:
- **`struct[]` vs. `class[]`:** `struct[]` lays fields contiguously (spatial locality + prefetcher hits); `class[]` stores 8-byte heap references (dependent pointer loads that stall the ROB and waste cache lines on 16-byte x64 object headers).
- **Branches & Virtual Calls:** unpredictable `if` branches flush the ROB, whereas Dynamic PGO turns monomorphic C# interface/virtual/delegate calls into predictable guarded inlined fast paths.
- **Plain vs. `Volatile` vs. `Interlocked`:** RyuJIT may hoist plain field reads into CPU registers; `Volatile.Read`/`Write` enforce acquire/release ordering, while `Interlocked` / `Interlocked.MemoryBarrier()` drain the Store Buffer with full hardware fences ✅[^3][^4].

## Worked example
Trace two C# loops summing 1,000,000 coordinates on an x86-64 core (64-byte cache lines):

```csharp
struct PointStruct { public int X, Y; }   // 8 bytes inline
class  PointClass  { public int X, Y; }   // 24 bytes on x64 heap (header + MethodTable + X + Y)

long SumStructs(PointStruct[] items)
{
    long sum = 0;
    for (int i = 0; i < items.Length; i++)
        sum += items[i].X;                // sequential [base + i*8]; bounds check eliminated by RyuJIT
    return sum;
}

long SumClasses(PointClass[] items)
{
    long sum = 0;
    for (int i = 0; i < items.Length; i++)
        sum += items[i].X;                // Load 1: ptr = [arr + i*8]; Load 2 (dependent): [ptr + 16]
    return sum;
}
```

1. **`SumStructs`:** total working set is `1,000,000 × 8 B = 8 MB` (fits inside a typical L3 cache). Each 64-byte cache line delivers **8 elements** (`X` and `Y`). The hardware prefetcher pulls upcoming lines ahead of the loop, RyuJIT keeps `sum` and `i` in physical registers, and the ROB retires multiple iterations per clock cycle.
2. **`SumClasses`:** array of references takes `8 MB` plus `24 MB` of heap objects = `32 MB` (4× larger). Worse, reading `items[i].X` requires a **dependent pointer dereference**: the AGU cannot even compute `[ptr + 16]` until `ptr` returns from cache/DRAM. If objects are scattered across heap segments, each miss stalls the ROB while fetching 64 bytes just to read 4 bytes of `X`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Plain spin flag `while (!_stop) { }` in C# Release build | Loop runs forever even after another thread sets `_stop = true` | RyuJIT legally hoists the non-volatile read into a CPU register once before the loop; use `Volatile.Read` ✅[^3] |
| Two threads running `Volatile.Write(ref x, 1); r1 = Volatile.Read(ref y);` and mirror | Both `r1` and `r2` can read `0` | Release-then-acquire does not prevent a store in the core's Store Buffer from draining after a later load; needs a full barrier (`Interlocked.MemoryBarrier`) ✅[^2][^3] |
| Stride equal to a large power of two (e.g., 4 KiB) across a large array | Abrupt slowdown ("cache thrashing") even though total touched data is small | Addresses map to the exact same **Set Index** bits, overflowing the *N* ways of a single set (**conflict misses**) ✅[^6] |
| Random accesses across gigabytes of RAM | Latency jumps beyond DRAM access time | Every access misses both L3 cache and the **TLB**, forcing multi-level hardware page-table walks before fetching data ✅[^6] |
| False sharing on 128-byte-line CPUs (Apple Silicon) with 64-byte padding | Contention persists between adjacent threads | Cache coherence operates per physical line; padding must match the target architecture's line size ✅[^1] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **Value types (`struct` / SoA) in contiguous arrays** | Maximum spatial locality, prefetcher efficiency, zero per-element heap header overhead ✅[^6] | Copying large structs (>16–32 bytes) by value costs bandwidth unless passed via `in`/`ref`/`Span<T>` |
| **Deep OoO & speculative execution in hardware** | Hides memory/ALU latency automatically without rewriting sequential code ✅[^5] | High silicon area and power; mispredictions flush work and enable speculative side channels |
| **Cache-line padding hot per-thread fields** | Eliminates MESI RFO ping-pong across cores ✅[^1] | Increases memory footprint and reduces cache capacity for other data ✅[^1] |

## Takeaways
- Organize hot loops around **contiguous memory** (`struct[]`, `Span<T>`, Struct-of-Arrays) so each cache line and hardware prefetcher fetch pays off across multiple elements. [rule-candidate]
- Keep hot per-thread writable state separated by at least the platform's cache-line size (or accumulate in a stack local/register) to prevent MESI false sharing. [rule-candidate]
- Never rely on plain fields or `Volatile.Write`→`Volatile.Read` pairs when cross-thread store-load ordering is required: Store Buffers and JIT register hoisting will violate naive sequential assumptions; use `Interlocked` or locks. [rule-candidate]

## Verification status
- Verified: 25 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- [False Sharing](https://docs.kernel.org/kernel-hacking/false-sharing.html) — Linux Kernel documentation, living. Rank 1. Backs: Problem; How it works §3; Edge cases; Trade-offs. [^1]
- [Linux kernel memory barriers](https://docs.kernel.org/core-api/wrappers/memory-barriers.html) — Linux Kernel documentation, living. Rank 1. Backs: How it works §1; Edge cases. [^2]
- [.NET Memory Model](https://github.com/dotnet/runtime/blob/main/docs/design/specs/Memory-model.md) — .NET Runtime team, living. Rank 1. Backs: Problem; How it works §1, §4; Edge cases. [^3]
- [Interlocked Class (System.Threading)](https://learn.microsoft.com/en-us/dotnet/api/system.threading.interlocked) — Microsoft Learn, living. Rank 1. Backs: How it works §4. [^4]
- [Manuals for Intel 64 and IA-32 Architectures](https://www.intel.com/content/www/us/en/developer/articles/technical/intel-sdm.html) — Intel Corporation, living. Rank 1. Backs: How it works §1; Trade-offs. [^5]
- [What Every Programmer Should Know About Memory](https://www.akkadia.org/drepper/cpumemory.pdf) — Ulrich Drepper, 2007. Rank 4. Backs: Problem; How it works §2, §3; Edge cases; Trade-offs. [^6]

## Related
- [Cores, hardware threads, OS threads, and multi-level scheduling](cores-threads-and-scheduling.md) — how SMT, OS schedulers, and the .NET ThreadPool feed CPU cores.
- [Dual-processor systems and NUMA architecture](dual-processor-and-numa.md) — extending cache coherence and memory latency across multiple CPU sockets.
- [Atomic operations and cross-OS synchronization](atomic-operations-and-os-sync.md) — x86-64 `LOCK`, ARM64 LSE/LL-SC, and Windows/Linux/macOS futex primitives.
- [Hardware and OS concurrency reference](hardware-and-os-concurrency-reference.md) — lookup tables for caches, MESI states, and instructions.
- `performance/hardware/memory-hierarchy-and-caches.md`, `performance/hardware/branch-prediction.md`, `performance/hardware/false-sharing.md` — lab measurements of locality, misprediction, and false sharing.
- `dotnet/runtime/jit-tiering-and-aot.md` and `dotnet/concurrency/memory-model.md` — RyuJIT tiering, Dynamic PGO, and .NET memory-ordering labs.
