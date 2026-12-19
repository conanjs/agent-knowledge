---
schema: knowledge-doc/v1
type: concept
topic: webgpu/model
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "WebGPU Explainer, Draft Community Group Report, 14 December 2026", "Chrome's data-parallel computation guide, last updated 2026-11-24", "lab observation: npm webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12, 2026-12-16", "lab observation: Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1 on Windows 11 x64, Intel UHD Graphics, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, device-loss, device-lost, gpudevicelostinfo, destroy, recovery, adapter-expiry, gpu-process]
derived-from: [webgpu/model/model-and-validation-deep-dive.md]
ranked-sources: true
---

# WebGPU device loss and recovery

## Summary
**TL;DR:** A WebGPU device can stop working at any time: the browser revokes it, the GPU (graphics processing unit) resets, or the page calls `device.destroy()`. The only signal is the `device.lost` promise, which resolves with a reason of `"unknown"` or `"destroyed"` ✅[^spec]. After that the device and everything created from it are unusable, most calls still appear to succeed, and no errors are reported ✅[^spec]. Recovery starts again from `requestAdapter()` and re-creates every resource ✅[^spec].
**Use this when:** adding a `device.lost` handler; a canvas goes black or a compute job silently stops; deciding what to rebuild after a loss; testing loss handling with `destroy()`; a freshly requested device is already lost.
**Not this doc:** errors on a live device (error scopes, `uncapturederror`) → `webgpu/model/validation-timelines-and-errors.md`; the one-device-per-adapter rule → `webgpu/model/adapter-device-and-queue.md`.

## Problem
A lost device does not announce itself through the calls you make. The spec designs most of the API to "behave like nothing is wrong" after a loss, so validation errors stop and most promises still resolve. A page with no `device.lost` handler therefore keeps calling into a dead device: the picture freezes or the computation stops, and nothing in the page's own code path fails.

## Mental model
**Analogy:** a power cut in a workshop. Everything on the benches (GPU memory: buffers, textures, pipelines) is gone, and the tools in your hands are dead handles. Pressing their buttons does nothing and makes no noise. The one thing that tells you is the alarm light (the `lost` promise). To work again you go back to the front office for a new connection (a new adapter, then a new device) and rebuild from your notebook (state the page kept in JavaScript).

**Artifact:** the shape of the spec's own start-up-and-recovery example ✅[^spec].
```js
let gpuDevice = null;

async function initializeWebGPU() {
  const gpuAdapter = await navigator.gpu.requestAdapter();   // a new adapter every time
  if (!gpuAdapter) return false;
  gpuDevice = await gpuAdapter.requestDevice();              // may already be lost
  gpuDevice.lost.then((info) => {
    console.error(`WebGPU device was lost: ${info.message}`);
    gpuDevice = null;
    if (info.reason != 'destroyed') initializeWebGPU();      // re-create everything
  });
  onWebGPUInitialized();                                     // create resources here
  return true;
}
```

