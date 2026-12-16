---
schema: knowledge-doc/v1
type: how-to
topic: webgpu/support
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Chrome's large-scene rendering guide as read on 2026-12-16", "three.js WebGPURenderer manual as read on 2026-12-16", "lab observation: npm webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12, 2026-12-16", "lab observation: Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1 on Windows 11 x64, Intel UHD Graphics, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, webgl2, feature-detection, fallback, navigator-gpu, requestadapter, requestdevice, secure-context, device-loss, error-scopes, threejs]
derived-from: [webgpu/support/support-and-webgl2-deep-dive.md]
ranked-sources: true
---

# Detect WebGPU support and fall back to WebGL 2 or a message

## Summary
**TL;DR:** WebGPU is usable only after four things in a row succeed: the page is in a secure context, `navigator.gpu` exists, `requestAdapter()` resolves to something other than `null`, and `requestDevice()` resolves to a device that is not already lost ✅[^spec]. Chrome's guide treats a failure at any of these, and any later failure of GPU setup or rendering, the same way: draw with WebGL 2 instead ✅[^chrome-scenes]. Take the canvas's WebGPU context last, because a canvas that has one can no longer give a WebGL 2 context ✅[^chrome-scenes].
**Use this when:** writing the start-up code of a page that prefers WebGPU; a page shows nothing on a browser without WebGPU; `requestAdapter()` gives `null` or `requestDevice()` rejects; the fallback renderer cannot get its context; deciding what to tell a user whose browser has no WebGPU.
**Not this doc:** which browser versions have WebGPU → `webgpu/support/browser-and-runtime-support.md`; what differs between the two APIs when writing the fallback renderer → `webgpu/support/webgpu-vs-webgl2.md`; the adapter, device and error model in depth → `webgpu/model/`.

## Goal & prerequisites
**End state:** one start-up function that returns either a working WebGPU renderer or a working fallback (a WebGL 2 renderer, or a message), never a blank canvas, and that switches to the fallback when the GPU fails later.

**You need:**
- A page served over HTTPS (HTTP over an encrypted connection; step 1).
- A `<canvas>` element, here `canvas`, that no code has asked for a context yet.
- A fallback: a WebGL 2 renderer, here `startWebGL2(canvas)`, or a function that shows a message, here `showMessage(text)`.

**Terms used below.** GPU = graphics processing unit. WebGPU and WebGL 2 are two browser APIs (application programming interfaces) for it.
- **Feature detection** is asking the browser whether a capability exists before using it, like trying a door handle before walking through. Example: `'gpu' in navigator`.
- A **fallback** is the second path the program takes when the first is unavailable, like the stairs next to a lift. Example: drawing the same scene with WebGL 2.
- A **secure context** is a page the browser treats as safely delivered; MDN (Mozilla Developer Network) Web Docs glosses it as HTTPS ✅[^mdn-webgpu]. Picture a sealed envelope as opposed to a postcard. Example: `https://example.org/app`.
- An **adapter** identifies an implementation of WebGPU on the system, and a **device** is the logical instantiation of an adapter, through which objects are created ✅[^spec]. Picture the adapter as a machine the browser offers and the device as your booked session on it. Example: `const device = await adapter.requestDevice()`.
- **Device loss** is the device becoming unusable while the page runs; when a device is lost or destroyed, it and all objects created on it become unusable ✅[^spec]. Picture a dropped phone call: you have to dial again. Example: `device.lost` resolving after a driver reset.
- An **error scope** collects the errors of the calls made between a push and a pop, like a `try` block whose result arrives later as a promise. Example: `device.pushErrorScope('validation')` … `await device.popErrorScope()`.

