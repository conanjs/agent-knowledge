---
schema: deep-dive/v1
topic: dotnet/systems-internals
status: verified
applies-to: [".NET 10 (runtime 10.0.12, C# 14)", "x86-64 and ARM64 CPUs", "Windows, Linux, and macOS kernels"]
last-updated: 2026-12-31
last-verified: 2026-12-31
ranked-sources: true
synthesized-into:
  - { path: dotnet/systems-internals/csharp-cpu-memory-and-caches.md, on: 2026-12-31 }
  - { path: dotnet/systems-internals/csharp-atomics-schedulers-and-kernel.md, on: 2026-12-31 }
  - { path: dotnet/systems-internals/csharp-gpu-and-hardware-io.md, on: 2026-12-31 }
tags: [csharp, dotnet, cpu, caches, simd, gc, virtual-memory, numa, atomics, kernel, syscalls, schedulers, gpu, dma, deep-dive]
---

# From C# to silicon: tracing managed code through the CLR, OS kernel, CPU, memory, and GPU

## Summary
**TL;DR:** Every C# statement triggers a concrete chain across the **CLR (RyuJIT, GC, ThreadPool)**, the **OS kernel (virtual memory, syscalls, IOCP/`epoll`, scheduler, futexes)**, and **physical hardware (CPU out-of-order pipeline, SIMD units, L1/L2/L3 caches, MESI coherence, Store Buffers, NUMA interconnects, PCIe DMA, GPU engines, and audio/display controllers)**. Measuring `.NET 10.0.12` on Windows x64 makes those invisible layers tangible: shuffling `PointClass[]` pointers slows a 2M-element sum **14.0×** over `PointStruct[]` (22.46 ms vs. 1.61 ms) from one extra dependent load, AVX2 `Vector256<int>` cuts scalar summation by **2.44×**, unpadded `long[4]` false sharing slows 4 threads by **4.22×**, and `Interlocked.MemoryBarrier()` compiles to `lock or dword ptr [rsp], 0`.
**Use this when:** building an end-to-end intuitive map from high-level C# syntax down to assembly, caches, OS kernels, schedulers, atomics, and GPU/I/O hardware—or debugging a latency, scaling, or memory bottleneck that crosses managed and hardware boundaries.
**Depth:** full C#-to-silicon architectural map across six hardware/OS layers; live `.NET 10.0.12` (Windows 11 x64, 12 logical CPUs, AVX2) RyuJIT disassembly and timing probes; synthesis into three focused `knowledge-doc/v1` concept guides; cross-links to canonical CPU, media/GPU, OS, and .NET docs.

## 1. Mental model
**Analogy:** driving a modern fly-by-wire aircraft where every C# keyword is a cockpit control connected through hydraulic computers (**CLR + OS Kernel**) to physical turbines and control surfaces (**CPU cores, DRAM banks, NVMe, GPU**).
- Writing `structs[i].X` vs. `classes[i].X` looks like one character of syntax in the cockpit, yet underneath it changes whether the CPU's hardware prefetcher streams sequential 64-byte cache lines into L1d or stalls the Reorder Buffer chasing random DRAM pointers.
- Writing `Interlocked.Increment` vs. `lock` vs. `await RandomAccess.ReadAsync` chooses between a single cache-locked CPU instruction in user mode, a user-space CAS backed by an OS futex wait queue, and a non-blocking kernel DMA completion port that parks **zero** OS threads.

```mermaid
flowchart TB
  CS["C# Source (struct, Span, Vector256, Volatile, Interlocked, lock, async/await, NativeMemory)"]
  CLR["CLR (.NET 10): Roslyn IL → RyuJIT (Tier 0/1 + PGO) · Generational/Server GC · ThreadPool"]
  KERN["OS Kernel (Ring 0 / EL1): Virtual Memory & Page Cache · Scheduler · Futex / WaitOnAddress · IOCP / epoll"]
  HW["Hardware Silicon: OoO CPU Pipeline & AVX2/NEON · L1/L2/L3 + MESI/NUMA · PCIe DMA · GPU & Audio/Display"]
  CS --> CLR --> KERN --> HW
```