## How it works
1. **What a loss is.** The explainer defines it as any situation that prevents further use of a `GPUDevice`, and lists causes: `device.destroy()`, an unrecoverable out-of-memory condition, a crash of the GPU process (the separate browser process that talks to the GPU driver), a long operation resulting in a GPU reset, a GPU reset caused by another application, a discrete GPU switched off to save power, or an external GPU unplugged ✅[^explainer].
2. **Who decides.** Any time the user agent (the browser) needs to revoke access to a device, it loses the device with reason "unknown", potentially ahead of operations already queued ✅[^spec]. The spec adds that when an operation fails with side effects that would observably change object state or could corrupt implementation or driver state, the device should be lost so that those changes cannot be observed ✅[^spec].
3. **What losing does.** The device is invalidated, and on the content timeline `device.lost` resolves with a `GPUDeviceLostInfo` whose `reason` is the reason and whose `message` is implementation-defined; the message should never be parsed by applications ✅[^spec]. Because the device is the exclusive owner of its objects, the device and all objects created on it, directly or indirectly, become unusable ✅[^spec].
4. **The `lost` promise.** It is created with the device, stays pending for the device's whole lifetime, and resolves when the device is lost ✅[^spec]. `GPUDeviceLostReason` has two values, `"unknown"` and `"destroyed"` ✅[^spec].
5. **`destroy()`.** It unmaps all buffers of the device and then loses the device with reason "destroyed"; outstanding asynchronous operations will fail, and destroying a device more than once is valid ✅[^spec].
6. **After the loss: silence.** Errors are no longer surfaced where possible: the validity of objects becomes unobservable, `popErrorScope()` and `uncapturederror` stop reporting errors, and the loss itself generates no error ✅[^spec]. Operations that send a message back to the content timeline skip their usual steps and most appear to succeed, except `mapAsync()`, which produces an error because correct mapped data can no longer be provided ✅[^spec]. `popErrorScope()` on a lost device resolves to `null` ✅[^spec].
7. **Why the browser warns anyway.** For losses the application did not start with `destroy()`, the spec says user agents should consider developer-visible warnings unconditionally, even when the `lost` promise is handled: the signal is vital because the rest of the API tries to behave as if nothing is wrong ✅[^spec].
8. **A device can be lost at birth.** If the adapter is "expired", or the user agent otherwise cannot fulfill the request, `requestDevice()` resolves to a device that is already lost with reason "unknown", and its `lost` promise has resolved before the request's promise does ✅[^spec]. `requestDevice()` never returns `null` ✅[^spec].
9. **Adapters go stale too.** On any system change that could affect the result of `requestAdapter()`, such as a physical adapter added or removed or the power configuration changing, the user agent should expire all previously returned adapters; it may also expire them often with no system change, and the spec says standard device-loss recovery handling should let an application recover from that ✅[^spec].
10. **Recovery.** The spec's example states the rule: many causes of loss are transient, so applications should try getting a new device once the previous one is lost, unless the application destroyed it on purpose, and every resource created with the old device must be re-created with the new one ✅[^spec]. Re-initialization should start with `requestAdapter()` ✅[^spec]. Chrome's guide gives the same two exits: switch to a fallback, or create a new device with a new adapter ✅[^chrome-gpgpu].

