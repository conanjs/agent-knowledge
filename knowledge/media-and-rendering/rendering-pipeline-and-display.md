---
schema: knowledge-doc/v1
type: concept
topic: media-and-rendering
status: verified
applies-to: ["3D GPU rasterization (Direct3D 11/12, Vulkan, Metal), browser UI rendering (Chromium Blink/Viz), OS display compositors (Windows DWM, Linux Wayland/DRM/KMS), and LCD/OLED displays"]
last-verified: 2026-12-31
last-updated: 2026-12-31
ranked-sources: true
tags: [rendering-pipeline, rasterization, shaders, compositor, dwm, wayland, drm-kms, swapchain, vsync, vrr, scanout, display]
---

# Rendering pipeline and display output: from application to screen

## Summary
**TL;DR:** Turning application state into light on a screen runs through three sequential stages: **drawing into off-screen framebuffers** (either via a 3D GPU rasterization pipeline or a 2D UI/browser compositor), **desktop composition and swapchain presentation** (Windows DWM + DXGI Flip Model, Linux Wayland + DRM/KMS atomic commit, or macOS WindowServer), and **hardware display scanout** (the GPU's display engine streams pixels over HDMI/DisplayPort to the monitor's timing controller and LCD/OLED subpixels). Synchronization between render completion and display refresh (VSync, triple buffering, and Variable Refresh Rate) governs tearing, stutter, and input-to-photon latency.
**Use this when:** understanding how 3D scenes, desktop windows, or web pages actually become physical pixels; debugging screen tearing, micro-stutter, compositor copy overhead, or input latency; sizing display link bandwidth.
**Not this doc:** how CPU, RAM, PCIe, VRAM, storage, and GPU engines share memory and bandwidth → [hardware-coordination.md](hardware-coordination.md); WebGPU API objects and WGSL shaders → `webgpu/index.md`; Three.js scene graph and render loop → `threejs/index.md`.

## Problem
Without an end-to-end model of the rendering and scanout pipeline, developers misdiagnose visual glitches: blaming a game engine or browser script for stutter caused by VSync quantization, paying hidden memory-copy penalties through legacy windowed Blt presentation instead of zero-copy flip presentation, or expecting a 4K 144 Hz HDR signal to fit over an older HDMI/DisplayPort cable without DSC ✅[^2][^3][^10].

## Mental model
**Analogy:** a live theater production with a revolving stage and a spotlight scanning top to bottom.
- **Rendering (backstage):** painters assemble the next scene on a hidden back canvas (the **back buffer**)—either projecting 3D wooden sets onto a 2D backdrop (GPU rasterization) or layering transparent painted sheets (UI/desktop composition).
- **Swapchain flip (revolving stage):** once the back canvas is finished, the stage rotates instantaneously during the brief blackout between curtains (**VBlank / VSync**). If the stage rotates while the spotlight is halfway down the stage, the audience sees the top half of the old scene and the bottom half of the new one (**screen tearing**).
- **Display scanout (the spotlight):** the display controller reads the active front canvas row by row over HDMI/DisplayPort, telling each physical RGB subpixel how brightly to glow.

**Artifact:** the full software-to-photon rendering and presentation pipeline.

```mermaid
flowchart LR
  subgraph APP["1. Draw to Back Buffer"]
    G3D["3D Engine (D3D12 / Vulkan / Metal)<br/>Vertices → Rasterizer → Pixel Shader → ROP"]
    UI["2D / Browser (Blink / Skia)<br/>Style → Layout → Paint → Tile Raster"]
  end

  subgraph OS["2. OS Compositor & Swapchain"]
    COMP["Compositor<br/>DWM (Flip Model) · Wayland · WindowServer"]
    KMS["Kernel Display Driver<br/>WDDM · DRM/KMS (Planes + CRTC)"]
  end

  subgraph DISP["3. Scanout to Physical Screen"]
    LINK["Display Engine → HDMI / DisplayPort"]
    TCON["Monitor TCON → LCD / OLED Subpixels"]
  end

  G3D & UI --> COMP --> KMS --> LINK --> TCON
```

## How it works

### 1. Path A — 3D GPU rasterization pipeline
Modern graphics APIs (Direct3D 11/12, Vulkan, Metal, WebGPU) drive a pipelined sequence of programmable shader stages and fixed-function hardware blocks to turn 3D geometry into a 2D framebuffer ✅[^1][^7][^8]:

1. **Input Assembler (IA):** reads vertex and index buffers from GPU memory and assembles geometric primitives (triangles, lines, points) ✅[^1].
2. **Vertex Shader (VS) (programmable):** transforms every vertex from model/world space through view and projection matrices into clip space (plus optional tessellation and geometry stages) ✅[^1].
3. **Clipping, Perspective Divide & Viewport Transform:** discards geometry outside the camera frustum and maps clip coordinates onto 2D framebuffer pixel coordinates ✅[^8].
4. **Rasterizer (fixed-function):** determines which screen pixel centers each triangle covers, producing **fragments** and interpolating per-vertex attributes (UV texture coordinates, normals, depth) across the triangle ✅[^1][^8].
5. **Pixel / Fragment Shader (PS/FS) (programmable):** executes in massive parallel warps/wavefronts to sample textures (via Texture Mapping Units, TMUs) and compute each fragment's final color ✅[^1][^8].
6. **Output Merger / ROP (fixed-function):** runs depth (Z-buffer) and stencil tests to discard occluded fragments, blends translucent colors with existing framebuffer pixels, and writes the final pixel to the **back buffer** ✅[^1][^8].

### 2. Path B — 2D UI and browser rendering (Chromium RenderingNG)
Desktop UI toolkits and web browsers follow a layered 2D pipeline before handing textures to the GPU. In Chromium's **RenderingNG** architecture ✅[^12]:
1. **Main Thread (Blink):** runs **Style** (CSS matching → `ComputedStyle`), **Layout** (`LayoutNG` geometry boxes), **Pre-Paint** (building transform, clip, effect, and scroll **Property Trees**), and **Paint** (recording low-level drawing commands into immutable **Display Lists**) ✅[^12].
2. **Compositor Thread (`cc`) & Raster Workers:** commits the display lists and property trees to a pending tree, slices layers into tiles, and rasterizes those tiles into GPU textures (via Skia on Vulkan/Metal/D3D12) ✅[^12].
3. **Display Compositor Process (`Viz`):** gathers Compositor Frames from tabs and browser chrome over IPC and issues GPU draw calls to composite the final window surface—allowing scrolling and CSS `transform`/`opacity` animations to update at full refresh rate without blocking on main-thread JavaScript ✅[^12].

### 3. OS display compositors and kernel display drivers
Modern operating systems do not let individual applications scribble directly onto the live screen framebuffer:
- **Windows (DWM + DXGI Flip Model):** the **Desktop Window Manager (DWM)** redirects every window to off-screen surfaces in video memory and composites the desktop ✅[^4]. Under the legacy BitBlt model, presenting a windowed frame copied the back buffer into a DWM redirection surface; under the **DXGI Flip Model** (`DXGI_SWAP_EFFECT_FLIP_DISCARD` / `FLIP_SEQUENTIAL`), back buffers are shared directly with DWM so it composes straight from them without extra copies—and when a window covers the screen unobstructed, the OS can promote it to **independent flip / direct scanout** ✅[^2].
- **Linux (Wayland + DRM/KMS):** a **Wayland compositor** (such as Mutter, KWin, or Sway) acts as both display server and DRM master ✅[^6]. It submits client buffers (shared via `dma-buf`) to the Linux kernel's **DRM/KMS** subsystem using **Atomic Modesetting** (`DRM_IOCTL_MODE_ATOMIC`), which maps **Framebuffers** onto hardware **Planes** (`PRIMARY`, `CURSOR`, `OVERLAY`), blends them inside a **CRTC** (scanout engine), and routes pixels through an **Encoder** to a physical **Connector** (HDMI/DP/eDP) ✅[^5]. Fullscreen apps can bypass GPU composition via direct scanout onto a hardware plane ✅[^5][^6].

### 4. Swapchains, VSync, tearing, stutter, and Variable Refresh Rate (VRR)
A **swapchain** manages a ring of 2 (**double buffering**) or 3 (**triple buffering**) framebuffers so the GPU draws into a back buffer while the display scans out the front buffer:
- **VSync ON (sync interval ≥ 1):** the swapchain flips buffers only during the display's **Vertical Blanking (VBlank)** interval between scans. This eliminates tearing, but if rendering takes slightly longer than one refresh period (e.g., 18 ms on a 16.67 ms / 60 Hz display), the frame misses VBlank and the old frame repeats—halving effective output to 30 fps (**stutter / judder**) and adding queuing latency ✅[^3].
- **VSync OFF (sync interval 0):** flips immediately when rendering finishes, lowering latency at the cost of **screen tearing** (horizontal seam where two frames meet mid-scan). In Direct3D / DXGI Flip Model, enabling tearing in windowed/borderless modes requires `DXGI_SWAP_CHAIN_FLAG_ALLOW_TEARING` at creation and `Present(0, DXGI_PRESENT_ALLOW_TEARING)` after checking `DXGI_FEATURE_PRESENT_ALLOW_TEARING` ✅[^3].
- **Variable Refresh Rate (VRR — VESA Adaptive-Sync / FreeSync / G-Sync):** instead of forcing the GPU to wait for a fixed monitor clock, the display dynamically stretches its vertical blanking interval to match the exact moment the GPU finishes a frame (within a supported range, e.g., 48–144 Hz), removing both tearing and fixed-VSync stutter ✅[^3][^11].