## 2. Concept architecture
Six distinct execution planes sit beneath a running C# program; each C# abstraction maps deterministically to specific hardware and kernel mechanisms:

| C# Construct | CLR / RyuJIT Action | OS Kernel Role | Physical Hardware Mechanism |
|---|---|---|---|
| `stackalloc` + `Span<T>` | Adjusts `RSP` on thread stack; 16B `(ref, len)` view; zero GC allocation ✅[^1] | None (stack pages already committed) | Hot in core's private L1d cache |
| `PointStruct[]` vs. `PointClass[]` | Inline 8B elements vs. 8B refs to 24B heap objects; bounds check hoisted ✅[^lab] | Demand paging on first touch (NUMA node placement) ✅[^5][^10] | Sequential cache lines + prefetcher vs. dependent pointer-chase ROB stalls ✅[^lab] |
| `Vector256<int>` (`System.Runtime.Intrinsics`) | Emits AVX2 `vpaddd ymm0, ymm0, [mem]` (8 ints/op) ✅[^2][^lab] | Preserves YMM/ZMM registers on context switch | Wide 256-bit SIMD execution ports inside the core ✅[^2] |
| `GC.AllocateUninitializedArray` / `MemoryMappedFile` | Skips zero-fill (pinned/unpinned); maps file view into process VAS ✅[^3][^4] | Virtual reserve/commit (`VirtualAlloc`/`mmap`), OS Page Cache, TLB entries ✅[^4][^5] | Hardware page-table walk + TLB caching + NVMe DMA into RAM ✅[^4][^5] |
| `Volatile` / `Interlocked` / `System.Threading.Lock` | Acquire/release loads/stores, `lock xadd`/`lock cmpxchg`/`lock or [rsp], 0` ✅[^6][^7][^lab] | Contended `Lock` sleeps via `WaitOnAddress` / `futex` / XNU wait queue ✅[^8][^11][^12] | Store Buffer drain, MESI cache-line ownership (or split-lock bus lock) ✅[^7][^13] |
| `new Thread` / `Task.Run` / `await` I/O | ThreadPool work-stealing queues + hill climbing; async state machine ✅[^9] | Preemptive scheduler (Windows 0–31 / Linux EEVDF) + IOCP / `epoll` completion ✅[^14][^15] | Physical cores vs. SMT logical CPUs + zero blocked threads during NVMe/NIC DMA ✅[^9][^14] |
| `NativeMemory` + `[LibraryImport]` + D3D12/Vulkan/WASAPI | Zero-marshaling blittable calls to native graphics/media/audio APIs ✅[^16][^17] | WDDM/DXGI Flip Model or DRM/KMS Atomic + WASAPI/ALSA audio ring buffer ✅[^18][^19][^20] | PCIe DMA Copy Engine / ReBAR → VRAM → GPU 3D/Media/Display Engine → Monitor / DAC ✅[^18][^19][^21] |

## 3. How it works

### 3.1 CPU execution, caches, virtual memory, and GC under C#
When RyuJIT compiles a hot C# method to Tier 1 (optimized native code), it eliminates provably safe array bounds checks, keeps loop counters in architectural registers (renamed by the CPU's RAT onto hundreds of physical registers), and emits AVX2/NEON vector instructions when using `Vector256<T>` / `Vector<T>` ✅[^2][^lab].
- **Stack vs. Heap:** `stackalloc` reserves bytes directly on the current OS thread's stack frame (almost always warm in L1d) ✅[^1], whereas `new MyClass()` bumps a per-thread **GC allocation context** pointer in Gen 0; mutating a reference field inside an older-generation object triggers a JIT-emitted **GC write barrier** that marks a byte in the **card table** so future Gen 0/1 collections scan only dirty regions ✅[^22].
- **Virtual Memory & NUMA First-Touch:** allocating a large C# array (`new double[536_870_912]` or `GC.AllocateUninitializedArray<double>(...)` ✅[^3]) initially reserves/commits virtual address space in the OS kernel (`VirtualAlloc` on Windows ✅[^5], `mmap` on Linux ✅[^10]); physical DRAM pages are mapped into page tables and TLB entries lazily when first touched, landing on the NUMA node of the touching core ✅[^10]. `MemoryMappedFile` maps OS Page Cache frames directly into the process's virtual address space, eliminating extra kernel-to-user `Read` buffer copies ✅[^4].

