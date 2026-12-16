---
schema: knowledge-doc/v1
type: concept
topic: webgpu/model
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "WebGPU Explainer, Draft Community Group Report, 14 December 2026", "Chrome 113 and Chrome 121 (first platforms), Chrome 140 (a second device request on one adapter is rejected)", "Dawn overview at commit a506814", "lab observation: npm webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, navigator-gpu, adapter, device, queue, requestadapter, requestdevice, dawn, direct3d-12, metal, vulkan]
derived-from: [webgpu/model/model-and-validation-deep-dive.md]
ranked-sources: true
---

# WebGPU adapter, device and queue

## Summary
**TL;DR:** A page reaches the GPU (graphics processing unit) in three steps: `navigator.gpu.requestAdapter()` gives an adapter, which identifies one WebGPU implementation on the system and may be `null`; `adapter.requestDevice()` gives a device, the logical connection through which every other object is created; and `device.queue` runs the work the page submits ✅[^spec]. Each adapter object can create only one device, and it may expire at any time, so start-up and recovery code always begins with a new adapter ✅[^spec].
**Use this when:** writing or reviewing WebGPU start-up code; a second `requestDevice()` on one adapter fails; `requestAdapter()` returns `null`; explaining what "adapter" and "device" mean, or how a browser runs WebGPU on Direct3D 12, Metal or Vulkan.
**Not this doc:** which limits and features a device gets, and how `requestDevice()` fails for them → `webgpu/model/limits-and-features.md`; why calls do not throw → `webgpu/model/validation-timelines-and-errors.md`; what happens when the device is lost → `webgpu/model/device-loss-and-recovery.md`.

## Problem
The names mislead. An "adapter" is not a graphics card and a "device" is not hardware: both are objects of the API (application programming interface) with their own lifetime rules. Code that treats the adapter as a permanent handle to the card breaks in three ways: it keeps one adapter and asks it for a second device, it assumes `requestAdapter()` always returns an object, or it assumes the device can do whatever the adapter reports.

## Mental model
**Analogy:** renting a car. `navigator.gpu` is the rental desk. An adapter is a quote for one car that is available right now: the quote is good for one contract, and the desk may withdraw it at any time. A device is the signed contract: it lists exactly the extras you chose, and those are what you may use, whatever else the car could do. The queue is the single road out of the car park: everything you want the car to do goes down it, in the order you send it.

**Artifact:**
```js
const adapter = await navigator.gpu.requestAdapter();   // may resolve to null
if (!adapter) throw new Error('No WebGPU adapter');
const device = await adapter.requestDevice();           // the adapter is now "consumed"
const encoder = device.createCommandEncoder();          // every object comes from the device
device.queue.submit([encoder.finish()]);                // the queue runs the recorded commands
```

