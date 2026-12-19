---
schema: deep-dive/v1
topic: webgpu/support
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft of 2026-11-16", "WGSL W3C Candidate Recommendation Draft of 2026-11-28", "Chrome and Edge 113+", "Firefox 141+", "Safari 26", "gpuweb Implementation Status wiki as edited 2026-10-02"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: webgpu/support/browser-and-runtime-support.md, on: 2026-12-16 }
  - { path: webgpu/support/detect-support-and-fall-back.md, on: 2026-12-16 }
  - { path: webgpu/support/webgpu-vs-webgl2.md, on: 2026-12-16 }
tags: [webgpu, wgsl, webgl2, browser-support, feature-detection, fallback, w3c, dawn, wgpu, deno, nodejs, bun]
ranked-sources: true
---

# WebGPU support, W3C status, detection and fallback, and differences from WebGL 2

## Summary

**TL;DR:** WebGPU (the W3C, World Wide Web Consortium, API for the GPU, graphics processing unit) is on by default in Chromium browsers from 113 on Mac, Windows x86/x64 and ChromeOS, and later per GPU on Android and Linux; in Firefox from 141 on Windows and from 145 or 147 on Apple-silicon Macs; and in Safari 26 ✅[^impl-status]. Both specifications are W3C Candidate Recommendation Drafts, not Recommendations: WebGPU of 16 November 2026 and WGSL (WebGPU Shading Language) of 28 November 2026 ✅[^w3c-webgpu][^w3c-wgsl]. Chrome's guide says to draw with WebGL 2 when `'gpu' in navigator` is false, `requestAdapter()` resolves to `null`, or GPU setup or rendering fails ✅[^chrome-scenes].

**Use this when:** deciding whether a browser, operating system (OS), GPU or JavaScript runtime can run WebGPU; writing detection and fallback code; porting a WebGL 2 renderer; or citing the standards status of WebGPU and WGSL.