### 3.2 Atomics, Store Buffers, OS futexes, and the kernel boundary
Ordinary C# field writes land in the CPU core's private **Store Buffer** before draining into L1d, and RyuJIT may hoist plain reads into registers ✅[^7].
- `Volatile.Read`/`Write` prevent register hoisting and enforce acquire/release ordering ✅[^7].
- `Interlocked` operations emit hardware atomic instructions with full memory-fence semantics (`lock xadd`, `lock cmpxchg`, and `lock or dword ptr [rsp], 0` for `Interlocked.MemoryBarrier()` on x86-64 ✅[^6][^7][^lab]; `LDADDAL`/`CASAL`/`DMB ISH` on ARMv8.1+ LSE).
- `lock (System.Threading.Lock)` tries a user-space atomic CAS first (zero kernel syscalls); only on contention does it spin briefly and invoke the host OS's wait-on-address primitive—`WaitOnAddress` on Windows ✅[^12], `futex(2)` on Linux ✅[^11], or XNU wait queues (`os_unfair_lock` / `os_sync_wait_on_address`) on macOS ✅[^8].
- **Syscalls & Async I/O:** synchronous `File.Read` crosses the CPU privilege boundary (`Ring 3 → Ring 0` on x86-64 via `SYSCALL`), blocking the calling OS thread in kernel wait state while NVMe DMA transfers data. Asynchronous `RandomAccess.ReadAsync` ✅[^23] submits an overlapped I/O request to Windows **I/O Completion Ports (IOCP)** ✅[^14] (or Linux `epoll` ✅[^15] / macOS `kqueue`) and immediately returns the `.NET ThreadPool` thread to execute other ready tasks until the hardware interrupt signals completion ✅[^9].

### 3.3 Schedulers, cores/SMT, and GPU/media hardware from C#
- **Three-level scheduling:** `.NET ThreadPool` schedules `Task`s onto OS worker threads via a global FIFO queue and per-worker LIFO work-stealing queues ✅[^9]; the OS kernel preemptively schedules those OS threads onto logical processors (Windows 32-level priority, Linux EEVDF, macOS QoS); and each physical CPU core's hardware scheduler interleaves ready μops across execution ports and SMT sibling threads.
- **C# driving GPUs, pixels, and audio:** C# code cannot execute directly on GPU shaders (except via compiled shader IL/SPIR-V/HLSL/DXIL or source-generated compute shaders), so high-performance .NET graphics/media apps allocate pinned or unmanaged staging buffers (`NativeMemory.Alloc` ✅[^16] or `GC.AllocateArray(..., pinned: true)`), manipulate pixels via `Span<T>`, and submit native command lists through source-generated `[LibraryImport]` P/Invoke ✅[^17] or COM vtables to Direct3D 12 / Vulkan / DXGI Flip Model ✅[^18][^19]. Data moves asynchronously via PCIe Copy/DMA queues (and Resizable BAR or DirectStorage GPU decompression ✅[^21]) into VRAM, where the GPU's 3D, Media (NVDEC), and Display (CRTC) engines operate concurrently while WASAPI audio callbacks fill a RAM DMA ring buffer paced by the DAC clock ✅[^20].

## 4. Worked examples
All measurements and RyuJIT disassembly below were captured live in a `.NET 10.0.12` Release build (`C# 14`, Windows 11 x64, 12 logical CPUs, AVX2 enabled, `DOTNET_JitDisasm` with `DOTNET_TieredCompilation=0` for clean `FullOpts` listings) ✅[^lab].

