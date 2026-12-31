---
schema: knowledge-doc/v1
type: concept
topic: dotnet/systems-internals
status: verified
applies-to: [".NET 10 (runtime 10.0.12, C# 14)", "x86-64 and ARM64 CPUs", "Windows and Linux virtual memory"]
last-verified: 2026-12-31
last-updated: 2026-12-31
derived-from: [dotnet/systems-internals/csharp-to-silicon-deep-dive.md]
ranked-sources: true
tags: [csharp, cpu, caches, simd, stackalloc, span, gc, write-barrier, virtual-memory, numa, memory-mapped-files]
---

# C# to CPU, memory, and caches

## Summary
**TL;DR:** C# code controls hardware efficiency primarily through **where bytes live in virtual and physical memory** and **how RyuJIT compiles loops**: `stackalloc` + `Span<T>` stay hot in L1d with zero GC pressure, contiguous `struct[]` + `Vector256<T>` stream through hardware prefetchers and AVX2/NEON vector ports, whereas scattered `class[]` arrays stall the CPU's Reorder Buffer on dependent DRAM pointer chases (measured **14.0× slower** in `.NET 10.0.12`). Below the GC, large allocations still obey OS virtual-memory demand paging, TLB translation, and NUMA first-touch placement.
**Use this when:** optimizing data-intensive C# loops, choosing between `struct`, `class`, `Span<T>`, `Vector256<T>`, and `MemoryMappedFile`, or diagnosing why low-allocation C# still hits memory or NUMA bottlenecks.
**Not this doc:** full `.NET 10.0.12` x86-64 disassembly listings → [csharp-to-silicon-deep-dive.md](csharp-to-silicon-deep-dive.md); CPU microarchitecture details → `cpu-architecture/pipeline-and-cache-internals.md`; GC generations and DATAS settings → `dotnet/runtime/garbage-collection.md`.

## Problem
Developers often judge C# performance only by Big-O notation or object allocation counts while ignoring how the CLR lays out bytes for the CPU: two `O(N)` loops with identical arithmetic can differ by an order of magnitude depending on pointer indirection, SIMD vector width, GC write barriers, and which NUMA socket first touched the backing RAM pages ✅[^2][^6][^lab].

## Mental model
**Analogy:** sorting mail from three storage locations.
- **`stackalloc` / `Span<T>`** is a tray right on your desk (**L1d cache**): instant reach, thrown away the moment the method returns with zero janitor (**GC**) work.
- **`struct[]` + `Vector256<T>`** is a neat stack of uniform envelopes fed 8-at-a-time into an automated letter opener (**AVX2 SIMD port + hardware prefetcher**).
- **`class[]`** is a clipboard of sticky notes pointing to random lockers across two buildings (**heap pointers + NUMA DRAM**): you walk to each locker one by one while the letter opener sits idle.

**Artifact:** how four C# allocation styles map across CLR, OS virtual memory, and CPU caches.

```mermaid
flowchart LR
  S["stackalloc Span&lt;T&gt;"] -->|Bump RSP| L1["Thread Stack → Hot L1d Cache (0 GC)"]
  V["struct[] + Vector256&lt;T&gt;"] -->|Contiguous Heap| PF["64B Cache Lines + Prefetcher → AVX2 Ports"]
  C["class[] (scattered)"] -->|8B Refs + 16B Headers| ROB["Dependent Pointer Chase → L3/DRAM ROB Stalls"]
  M["MemoryMappedFile"] -->|OS Virtual Map| PC["OS Page Cache + TLB (Zero Kernel→User Copy)"]
```

## How it works

### 1. Stack (`stackalloc`), `Span<T>`, and contiguous value layouts
- **`stackalloc`:** allocates raw bytes directly on the calling OS thread's stack frame by adjusting the stack pointer (`RSP`), avoiding GC tracking and keeping scratch buffers hot in the core's L1d cache ✅[^1].
- **`Span<T>`:** a 16-byte `(byref pointer, int length)` stack-only view that slices arrays, `stackalloc` buffers, or native pointers with zero heap copies.
- **`struct[]` vs. `class[]`:** an array of `struct`s packs fields contiguously in memory so one 64-byte cache line delivers multiple elements in a single DRAM fetch, whereas an array of `class` references stores 8-byte pointers to separately allocated heap objects (each carrying a 16-byte x64 header + `MethodTable` pointer), forcing a dependent load per element ✅[^lab] (see full RyuJIT disassembly in [csharp-to-silicon-deep-dive.md](csharp-to-silicon-deep-dive.md) §4.1).

