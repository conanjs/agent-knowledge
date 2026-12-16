---
schema: knowledge-doc/v1
type: how-to
topic: webgpu/compute-and-performance
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Chrome 113+ on ChromeOS, macOS and Windows; Chrome 121+ on Android", "WebGPU Inspector browser extension (README as read on 2026-12-16)", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, debugging, labels, debug-groups, error-scopes, uncapturederror, getcompilationinfo, chrome-gpu, webgpu-inspector, troubleshooting]
derived-from: [webgpu/compute-and-performance/compute-performance-and-debugging-deep-dive.md]
ranked-sources: true
---

# Debug a WebGPU page

## Summary
**TL;DR:** Most WebGPU calls do not throw, so a broken page usually shows nothing, a blank canvas or stale data. Make the errors visible in a fixed order: confirm the browser runs WebGPU on hardware, label every object, listen for uncaptured errors, wrap suspect work in error scopes, read the shader compiler's messages, create pipelines with the async methods, mark commands with debug groups, and then look at the live objects with the WebGPU Inspector extension.
**Use this when:** a WebGPU page draws nothing, computes wrong or old values, or fails without a message; an error message does not say which object or call it is about; `requestAdapter()` returns `null`, or WebGPU runs slower than expected in Chrome.
**Not this doc:** how validation and error scopes work as a mechanism → `webgpu/model/validation-timelines-and-errors.md`; recovering from device loss → `webgpu/model/device-loss-and-recovery.md`; measuring where time goes → `webgpu/compute-and-performance/performance.md`.

## Goal & prerequisites
**End state:** every failure of the page's WebGPU code reaches you as a message that names the object and the group of calls involved, and you can inspect the GPU (graphics processing unit) objects and commands of a running page.

**You need:**
- The page's source, and a `GPUDevice` named `device` in it.
- Chrome 113 or later on ChromeOS, macOS or Windows, or Chrome 121 or later on Android, and a page served from a secure context, for example `https:` ✅[^chrome-trouble].
- For step 9, the WebGPU Inspector extension, which its README offers from the Chrome Web Store and the Firefox Add-Ons Store ✅[^inspector].

**Terms used below.**
- A **validation error** is the device's report that an operation did not satisfy all validation requirements; the specification says it always indicates an application error ✅[^spec]. Think of a form returned by a clerk with "field 3 is wrong", except that it is posted to you later instead of being handed back at the counter. Example: creating a buffer whose usage is `MAP_READ | MAP_WRITE`.
- A **GPU error scope** captures the errors generated while it is current, typically for debugging or to make an operation more fault tolerant ✅[^spec]. Think of a net held under a stretch of calls: whatever falls during that stretch lands in the net. Example: `device.pushErrorScope('validation')` ... `await device.popErrorScope()`.
- A **label** is a developer-provided string on a WebGPU object, used in an implementation-defined way, for example shown in `GPUError` messages, console warnings and browser developer tools ✅[^spec]. Think of a name tag. Example: `device.createBuffer({ label: 'particles.positions', ... })`.
- A **debug group** is a labeled, nestable stretch of recorded commands ✅[^spec], like a chapter heading in a log. Example: `pass.pushDebugGroup('shadow casters')`.

## Steps
1. **Confirm that Chrome runs WebGPU on hardware.** Open `chrome://gpu` and make sure it reads "WebGPU: Hardware accelerated"; if it reads "WebGPU: Software only, hardware acceleration unavailable", the GPU drivers may need an update ✅[^chrome-trouble].
2. **Label every object you create.** Every WebGPU object has a read-write `label` attribute, and every creation descriptor has a `label` member that sets its initial value ✅[^explainer].
   ```js
   const pipeline = await device.createComputePipelineAsync({
     label: 'sim.step.pipeline',
     layout: 'auto',
     compute: { module, entryPoint: 'main' },
   });
   ```
3. **Listen for errors that no scope caught.** When an error has no matching error scope, the user agent (the browser) may fire an `uncapturederror` event on the device; after dispatching it, user agents should surface the error to developers, for example as a warning in the developer console, unless `preventDefault()` was called on the event ✅[^spec].
   ```js
   device.addEventListener('uncapturederror', (event) => {
     console.error('WebGPU uncaptured error:', event.error.message);
   });
   ```
