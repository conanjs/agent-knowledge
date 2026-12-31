---
schema: topic-index/v1
kind: subtopic
topic: dotnet/systems-internals
last-updated: 2026-12-31
---

# C# to silicon: CLR, OS kernel, CPU, memory, and GPU internals

Bridges idiomatic C# 14 / .NET 10 code directly to the underlying CLR, OS kernel, and physical hardware layers: how `stackalloc`, `Span<T>`, `struct[]` vs. `class[]`, `Vector256<T>`, `GC.AllocateUninitializedArray`, and `MemoryMappedFile` map onto CPU out-of-order pipelines, AVX2/NEON SIMD ports, L1/L2/L3 caches, TLB, virtual memory, and NUMA first-touch; how `Volatile`, `Interlocked`, `System.Threading.Lock`, `Task.Run`, and `async`/`await` I/O map onto Store Buffers, `LOCK XADD`/`LOCK CMPXCHG`/`lock or [rsp], 0` (and ARM64 LSE), cross-OS futexes (`WaitOnAddress`, `futex`, `os_unfair_lock`), syscalls, IOCP/`epoll`/`kqueue`, and the three stacked schedulers; and how `NativeMemory`, POH pinned buffers, and `[LibraryImport]` drive Direct3D 12/Vulkan GPUs, PCIe DMA/ReBAR, hardware video decode (NVDEC), DirectStorage, and WASAPI audio DMA ring buffers. Includes live `.NET 10.0.12` (Windows 11 x64) RyuJIT disassembly and hardware measurements. Not covered: introductory C# syntax (see `dotnet/fundamentals/`) or standalone hardware specs without C# mapping (see `cpu-architecture/` and `media-and-rendering/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [csharp-to-silicon-deep-dive.md](csharp-to-silicon-deep-dive.md) | deep-dive | End-to-end map from C# 14 / .NET 10 syntax through RyuJIT, GC, ThreadPool, and OS kernels to CPU pipelines, caches, atomics, NUMA, GPU/PCIe DMA, and audio hardware — with real x86-64 disassembly and measurements; synthesized into the three concept docs below | verified |
| [csharp-cpu-memory-and-caches.md](csharp-cpu-memory-and-caches.md) | concept | Mapping `stackalloc`, `Span<T>`, `struct[]` vs. `class[]`, `Vector256<T>` SIMD, GC write barriers, virtual memory reserve/commit, `MemoryMappedFile`, and NUMA first-touch to CPU pipelines and caches | verified |
| [csharp-atomics-schedulers-and-kernel.md](csharp-atomics-schedulers-and-kernel.md) | concept | Mapping `Volatile`, `Interlocked`, `System.Threading.Lock`, `Task.Run`, and `RandomAccess.ReadAsync` to Store Buffers, hardware atomics, OS futexes (`WaitOnAddress`/`futex`/`os_unfair_lock`), syscalls, IOCP/`epoll`, and 3-level scheduling | verified |
| [csharp-gpu-and-hardware-io.md](csharp-gpu-and-hardware-io.md) | concept | Mapping `NativeMemory`, POH pinned buffers, blittable `Span<T>`, and `[LibraryImport]` to Direct3D 12/Vulkan command queues, DXGI Flip Model, PCIe DMA/ReBAR, NVDEC video decode, DirectStorage, and WASAPI audio DMA | verified |

## References
- [.NET Memory Model](https://github.com/dotnet/runtime/blob/main/docs/design/specs/Memory-model.md) — .NET Runtime team, living. Backs: subtopic scope.
- [Use SIMD and hardware intrinsics in .NET](https://learn.microsoft.com/en-us/dotnet/standard/simd) — Microsoft Learn, living. Backs: subtopic scope.
- [NativeMemory Class](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.interopservices.nativememory) — Microsoft Learn, living. Backs: subtopic scope.

## Related
- `cpu-architecture/index.md` — hardware-first guides on CPU pipelines, caches, SMT, dual-processor NUMA, and cross-OS atomics.
- `media-and-rendering/index.md` — pixels, audio/video codecs, GPU rendering pipelines, and cross-hardware coordination.
- `dotnet/runtime/index.md`, `dotnet/concurrency/index.md`, and `dotnet/performance/index.md` — .NET runtime, concurrency, and Span/SIMD foundations.
- `linux/index.md` and `windows/index.md` — OS kernel internals.