**Depth:** first default-on version per browser and platform, with dates; Deno, Node.js (through Dawn's npm package) and Bun; the W3C maturity stages; the spec's detection rules; error and device-loss handling; the WebGL 2 differences that break a port; and the points where sources disagree. Not covered: the API objects in depth, WGSL rules and performance tuning (other docs of `webgpu/`).

**Note:** the latest release numbers of Chrome, Firefox, Deno, Node.js, Bun, wgpu and the npm `webgpu` package on 2026-12-16 are not in this doc; `webgpu/support/browser-and-runtime-support.md` lists them.

## 1. Mental model

**Problem.** WebKit says WebGL needed significant translation overhead because it derives from OpenGL, designed before modern GPUs, while WebGPU maps better to Metal and the hardware, supersedes WebGL on macOS, iOS, iPadOS and visionOS, and is preferred for new sites ✅[^safari-26].

**Thesis.** Chrome's guide calls WebGPU the successor to WebGL: both run shaders on the GPU, WebGL has vertex and fragment shaders, WebGPU adds compute shaders, and WebGPU shaders are written in WGSL instead of GLSL (OpenGL Shading Language) ✅[^chrome-webgl].

**Analogy.** WebGL works like a shared whiteboard of settings, and WebGPU like pre-printed recipe cards. In WebGL, settings such as which textures and buffers are bound are global state that stays in effect until changed; in WebGPU a pipeline holds the rendering state (blending, topology, attributes), it is immutable, and a different setting needs another pipeline ✅[^chrome-webgl]. Concrete artifact: a second blend mode means a second pipeline object.

**Support is a matrix, not a yes or no.** MDN (Mozilla Developer Network) labels WebGPU "Limited availability", not Baseline, because it does not work in some of the most widely used browsers ✅[^mdn-webgpu]. Whether it works depends on browser, OS and GPU together: Chromium on Linux, for example, turns on per GPU vendor (§5.1).

**Scope.** Support, standards status, detection and fallback, and the differences from WebGL 2. Deno's own WebGPU flags and lab results live in the Deno docs under Related.

## 2. Concept architecture

### Objects a support check touches

Analogy: the adapter is a GPU the browser offers you; the device is your private session on it, and everything you create belongs to that session.

| Object | What it is |
|---|---|
| `navigator.gpu` and `GPU` | `navigator.gpu` exposes the `GPU` object, the entry point, in `Window` and worker contexts and is marked `[SecureContext]`; `GPU` has `requestAdapter(options)`, returning `Promise<GPUAdapter?>`, and `getPreferredCanvasFormat()` ✅[^w3c-webgpu] |
| adapter (`GPUAdapter`) | Identifies an implementation of WebGPU on the system: the platform's compute and rendering functionality plus the browser's implementation on top; each adapter can create only one device, and adapters may expire at any time ✅[^w3c-webgpu] |
| device (`GPUDevice`) | The logical instantiation of an adapter; when it is lost or destroyed, it and all objects created on it become unusable ✅[^w3c-webgpu] |

### Implementations

| Engine | Used by |
|---|---|
| Dawn (C++) | Chromium (Chrome, Edge and others), and the npm `webgpu` package, which builds and publishes Dawn's Node.js plugin ✅[^impl-status][^node-webgpu] |
| wgpu (Rust) | Firefox, Servo and Deno: wgpu calls itself the core of their WebGPU integration ✅[^wgpu] |
| WebKit's own | Safari |

### W3C maturity stages

The W3C Process Document of 18 August 2025, which governs the WebGPU spec, defines these stages:

- **Working Draft (WD):** published for review; it need not represent the Working Group's consensus and implies no endorsement by W3C or its members beyond agreement to work on a general area of technology ✅[^w3c-process].
- **Candidate Recommendation (CR):** satisfies the group's technical requirements, has had wide review, and is considered complete and fit for purpose. A **CR Snapshot** is a Patent Review Draft that triggers a Call for Exclusions; a **CR Draft** solicits review of changes since the last Snapshot and counts as a Working Draft for the Patent Policy ✅[^w3c-process].
- **W3C Recommendation (REC):** endorsed by W3C and its Members after extensive consensus-building; W3C recommends its wide deployment as a Web standard ✅[^w3c-process].

## 3. How it works

### 3.1 From page load to a configured canvas

1. **Secure context and presence.** `navigator.gpu`, `GPU` and `GPUCanvasContext` are all marked `[SecureContext]` in the spec's IDL (interface definition language), and the spec's own example checks `'gpu' in navigator` first ✅[^w3c-webgpu].
2. **Adapter.** The user agent chooses whether to return an adapter; when it is unable to, or makes an implementation-defined choice not to, the promise resolves with `null`; and since `featureLevel` defaults to `"core"`, if the system does not support all capabilities of the requested level, `requestAdapter()` returns `null` ✅[^w3c-webgpu]. `"compatibility"` asks for a restricted subset that can run on older graphics APIs such as OpenGL ES 3.1 and Direct3D 11 ✅[^mdn-webgpu].
3. **Device.** `requestDevice()` rejects with a `TypeError` when a required feature is not among the adapter's features, and with an `OperationError` when the adapter is already "consumed" or a required limit is unknown or better than the adapter's; when the adapter has expired or the user agent otherwise cannot fulfill the request, it resolves to a new device that is already lost with reason `"unknown"`; after a successful call the adapter becomes "consumed" ✅[^w3c-webgpu].
4. **Canvas.** `canvas.getContext("webgpu")` returns a `GPUCanvasContext`, configured with the device, a format from `navigator.gpu.getPreferredCanvasFormat()` and an `alphaMode` ✅[^mdn-webgpu].

### 3.2 Recording and submitting work

WebGPU records commands in a command encoder; `GPUCommandEncoder.finish()` produces a `GPUCommandBuffer`, and `device.queue.submit()` takes an array of them ✅[^mdn-webgpu].

### 3.3 Errors

An error scope works like a `try` block whose result arrives later as a promise.

- In WebGL, `gl.getError()` needs a synchronous IPC (inter-process communication) round trip from the JavaScript process to the GPU process; WebGPU's error model is asynchronous, so creating a texture appears to succeed even if it is an error, which is discovered later ✅[^chrome-webgl].
- Calls are validated in the GPU process, and an object built from an invalid one is invalid too, so errors are "contagious"; `pushErrorScope()` starts capturing one type of error, and `popErrorScope()` resolves to the first error captured or `null` ✅[^mdn-webgpu].
- Most calls do not throw: `createBuffer()`, `createBindGroup()`, encoder commands and `submit()` report validation and out-of-memory errors to error scopes or to the device's `uncapturederror` event and return objects that are silently invalid; `device.queue.writeBuffer()` is one exception and throws an `OperationError` when the byte count is not a multiple of 4 ✅[^chrome-scenes].

### 3.4 Device loss

Device loss is like a dropped phone call: the line and everything on it are gone, and the app has to dial again. `GPUDevice.lost` is a promise created with the device that stays pending for the device's lifetime and resolves when it is lost, with reason `"unknown"` or `"destroyed"`; many causes are transient, so MDN says to try getting a new device unless the app destroyed the old one, and every resource must be re-created on the new device; an adapter that becomes unavailable (a GPU unplugged or powered down) returns only already-lost devices ✅[^w3c-webgpu][^mdn-lost].

### 3.5 The fallback decision

Chrome's guide treats a `null` adapter and a rejected `requestDevice()` alike: "use the fallback" ✅[^chrome-scenes]. It gets the WebGPU canvas context only after pipelines, buffers and bind groups succeed, because a canvas that already has a WebGPU context returns `null` from `getContext('webgl2')` and `getContext('2d')`; to move such a canvas to the fallback, it replaces it with a new `<canvas>` element ✅[^chrome-scenes].

## 4. Worked examples

§4.1 applies the support table to concrete machines; §4.2 to §4.6 are code taken from the cited pages, not code that was run for this doc.

### 4.1 Reading the support table for four machines

Each row applies the Implementation Status wiki, edited 2 October 2026 ✅[^impl-status]:

| Machine | On by default? |
|---|---|
| Firefox 146 on an Apple-silicon Mac running macOS 15 | No: 145 covers only macOS 26+, 147 covers all macOS versions |
| Chrome 146 on Linux, NVIDIA GPU with driver 535.183.01+, under Wayland | No: that combination arrives in 147 |
| Chrome on Linux with a GPU other than Intel Gen12+ or that NVIDIA setup | No: behind a flag, launched with `--enable-unsafe-webgpu --ozone-platform=x11 --use-angle=vulkan --enable-features=Vulkan,VulkanFromANGLE` |
| Chrome on Android 12 with a Samsung Xclipse GPU | No: listed as TBD (to be decided) |

### 4.2 Detection with a WebGL 2 fallback

This follows the Chrome guide's detection function, which returns `null` (meaning "use the fallback") when `'gpu'` is not in `navigator` or no adapter comes back ✅[^chrome-scenes]:

```js
async function createGpuDevice() {
  if (!('gpu' in navigator)) return null;        // not exposed
  try {
    const adapter = await navigator.gpu.requestAdapter(); // new adapter per device
    if (!adapter) return null;                   // no suitable adapter
    return await adapter.requestDevice();        // rejects on an invalid request
  } catch {
    return null;
  }
}
const device = await createGpuDevice();
if (!device) useWebGL2Renderer();
```

### 4.3 Catching errors around resource creation

The Chrome guide pushes two scopes around a buffer creation and pops them in reverse order ✅[^chrome-scenes]:

```js
device.pushErrorScope('out-of-memory');
device.pushErrorScope('validation');
const dataBuffer = device.createBuffer({
  size: data.byteLength,
  usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
});
const validationError = await device.popErrorScope(); // Scopes pop in reverse order
const oomError = await device.popErrorScope();
if (validationError || oomError) return useFallback();
```

### 4.4 Reacting to device loss

MDN's handler logs the message and re-initializes unless the loss reason is `"destroyed"` ✅[^mdn-lost]:

```js
device.lost.then((info) => {
  console.error(`WebGPU device was lost: ${info.message}`);
  device = null;
  if (info.reason !== "destroyed") {
    init();
  }
});
```

### 4.5 WebGPU in Node.js through the npm `webgpu` package

The README installs the package and builds the `navigator` object itself from `create()` ✅[^node-webgpu]:

```js
// npm install --save webgpu
import { create, globals } from 'webgpu';
Object.assign(globalThis, globals);
const navigator = { gpu: create([]) };
// While a reference to the create() result is alive, node does not exit;
// remove the reference (e.g. delete globalThis.navigator.gpu) to let it exit.
```

### 4.6 WebGPU in Deno

Deno's API reference names `GPU` the entry point, reached through the global `navigator.gpu`, and its example exits when `navigator.gpu` is missing or `requestAdapter()` returns no adapter ✅[^deno-gpu]. Whether a flag is still needed is an open conflict (§6).

## 5. Reference & invariants

### 5.1 Browsers: first version with WebGPU on by default

| Browser | Status per platform |
|---|---|
| Chromium (Chrome, Edge, …) | Mac, Windows x86/x64, ChromeOS: 113. Android: 121 for ARM, Qualcomm and Intel GPUs on Android 12+; 139 for Imagination on Android 16+; Samsung Xclipse and others TBD. Linux: 144 for Intel Gen12+; 147 for NVIDIA (driver 535.183.01+) on Wayland; others behind a flag. Windows ARM64: behind a flag (`chrome://flags/#enable-unsafe-webgpu` or `--enable-unsafe-webgpu`) ✅[^impl-status] |
| Firefox | Windows: 141. Mac (Apple silicon): 145 on macOS 26+, 147 on all macOS versions. Mac (other) and Linux: on by default in Nightly only, not Stable or Beta; Mozilla expects to ship on Linux in 2026. Android: disabled by default; Beta or Nightly with the `about:config` setting `gfx.webgpu.ignore-blocklist` ✅[^impl-status] |
| Safari | 26, on macOS, iOS, iPadOS and visionOS; WebKit's post announcing it is dated 15 September 2025 ✅[^safari-26]. Which macOS versions: open conflict, §6 |

The status table comes from the Implementation Status wiki, last edited 2 October 2026. Dates and release notes:

- The Chrome 113 post announces the first release of WebGPU on by default in Chrome on ChromeOS, macOS and Windows; the page was last updated 2023-04-26 ✅[^chrome-113]. web.dev lists Chrome, Edge and other Chromium-based browsers together, from Chrome and Edge 113 ✅[^webdev].
- The Chrome 144 WebGPU post, published 7 January 2026, starts the Linux rollout with Intel Gen12+ GPUs, with WebGPU on Vulkan while the rest of Chromium stays on OpenGL ✅[^chrome-144].
- Firefox 141.0 reached the Release channel on 22 July 2025 and enabled WebGPU on Windows ✅[^ff-141].
- Firefox 147.0 reached the Release channel on 13 January 2026 and enabled WebGPU on Apple-silicon Macs on all supported macOS versions ✅[^ff-147].

### 5.2 Runtimes

| Runtime | How WebGPU is reached |
|---|---|
| Deno | Global `navigator.gpu` (§4.6); flag status is an open conflict, §6 |
| Node.js | The npm `webgpu` package (§4.5); it gives no web-platform integration, so no rendering to an `HTMLCanvasElement` and no import from video or image elements, and its build targets win64, macOS Intel, macOS ARM and Linux ✅[^node-webgpu] |
| Bun | No first-party source; see §6 |

### 5.3 Specification status on 2026-12-16

| Spec | Status line | This version | Previous version |
|---|---|---|---|
| WebGPU | W3C Candidate Recommendation Draft, 16 November 2026 | `CRD-webgpu-20261116` | `CRD-webgpu-20260915` ✅[^w3c-webgpu] |
| WGSL | W3C Candidate Recommendation Draft, 28 November 2026 | `CRD-WGSL-20261128` | `CRD-WGSL-20261126` ✅[^w3c-wgsl] |

The group expects to demonstrate each feature in at least two deployed browsers on top of modern GPU system APIs, and publication as a CR does not imply endorsement by W3C and its Members; both specs are published by the GPU for the Web Working Group on the Recommendation track, and each says it "will remain a Candidate Recommendation at least until 28 February 2025" ✅[^w3c-webgpu][^w3c-wgsl].

### 5.4 Rules

- `getPreferredCanvasFormat()` returns the optimal format for 8-bit, standard-dynamic-range display and "Must only return" `"rgba8unorm"` or `"bgra8unorm"` ✅[^w3c-webgpu].
- Only supported capabilities may be requested in `requestDevice()`, since requesting unsupported ones results in failure, and applications "should generally only request limits better than the defaults if they may actually require them" ✅[^w3c-webgpu].
- Because adapters may expire, calling `requestAdapter()` again is always necessary before calling `requestDevice()` ✅[^w3c-webgpu].
- Feature detection: interface support with `typeof InterfaceName !== 'undefined'`, method and attribute support with `'itemName' in InterfaceName.prototype` ✅[^w3c-webgpu].
- By default `requestDevice()` returns a device with lowest-common-denominator limits, not the hardware's, and the defaults include `maxStorageBufferBindingSize` 128 MiB and `maxBufferSize` 256 MiB ✅[^chrome-webgl][^chrome-scenes].

### 5.5 WebGL 2 versus WebGPU

| Topic | WebGL 2 | WebGPU |
|---|---|---|
| Shader stages, language | Vertex and fragment; GLSL | Adds compute; WGSL ✅[^chrome-webgl] |
| State | Global state set by calls | No global state; immutable pipelines ✅[^chrome-webgl] |
| Binding | By name, e.g. `gl.getUniformLocation(program, 'myUniform')` | By byte offset or index; the app keeps WGSL and JavaScript in sync ✅[^chrome-webgl] |
| Large shader data | Uniform buffers | Also storage buffers: writable, some atomic operations, bindings of at least 128MB ✅[^chrome-webgl]; for uniform bindings the default `maxUniformBufferBindingSize` is 65536 bytes (16384 in compatibility mode), a "maximum"-class limit that may only be set to values ≥ the default ✅[^w3c-webgpu] |
| Resources | `gl.bufferData()`, `gl.texImage2D()` can change size; `gl.generateMipmap()` builds mip levels | Buffers and textures cannot change size, usage or format after creation; no built-in mipmap function, so the app or a library such as webgpu-utils generates them ✅[^chrome-webgl] |
| Coordinates | Clip-space Z from −1 to 1; Y up (OpenGL convention) | Clip-space Z from 0 to 1; Y down in framebuffer, viewport and fragment coordinates, up in clip space as in WebGL ✅[^chrome-webgl] |
| Canvas | Managed by the browser from context attributes; one context per canvas | Managed by the app; one `GPUDevice` can draw to many canvases ✅[^chrome-webgl] |
| GPU culling, GPU-updated instances | No compute shaders or indirect draws; transform feedback, texture copies or per-frame uploads | Compute shader plus `drawIndexedIndirect()`; instance data in a storage buffer ✅[^chrome-scenes] |

## 6. Trade-offs, pitfalls & misconceptions

### Misconceptions

**"`navigator.gpu` exists, so WebGPU works."** Wrong: `requestAdapter()` may resolve to `null`, and a valid `requestDevice()` may resolve to an already-lost device (§3.1). A page failing to get an adapter "is not necessarily unusual": incompatible hardware, browser configuration, or WebGPU support still in development for several major browsers and OSes can cause it, so Toji.dev advises against telling such users to restart and says to fall back to a non-WebGPU path or tell the user WebGPU is not supported ✅[^toji].

**"WebGPU errors show up like `gl.getError()`."** Wrong: creation appears to succeed and the error surfaces later (§3.3). Harm, as the Chrome guide states it: an invalid `submit()` is dropped and `mapAsync()` can still resolve with stale or zeroed data, so it wraps buffer and bind group creation, and each run's `finish()` and `submit()`, in error scopes and listens for `uncapturederror` ✅[^chrome-scenes].

**"Device loss can be ignored."** Wrong: driver crashes, extreme resource pressure, very long shaders and driver updates can lose the device, and if the app does not handle it the canvas goes black or freezes on its last frame, or a compute-only page just stops with no feedback ✅[^toji]. Instead, attach a `then` callback to `device.lost` rather than `await` it (§4.4), and re-create resources on a new device (§3.4). Recovery can be blocked: in Chrome, a second GPU-process crash within two minutes stops that page getting a new adapter until the page is refreshed, and three within two minutes block all pages until two minutes pass or the browser restarts ✅[^toji].

**"WebGL's coordinate conventions carry over."** Wrong: clip-space Z and the Y direction differ (§5.5). Harm, as a tutorial states it: a viewport or scissor of `0, 0, 1, 1` references the lower-left corner in WebGL but the upper-left in WebGPU, and `@builtin(position)`, WGSL's `gl_FragCoord`, has 0,0 at the top left instead of the bottom left ✅[^webgpufund]. Instead, re-check projection, viewport and fragment-coordinate code when porting.

**"The device gets the GPU's full limits."** Wrong: the default limits are a lowest common denominator (§5.4). Harm: a device enforces exactly the limits it was created with, so code that exceeds a default limit fails on every device; instead, request larger limits only when the data needs them, and no more than the adapter supports ✅[^chrome-scenes].

**"WebGL habits port as is: resize a buffer, call `generateMipmap()`, look up uniforms by name."** Wrong on all three (§5.5); the Chrome guide states no harm beyond each call having to be replaced. Instead, create new resources when sizes change, generate mipmaps yourself or with a library, and keep WGSL locations and JavaScript in sync (§5.5).

**"A browser's support covers every OS and GPU."** Wrong: in November 2025 Chromium's Android support was listed for Android 12+ with Qualcomm or ARM GPUs (the wiki now lists ARM, Qualcomm and Intel at 121) and Linux was in progress, while Firefox covered Windows from 141 and macOS Tahoe 26 on ARM64 from 145, with Linux, Android and Intel Macs in progress; web.dev points to the Implementation Status page for later updates ✅[^webdev]. Harm: on such platforms the page gets no adapter (first entry). Instead, check that page; its table is in §5.1.

**"Edge needs its own support check."** Wrong: Chrome, Edge and other Chromium browsers share one implementation on Dawn and one version line (§2, §5.1). No source states a harm.

**"A Candidate Recommendation Draft is a finished standard."** Wrong: a CR Draft counts as a Working Draft for the Patent Policy and gives no exclusion opportunity, a Recommendation is the stage that has received the endorsement of W3C and its Members, and even a CR may gain features in a later revision ✅[^w3c-process]; the WebGPU spec adds that publication as a CR does not imply endorsement (§5.3). Instead, cite WebGPU and WGSL as Candidate Recommendation Drafts with their dates (§5.3).

**"Server runtimes ship WebGPU built in."** Wrong for Bun and Node.js. A Bun pull request, closed unmerged as stale on 4 December 2026, states that Bun has no `navigator.gpu`, and that with released Bun its WebGPU test file fails at the first line because `navigator.gpu` is undefined ✅[^bun-pr]. The Node.js issue "Expose WebGPU?" was closed as not planned on 1 May 2023, and commenters there point to Dawn's Node.js module (dawn.node) ✅[^node-issue]. Instead, use the npm `webgpu` package (§4.5) or Deno.

### Trade-offs

- **Engines that fall back for you.** three.js `WebGPURenderer` falls back automatically to a WebGL 2 backend when WebGPU is unsupported, but custom materials based on `ShaderMaterial`, `RawShaderMaterial` or `onBeforeCompile()` are not supported in it ✅[^threejs].

### Conflicts between sources

- **WebGPU's W3C stage.** The wgpu README at tag v30.0.2 says WebGPU and WGSL are both still in the "Working Draft" phase ✅[^wgpu]. The W3C pages, Rank 1 for their own status, say Candidate Recommendation Draft (§5.3) and govern; the README is Rank 1 only for wgpu itself, and this wording is out of date.
- **Secure context.** MDN's banner says secure contexts only "in some or all supporting browsers", though the same page's security section says the whole API is available only in a secure context ✅[^mdn-webgpu]; the spec's IDL marks `navigator.gpu` `[SecureContext]` with no condition (§3.1) and governs.
- **Canvas format call and "stateless".** A WebGPU Fundamentals lesson (Rank 3) calls `navigator.gpu.getPreferredFormat(adapter)`, where the spec names the method `getPreferredCanvasFormat()` with no argument (§2), which governs; the same lesson says WebGPU has almost no global state and render passes keep state local to the pass, where the Chrome guide calls it stateless ✅[^webgpufund][^chrome-webgl][^w3c-webgpu].
- **Uniform binding size.** The Chrome guide (Rank 4) says the spec allows uniform buffer bindings "up to 64KB" ✅[^chrome-webgl]; the spec (Rank 1) governs: 65536 bytes is only the default of a "maximum"-class limit that a device may set higher (§5.5).
- **When `requestDevice()` rejects.** MDN (Rank 3) says `requestDevice()` never returns `null` and rejects only if the request exceeds the adapter's capabilities, and that a valid request that cannot be fulfilled may resolve to an already-lost device ✅[^mdn-lost]. The spec (Rank 1) governs and adds a rejection MDN leaves out: an `OperationError` when the adapter is already "consumed" (§3.1).
- **Chrome 113 and Chrome 144 scope.** The Chrome 113 post says Windows; the wiki narrows that to x86/x64 and keeps ARM64 behind a flag. The Chrome 144 post names only Intel Gen12+ with a tentative plan for AMD and NVIDIA; the wiki adds NVIDIA on Wayland at 147 (§5.1). Both pairs fit: the wiki is the later, narrower statement.
- **Firefox's platform plans.** Mozilla's July 2025 post planned Mac and Linux "in the coming months", then Android ✅[^moz-gfx]; the wiki of October 2026 still lists Linux as Nightly only (§5.1).
- ⚖️ open conflict **Safari 26 on older macOS.** The status wiki (Rank 1) says WebGPU is supported and enabled by default "In macOS Tahoe 26, iOS 26, iPadOS 26, and visionOS 26" ✅[^impl-status]. WebKit's Safari 26.0 post (Rank 1) says WebGPU ships in Safari 26.0 for macOS with no OS condition, and that Safari 26.0 is also available on macOS Sequoia and macOS Sonoma ✅[^safari-26]. No saved page says whether WebGPU is on by default in Safari 26 on Sequoia or Sonoma.
- ⚖️ open conflict **Deno's `--unstable-webgpu`.** Deno's 2.0 Release Candidate post (19 September 2024, Rank 1) says WebGPU APIs no longer require `--unstable-webgpu` ✅[^deno-2rc]. Deno's unstable-flags reference (Rank 1, last updated 2 July 2026) still lists `--unstable-webgpu` as enabling the WebGPU API in the global scope ✅[^deno-flags].

## References

- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: entry points, detection rules, adapter and device model, device loss, rules, status line. [^w3c-webgpu]
- [WebGPU Shading Language](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: WGSL status line and versions. [^w3c-wgsl]
- [W3C Process Document](https://www.w3.org/policies/process/) — W3C, 2025. Rank 1. Backs: maturity stages. [^w3c-process]
- [WebGPU Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) — gpuweb project wiki, 2026. Rank 1. Backs: per-platform versions, flags, engines. [^impl-status]
- [What's New in WebGPU (Chrome 113)](https://developer.chrome.com/blog/new-in-webgpu-113?hl=en) — Chrome for Developers, 2023. Rank 1. Backs: Chrome 113 first default-on release. [^chrome-113]
- [What's New in WebGPU (Chrome 144)](https://developer.chrome.com/blog/new-in-webgpu-144?hl=en) — Chrome for Developers, 2026. Rank 1. Backs: Linux rollout. [^chrome-144]
- [Firefox 141.0 release notes](https://www.firefox.com/en-US/firefox/141.0/releasenotes/) — Mozilla, 2025. Rank 1. Backs: Firefox 141 date, WebGPU on Windows. [^ff-141]
- [Firefox 147.0 release notes](https://www.firefox.com/en-US/firefox/147.0/releasenotes/) — Mozilla, 2026. Rank 1. Backs: Firefox 147 date, all macOS on Apple silicon. [^ff-147]
- [WebKit Features in Safari 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) — WebKit, 2025. Rank 1. Backs: Safari 26.0 ships WebGPU, why WebGPU over WebGL, Safari 26.0 OS list. [^safari-26]
- [dawn-gpu/node-webgpu](https://github.com/dawn-gpu/node-webgpu) — Dawn project, living. Rank 1. Backs: npm `webgpu` package. [^node-webgpu]
- [GPU (Deno API reference)](https://docs.deno.com/api/web/gpu) — Deno, living. Rank 1. Backs: `navigator.gpu` in Deno, example. [^deno-gpu]
- [Unstable feature flags](https://docs.deno.com/runtime/reference/cli/unstable_flags/) — Deno, 2026. Rank 1. Backs: `--unstable-webgpu` listing. [^deno-flags]
- [Deno 2.0 Release Candidate](https://deno.com/blog/v2.0-release-candidate) — Deno, 2024. Rank 1. Backs: WebGPU no longer needs the flag. [^deno-2rc]
- [wgpu README (v30.0.2)](https://github.com/gfx-rs/wgpu/blob/v30.0.2/README.md) — gfx-rs, living. Rank 1. Backs: wgpu users, out-of-date "Working Draft" wording. [^wgpu]
- [WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) — three.js, living. Rank 1. Backs: three.js fallback and limits. [^threejs]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN, living. Rank 3. Backs: availability, canvas setup, compatibility mode, command submission, error scopes, secure-context banner. [^mdn-webgpu]
- [GPUDevice: lost property](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/lost) — MDN, living. Rank 3. Backs: `requestDevice()` behaviour, device-loss recovery, example. [^mdn-lost]
- [WebGPU from WebGL](https://webgpufundamentals.org/webgpu/lessons/webgpu-from-webgl.html) — WebGPU Fundamentals, living. Rank 3. Backs: viewport and fragment origin, state nuance, old method name. [^webgpufund]
- [From WebGL to WebGPU](https://developer.chrome.com/docs/web-platform/webgpu/from-webgl-to-webgpu?hl=en) — Chrome for Developers, 2025. Rank 4. Backs: WebGL 2 differences. [^chrome-webgl]
- [Render large scenes](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/large-scene-rendering) — Chrome for Developers, living. Rank 4. Backs: detection, fallback, error handling, default limits. [^chrome-scenes]
- [WebGPU is now supported in major browsers](https://web.dev/blog/webgpu-supported-major-browsers) — web.dev, 2025. Rank 4. Backs: Chrome and Edge together, November 2025 platform state. [^webdev]
- [Shipping WebGPU on Windows in Firefox 141](https://mozillagfx.wordpress.com/2025/07/15/shipping-webgpu-on-windows-in-firefox-141/) — Mozilla Graphics Team, 2025. Rank 4. Backs: Firefox platform plans. [^moz-gfx]
- [WebGPU Device Loss best practices](https://toji.dev/webgpu-best-practices/device-loss) — Toji.dev, living. Rank 6. Backs: null adapters, device-loss harm, Chrome crash limits. [^toji]
- [Add WebGPU (navigator.gpu) on wgpu-core, oven-sh/bun #42768](https://github.com/oven-sh/bun/pull/42768) — Bun contributors, 2026. Rank 6. Backs: Bun has no `navigator.gpu`. [^bun-pr]
- [Expose WebGPU?, nodejs/node #42896](https://github.com/nodejs/node/issues/42896) — Node.js contributors, 2023. Rank 6. Backs: Node.js core does not plan WebGPU. [^node-issue]

## Related

- `webgpu/index.md` — topic index; the API-object, WGSL and performance docs of this topic.
- `deno/fundamentals/web-platform-apis.md` — `navigator.gpu` in Deno, `OffscreenCanvas` with a `"webgpu"` context.
- `deno/releases-stability-and-support.md` — the `--unstable-webgpu` flag and a lab where `requestAdapter()` returned `null` without a GPU.
- `deno/std-and-jsr/standard-library.md` — `@std/webgpu`.