### 4.1 Real RyuJIT x86-64 disassembly: `struct[]` vs. `class[]`, AVX2 SIMD, and `Interlocked`
**1. Contiguous `PointStruct[]` (28 bytes of native code) vs. pointer-chasing `PointClass[]` (32 bytes):**
```asm
; Probes:SumStructs(PointStruct[]):long  →  1.606 ms (2,000,000 elements)
G_M000_IG04:
       movsxd   r8, dword ptr [rcx]      ; 1 sequential load from cache line (8 structs / 64B line)
       add      rax, r8
       add      rcx, 8
       dec      edx
       jne      SHORT G_M000_IG04

; Probes:SumClasses(PointClass[]):long   →  22.457 ms (14.0x SLOWER on shuffled heap objects!)
G_M000_IG04:
       mov      r8, gword ptr [rcx]      ; Load 1: fetch 8B object reference from array
       movsxd   r8, dword ptr [r8+0x08]  ; Load 2: dependent dereference into scattered heap DRAM!
       add      rax, r8
       add      rcx, 8
       dec      edx
       jne      SHORT G_M000_IG04
```
Just **one extra dependent load instruction** turns a 1.61 ms L1/prefetcher-friendly loop into a 22.46 ms ROB-stalling DRAM pointer chase ✅[^lab].

**2. `Vector256<int>` AVX2 loop (`0.579 ms` vs. `1.412 ms` scalar — 2.44× faster on 2,000,000 `int`s):**
```asm
; Probes:SumSimd(int[]):long (inner AVX2 loop)
G_M000_IG03:
       movsxd   r9, eax
       vpaddd   ymm0, ymm0, ymmword ptr [rdx+4*r9]  ; loads & adds 8 × 32-bit ints in 1 instruction
       add      eax, 8
       cmp      r10d, eax
       jge      SHORT G_M000_IG03
```

**3. Real hardware atomic & Store-Buffer barrier emission from `Interlocked`:**
```asm
; Interlocked.Increment(ref long)          ; Interlocked.CompareExchange(ref int, val, cmp)
       mov      eax, 1                            mov      eax, r8d
       lock xadd qword ptr [rcx], rax             lock cmpxchg dword ptr [rcx], edx
       inc      rax                               ret
       ret

; Interlocked.MemoryBarrier()
       lock or  dword ptr [rsp], 0         ; drains Store Buffer on private L1d stack top (6 bytes!)
       ret
```
Notice RyuJIT's optimization for `Interlocked.MemoryBarrier()`: instead of `mfence`, it emits `lock or dword ptr [rsp], 0`—a locked no-op against the thread's own hot L1d stack slot, draining the Store Buffer with zero cross-core cache-line contention ✅[^lab].

### 4.2 Measured hardware effects summary (`.NET 10.0.12`, Windows 11 x64, 12 logical CPUs) ✅[^lab]

| Probe | Variant A | Variant B | Measured Ratio | Root Hardware Mechanism |
|---|---|---|---|---|
| 2M coordinate sum | `PointStruct[]`: **1.606 ms** | Shuffled `PointClass[]`: **22.457 ms** | **14.0× slower** | Dependent heap pointer chasing + cache misses stalling ROB |
| 2M `int[]` sum | Scalar `for`: **1.412 ms** | `Vector256<int>` (`vpaddd`): **0.579 ms** | **2.44× faster** | 8-lane 256-bit AVX2 SIMD execution ports |
| 4 threads × 50M increments | Unpadded `long[4]`: **1006.5 ms** | 128B-padded `PaddedLong[4]`: **238.3 ms** | **4.22× slower** | MESI RFO cache-line ping-pong (false sharing) ✅[^13] |
| 200 concurrent async waits | Before: **6** pool threads | After 200 `Task.Delay`: **7** pool threads | **~0 threads/wait** | Non-blocking timer/IOCP completion vs. thread-per-wait ✅[^9] |

