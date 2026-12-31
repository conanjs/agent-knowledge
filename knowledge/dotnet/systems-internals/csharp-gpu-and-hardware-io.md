---
schema: knowledge-doc/v1
type: concept
topic: dotnet/systems-internals
status: verified
applies-to: [".NET 10 (runtime 10.0.12, C# 14)", "Direct3D 12 / DXGI / Vulkan / Metal / WASAPI native interop from C#"]
last-verified: 2026-12-31
last-updated: 2026-12-31
derived-from: [dotnet/systems-internals/csharp-to-silicon-deep-dive.md]
ranked-sources: true
tags: [csharp, gpu, direct3d12, dxgi, pcie, dma, vram, nativememory, libraryimport, wasapi, directstorage, nvdec]
---

# C# to GPU, pixels, media, and hardware I/O

## Summary
**TL;DR:** Because a compacting Garbage Collector can move managed objects in RAM at any time, C# drives graphics cards, video decoders, storage DMA, and audio hardware through **blittable structs, unmanaged or POH-pinned staging buffers (`NativeMemory.Alloc`, `GC.AllocateArray(..., pinned: true)`), and source-generated `[LibraryImport]` / COM vtable calls**. From there, CPU threads record command lists while asynchronous **PCIe DMA Copy Engines**, **GPU 3D/Media/Display Engines**, **DirectStorage GPU decompression**, and **WASAPI/Core Audio/PipeWire DMA ring buffers** execute in parallel without stalling managed code.
**Use this when:** writing C# graphics engines, image/video processors, game tools, or low-latency audio apps that interoperate with Direct3D 12, Vulkan, Media Foundation/FFmpeg, or WASAPI; preventing GC pinning fragmentation and PCIe readback stalls.
**Not this doc:** end-to-end GPU rasterization and monitor scanout mechanics → `media-and-rendering/rendering-pipeline-and-display.md`; cross-hardware GPU/RAM/NVMe choreography → `media-and-rendering/hardware-coordination.md`; general P/Invoke syntax → `dotnet/metaprogramming/interop-and-unsafe.md`.

## Problem
Bridging managed C# code to hardware peripherals breaks in predictable ways when memory ownership and asynchronous hardware pipelines are ignored: handing an unpinned `byte[]` pointer to a GPU or audio DMA engine corrupts memory the moment Gen 0 GC compacts; calling synchronous `ReadPixels` / `Map` stalls the CPU waiting for an entire GPU frame to drain; and marshaling pixels element-by-element through legacy `[DllImport]` burns CPU copying bytes that could stream zero-copy across PCIe ✅[^1][^2][^4].