## Worked example
One run under Node.js 24.22.1 with the npm package `webgpu` 0.6.2 (bindings to Dawn, Chrome's WebGPU implementation library) on Direct3D 12, 2026-12-16, with an `uncapturederror` listener attached to the device ✅[^lab]. The code and what it printed follow.

```js
device.destroy();
const lost = await device.lost;                 // safe to await here: destroy() was just called
let outcome = 'no throw';
try { device.createBuffer({ size: 4, usage: GPUBufferUsage.UNIFORM }); }
catch (e) { outcome = 'threw ' + e.name; }
```

| Step | Observed |
|---|---|
| `await device.lost` after `destroy()` | Resolved; `lost.reason` was `"destroyed"` |
| `createBuffer()` on the destroyed device | `outcome` stayed `'no throw'` |
| `uncapturederror` events in the following 50 ms | 0 |

Read against the mechanism: `destroy()` loses the device with reason "destroyed" (step 5), and the later call neither throws nor reports an error (step 6). A handler that follows the Artifact above would not restart here, because the reason is `"destroyed"`. This is one observation of Dawn's Node.js bindings; a real loss with reason `"unknown"` was not produced in this run.

A second run produced one, in real browsers: Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1 on Windows 11 with the same Intel GPU, each with a new profile, while a page held a device and the lab server ended that browser's GPU process ✅[^lab-browsers].

| Step | Chrome 159 and Edge 159 | Firefox 162.0.1 |
|---|---|---|
| `device.lost` after the GPU process was ended | Resolved about 4.9 s after the kill request, reason `"unknown"` | Same |
| `createBuffer()`, `getCurrentTexture()` and a submit on the lost device | No throw, no `uncapturederror` | Same |
| `requestDevice()` on an adapter requested before the crash and never used | Rejected with `OperationError` | Resolved with a device already lost, reason `"unknown"` |
| A new `requestAdapter()` and `requestDevice()` | Worked: a compute pass wrote 42 and it was read back | Worked; it also drew to the same canvas again |
| A second crash, 5 s (Chrome, Edge) or 50 s (Firefox) after the first, then `requestAdapter()` | `null` | `null` |

Read against the mechanism: the browser lost the device with reason `"unknown"` (step 2), and later calls stayed silent (step 6). Firefox gave the already-lost device of step 8; Chrome and Edge rejected instead, so recovery code that calls `requestDevice()` must catch a rejection as well as check `lost`. The `null` adapter after a second crash is the case of the Edge cases row on repeated crashes.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `await device.lost` in the main flow | A personal best-practices guide (Rank 6) warns that the program blocks forever and hangs; attach a `then` callback, or await it in a separate async function that nobody awaits ✅[^toji-loss] | The promise stays pending for the device's lifetime (How it works, step 4) |
| No handler at all | The guide lists what users see: the canvas goes black, or freezes on the last frame, or a compute-only page simply stops with no feedback ✅[^toji-loss] | Calls on a lost device appear to succeed (step 6) |
| State kept only on the GPU | Anything tracked exclusively on the GPU, such as uniform buffer contents, is lost; the guide advises syncing restorable state out to JavaScript ✅[^toji-loss] | The GPU memory of the old device's objects is discarded ✅[^toji-loss] |
| Reusing a cached adapter after a loss | The guide notes that the loss may come from a fundamental change such as the GPU being unplugged, so cached adapters may be invalid even if not yet consumed ✅[^toji-loss] | Adapters expire on system changes (step 9); Chrome's guide says to request a new adapter each time, including after device loss ✅[^chrome-gpgpu] |
| `requestAdapter()` returns `null` during recovery | The guide suggests recommending a browser or device restart in that case, and not doing so when the adapter is missing at page start ✅[^toji-loss] | A `null` adapter carries no reason ✅[^toji-loss] |
| Repeated GPU process crashes in Chrome | The guide (Rank 6) describes Chrome's limits: after a second crash within two minutes of the first, the page cannot get a new adapter until it is refreshed; after three crashes within two minutes, all pages are blocked until two minutes pass or the browser restarts ✅[^toji-loss] | A product behaviour reported by one page, not a spec rule; treat the numbers as that page's account |
| Testing with `destroy()` | It is not a faithful copy of a real loss: `destroy()` unmaps mapped buffers while a real loss does not, and a new device can always be created after `destroy()`, while a real loss may prevent it ✅[^toji-loss] | `destroy()` is an ordinary API call; the spec's own example treats reason `"destroyed"` as "do not restart" |
| A long-running operation | The spec lets an implementation use a watchdog timer (a timer that stops work which runs too long) so that an application cannot make the GPU unresponsive for more than a few seconds ✅[^spec]; the guide says Chrome's GPU-process watchdog kills the process, losing the device, after "10 seconds or so" ✅[^toji-loss] | Both are guards against a GPU that stops responding; the 10-second figure is that page's account of one browser |
| `powerPreference: "high-performance"` | User agents are more likely to force device loss on such devices, to save power by switching to a lower-power adapter ✅[^spec] | The loss is the mechanism of the switch |
| One failure, several handlers | Chrome's guide has its `uncapturederror` listener and its `lost` handler react only while this device is still the active one, and ignores reason `'destroyed'` in the `lost` handler ✅[^chrome-gpgpu] | One failure can trigger several of these callbacks; make the fallback safe to call more than once ✅[^chrome-gpgpu] |
| "`reason` is `undefined` for an unknown cause" | MDN Web Docs' `reason` page (Rank 3, last modified June 2025) says `"destroyed"` is the only defined value and that `reason` returns `undefined` otherwise ✅[^mdn-reason] | The losing side: the spec (Rank 1) defines `"unknown"` and `"destroyed"` (step 4). Code that tests for `undefined` would miss every real loss; test `reason !== 'destroyed'` |
| "Stale" adapters | The explainer says an adapter can be marked "stale" and then always returns already-lost devices ✅[^explainer] | The spec names that state "expired" (step 8); the explainer states it is not on the W3C Standards Track ✅[^explainer], so the spec's term governs |
| ⚖️ open conflict: what later calls do after a loss | The spec says operations skip their usual steps and most appear to succeed, `mapAsync()` excepted ✅[^spec]; gpuweb's error-handling design note says all further operations on the device and its objects are errors, which makes them no-ops ✅[^design-errors] | Both are the project's own documents (Rank 1) and no other Rank 1 source settles it. Either way the work is not done: do not infer success from a call that returned |
| ⚖️ open conflict: `popErrorScope()` on a lost device | The spec resolves the promise to `null` ✅[^spec]; the design note says it always rejects with an `OperationError` ✅[^design-errors] | Same two Rank 1 documents. Chrome's guide (Rank 4) says the pop then resolves to `null` and that `mapAsync()` rejects if the device is lost ✅[^chrome-gpgpu]; guard an awaited pop with `try`/`catch` and never read `null` as "the work succeeded" |

## Trade-offs
Recovery strategies, as a personal best-practices guide (Rank 6) lays them out ✅[^toji-loss].

| Option | Gains | Costs |
|---|---|---|
| Tell the user and suggest a refresh | Least code; enough when the page holds no user state | The user does the recovery; a silent automatic reload looks even more broken |
| Restart only the GPU content | Because a `GPUDevice` is independent of the canvas, restoring means creating another device and re-configuring the canvas with it | GPU-side progress is lost and work restarts from the beginning |
| Restore with application state | The user continues where they were | The app must track all restorable state in JavaScript, which is best designed in from the start |

## Takeaways
- Attach `device.lost.then(...)` right after `requestDevice()`; never `await device.lost` in the main flow. [rule-candidate]
- In the handler, restart from `requestAdapter()` unless `info.reason === 'destroyed'`, and re-create every resource. [rule-candidate]
- Never treat a returned call or a `null` from `popErrorScope()` as proof that work was done; after a loss most calls appear to succeed. [rule-candidate]
- Keep restorable state in JavaScript, not only in GPU buffers.
- Never parse `info.message`.
- `destroy()` tests the handler's wiring, not a real loss; ending the browser's GPU process tests a real one.

## Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `webgpu/model/model-and-validation-deep-dive.md` — the deep dive this doc was distilled from.
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend. Probe P11 is the `destroy()` run. [^lab]
- `research/webgpu/lab-browsers-2026-12-16/README.md` — browser lab run of 2026-12-16 (`page/lab.js`, `server.mjs`, output in `out-*.json`): Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1, each once with a new profile, on Windows 11 x64 with Intel UHD Graphics (Direct3D 12). Probes D1 to D5 are the GPU-process crash. [^lab-browsers]
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, Candidate Recommendation Draft of 16 November 2026. Rank 1. Backs: lose the device, `GPUDeviceLostInfo` and its reasons, the `lost` promise, `destroy()`, behaviour after loss, adapter expiry, devices lost at creation, the recovery example, the watchdog and power-preference notes. [^spec]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, Draft Community Group Report of 14 December 2026. Rank 1. Backs: the definition and causes of device loss; Edge cases, the "stale" wording. [^explainer]
- [Error Handling design note (commit 2492935)](https://github.com/gpuweb/gpuweb/blob/24929350e82dd393c9f2c0be959083708a47153b/design/ErrorHandling.md) — gpuweb, undated. Rank 1. Backs: Edge cases, the two open conflicts. [^design-errors]
- [GPUDeviceLostInfo: reason property](https://developer.mozilla.org/en-US/docs/Web/API/GPUDeviceLostInfo/reason) — MDN Web Docs, 2025. Rank 3. Backs: Edge cases, the `undefined` claim. [^mdn-reason]
- [Running parallel computations on the GPU](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation) — Chrome for Developers, 2026. Rank 4. Backs: recovery exits; Edge cases, a new adapter after loss, several handlers, pops after a loss. [^chrome-gpgpu]
- [WebGPU Device Loss best practices](https://toji.dev/webgpu-best-practices/device-loss.html) — Brandon Jones (toji.dev), 2024. Rank 6. Backs: Edge cases and Trade-offs. [^toji-loss]

## Related
- `webgpu/model/adapter-device-and-queue.md` — adapter states and why recovery needs a new adapter.
- `webgpu/model/validation-timelines-and-errors.md` — error reporting on a live device.
- `webgpu/model/limits-and-features.md` — the `requestDevice()` outcomes, including the already-lost device.
- `webgpu/resources-and-pipelines/` — the resources to re-create, and canvas configuration.
- `webgpu/compute-and-performance/` — `mapAsync()` readback, which fails after a loss.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `threejs/`, `babylonjs/` — how libraries surface device loss.