### 5. Display scanout, digital links, and physical panels
During every refresh cycle, the GPU's **Display Engine (CRTC)** reads the front buffer line by line via DMA, converts pixel values into packetized signals over **HDMI 2.1/2.2** (Fixed Rate Link up to 48/96 Gbps) or **DisplayPort** (up to 32.4 Gbps on DP 1.4 / 80 Gbps on DP 2.1, optionally using visually lossless ~3:1 **VESA DSC**) ✅[^5][^10][^11]. Inside the monitor, the **Timing Controller (TCON)** drives rows and columns of physical RGB subpixels:
- **LCD (IPS / VA / TN):** a constant or locally dimmed LED backlight shines through liquid-crystal shutters and color filters; crystals take several milliseconds to twist (**pixel response time**), which can cause motion blur/ghosting at high refresh rates.
- **OLED (WOLED / QD-OLED):** each subpixel emits its own light directly, achieving near-instantaneous (<1 ms) switching and true black (off subpixels), though static bright UI elements carry long-term burn-in risk.

## Worked example
Trace one **60 Hz (16.67 ms)** frame budget and calculate the raw display-link bandwidth required to scan out a **4K UHD (`3840 × 2160`) 10-bit RGB `4:4:4`** framebuffer:

1. **Frame timeline (double-buffered VSync ON, 60 Hz):**
   - `t = 0.0 ms`: User clicks / moves mouse; CPU updates simulation/layout and records D3D12/Vulkan command lists (`3.5 ms`).
   - `t = 3.5 ms`: CPU submits command list to GPU 3D queue; GPU runs vertex shaders, rasterizer, pixel shaders, and ROP writes into Back Buffer B (`7.0 ms`, finishing at `t = 10.5 ms`).
   - `t = 10.5 ms → 16.67 ms`: Back Buffer B waits in the swapchain for the next VBlank while the Display Engine finishes scanning out Front Buffer A.
   - `t = 16.67 ms`: At VBlank, the CRTC atomically flips its scanout pointer to Buffer B (zero copy in DXGI Flip Model / DRM atomic commit ✅[^2][^5]).
   - `t = 16.67 ms → 33.33 ms`: Monitor scans Buffer B top-to-bottom over ~16 ms; total **input-to-photon latency** at screen center is `~25–30 ms` (1 frame wait + half-frame scanout + panel response).
2. **Display-link pixel bandwidth (`3840 × 2160 @ 60 Hz`, 10-bit RGB = 30 bits/pixel):**
   - Active pixel rate: `3840 × 2160 × 60 = 497,664,000 pixels/s`.
   - Active data rate: `497,664,000 × 30 bits/s = 14.93 Gbps`.
   - Including CVT-RB blanking overhead (~7–10%) and channel encoding overhead (e.g., 8b/10b on DP 1.4 or 16b/18b on HDMI 2.1 FRL), the required wire rate is ~**18–20 Gbps**—exceeding HDMI 2.0's 18 Gbps raw wire limit (which forced 4K@60 HDR down to `4:2:2` or `4:2:0`), and fitting comfortably inside HDMI 2.1 FRL (48 Gbps) or DP 1.4 HBR3 (32.4 Gbps) ✅[^10][^11].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Calling `Present(1, DXGI_PRESENT_ALLOW_TEARING)` in Direct3D | Runtime returns an API error (`DXGI_ERROR_INVALID_CALL`) | `DXGI_PRESENT_ALLOW_TEARING` is valid only with sync interval `0` on a flip-model swapchain created with `DXGI_SWAP_CHAIN_FLAG_ALLOW_TEARING` ✅[^3] |
| Using legacy BitBlt swap effect in windowed mode on Windows | Extra VRAM read+write copy every frame and broken VRR/HDR support | BitBlt forces DWM to copy the app's back buffer into a separate redirection surface rather than composing directly from the shared swapchain ✅[^2] |
| Triggering CSS `width`/`top` animation instead of `transform`/`opacity` in a browser | Drops frames whenever main-thread JavaScript stalls | Layout/paint properties force Blink main-thread re-layout and re-rasterization, whereas `transform`/`opacity` update directly on the compositor thread (`cc` / `Viz`) ✅[^12] |
| Playing 24 fps cinema video on a fixed 60 Hz non-VRR monitor | Subtle rhythmic jerkiness during smooth camera pans (**3:2 pulldown judder**) | 60 is not an integer multiple of 24, so frames alternate between 3 refreshes (50 ms) and 2 refreshes (33.3 ms); a 120 Hz or VRR panel displays each frame evenly |
| Frame rate exceeds a VRR monitor's upper refresh limit (e.g., 160 fps on a 144 Hz screen) | VRR disengages and switches to either tearing (VSync off) or VSync input lag (VSync on) | VRR only operates inside the panel's physical min–max refresh window ✅[^3] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **VSync ON (double/triple buffer)** | Zero screen tearing on any fixed-refresh display ✅[^3] | Adds 1–2 frames of latency; missed deadlines drop abruptly to half refresh rate (stutter) |
| **VSync OFF (`ALLOW_TEARING`)** | Lowest fixed-refresh input latency ✅[^3] | Visible horizontal tear lines when frame swaps occur mid-scanout ✅[^3] |
| **Variable Refresh Rate (VRR)** | Eliminates both tearing and fixed-VSync stutter inside the panel's VRR window ✅[^3][^11] | Requires VRR-capable GPU, cable, OS flip-model/DRM support, and VRR display ✅[^3][^11] |
| **Hardware overlay planes / direct scanout** | Bypasses GPU desktop compositing pass, saving VRAM bandwidth and battery ✅[^2][^5] | Limited number of hardware planes per CRTC; complex transparency/effects fall back to GPU composition ✅[^5] |