### 2. RyuJIT optimizations: bounds checks, Dynamic PGO, and SIMD
- **Bounds-check elimination:** when a `for (int i = 0; i < arr.Length; i++)` loop proves `i` stays in range, RyuJIT removes the per-element bounds check entirely ✅[^lab].
- **SIMD (`Vector128<T>` / `Vector256<T>` / `Vector<T>`):** `System.Runtime.Intrinsics` maps C# vector math directly to wide CPU SIMD execution ports—for example, `vpaddd` on x86-64 AVX2 adds 8 `int`s per instruction, cutting a 2M-element sum from 1.412 ms to 0.579 ms (2.44× faster) in the `.NET 10.0.12` lab ✅[^2][^lab].
- **Dynamic PGO:** turns monomorphic C# virtual/interface/delegate calls into predictable guarded inlined fast paths that the CPU's Branch Predictor predicts at >99% accuracy (see `dotnet/runtime/jit-tiering-and-aot.md`).

### 3. GC allocation contexts, write barriers, virtual memory, and NUMA
- **Generational GC & write barriers:** `new` allocates rapidly via a per-thread bump pointer in Gen 0; however, storing a reference into an older-generation object executes a JIT-emitted **write barrier** that dirties a byte in the GC **card table** so minor collections do not scan the entire heap ✅[^7]. Value-type arrays (`struct[]` containing no references) skip GC reference scanning and write barriers completely ✅[^7].
- **Reserve, commit, and demand paging:** large arrays (`GC.AllocateUninitializedArray<T>` ✅[^3]) reserve and commit virtual address ranges from the OS (`VirtualAlloc` on Windows ✅[^5], `mmap` on Linux ✅[^6]). Physical RAM frames and **TLB** entries are wired lazily on first page fault—meaning on dual-socket NUMA servers, whichever CPU socket first writes a page pins that physical RAM to its local node ✅[^6].
- **OS Page Cache (`MemoryMappedFile`):** maps file blocks from the kernel's Page Cache directly into the process's virtual address space so C# reads them via pointers/spans without copying bytes across the kernel/user boundary ✅[^4].

## Worked example
Trace an in-memory telemetry aggregator processing **2,000,000 readings** (`int Value, int SensorId`) on `.NET 10.0.12` (Windows 11 x64, AVX2, 64-byte cache lines ✅[^lab]):

```csharp
// Version 1 (idiomatic OOP): 2M heap objects + 2M reference slots ≈ 64 MB
class ReadingObj { public int Value, SensorId; }

// Version 2 (Struct-of-Arrays + SIMD): contiguous int[] values = 8 MB
int[] values = GC.AllocateUninitializedArray<int>(2_000_000);
// Populate in parallel across cores (NUMA first-touch friendly), then sum via Vector256<int>
```