## Steps
1. **Serve the page in a secure context.** In the specification's interface definitions, `navigator.gpu`, the `GPU` interface and `GPUCanvasContext` are all marked `[SecureContext]` ✅[^spec], and MDN says the whole API is available only in a secure context ✅[^mdn-webgpu].
2. **Check that `navigator.gpu` exists.** The specification's own example starts with this test and stops when it fails ✅[^spec].
   ```js
   if (!('gpu' in navigator)) return fallback('no-webgpu');
   ```
3. **Request an adapter and treat `null` as "no WebGPU".** `requestAdapter()` resolves with `null` when the user agent (the browser) is unable to return an adapter or makes an implementation-defined choice not to ✅[^spec]. The `featureLevel` option defaults to `"core"`, and if the implementation or system does not support all of the capabilities in the requested feature level, `requestAdapter()` will return `null` ✅[^spec].
   ```js
   const adapter = await navigator.gpu.requestAdapter();
   if (!adapter) return fallback('no-adapter');
   ```
4. **Only if the renderer can live with a restricted subset, ask for compatibility mode.** Passing `featureLevel: "compatibility"` asks for an adapter that supports a restricted subset of the API, capable of running on older graphics APIs such as OpenGL ES 3.1 and Direct3D 11 ✅[^mdn-webgpu]. If the user agent does not choose to support that level, the request is treated as `"core"` ✅[^spec].
5. **Request the device from that adapter at once, inside `try`/`catch`.** `requestDevice()` rejects with a `TypeError` when a required feature is not among the adapter's features, and with an `OperationError` when the adapter is already "consumed" or a required limit is better than the adapter's ✅[^spec]. Chrome's guide treats a rejection like a `null` adapter: "use the fallback" ✅[^chrome-scenes]. Request only the optional features and limits the app uses ✅[^chrome-scenes]; the specification says applications should generally only request limits better than the defaults if they may actually require them ✅[^spec].
   ```js
   let device;
   try {
     device = await adapter.requestDevice();   // defaults: no optional features, default limits
   } catch (err) {
     return fallback('device-rejected', err);
   }
   ```
6. **Never keep the adapter.** Each adapter can create only one device, and adapters may expire at any time, so calling `requestAdapter()` again is always necessary before calling `requestDevice()` ✅[^spec]. Run steps 3 and 5 together every time a device is needed, including after a loss ✅[^chrome-scenes].
7. **Attach the loss handler before doing anything else with the device.** When the adapter has expired or the user agent otherwise cannot fulfill the request, `requestDevice()` still resolves, with a new device that has already been lost with reason `"unknown"` ✅[^spec]. `device.lost` is a promise created with the device that stays pending for the device's lifetime and resolves when the device is lost; the reason is `"unknown"` or `"destroyed"` ✅[^spec]. The specification's example gets a new device unless the reason is `"destroyed"` ✅[^spec]; Chrome's guide offers the fallback as the other choice ✅[^chrome-scenes].
   ```js
   device.lost.then((info) => {
     if (info.reason === 'destroyed') return;      // the app destroyed it on purpose
     if (current?.device === device) recoverOrFallBack(info);
   });
   ```
8. **Create pipelines, buffers and bind groups inside error scopes.** These are the GPU objects a renderer builds at start-up (see `webgpu/resources-and-pipelines/`). Most WebGPU calls do not throw: they report validation and out-of-memory errors to error scopes or to the device's `uncapturederror` event and return objects that are silently invalid ✅[^chrome-scenes]. `pushErrorScope()` starts capturing errors of one type, and `popErrorScope()` resolves to an error captured in the scope, or `null`: MDN says the first error captured ✅[^mdn-webgpu], while the specification says any one of the errors the scope observed ✅[^spec], so do not rely on which one comes back (`webgpu/compute-and-performance/debug-a-webgpu-page.md`, Troubleshooting). Scopes pop in reverse order ✅[^chrome-scenes].
   ```js
   device.pushErrorScope('out-of-memory');
   device.pushErrorScope('validation');
   const resources = buildResources(device);        // createBuffer, createBindGroup, ...
   const invalid = await device.popErrorScope();    // the 'validation' scope
   const noMemory = await device.popErrorScope();   // the 'out-of-memory' scope
   if (invalid || noMemory) return fallback('setup-failed', invalid ?? noMemory);
   ```