## Takeaways
- Default to zero-copy presentation paths (**DXGI Flip Model** on Windows unless legacy GDI writes directly to an `HWND`, and **Wayland + DRM/KMS Atomic** on Linux) so the OS compositor reads swapchain surfaces directly without extra frame copies. [rule-candidate]
- Prefer **VRR** (with a frame-rate cap slightly below max refresh) over fixed VSync when both smooth pacing and low input latency matter. [rule-candidate]
- Keep browser/UI animations on compositor-driven properties (`transform`, `opacity`) so visual updates stay decoupled from main-thread script stalls. [rule-candidate]
- Check total display-link bandwidth (`width × height × refresh × bpp` + blanking + line coding) before assuming a display mode supports uncompressed 10-bit `4:4:4` RGB without DSC or chroma subsampling. [rule-candidate]

## Verification status
- Verified: 34 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- [Graphics pipeline (Direct3D 11)](https://learn.microsoft.com/en-us/windows/win32/direct3d11/overviews-direct3d-11-graphics-pipeline) — Microsoft Learn, living. Rank 1. Backs: How it works §1. [^1]
- [DXGI flip model](https://learn.microsoft.com/en-us/windows/win32/direct3ddxgi/dxgi-flip-model) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §3; Worked example; Edge cases; Trade-offs. [^2]
- [Variable refresh rate displays](https://learn.microsoft.com/en-us/windows/win32/direct3ddxgi/variable-refresh-rate-displays) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §4; Edge cases; Trade-offs. [^3]
- [Desktop Window Manager (DWM)](https://learn.microsoft.com/en-us/windows/win32/dwm/dwm-overview) — Microsoft Learn, living. Rank 1. Backs: How it works §3. [^4]
- [Kernel Mode Setting (KMS)](https://docs.kernel.org/gpu/drm-kms.html) — Linux Kernel documentation, living. Rank 1. Backs: How it works §3, §5; Worked example; Trade-offs. [^5]
- [Wayland Architecture](https://wayland.freedesktop.org/docs/html/ch03.html) — Wayland project, living. Rank 1. Backs: How it works §3. [^6]
- [Pipelines and Shaders with Direct3D 12](https://learn.microsoft.com/en-us/windows/win32/direct3d12/pipelines-and-shaders-with-directx-12) — Microsoft Learn, living. Rank 1. Backs: How it works §1. [^7]
- [Vulkan Specification: Pipelines](https://docs.vulkan.org/spec/latest/chapters/pipelines.html) — Khronos Group, living. Rank 1. Backs: How it works §1. [^8]
- [HDMI 2.2 Specification Overview](https://www.hdmi.org/spec/hdmi2_1) — HDMI Forum, living. Rank 1. Backs: Problem; How it works §5; Worked example. [^10]
- [VESA Standards](https://www.vesa.org/vesa-standards/) — VESA, living. Rank 1. Backs: How it works §4, §5; Worked example; Trade-offs. [^11]
- [RenderingNG architecture](https://developer.chrome.com/docs/chromium/renderingng-architecture) — Chrome for Developers, living. Rank 4. Backs: How it works §2; Edge cases. [^12]

## Related
- [Hardware coordination across CPU, RAM, GPU, and I/O](hardware-coordination.md) — memory domains, PCIe/DMA, GPU engines, storage, and audio hardware working together.
- [Pixels, color models, and digital image representations](pixels-color-and-images.md) — color spaces, transfer functions, alpha, and subpixel layouts.
- [Media formats and display interfaces reference](media-formats-reference.md) — HDMI and DisplayPort link-rate reference table.
- `webgpu/resources-and-pipelines/index.md` — configuring WebGPU render pipelines and presenting to a canvas.
- `threejs/fundamentals/index.md` — render loops, cameras, and depth buffers in a 3D library.
