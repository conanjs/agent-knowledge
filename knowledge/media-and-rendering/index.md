---
schema: topic-index/v1
kind: topic
topic: media-and-rendering
last-updated: 2026-12-31
---

# Digital media, rendering, and display hardware

Foundations of how computers represent, compress, decode, render, and present digital media across software and hardware: pixels, subpixels, color spaces (sRGB, Display P3, Rec. 2020), transfer functions (gamma, PQ, HLG), alpha, YCbCr chroma subsampling, raster/vector/RAW/GPU-compressed image formats; digital audio (PCM, Nyquist–Shannon sampling, quantization, FLAC/Opus/AAC, OS audio stacks, DMA ring buffers); digital video (I/P/B frames, GOPs, motion compensation, MP4/WebM/MKV containers vs. H.264/HEVC/VP9/AV1 codecs, PTS/DTS A/V sync, hardware media engines); the rendering and display pipeline (3D GPU rasterization, Chromium RenderingNG 2D compositing, Windows DWM/DXGI Flip Model, Linux Wayland/DRM/KMS, swapchains, VSync/VRR, HDMI/DisplayPort scanout, LCD/OLED panels); and cross-hardware coordination (CPU, DRAM, PCIe/DMA, Resizable BAR, discrete VRAM vs. Unified Memory, GPU multi-engine queues, NVMe/DirectStorage, and audio/display clocks).

Recommended reading order: start with `pixels-color-and-images.md` → `digital-audio.md` → `digital-video.md` → `rendering-pipeline-and-display.md` → `hardware-coordination.md`, keeping `media-formats-reference.md` open as a lookup catalog. Not covered: specific 3D engine APIs or shader languages (see `webgpu/`, `threejs/`, and `babylonjs/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [pixels-color-and-images.md](pixels-color-and-images.md) | concept | Pixels, subpixels, bit depth, gamma/PQ/HLG transfer functions, sRGB/Display P3/Rec. 2020, YCbCr chroma subsampling, raster vs. vector vs. RAW, and GPU texture compression | verified |
| [digital-audio.md](digital-audio.md) | concept | PCM sampling and Nyquist–Shannon, bit depth and dithering, lossless (FLAC) vs. psychoacoustic lossy codecs (Opus, AAC, MP3), OS audio stacks (WASAPI, Core Audio, PipeWire), and DMA ring-buffer clocking | verified |
| [digital-video.md](digital-video.md) | concept | Frames, progressive scan, spatial and temporal compression (I/P/B frames, GOPs, motion compensation), containers vs. codecs (MP4/WebM/MKV vs. H.264/HEVC/VP9/AV1), PTS/DTS A/V sync, and hardware decoders | verified |
| [rendering-pipeline-and-display.md](rendering-pipeline-and-display.md) | concept | End-to-end rendering from 3D GPU rasterization and 2D/browser compositing through Windows DWM / Linux Wayland+DRM/KMS, swapchains, VSync/VRR, HDMI/DisplayPort scanout, and LCD/OLED panels | verified |
| [hardware-coordination.md](hardware-coordination.md) | concept | How CPU, RAM, PCIe/DMA, Resizable BAR, discrete VRAM vs. Unified Memory, GPU 3D/Compute/Copy/Media/Display engines, NVMe/DirectStorage, and audio hardware coordinate in real time | verified |
| [media-formats-reference.md](media-formats-reference.md) | reference | Lookup catalog of image formats, audio codecs and containers, video codecs and containers, and HDMI/DisplayPort display interfaces | verified |

## References
- [Portable Network Graphics (PNG) Specification (Third Edition)](https://www.w3.org/TR/png-3/) — W3C Recommendation, 2025. Backs: topic scope (imaging and HDR metadata).
- [CSS Color Module Level 4](https://www.w3.org/TR/css-color-4/) — W3C Candidate Recommendation Draft, 2026. Backs: topic scope (color spaces).
- [Image file type and format guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types) — MDN Web Docs, living. Backs: topic scope (web media).
- [Kernel Mode Setting (KMS)](https://docs.kernel.org/gpu/drm-kms.html) — Linux Kernel documentation, living. Backs: topic scope (display hardware).
- [DXGI flip model](https://learn.microsoft.com/en-us/windows/win32/direct3ddxgi/dxgi-flip-model) — Microsoft Learn, living. Backs: topic scope (presentation pipeline).

## Related
- `webgpu/` — the W3C WebGPU API and WGSL shading language.
- `threejs/` — Three.js 3D rendering, textures, color management, and pipelines.
- `babylonjs/` — Babylon.js web 3D engine.
- `floating-point/` — IEEE 754 `binary16` and `binary32` formats behind HDR imaging and 32-bit float audio mixing.
- `performance/` — CPU caches, memory locality, and profiling methodology.
- `linux/` — Linux kernel internals and device drivers.
- `windows/` — Windows kernel and user-mode architecture.
- `macos/` — macOS system architecture.