4. **Wrap the suspect work in an error scope.** `pushErrorScope(filter)` takes one of `"validation"`, `"out-of-memory"` and `"internal"`, and `popErrorScope()` returns a Promise for a `GPUError` or `null` ✅[^spec]. An error goes to the innermost scope on the stack whose filter matches its type ✅[^spec]. For a compute or render run, Chrome's guide wraps the encoder's `finish()` and the `submit()` in a `'validation'` scope, because invalid encoder commands are reported when the encoder finishes ✅[^chrome-guide].
   ```js
   device.pushErrorScope('validation');
   const encoder = device.createCommandEncoder({ label: 'sim.step.encoder' });
   // ... record the pass ...
   device.queue.submit([encoder.finish()]);
   const error = await device.popErrorScope();
   if (error) console.error(error.message);
   ```
5. **Narrow the scope until one call is left.** Error scopes do not identify which command failed ✅[^spec]. Split the wrapped work into smaller scopes, pushing and popping around fewer calls each time; scopes pop in reverse order of pushing ✅[^chrome-guide].
6. **Read the shader compiler's messages.** `shaderModule.getCompilationInfo()` returns any messages generated during the module's compilation ✅[^spec]. Each message has a `message`, a `type`, a `lineNum` and a `linePos`; a `type` of `"error"` corresponds to a shader-creation error, and `lineNum` is one-based, or 0 when the message does not correspond to a specific point in the code ✅[^spec]. This is where the detail is: user agents should not include detailed compiler error messages or shader text in the validation errors of shader module creation ✅[^spec].
   ```js
   const info = await module.getCompilationInfo();
   for (const m of info.messages) console.log(m.type, `${m.lineNum}:${m.linePos}`, m.message);
   ```
7. **Create pipelines with the async methods and catch the rejection.** If pipeline creation fails, the Promise from `createComputePipelineAsync()` or `createRenderPipelineAsync()` rejects with a `GPUPipelineError` ✅[^spec], whose `reason` is `"validation"` or `"internal"` ✅[^spec].
   ```js
   try {
     await device.createComputePipelineAsync(descriptor);
   } catch (e) {
     console.error(e.reason, e.message);
   }
   ```
8. **Mark groups of commands.** `pushDebugGroup(groupLabel)` and `popDebugGroup()` nestably mark off a stretch of commands, and `insertDebugMarker(markerLabel)` marks one point ✅[^explainer]. Groups must be well-balanced; like object labels they have no required behaviour, but may be shown in error messages and browser developer tools ✅[^spec].
   ```js
   pass.pushDebugGroup('sim.step');
   pass.setPipeline(pipeline);
   pass.dispatchWorkgroups(16);
   pass.popDebugGroup();
   ```
9. **Inspect the running page with WebGPU Inspector.** With the extension enabled, the browser's developer tools show a WebGPU Inspector tab ✅[^inspector]. It has three tools ✅[^inspector]:
   - **Inspect**: a live view of every GPU object on the page, with frame-time plots (CPU submit and GPU time, where CPU is the central processing unit), detection of whether a frame is CPU- or GPU-bound, and live shader editing.
   - **Capture**: the GPU commands used to render one frame, with buffer data and render state, including the storage and uniform buffers used for draw and dispatch calls, and interactive shader debugging.
   - **Record**: all GPU commands and data of a set of frames, as a self-contained HTML or binary file that can play back the render or be attached to a bug report.
10. **If the page is correct but slow,** measure before changing code: time passes with timestamp queries as `webgpu/compute-and-performance/performance.md` describes. In Chrome, the "WebGPU Developer Features" flag at `chrome://flags/#enable-webgpu-developer-features` disables the 100 microsecond quantization of timestamp queries during development ✅[^chrome-121].