## 5. Reference & invariants
- **Bounds-check elimination invariant:** RyuJIT eliminates array bounds checks only when the loop condition proves `0 <= i < array.Length` (as in `SumStructs` above); mutating bounds or indexing via unrelated variables re-inserts a compare-and-branch per iteration ✅[^lab].
- **Alignment & atomicity invariant:** aligned reads/writes up to native pointer size (64-bit on x64/ARM64) are atomic in .NET ✅[^7]; forcing unaligned offsets via `[FieldOffset]` can break atomicity and trigger x86 split-lock bus locks ✅[^7][^13].
- **Pinning & DMA invariant:** any managed buffer handed to an asynchronous native GPU/NVMe/audio DMA engine must remain pinned (`NativeMemory.Alloc`, `GC.AllocateArray(..., pinned: true)`, or `MemoryHandle`) for the entire hardware transfer lifetime so the compacting GC never relocates its physical address mid-DMA ✅[^16].
- **Zero-blocking ThreadPool invariant:** never block a `.NET ThreadPool` thread synchronously on I/O or another `Task` (`.Result`/`.Wait()`); blocking holds an OS thread in kernel wait state and starves the work-stealing queues ✅[^9].

## 6. Trade-offs, pitfalls & misconceptions
- **Misconception: "C# is always slow compared to C/C++ because it is managed."** In hot loops over value types (`struct[]`, `Span<T>`, `Vector256<T>`), RyuJIT emits tight native x86-64/ARM64 loops (`vpaddd`, hoisted bounds checks, zero GC allocations) indistinguishable from C—as `SumSimd` (0.579 ms for 2M ints) demonstrates ✅[^2][^lab]. The real gap appears when idiomatic OOP scatters small reference objects across the heap (`SumClasses` at 14× slower).
- **Pitfall: copying large structs by value.** Switching a 128-byte `class` to a `struct` without passing via `ref`/`in`/`Span<T>` replaces pointer-chasing stalls with heavy stack-copy bandwidth overhead.
- **Pitfall: locking or pinning too much on the managed heap.** Long-lived `GCHandle.Alloc(..., Pinned)` objects fragment the generational GC heap; allocate long-lived DMA/GPU staging buffers from the **Pinned Object Heap (POH)** (`GC.AllocateArray(..., pinned: true)`) or unmanaged **`NativeMemory.Alloc`** instead ✅[^16][^22].
- **Pitfall: benchmarking in Debug or without Tier-1 warm-up.** Debug builds disable RyuJIT optimizations (keeping bounds checks, register spills, and unhoisted reads), and un-warmed Release calls measure unoptimized Tier 0 / Instrumented Tier 0 instead of Tier 1 native code.