1. **OOP version (`ReadingObj[]`):** every iteration loads an 8-byte pointer from the array and performs a dependent load into scattered heap memory, stalling the ROB—measured at **22.457 ms** on shuffled `PointClass[]` ✅[^lab].
2. **Contiguous `struct[]`:** eliminates pointer chasing and object headers, dropping runtime to **1.606 ms** (**14.0× faster**) ✅[^lab].
3. **Struct-of-Arrays (`int[]`) + `Vector256<int>`:** packs 16 `int`s per 64-byte cache line (double the density of 8-byte `PointStruct`) and adds 8 lanes per AVX2 `vpaddd` instruction, dropping runtime to **0.579 ms** (**38.8× faster** than shuffled `PointClass[]`) ✅[^2][^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Large `stackalloc` (e.g., >64 KiB) inside a recursive or deep call chain | Immediate uncatchable `StackOverflowException` terminating the process | OS thread stacks are fixed-size (typically 1 MiB on Windows); guard large buffers by falling back to `ArrayPool<T>` ✅[^1] |
| Storing a `string` reference inside a `struct` in a huge `struct[]` | GC pause time increases sharply | Any reference field inside a struct forces the GC to scan every element of the array and emit write barriers on writes ✅[^7] |
| Calling `GC.AllocateUninitializedArray<T>` on a type containing references | Throws `ArgumentException` or falls back to zeroing | Uninitialized memory cannot safely hold unverified GC object pointers; only unmanaged/blittable `T` skips zero-init ✅[^3] |
| Single-threaded initialization of a multi-gigabyte array on a 2-socket Linux NUMA host | Half the worker threads suffer remote DRAM latency | OS first-touch policy maps every faulted page to Socket 0's local DRAM ✅[^6] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **Struct-of-Arrays (`int[]`) + `Vector256<T>`** | Peak cache-line density, prefetcher hits, SIMD throughput, zero GC scanning ✅[^2][^7] | Less ergonomic than OOP classes; requires careful tail handling and alignment |
| **`MemoryMappedFile` for multi-GB read-only datasets** | Zero kernel-to-user buffer copy; shares OS Page Cache across processes ✅[^4] | Page faults can stall thread execution unpredictably on cold disk reads |
| **Standard `class` objects on GC heap** | Flexible polymorphism, small 8-byte references passed cheaply | Pointer-chasing cache misses, 16B x64 headers, GC marking and write-barrier overhead ✅[^7] |

## Takeaways
- Keep hot numerical and batch-processing loops on **contiguous unmanaged `struct[]` / `Span<T>` / Struct-of-Arrays** and leverage **`Vector<T>` / `Vector256<T>`** so hardware prefetchers and SIMD ports stay full. [rule-candidate]
- Bound `stackalloc` to tiny scratch buffers (typically ≤1 KiB) and fall back to `ArrayPool<T>` for larger buffers to avoid stack overflow while keeping allocations off the GC heap. [rule-candidate]
- On dual-socket NUMA servers, initialize large arrays in parallel across worker partitions (matching processing affinity) rather than in one startup loop. [rule-candidate]

## Verification status
- Verified: 23 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- `dotnet/systems-internals/csharp-to-silicon-deep-dive.md` — source deep dive with full RyuJIT x86-64 disassembly and probe code.
- Host lab measurement, 2026-12-31 — `.NET 10.0.12` (`C# 14`, Release build, Windows 11 x64, 12 logical CPUs, AVX2). [^lab]
- [stackalloc expression](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/stackalloc) — Microsoft Learn, living. Rank 1. Backs: How it works §1; Edge cases. [^1]
- [Use SIMD and hardware intrinsics in .NET](https://learn.microsoft.com/en-us/dotnet/standard/simd) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §2; Worked example; Trade-offs. [^2]
- [GC.AllocateUninitializedArray Method](https://learn.microsoft.com/en-us/dotnet/api/system.gc.allocateuninitializedarray) — Microsoft Learn, living. Rank 1. Backs: How it works §3; Edge cases. [^3]
- [Memory-Mapped Files (.NET)](https://learn.microsoft.com/en-us/dotnet/standard/io/memory-mapped-files) — Microsoft Learn, living. Rank 1. Backs: How it works §3; Trade-offs. [^4]
- [Reserving and Committing Memory (Win32)](https://learn.microsoft.com/en-us/windows/win32/memory/reserving-and-committing-memory) — Microsoft Learn, living. Rank 1. Backs: How it works §3. [^5]
- [numa(7) — overview of Non-Uniform Memory Architecture](https://man7.org/linux/man-pages/man7/numa.7.html) — Linux man-pages project, living. Rank 1. Backs: Problem; How it works §3; Edge cases. [^6]
- [Fundamentals of garbage collection](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals) — Microsoft Learn, living. Rank 1. Backs: How it works §3; Edge cases; Trade-offs. [^7]

## Related
- [From C# to silicon (deep dive)](csharp-to-silicon-deep-dive.md) — complete cross-layer disassembly and measurements.
- [C# to atomics, schedulers, and the OS kernel](csharp-atomics-schedulers-and-kernel.md) — Store Buffers, `Interlocked`, futexes, syscalls, and async I/O.
- `cpu-architecture/pipeline-and-cache-internals.md` and `cpu-architecture/dual-processor-and-numa.md` — underlying CPU and NUMA mechanics.
- `dotnet/performance/span-and-memory.md` and `dotnet/performance/simd-and-vectorization.md` — detailed `Span<T>` and SIMD APIs.