9. **Take the canvas's WebGPU context last.** Chrome's guide gets the context only after the pipelines, buffers and bind groups succeed, because a canvas that already has a WebGPU context returns `null` from `getContext('webgl2')` and `getContext('2d')`, so the fallback renderer cannot use it ✅[^chrome-scenes].
   ```js
   const context = canvas.getContext('webgpu');
   context.configure({ device, format: navigator.gpu.getPreferredCanvasFormat() });
   current = { device, context, resources };
   ```
10. **Catch what escapes the scopes.** An error that escapes every scope is reported to the `uncapturederror` event ✅[^chrome-scenes]. Around each frame or run, wrap `encoder.finish()` and `submit()` in a `'validation'` scope, because an invalid command buffer is dropped without an exception ✅[^chrome-scenes].
    ```js
    device.addEventListener('uncapturederror', () => {
      if (current?.device === device) fallback('uncaptured-error');
    });
    ```
11. **Write `fallback()` so it can run at any point, more than once.** One failure can trigger several of the handlers above, so the guide reacts only while the device is still the active one and makes the switch safe to call more than once ✅[^chrome-scenes]. To switch a canvas that already has a WebGPU context to the fallback renderer, replace it with a new `<canvas>` element ✅[^chrome-scenes].
    ```js
    function fallback(reason, detail) {
      if (usingFallback) return;
      usingFallback = true;
      const old = current; current = null;
      old?.device.destroy();
      if (old) canvas = swapForNewCanvas(canvas);     // the old one is tied to WebGPU
      if (!startWebGL2(canvas)) showMessage(messageFor(reason));
    }
    ```
12. **Decide what the WebGL 2 path draws.** Chrome's rule: when `'gpu' in navigator` is false, `requestAdapter()` resolves to `null`, or GPU setup or rendering fails, draw the scene with WebGL 2 ✅[^chrome-scenes]. What that loses depends on the scene: WebGL 2 has no compute shaders or indirect draws, so culling moves to the CPU (central processing unit), and instance data is updated in JavaScript and uploaded every frame or computed with transform feedback ✅[^chrome-scenes].
13. **With no fallback renderer, say so.** The specification's example reports "User agent doesn't support WebGPU." when `navigator.gpu` is missing and "No WebGPU adapters found." when the adapter is `null`, as two separate cases ✅[^spec]; MDN's sample throws an error with its own text for each ✅[^mdn-webgpu]. Keep the two cases apart in `messageFor(reason)`: the first is about the browser, the second about this machine or its settings.
14. **Or let an engine do steps 2 to 12.** Chrome's guide names Babylon.js, PixiJS, PlayCanvas and Three.js as engines that render with WebGL 2 when WebGPU is not available ✅[^chrome-scenes]. The three.js manual says `WebGPURenderer` can automatically fall back to a WebGL 2 backend when a device or browser does not support WebGPU ✅[^threejs].