## References
- Host lab measurement, 2026-12-31 — `.NET 10.0.12` (`C# 14`, Release build, `DOTNET_JitDisasm`, Windows 11 x64, 12 logical CPUs, AVX2) where all disassembly listings and timings in §4 ran. [^lab]
- [stackalloc expression](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/stackalloc) — Microsoft Learn, living. Rank 1. Backs: §2, §3.1. [^1]
- [Use SIMD and hardware intrinsics in .NET](https://learn.microsoft.com/en-us/dotnet/standard/simd) — Microsoft Learn, living. Rank 1. Backs: §2, §3.1, §6. [^2]
- [GC.AllocateUninitializedArray Method](https://learn.microsoft.com/en-us/dotnet/api/system.gc.allocateuninitializedarray) — Microsoft Learn, living. Rank 1. Backs: §2, §3.1. [^3]
- [Memory-Mapped Files (.NET)](https://learn.microsoft.com/en-us/dotnet/standard/io/memory-mapped-files) — Microsoft Learn, living. Rank 1. Backs: §2, §3.1. [^4]
- [Reserving and Committing Memory (Win32)](https://learn.microsoft.com/en-us/windows/win32/memory/reserving-and-committing-memory) — Microsoft Learn, living. Rank 1. Backs: §2, §3.1. [^5]
- [Interlocked Class (System.Threading)](https://learn.microsoft.com/en-us/dotnet/api/system.threading.interlocked) — Microsoft Learn, living. Rank 1. Backs: §2, §3.2. [^6]
- [.NET Memory Model](https://github.com/dotnet/runtime/blob/main/docs/design/specs/Memory-model.md) — .NET Runtime team, living. Rank 1. Backs: §2, §3.2, §5. [^7]
- [os_unfair_lock](https://developer.apple.com/documentation/os/os_unfair_lock) — Apple Developer Documentation, living. Rank 1. Backs: §2, §3.2. [^8]
- [The managed thread pool](https://learn.microsoft.com/en-us/dotnet/standard/threading/the-managed-thread-pool) — Microsoft Learn, living. Rank 1. Backs: §2, §3.2, §3.3, §4.2, §5. [^9]
- [numa(7) — overview of Non-Uniform Memory Architecture](https://man7.org/linux/man-pages/man7/numa.7.html) — Linux man-pages project, living. Rank 1. Backs: §2, §3.1. [^10]
- [futex(2) — fast user-space locking](https://man7.org/linux/man-pages/man2/futex.2.html) — Linux man-pages project, living. Rank 1. Backs: §2, §3.2. [^11]
- [WaitOnAddress function (synchapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-waitonaddress) — Microsoft Learn, living. Rank 1. Backs: §2, §3.2. [^12]
- [Bus lock detection and handling (x86)](https://docs.kernel.org/arch/x86/buslock.html) — Linux Kernel documentation, living. Rank 1. Backs: §2, §4.2, §5. [^13]
- [I/O Completion Ports (Win32)](https://learn.microsoft.com/en-us/windows/win32/fileio/i-o-completion-ports) — Microsoft Learn, living. Rank 1. Backs: §2, §3.2. [^14]
- [epoll(7) — I/O event notification facility](https://man7.org/linux/man-pages/man7/epoll.7.html) — Linux man-pages project, living. Rank 1. Backs: §2, §3.2. [^15]
- [NativeMemory Class](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.interopservices.nativememory) — Microsoft Learn, living. Rank 1. Backs: §2, §3.3, §5, §6. [^16]
- [P/Invoke source generation](https://learn.microsoft.com/en-us/dotnet/standard/native-interop/pinvoke-source-generation) — Microsoft Learn, living. Rank 1. Backs: §2, §3.3. [^17]
- [DXGI flip model](https://learn.microsoft.com/en-us/windows/win32/direct3ddxgi/dxgi-flip-model) — Microsoft Learn, living. Rank 1. Backs: §2, §3.3. [^18]
- [Multi-engine synchronization (Direct3D 12)](https://learn.microsoft.com/en-us/windows/win32/direct3d12/user-mode-heap-synchronization) — Microsoft Learn, living. Rank 1. Backs: §2, §3.3. [^19]
- [Low Latency Audio](https://learn.microsoft.com/en-us/windows-hardware/drivers/audio/low-latency-audio) — Microsoft Learn, living. Rank 1. Backs: §2, §3.3. [^20]
- [Fundamentals of garbage collection](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals) — Microsoft Learn, living. Rank 1. Backs: §3.1, §6. [^22]
- [RandomAccess Class (System.IO)](https://learn.microsoft.com/en-us/dotnet/api/system.io.randomaccess) — Microsoft Learn, living. Rank 1. Backs: §3.2. [^23]
- [DirectStorage 1.1 Now Available](https://devblogs.microsoft.com/directx/directstorage-1-1-now-available/) — Microsoft DirectX Developer Blog, 2022. Rank 4. Backs: §2, §3.3. [^21]

## Related
- [C# to CPU, memory, and caches](csharp-cpu-memory-and-caches.md) — synthesized concept guide on data layout, SIMD, GC, virtual memory, and NUMA.
- [C# to atomics, schedulers, and the OS kernel](csharp-atomics-schedulers-and-kernel.md) — synthesized concept guide on `Volatile`, `Interlocked`, `Lock`, syscalls, async I/O, and 3-level scheduling.
- [C# to GPU, pixels, media, and hardware I/O](csharp-gpu-and-hardware-io.md) — synthesized concept guide on unmanaged staging buffers, PCIe DMA, Direct3D/Vulkan, video decode, and audio DMA.
- `cpu-architecture/index.md` — hardware-first deep dives on CPU pipelines, SMT, dual-processor NUMA, and atomics.
- `media-and-rendering/index.md` — pixels, audio/video codecs, rendering pipelines, and hardware coordination.