## Verify
- `chrome://gpu`. Expected: the line "WebGPU: Hardware accelerated" ✅[^chrome-trouble].
- Wrap a run that you believe is correct in a `'validation'` scope and log `await device.popErrorScope()`. Expected: `null`, the value the Promise resolves to when the scope observed no error ✅[^spec].
- Plant a known error to prove the net works: inside a `'validation'` scope, call `device.createBuffer({ size: 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.MAP_WRITE })`. Expected: no exception, and `popErrorScope()` resolves to an error object, because a usage that contains `MAP_READ` together with any flag other than `COPY_DST` generates a validation error and an invalid buffer ✅[^spec]. Remove the planted call afterwards.
- For a shader that should compile, log `(await module.getCompilationInfo()).messages.filter((m) => m.type === 'error').length`. Expected: `0`.
- Open the WebGPU Inspector tab and start Inspect. Expected: the page's GPU objects appear in its live view, since Inspect is described as a live view of every GPU object on the page ✅[^inspector].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Readback returns old or zeroed values and nothing threw | Most WebGPU calls do not throw: they report validation and out-of-memory errors to error scopes or to the `uncapturederror` event and return objects that are silently invalid; an invalid submit is dropped, and `mapAsync()` can still resolve with stale or zeroed data ✅[^chrome-guide]. In a report against vgpu 0.4.0 (a WebGPU library for Node.js), a compute pipeline that failed validation was never reported to JavaScript, and the program read back `1.5` where `42` was expected ✅[^vgpu] | Steps 3, 4 and 7 |
| A chain of messages saying an object "is invalid due to a previous error" | MDN (Mozilla Developer Network) Web Docs calls WebGPU errors "contagious": a call that relies on the return value of an invalidated call is marked invalid too ✅[^mdn]. In the vgpu report, after the pipeline labeled `"compute.pipeline"` failed, Dawn reported `SetPipeline` on `"compute.pass"` and then the command buffer from `"compute.encoder"` as invalid ✅[^vgpu] | Fix the first error in the chain; the labels (step 2) show where it starts |
| A shader with a syntax or type error does not throw | In one lab run (the package `webgpu` 0.6.2 from npm, the Node.js package registry; Dawn on Direct3D 12, Node.js 24.22.1), `createShaderModule()` with bad WGSL (WebGPU Shading Language) code did not throw; `getCompilationInfo()` gave one `error` message at line 3, column 7, and the error scope held a `GPUValidationError` ✅[^lab] | Step 6 |
| An invalid descriptor does not throw | In the same lab run, `createBuffer` with `MAP_READ \| MAP_WRITE` returned a `GPUBuffer`, and `popErrorScope()` resolved with a `GPUValidationError`; with no error scope, one `uncapturederror` event fired on the device ✅[^lab] | Steps 3 and 4 |
| A pipeline creation error never reaches the error scope or `uncapturederror` | With the async methods, a failure rejects the Promise and no `GPUError` is dispatched to the device ✅[^spec] | Catch the rejection (step 7) |
| `popErrorScope()` returns one error although several calls failed ⚖️ open conflict | The specification (Rank 1): the Promise resolves to any one of the errors the scope observed, and when one error caused another, the caused one should not be the one selected ✅[^spec]. The WebGPU Explainer (Rank 1): it resolves to the first error captured, and each scope stores only one error and silently ignores the others ✅[^explainer]. MDN (Rank 3) also says the first error captured ✅[^mdn], which does not settle a tie between two Rank 1 sources | Do not write code that depends on which error comes back; narrow the scope (step 5) |
| `popErrorScope()` rejects with `OperationError` | The error scope stack is empty ✅[^spec] | Pair every pop with a push |
| `popErrorScope()` resolves to `null` although the run produced nothing | The device is lost: the Promise then resolves with `null` ✅[^spec], and `mapAsync()` rejects ✅[^chrome-guide] | Watch `device.lost`; see `webgpu/model/device-loss-and-recovery.md` |
| Fewer `uncapturederror` events than errors | The user agent may throttle or limit the number of these events a device can raise ✅[^spec] | Use error scopes for the code under test |
| The device is lost while a shader runs | The device may become lost if shader execution does not end in a reasonable amount of time, as determined by the user agent ✅[^spec] | Shorten the work per dispatch |
| A validation error on one machine but not on another | Validation errors are expected to fail the same way across all devices, assuming the same features and limits are in use ✅[^spec]. In the vgpu report the difference was a limit: `@workgroup_size(256)` against a device created with a maximum of 128 ✅[^vgpu] | Compare `device.limits` and `device.features`; see `webgpu/compute-and-performance/compute-shaders.md` |
| `navigator.gpu` is missing | The Chrome version is below 113 (121 on Android), or the page is not in a secure context ✅[^chrome-trouble] | Update Chrome; serve over `https:` |
| `requestAdapter()` resolves to `null` in Chrome | Chrome's page lists, among the reasons to check in order: WebGPU is not supported on the platform yet, or the GPU hardware has been blocklisted, shown in `chrome://gpu` as "WebGPU has been disabled via blocklist or the command line" ✅[^chrome-trouble] | For local testing, `chrome://flags/#enable-unsafe-webgpu` enables WebGPU on an unsupported platform and disables the WebGPU adapters blocklist; Linux also needs `chrome://flags/#enable-vulkan` ✅[^chrome-trouble] |
| WebGPU is slower than WebGL in Chrome | `chrome://gpu` reads "WebGPU: Software only, hardware acceleration unavailable" ✅[^chrome-trouble] | Update the GPU drivers (step 1) |
| On a Windows laptop, `powerPreference` changes nothing | Chrome on Windows uses the same adapter it allocated for its other workloads, so the option has no impact ✅[^chrome-trouble] | `chrome://flags/#force-high-performance-gpu` forces the high-performance GPU if available ✅[^chrome-trouble] |
| The WebGPU Inspector tab is missing | Sometimes the browser does not load the extension ✅[^inspector] | Close the developer tools window and open it again ✅[^inspector] |
| Inspect, Capture or Record does nothing | Sometimes the extension's script is not injected into the page properly ✅[^inspector] | Refresh the page ✅[^inspector] |
| Inspect runs but Capture records nothing | Some pages do not update when they do not have focus ✅[^inspector] | Select the page so that it has focus ✅[^inspector] |
| Automatic injection does not work, for example with workers inside iframes | The README names workers inside iframes as a case that causes trouble for automatic injection ✅[^inspector] | Include `webgpu_inspector.js` in the page before any code that uses WebGPU. To view what it records through the DevTools panel, the panel must then be open when the page is loaded (refreshing may be necessary), so that it receives all WebGPU data from the beginning; the Local Capture API needs no panel ✅[^inspector] |