## How it works
1. **The entry point.** A `GPU` object is available in window and worker contexts through `navigator.gpu`; the attribute is marked `SecureContext` in the spec's interface definition, and the spec calls `GPU` the entry point to WebGPU ✅[^spec].
2. **Asking for an adapter.** `requestAdapter(options)` returns a promise; the user agent (the browser) chooses whether to return an adapter and, if so, which one according to the options ✅[^spec]. The options are `featureLevel` (default `"core"`), `powerPreference` (`"low-power"` or `"high-performance"`), `forceFallbackAdapter` (default `false`) and `xrCompatible` (default `false`) ✅[^spec]. The explainer adds that `requestAdapter()` never rejects: failure is a `null` result ✅[^explainer].
3. **When the result is `null`.** The promise resolves to `null` when the user agent is unable to return an adapter or makes an implementation-defined choice not to; when the implementation or system does not support every capability of the requested feature level; and when `forceFallbackAdapter` is `true` but the user agent supports no fallback adapter ✅[^spec]. The `powerPreference` hint may influence which adapter is chosen, but it must not influence whether one is returned ✅[^spec].
4. **What an adapter is.** An adapter identifies an implementation of WebGPU on the system: an instance of the platform's compute and rendering functionality, and an instance of the browser's WebGPU implementation on top of it ✅[^spec]. The explainer's examples are a hardware-accelerated implementation on an integrated or a discrete GPU, or a software implementation ✅[^explainer]. Adapter objects are not unique handles: each `requestAdapter()` call returns a different adapter object ✅[^spec]. A `GPUAdapter` exposes `features`, `limits` and `info` ✅[^spec].
5. **Fallback adapters.** An adapter may be considered a fallback adapter if it has significant performance caveats in exchange for wider compatibility, more predictable behaviour or improved privacy, and a system is not required to have one; with `forceFallbackAdapter` left `false`, `requestAdapter()` may still return a fallback adapter, so code that must avoid one should check `adapter.info.isFallbackAdapter` before requesting a device ✅[^spec].
6. **One adapter, one device.** Each adapter object can be used to create only one device: after a successful `requestDevice()` its internal state changes from "valid" to "consumed", and a third state, "expired", covers an adapter that expired for another reason; adapter objects may expire at any time ✅[^spec]. The spec gives the reason: applications then use the latest system state when they pick an adapter, and first start-up, recovery after an unplugged adapter and recovery after a test `destroy()` all look alike ✅[^spec].
7. **Asking for a device.** `adapter.requestDevice(descriptor)` returns a promise for a `GPUDevice`; on a "consumed" adapter the promise rejects with an `OperationError`, and on an "expired" adapter, or when the user agent otherwise cannot fulfill the request, it resolves to a device that is already lost ✅[^spec]. The descriptor's `requiredFeatures` and `requiredLimits` are covered in `webgpu/model/limits-and-features.md`.
8. **What a device is.** A device is the logical instantiation of an adapter, and `GPUDevice` is the top-level interface through which WebGPU interfaces are created ✅[^spec]. It is the exclusive owner of every internal object created from it: when it is lost or destroyed, the device and all objects created on it, directly (`createTexture()`) or indirectly (`createView()`), become unusable ✅[^spec]. The explainer describes it as one logical connection to the adapter: code that owns a device can act as if it were the adapter's only user, and several components on one page can each have their own device ✅[^explainer].
9. **The queue.** `device.queue` is the device's primary `GPUQueue`; `queue.submit(commandBuffers)` schedules the command buffers for execution by the GPU on that queue, and a submitted command buffer cannot be used again ✅[^spec]. A command buffer is a recorded list of GPU operations (like a shopping list written before the trip): operations are encoded through a `GPUCommandEncoder` and sent later with `submit()`, a design the underlying native APIs use as well ✅[^explainer].
10. **Underneath: native GPU APIs.** The spec says the API is designed from the ground up to map efficiently to native GPU APIs from after 2014, and that an implementation translates the user's workloads into API commands specific to the target platform ✅[^spec]. The explainer names the targets as a goal: Microsoft's D3D12 (Direct3D 12), Apple's Metal and Khronos' Vulkan ✅[^explainer].
11. **One concrete implementation: Dawn.** In Chrome's Dawn library, `dawn_native` implements WebGPU by translating to native graphics APIs such as D3D12, Metal or Vulkan: a frontend does all state tracking and validation, and backends do the translation ✅[^dawn]. It uses the Tint translator to turn WGSL (WebGPU Shading Language) shaders into HLSL (High-Level Shading Language) for D3D12, MSL (Metal Shading Language) for Metal, or SPIR-V (Khronos' binary shader format) for Vulkan ✅[^dawn]. A second library, `dawn_wire`, has a client that serializes WebGPU commands into a buffer and a server that deserializes them, validates that they are well formed and calls the matching WebGPU commands ✅[^dawn].
12. **Where the driver lives.** The explainer describes browsers that keep the GPU driver in a separate GPU process, reached through asynchronous inter-process messages; in the content process (the process that runs the page's script), types such as `GPUBuffer` are mostly handles that identify objects living in the GPU process ✅[^explainer].
13. **Which native API on which platform.** Chrome 113 first shipped WebGPU on ChromeOS devices with Vulkan support, Windows devices with Direct3D 12 support, and macOS; Android followed in Chrome 121, on devices running Android 12 and greater with Qualcomm and ARM GPUs ✅[^chrome-overview].

## Worked example
One run under Node.js 24.22.1 with the npm package `webgpu` 0.6.2 (Dawn bindings) on Windows 11, 2026-12-16 ✅[^lab]. The code and what it printed follow.

```js
const adapter = await gpu.requestAdapter();
console.log(adapter.info.vendor, adapter.info.architecture, adapter.info.description);
const device = await adapter.requestDevice();   // first request: resolves
await adapter.requestDevice();                  // second request on the same adapter
```

| Step | Observed in this run |
|---|---|
| `requestAdapter()` | An adapter with `info.vendor` `intel`, `info.architecture` `gen-9`, and a description naming the D3D12 backend and driver 26.20.100.7985 |
| First `requestDevice()` | Resolved to a device |
| Second `requestDevice()` | Rejected with `OperationError`: `adapter is "consumed": it has already been used to create a device` |

The rejection matches the spec's rule for a "consumed" adapter (How it works, step 7). It is one observation of Dawn's Node.js bindings on one machine; other implementations may differ (see Edge cases).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `requestAdapter()` resolves to `null` at page start | Fall back to a non-WebGPU path or tell the user WebGPU is not supported; do not ask the user to restart ✅[^toji-loss] | A `null` adapter carries no reason, and failing to get one is not necessarily unusual: incompatible hardware or browser configuration can cause it ✅[^toji-loss] |
| A second `requestDevice()` on one adapter, in Chrome before 140 | The call returned a device that was lost at creation; from Chrome 140 the promise is rejected ✅[^chrome-140] | Chrome 140 aligned with the spec, which marks the adapter "consumed" after a successful request ✅[^chrome-140] |
| A second `requestDevice()` on one adapter, in other browsers | In a gpuweb issue of September 2026 a contributor notes that Firefox and Safari did not pass the conformance test: they gave several devices from one adapter; the meeting notes in the same issue record an `OperationError` in Chromium ✅[^issue-10469] | The spec's rule governs; the issue describes implementations at that date |
| A guide that says a consumed adapter returns a lost device | A personal best-practices page (Rank 6, last updated 23 October 2024) says `requestDevice()` on a consumed or expired adapter returns a lost device ✅[^toji-loss] | It holds for an expired adapter only; for a consumed adapter the spec rejects with `OperationError`, and the Chrome 140 notes call the lost-device result the earlier behaviour ✅[^chrome-140] |
| Why "consumed" rejects but "expired" gives a lost device | A contributor to the same issue explains: reuse is a deterministic program error that a correct program never hits, while expiry can happen at any time, so it is sent down the application's device-loss handling ✅[^issue-10469] | Two causes, two paths: a bug surfaces as an exception, an environment change as a loss |
| Native code using Dawn directly | Dawn has an instance feature, `MultipleDevicesPerAdapter`, that lets adapters create several devices without being "consumed" ✅[^chrome-140] | It belongs to Dawn's native API, not to the web API |
| Holding an adapter for later | Request a new adapter each time you create a device, including after device loss ✅[^chrome-gpgpu] | An adapter can create only one device ✅[^chrome-gpgpu], and user agents may expire adapters often, even with no system change, to make developers aware that `requestAdapter()` is always needed before `requestDevice()` ✅[^spec] |
| "The adapter is the physical GPU" | MDN Web Docs (Rank 3) says an adapter "effectively represents a physical GPU and driver" ✅[^mdn-webgpu] | Useful as a first picture, but the spec's adapter is an implementation of WebGPU, can be a software one, and two adapter objects can stand for the same implementation (How it works, step 4) |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `powerPreference: "low-power"` | The spec encourages it when content allows, since it may significantly improve battery life on portable devices ✅[^spec] | Less drawing performance on a system with two GPUs |
| `powerPreference: "high-performance"` | Prioritizes performance over power consumption ✅[^spec] | User agents are more likely to force device loss on such devices to save power by switching to a lower-power adapter, and battery life may drop significantly ✅[^spec] |
| `forceFallbackAdapter: true` | Only a fallback adapter may be returned ✅[^spec], which is the explainer's "software implementation" case ✅[^explainer] | The fallback adapter's significant performance caveats; `null` when the user agent has none ✅[^spec] |

## Takeaways
- Call `requestAdapter()` immediately before every `requestDevice()`, at start-up and after a loss; never cache an adapter. [rule-candidate]
- Treat a `null` adapter as "use the fallback path", not as an exception. [rule-candidate]
- An adapter describes what could be requested; the device is what was granted. Read capabilities from `device`, not from `adapter`, once the device exists.
- Use `powerPreference: "high-performance"` only when the content needs it: it raises the chance of a forced device loss.

## Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `webgpu/model/model-and-validation-deep-dive.md` — the deep dive this doc was distilled from.
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend, driver 26.20.100.7985. The `ENV` lines give the adapter info; probe P12 is the second `requestDevice()` on one adapter. [^lab]
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, Candidate Recommendation Draft of 16 November 2026. Rank 1. Backs: `navigator.gpu`, `requestAdapter()` and its options, adapter definition and states, fallback adapters, `requestDevice()` outcomes, device ownership, the queue, the native-API design statement, power-preference notes. [^spec]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, Draft Community Group Report of 14 December 2026. Rank 1. Backs: `requestAdapter()` never rejects, adapter examples, the device as one logical connection, command buffers, the D3D12, Metal and Vulkan goal, the GPU process. [^explainer]
- [Overview of WebGPU](https://developer.chrome.com/docs/web-platform/webgpu/overview?hl=en) — Chrome for Developers, updated 2025. Rank 1. Backs: Chrome 113 and 121 platforms. [^chrome-overview]
- [What's New in WebGPU (Chrome 140)](https://developer.chrome.com/blog/new-in-webgpu-140?hl=en) — Chrome for Developers, 2025. Rank 1. Backs: Edge cases, the rejected second request and Dawn's `MultipleDevicesPerAdapter`. [^chrome-140]
- [Dawn repository overview (commit a506814)](https://dawn.googlesource.com/dawn/+/a506814acc9b50d3fc7c7c8583f7624911798579/docs/dawn/overview.md) — Dawn project, living. Rank 1. Backs: `dawn_native`, Tint, `dawn_wire`. [^dawn]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, 2026. Rank 3. Backs: Edge cases, the "physical GPU" wording. [^mdn-webgpu]
- [Running parallel computations on the GPU](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation) — Chrome for Developers, 2026. Rank 4. Backs: Edge cases, a new adapter per device. [^chrome-gpgpu]
- [WebGPU Device Loss best practices](https://toji.dev/webgpu-best-practices/device-loss.html) — Brandon Jones (toji.dev), 2024. Rank 6. Backs: Edge cases, the `null` adapter advice and the superseded consumed-adapter claim. [^toji-loss]
- [Adapter state is never set to "consumed" (gpuweb issue #10469)](https://github.com/gpuweb/gpuweb/issues/10469) — gpuweb contributors, 2026. Rank 6. Backs: Edge cases, browser differences and the consumed/expired rationale. [^issue-10469]

## Related
- `webgpu/model/limits-and-features.md` — what `requiredFeatures` and `requiredLimits` do in `requestDevice()`.
- `webgpu/model/validation-timelines-and-errors.md` — why calls on the device return at once and report errors later.
- `webgpu/model/device-loss-and-recovery.md` — the lost device and the restart sequence.
- `webgpu/resources-and-pipelines/` — the objects created from a device.
- `webgpu/support/` — which browsers and platforms ship WebGPU.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `threejs/`, `babylonjs/` — libraries that wrap this start-up sequence.