## Verify
- Steps 2 to 11, assembled into one page, behaved as written in one lab run in Chrome 159, Edge 159 and Firefox 162: the WebGPU path started; once the context was taken, `getContext('webgl2')` and `getContext('2d')` returned `null`; a required feature the adapter lacked, and an unknown feature name, made `requestDevice()` reject with `TypeError`; an invalid `createBuffer()` came back from `popErrorScope()` as a `GPUValidationError`; each of these ended in the WebGL 2 fallback; and `fallback()` called after the context was taken destroyed the device (reason `"destroyed"`, which step 7's handler ignored), replaced the canvas, started WebGL 2 on the new one, and did nothing when called again ✅[^lab-browsers].
- In a browser and platform that `webgpu/support/browser-and-runtime-support.md` lists as on by default, run `'gpu' in navigator` and `await navigator.gpu.requestAdapter()` in the console of the HTTPS page. Expected: `true`, and an object, not `null`.
- Open the page where WebGPU is unavailable or `requestAdapter()` resolves to `null`. Expected, from the guide's checklist: the scene renders with the fallback renderer ✅[^chrome-scenes].
- Make `requestDevice()` or pipeline creation fail, for example by requiring a feature the adapter lacks. Expected: the page shows the fallback renderer instead of staying in a loading state ✅[^chrome-scenes].
- Call `device.destroy()` on the live device. Expected: `device.lost` resolves with `reason` `"destroyed"` ✅[^spec], and the handler of step 7 does nothing. In one lab run of Dawn under Node.js this is what happened, and a later `createBuffer()` neither threw nor raised `uncapturederror` ✅[^lab].
- Call `adapter.requestDevice()` a second time on the same adapter. Expected: a rejection. In the same lab run it rejected with an `OperationError` naming the adapter as "consumed" ✅[^lab], and so it did in the three browsers ✅[^lab-browsers].
- Only with step 4: `device.features.has("core-features-and-limits")`. Expected: `true` on core WebGPU; MDN gives this test to tell core from compatibility mode ✅[^mdn-webgpu].
- Only with three.js: construct the renderer with `forceWebGL: true`. Expected: the WebGL 2 backend is used, which the manual offers for testing ✅[^threejs].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `navigator.gpu` is `undefined` on a page that works elsewhere | The page is not in a secure context ✅[^spec], or the browser, OS (operating system) and GPU combination does not have WebGPU on by default | Serve over HTTPS (step 1); check the combination in `webgpu/support/browser-and-runtime-support.md` |
| MDN's banner says secure contexts only "in some or all supporting browsers" | The banner is qualified, while the same page's security section says the whole API is available only in a secure context ✅[^mdn-webgpu]; the specification marks `navigator.gpu` `[SecureContext]` with no condition ✅[^spec] | Follow the specification: always serve over HTTPS |
| `navigator.gpu` exists but `requestAdapter()` gives `null` | One practitioner's guide says this "is not necessarily unusual": incompatible hardware, browser configuration, or WebGPU support still being developed for several major browsers and OSes ✅[^toji] | Take the fallback (step 3). The same guide advises against asking such users to restart: fall back to a non-WebGPU path or tell them WebGPU is not supported ✅[^toji] |
| `requestAdapter()` gives `null` only after a device loss | The OS or the browser has decided further use of the GPU is not allowed; in Chrome, a second GPU-process crash within two minutes stops that page getting a new adapter until it is refreshed, and three within two minutes block all pages until two minutes pass or the browser restarts ✅[^toji]. In one lab run, a second GPU-process crash about 5 seconds after the first left `requestAdapter()` returning `null` in Chrome and Edge 159, and one 50 seconds after the first did the same in Firefox 162 ✅[^lab-browsers] | Fall back; in this case the guide suggests recommending a browser or device restart ✅[^toji] |
| `requestDevice()` rejects with `TypeError` | A name in `requiredFeatures` is not in the adapter's features; it is the same error as for a feature name the browser does not know at all ✅[^spec] | Check `adapter.features.has(name)` first and leave the feature out when it is missing |
| `requestDevice()` rejects with `OperationError` | The adapter was already used to create a device, or a required limit is better than the adapter's ✅[^spec] | Request a new adapter for each device (step 6); cap each limit at `adapter.limits[name]` |
| The device arrives already lost | The adapter had expired, or the request could not be fulfilled ✅[^spec]. The practitioner's guide reads this as likely a temporary internal failure, since getting an adapter shows the browser and hardware are WebGPU-capable ✅[^toji]. Browsers differ here: in one lab run, `requestDevice()` on an adapter requested before a GPU-process crash gave such a device in Firefox 162, but was rejected with an `OperationError` in Chrome and Edge 159 ✅[^lab-browsers] | Request a new adapter and device once more, with `requestDevice()` inside `try`/`catch` (step 5) so that both outcomes reach the same path; if that fails too, fall back |
| `getContext('webgl2')` returns `null` in the fallback | The canvas already has a WebGPU context ✅[^chrome-scenes] | Take the WebGPU context last (step 9); replace the canvas element before starting WebGL 2 (step 11) |
| Setup "succeeds" but nothing is drawn and nothing is thrown | Calls return silently invalid objects; an invalid `submit()` is dropped, and `mapAsync()` can still resolve with stale or zeroed data ✅[^chrome-scenes]. In one lab run of Dawn, `createBuffer()` with an invalid usage returned a `GPUBuffer` and the error came out of `popErrorScope()` ✅[^lab] | Wrap creation and each run in error scopes (steps 8 and 10) |
| The canvas goes black or freezes on its last frame, or a compute-only page just stops | The device was lost and nothing handles it; driver crashes, extreme resource pressure, very long shaders and driver updates can all cause a loss ✅[^toji] | Step 7: recover with a new adapter and device, re-creating every resource ✅[^mdn-lost], or fall back |
| The program hangs right after `await device.lost` | The promise stays pending while the device lives, so awaiting it blocks forever in the normal case ✅[^toji] | Attach a `then` callback instead (step 7) |
| Loss handling passes a `destroy()` test but fails in the field | `destroy()` unmaps mapped buffers while a real loss does not, and a new device is always available after `destroy()` while a real loss may prevent it ✅[^toji] | Also test a real GPU-process crash; in Chrome the guide's way is opening `about:gpucrash` in another tab ✅[^toji]. Ending the browser's GPU process from outside also works: in one lab run it resolved `device.lost` with reason `"unknown"` in Chrome 159, Edge 159 and Firefox 162, and a new adapter and device then worked ✅[^lab-browsers] |
| Old tutorial code calls `navigator.gpu.getPreferredFormat(adapter)` | One lesson still shows that call ✅[^webgpufund]; the specification's method is `getPreferredCanvasFormat()`, with no argument ✅[^spec] | Use `navigator.gpu.getPreferredCanvasFormat()` (step 9) |
| Under Node.js, `navigator.gpu` is missing | Nothing has created it: the usage shown for the package `webgpu` on npm (the Node.js package registry) builds the `navigator` object itself from the package's `create()`, and the package has no way to render to an `HTMLCanvasElement` ✅[^node-webgpu] | `const navigator = { gpu: create([]) }` from the package; render to textures and read them back ✅[^node-webgpu] |
| Under Node.js the process never exits | A global reference to the object `create()` returned keeps GPU code running in the background ✅[^node-webgpu] | Remove the reference, for example `delete globalThis.navigator.gpu` ✅[^node-webgpu] |
| Under Bun, `navigator.gpu` is `undefined` | A pull request closed unmerged on 4 December 2026 states that Bun has no `navigator.gpu` ✅[^bun-pr] | Test `typeof navigator.gpu` in the Bun version in use; see the runtimes table of `webgpu/support/browser-and-runtime-support.md` |
| A three.js app with custom shaders breaks under `WebGPURenderer` | Custom materials based on `ShaderMaterial`, `RawShaderMaterial` and `onBeforeCompile()` changes are not supported in `WebGPURenderer`; they must be ported to node materials and TSL (three.js shading language) ✅[^threejs] | Port those materials, or stay on `WebGLRenderer` for that app |

## Rollback
- **Back to WebGL 2 at run time:** call `fallback()`; a canvas that already has a WebGPU context must be replaced with a new `<canvas>` element before the WebGL 2 renderer can use it ✅[^chrome-scenes].
- **Back to WebGL 2 for a release:** skip steps 2 to 11 behind a switch and start the WebGL 2 renderer directly. With three.js, the `forceWebGL` parameter excludes WebGPU and uses the WebGL 2 backend ✅[^threejs].

## Takeaways
- Treat "no `navigator.gpu`", a `null` adapter, a rejected `requestDevice()` and a failed setup as one outcome: take the fallback. [rule-candidate]
- Request a new adapter immediately before every `requestDevice()`; never store an adapter. [rule-candidate]
- Take the canvas's WebGPU context only after device and resource creation succeeded, and replace the canvas element before handing it to WebGL 2. [rule-candidate]
- Attach `device.lost.then(...)` as soon as the device exists; never `await` it.
- Keep "browser has no WebGPU" and "no adapter on this machine" as separate messages.

## Verification status
- Verified: 79 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `webgpu/support/support-and-webgl2-deep-dive.md` — the deep dive this doc was distilled from.
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend. Probes P1 (an invalid descriptor does not throw), P11 (after `device.destroy()`) and P12 (a second `requestDevice()` on one adapter). [^lab]
- `research/webgpu/lab-browsers-2026-12-16/README.md` — browser lab run of 2026-12-16 (`page/lab.js`, `server.mjs`, output in `out-*.json`): Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1, each once with a new profile, on Windows 11 x64 with Intel UHD Graphics (Direct3D 12). Probes F1 to F8 (this how-to's code) and D1 to D5 (a real GPU-process crash). [^lab-browsers]
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: secure context, `requestAdapter()` and `requestDevice()` outcomes, adapter expiry, `device.lost`, the example's messages. [^spec]
- [dawn-gpu/node-webgpu](https://github.com/dawn-gpu/node-webgpu) — Dawn project, living. Rank 1. Backs: the Node.js rows of Troubleshooting. [^node-webgpu]
- [WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) — three.js, living. Rank 1. Backs: the automatic WebGL 2 backend, `forceWebGL`, unsupported custom materials. [^threejs]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, living. Rank 3. Backs: secure context, compatibility mode, error scopes, the detection sample. [^mdn-webgpu]
- [GPUDevice: lost property](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/lost) — MDN Web Docs, living. Rank 3. Backs: re-creating resources on a new device. [^mdn-lost]
- [Render large scenes](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/large-scene-rendering) — Chrome for Developers, living. Rank 4. Backs: the fallback rule, context ordering, error scopes, the checklist, what the fallback loses. [^chrome-scenes]
- [WebGPU from WebGL](https://webgpufundamentals.org/webgpu/lessons/webgpu-from-webgl.html) — WebGPU Fundamentals, living. Rank 6. Backs: the old method name in tutorial code. [^webgpufund]
- [WebGPU Device Loss best practices](https://toji.dev/webgpu-best-practices/device-loss) — Toji.dev, living. Rank 6. Backs: null adapters, what users see on a loss, Chrome's crash limits, testing with `destroy()`. [^toji]
- [Add WebGPU (navigator.gpu) on wgpu-core, oven-sh/bun #42768](https://github.com/oven-sh/bun/pull/42768) — Bun contributors, 2026. Rank 6. Backs: Bun having no `navigator.gpu`. [^bun-pr]

## Related
- `webgpu/support/browser-and-runtime-support.md` — where detection is expected to succeed, per browser, OS and GPU.
- `webgpu/support/webgpu-vs-webgl2.md` — the differences the fallback renderer has to bridge.
- `webgpu/model/` — adapters, devices, limits, error scopes and device loss in depth.
- `webgpu/resources-and-pipelines/` — the pipelines, buffers and bind groups of step 8, and configuring the canvas.
- `webgpu/compute-and-performance/` — the compute work that has no WebGL 2 equivalent.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `deno/fundamentals/web-platform-apis.md` — `navigator.gpu` in Deno.
- `threejs/`, `babylonjs/` — engines that detect and fall back for you.