## Takeaways
- Give every WebGPU object a label; error messages and tools can then name it. [rule-candidate]
- Never treat "nothing threw" as success: check an error scope or a rejection before using a result. [rule-candidate]
- Register one `uncapturederror` listener per device, and use error scopes around the code under test.
- Read `getCompilationInfo()` for shader problems; the validation error deliberately carries little detail.
- Create pipelines with the async methods so that a failure is a rejected Promise with a `reason`.
- Do not depend on which of several errors `popErrorScope()` returns.

## Verification status
- Verified: 59 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend. Probes P1 and P2 (an invalid descriptor, with and without an error scope) and P3 (a WGSL compile error). Observations of one implementation on one machine; a browser may word its messages differently. [^lab]
- `webgpu/compute-and-performance/compute-performance-and-debugging-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: labels, debug groups, error scopes, uncaptured errors, compilation info, async pipeline errors. [^spec]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, 2026. Rank 1. Backs: Steps 2 and 8; the explainer's side of the `popErrorScope()` conflict. [^explainer]
- [WebGPU: Troubleshooting tips and fixes](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips) — Chrome for Developers, 2025. Rank 1. Backs: Chrome versions, `chrome://gpu`, Chrome flags, the Windows adapter limitation. [^chrome-trouble]
- [What's New in WebGPU (Chrome 121)](https://developer.chrome.com/blog/new-in-webgpu-121?hl=en) — Chrome for Developers, 2024. Rank 1. Backs: Step 10, the developer-features flag and timestamp quantization. [^chrome-121]
- [webgpu_inspector: Inspection debugger for WebGPU](https://github.com/brendan-duncan/webgpu_inspector) — WebGPU Inspector project, 2026. Rank 1. Backs: Step 9 and the Inspector rows of Troubleshooting. [^inspector]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, living. Rank 3. Backs: Troubleshooting, "contagious" errors and MDN's description of `popErrorScope()`. [^mdn]
- [Running parallel computations on the GPU](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation) — Chrome for Developers, 2026. Rank 4. Backs: Steps 4 and 5; calls that do not throw. [^chrome-guide]
- [compute(): pipeline-creation validation failure is never surfaced to JS (vgpu issue 416)](https://github.com/vercel-labs/vgpu/issues/416) — GitHub issue, 2026. Rank 6. Backs: Troubleshooting, stale readback, the error cascade, the limit difference. [^vgpu]

## Related
- `webgpu/model/validation-timelines-and-errors.md` — why errors arrive late and how error scopes work.
- `webgpu/model/device-loss-and-recovery.md` — what to do when `device.lost` resolves.
- `webgpu/compute-and-performance/compute-shaders.md` — workgroup sizes, dispatch counts and their limits.
- `webgpu/compute-and-performance/buffer-upload-and-readback-paths.md` — which buffer calls throw and which report a validation error.
- `webgpu/compute-and-performance/performance.md` — timestamp queries and what their numbers mean.
- `webgpu/resources-and-pipelines/` — the objects being labeled and inspected.
- `webgpu/wgsl/` — the shader compiler's errors and how to read them.
- `webgpu/support/` — which browsers and versions run WebGPU at all.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- [Profiling and flame graphs](../../performance/measurement/profiling-and-flame-graphs.md) — profiling the JavaScript side of the page.
- `threejs/`, `babylonjs/` — engines built on WebGPU, whose pages can be debugged the same way.