## Mental model
**Analogy:** an architect (**C# / CLR**) sending sealed shipping containers (**blittable unmanaged buffers**) to a robotic factory across town (**GPU / NVDEC / Audio DAC**).
- The architect cannot store blueprints inside moving office drawers (**compacting GC heap**) while a crane (**PCIe DMA / Audio DMA**) is reading the container's street address—the container must sit in a fixed loading bay (**`NativeMemory` or Pinned Object Heap**).
- Instead of driving every brick across the bridge personally, the architect hands a written work order (**Direct3D 12 / Vulkan Command List**) to the factory's Copy, 3D, Media, and Display crews so they run in parallel while the architect plans the next frame.

**Artifact:** how C# memory and interop calls connect to GPU, media, storage, and audio hardware.

```mermaid
flowchart LR
  subgraph CS["C# / .NET Process (CPU)"]
    BLIT["Blittable Structs + Span&lt;Rgba32&gt;"]
    STG["Fixed-Address Staging Buffer<br/>NativeMemory.Alloc / POH Pinned Array"]
    INT["[LibraryImport] / COM Vtable<br/>Record Command Lists &amp; Submit"]
    BLIT --> STG --> INT
  end

  subgraph BUS["PCIe / Unified Memory + DMA"]
    DMA["GPU Copy Queue / ReBAR · DirectStorage"]
    ADMA["Audio DMA Ring Buffer (WASAPI / PipeWire)"]
  end

  subgraph HW["Hardware Engines"]
    GPU["GPU VRAM + 3D Shaders + Media (NVDEC) + Display (CRTC)"]
    MON["DXGI Flip Model / DRM-KMS → HDMI / DP → Screen"]
    DAC["Audio DAC (Master Clock) → Speakers"]
  end

  INT -->|Async command queue| DMA --> GPU --> MON
  STG -->|Audio PCM frames| ADMA --> DAC
```

## How it works

### 1. Memory pinning, `NativeMemory`, and zero-marshaling interop
Hardware DMA controllers read physical RAM addresses asynchronously while C# continues running:
- **Blittable value types (`unmanaged`):** C# `struct`s with explicit/sequential layout (`[StructLayout(LayoutKind.Sequential)]` — e.g., `Rgba32`, `VertexPosUv`, `Matrix4x4`) share identical byte layouts in C# and C/HLSL/WGSL, enabling zero-copy casting via `MemoryMarshal.Cast<byte, Rgba32>(span)`.
- **Fixed-address staging buffers:** for long-lived GPU upload rings, compressed video packet buffers, or audio DMA buffers, allocate off the GC heap with **`NativeMemory.Alloc` / `NativeMemory.AlignedAlloc`** ✅[^1] (explicit `NativeMemory.Free`) or allocate on the GC's **Pinned Object Heap (POH)** via `GC.AllocateArray<byte>(size, pinned: true)` so the compacting GC never relocates the buffer mid-transfer and never fragments Gen 0/1/2 ✅[^1][^9].
- **Source-generated `[LibraryImport]` & COM vtables:** `.NET 7+` `[LibraryImport]` generates compile-time marshaling stubs (supporting Native AOT and eliminating runtime stub generation) ✅[^2], while Direct3D 12 / DXGI / WASAPI calls invoke native COM vtable function pointers (`delegate* unmanaged[Stdcall]<...>`) with near-zero call overhead.

### 2. Driving GPU rendering & presentation from C#
A C# graphics or UI engine (such as Silk.NET, Vortice, Veldrid, or a custom D3D12/Vulkan host) coordinates the CPU and GPU asynchronously:
1. **CPU recording:** C# worker threads write uniform/vertex updates into a mapped ring-buffer slice (using `Span<T>` over a persistently mapped upload heap) and record Direct3D 12 / Vulkan draw calls into command lists ✅[^4].
2. **Multi-engine GPU submission:** submitting to distinct **Copy**, **Compute**, and **3D** command queues lets the GPU overlap PCIe texture uploads (via DMA and **Resizable BAR** ✅[^5]) with 3D shader execution, synchronized via GPU fences rather than CPU waits ✅[^4].
3. **Zero-copy screen presentation:** calling `SwapChain.Present` under the **DXGI Flip Model** shares the back buffer directly with Windows DWM (or promotes fullscreen apps to direct scanout), avoiding extra BitBlt copies—and passing `DXGI_PRESENT_ALLOW_TEARING` with sync interval `0` enables **Variable Refresh Rate (VRR)** ✅[^3]. On Linux, the compositor hands GPU `dma-buf` surfaces to kernel DRM/KMS CRTC planes.

### 3. Media decode, DirectStorage, and audio DMA from C#
- **Video playback & transcoding:** rather than decoding 4K AV1/HEVC on C# CPU threads (which would push ~1–2 GB/s of raw frames over PCIe), C# media pipelines pass compressed container packets (~2.5 MB/s for 20 Mbps 4K) to native hardware decode APIs (**NVIDIA NVDEC** ✅[^7], Windows Media Foundation / D3D12 Video, or Apple **VideoToolbox**), keeping decoded YUV `4:2:0` surfaces inside VRAM straight through to GPU compositing and Display Engine scanout ✅[^7].
- **Asset streaming (`DirectStorage`):** C# games/tools calling **DirectStorage 1.1+** stream compressed texture blocks directly from NVMe SSDs into GPU memory and decompress them on GPU compute shaders, keeping C# CPU threads free for simulation ✅[^8].
- **Real-time audio (`WASAPI`):** C# audio callbacks fill a 32-bit float PCM staging buffer handed to **WASAPI** (shared mode via `IAudioClient3` for low-latency mixing, or exclusive mode for direct hardware buffer access), where the audio controller drains samples via DMA paced by the DAC's hardware crystal clock ✅[^6].

## Worked example
Trace a C# frame loop updating a **4K (`3840 × 2160`) dynamic RGBA8 overlay texture** and presenting it on a discrete-GPU Windows x64 machine:

```csharp
[StructLayout(LayoutKind.Sequential)]
readonly struct Rgba32(byte r, byte g, byte b, byte a) { public readonly byte R = r, G = g, B = b, A = a; }

// Allocate 64-byte aligned unmanaged staging buffer once (3840 * 2160 * 4 = 33,177,600 bytes ≈ 31.64 MiB)
nuint byteCount = 3840u * 2160u * 4u;
void* stagingPtr = NativeMemory.AlignedAlloc(byteCount, 64);
var pixels = new Span<Rgba32>(stagingPtr, 3840 * 2160);
// 1. C# fills `pixels` using SIMD / Span<Rgba32> (0 GC allocations, 0 pinning overhead)
// 2. Submit CopyTextureRegion on D3D12 Copy Queue (PCIe DMA → VRAM, ~1 ms at PCIe 4.0 x16)
// 3. Fence signals 3D Queue → composite overlay + SwapChain.Present(1, 0) via DXGI Flip Model
```

1. **Zero GC interference:** `NativeMemory.AlignedAlloc` sits completely outside the GC heap at a fixed 64-byte-aligned address—safe for concurrent PCIe DMA reads while C# allocates elsewhere ✅[^1].
2. **Asynchronous overlap:** because the staging copy runs on the GPU's **Copy Queue** ✅[^4] using double-buffered staging slots, the CPU starts preparing frame `N+1` while PCIe DMA uploads frame `N` and the **Display Engine (CRTC)** scans out frame `N-1` under **DXGI Flip Model** with zero extra DWM copy ✅[^3].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Pinning dozens of short-lived `byte[]` buffers via `GCHandle.Alloc(..., Pinned)` across frames | Gen 0/1 GC pause times and memory usage spike | Pinned objects act as immovable boulders that prevent the compacting GC from defragmenting heap segments; use POH (`GC.AllocateArray(..., pinned: true)`) or `NativeMemory.Alloc` ✅[^1][^9] |
| Using `fixed (byte* p = arr)` and returning `p` for an async GPU/DMA upload | Random heap corruption or `AccessViolationException` | `fixed` unpins the array the instant the lexical block exits; the GC may relocate `arr` while PCIe DMA is still reading the old address |
| Reading back a rendered GPU framebuffer into C# on every frame (`Map` + wait) | Frame rate drops precipitously and GPU utilization falls | Forces the CPU to drain the entire 1–2 frame GPU pipeline synchronously and copies 31.64 MiB/frame back across PCIe ✅[^4] |
| Allocating managed objects inside a real-time WASAPI audio callback (5 ms period) | Audible clicks and dropouts (**buffer underruns**) | A Gen 2 GC stop-the-world pause exceeds the 5 ms DMA buffer window; keep audio render callbacks strictly allocation-free ✅[^6][^9] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **`NativeMemory.AlignedAlloc` for DMA/GPU staging** | Zero GC scanning/pinning overhead, exact cache-line/page alignment ✅[^1] | Manual lifetime management (`NativeMemory.Free`); leaks memory if not wrapped in `SafeHandle`/`IDisposable` ✅[^1] |
| **POH pinned arrays (`GC.AllocateArray(..., pinned: true)`)** | GC-managed lifetime (no manual `Free`), fixed address outside compacting Gen 0–2 segments ✅[^9] | Slightly higher GC bookkeeping than pure unmanaged memory; intended for long-lived buffers |
| **Hardware video decode (NVDEC) via interop vs. pure C# software decode** | Keeps 4K YUV frames in VRAM at near-zero CPU load ✅[^7] | Platform-specific native bindings (D3D12/Media Foundation, VA-API, VideoToolbox) |

## Takeaways
- Keep every long-lived GPU, video, storage, or audio DMA staging buffer off the compacting Gen 0–2 heap using **`NativeMemory.AlignedAlloc`** (wrapped in `IDisposable`) or the **Pinned Object Heap (`GC.AllocateArray(..., pinned: true)`)**. [rule-candidate]
- Use **`[LibraryImport]`** (or unmanaged COM function pointers) and blittable `struct`s with `Span<T>` so C#-to-hardware data paths pay zero marshaling copies. [rule-candidate]
- Never allocate managed objects inside real-time audio DMA callbacks and never perform synchronous per-frame GPU-to-CPU readbacks on the render thread. [rule-candidate]

## Verification status
- Verified: 22 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- `dotnet/systems-internals/csharp-to-silicon-deep-dive.md` — source deep dive mapping all six hardware/kernel layers.
- [NativeMemory Class](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.interopservices.nativememory) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §1; Worked example; Edge cases; Trade-offs. [^1]
- [P/Invoke source generation](https://learn.microsoft.com/en-us/dotnet/standard/native-interop/pinvoke-source-generation) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §1. [^2]
- [DXGI flip model](https://learn.microsoft.com/en-us/windows/win32/direct3ddxgi/dxgi-flip-model) — Microsoft Learn, living. Rank 1. Backs: How it works §2; Worked example. [^3]
- [Multi-engine synchronization (Direct3D 12)](https://learn.microsoft.com/en-us/windows/win32/direct3d12/user-mode-heap-synchronization) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §2; Worked example; Edge cases. [^4]
- [System and Driver Support for Resizable BAR](https://learn.microsoft.com/en-us/windows-hardware/drivers/display/resizable-bar-support) — Microsoft Learn, living. Rank 1. Backs: How it works §2. [^5]
- [Low Latency Audio](https://learn.microsoft.com/en-us/windows-hardware/drivers/audio/low-latency-audio) — Microsoft Learn, living. Rank 1. Backs: How it works §3; Edge cases. [^6]
- [NVIDIA Video Codec SDK](https://developer.nvidia.com/video-codec-sdk) — NVIDIA Developer, living. Rank 1. Backs: How it works §3; Trade-offs. [^7]
- [Fundamentals of garbage collection](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals) — Microsoft Learn, living. Rank 1. Backs: How it works §1; Edge cases; Trade-offs. [^9]
- [DirectStorage 1.1 Now Available](https://devblogs.microsoft.com/directx/directstorage-1-1-now-available/) — Microsoft DirectX Developer Blog, 2022. Rank 4. Backs: How it works §3. [^8]

## Related
- [From C# to silicon (deep dive)](csharp-to-silicon-deep-dive.md) — complete cross-layer bridge.
- [C# to CPU, memory, and caches](csharp-cpu-memory-and-caches.md) — CPU data layouts, SIMD, and virtual memory.
- [C# to atomics, schedulers, and the OS kernel](csharp-atomics-schedulers-and-kernel.md) — `Interlocked`, futexes, and IOCP/`epoll`.
- `media-and-rendering/rendering-pipeline-and-display.md` and `media-and-rendering/hardware-coordination.md` — deep hardware GPU, media, and display pipeline mechanics.
- `dotnet/metaprogramming/interop-and-unsafe.md` — C# unsafe pointers, `fixed`, and P/Invoke mechanics.
