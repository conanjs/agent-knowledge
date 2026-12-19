---
schema: deep-dive/v1
topic: webgpu/model
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "WebGPU Explainer, Draft Community Group Report, 14 December 2026", "Chrome 113 and later; Chrome 140 for the adapter-reuse rejection", "sources read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: webgpu/model/adapter-device-and-queue.md, on: 2026-12-16 }
  - { path: webgpu/model/limits-and-features.md, on: 2026-12-16 }
  - { path: webgpu/model/validation-timelines-and-errors.md, on: 2026-12-16 }
  - { path: webgpu/model/device-loss-and-recovery.md, on: 2026-12-16 }
tags: [webgpu, gpu, adapter, device, queue, limits, features, timelines, validation, security, error-scopes, uncapturederror, device-loss, direct3d-12, metal, vulkan]
ranked-sources: true
---

# WebGPU's device model: adapters, devices, timelines, validation and errors

## Summary
**TL;DR:** WebGPU gives a page a GPU (graphics processing unit) through three objects: an adapter (one WebGPU implementation on the system), a device (a logical connection made from one adapter, with a fixed set of features and limits) and the device's queue (which runs submitted work). Every call is validated against the device, not the hardware, because the page is untrusted. Validation runs asynchronously on a "device timeline", so most mistakes do not throw: they make the returned object invalid, the invalidity spreads to everything built from it, and the error arrives later through an error scope or the `uncapturederror` event. A device can be lost at any time; its `lost` promise is the signal, and recovery means a new adapter and a new device.
**Use this when:** writing WebGPU start-up code (adapter, device, features, limits); deciding how to catch and report GPU errors; handling device loss; explaining why a WebGPU call "did nothing" without an exception; reasoning about how a browser runs WebGPU on Direct3D 12, Metal or Vulkan; reviewing WebGPU code for portability or fingerprinting concerns.
**Depth:** the adapter, device and queue model and its capability negotiation; the content, device and queue timelines; validation and contagious invalidity; the security and privacy design; error scopes, `uncapturederror` and device loss, with their algorithms; how Chrome's Dawn library maps the API onto native APIs; worked code from the spec and Chrome; the rules with their modal verbs; the misconceptions, each refuted; and the points where sources disagree. Out of scope: buffers, textures and pipelines in detail, WGSL (WebGPU Shading Language), performance, and browser support tables.

## 1. Mental model

### The problem

Native GPU APIs (application programming interfaces) generally guarantee no outcome when their valid-usage rules are broken (the spec's example is Vulkan's `vkCreateDescriptorSetLayout`), and the spec warns that this "undefined behavior" can be exploited to access memory the attacker does not own or to make the driver execute arbitrary code ✅[^spec]. A web page is untrusted code. The spec calls WebGPU's security requirements "the same as ever for the web" and "non-negotiable", and its general approach is to validate every command strictly before it reaches the GPU, so that a page can only work with its own data ✅[^spec].

### The thesis

- The spec says WebGPU is designed from the ground up to map efficiently to post-2014 native GPU APIs; it sees physical GPU hardware as `GPUAdapter`s, connects to one through a `GPUDevice` that manages resources, and executes commands through the device's `GPUQueue`s ✅[^spec].
- Browsers run the GPU driver in a GPU process that is less sandboxed than content processes and typically shared between origins, so that process must validate every message; to avoid validating twice, WebGPU lets JavaScript calls be forwarded straight to the GPU process and validated there ✅[^explainer].
- The consequence is the shape of the whole API: calls return objects at once, the checks happen later on another timeline, and errors come back as values, not exceptions (§3.4, §3.5).

### An analogy

A bank counter: you hand in a slip and get a numbered ticket back at once (the returned object). The back office checks the slip later (the device timeline). A bad slip voids its ticket, and every later slip that quotes a void ticket is voided too ("contagious invalidity"). You learn about it from a letter (an error scope or the `uncapturederror` event), never from a shout at the counter (an exception). If the bank closes the account (device loss), every ticket from it is worthless, and you open a new account at the front desk (a new adapter, then a new device).

### Scope

The object model and its capabilities, the timelines, validation, the security and privacy design, errors and device loss. Buffers, textures and pipelines appear only as examples of objects that can be invalid or lost.

## 2. Concept architecture

| Part | What it is |
|---|---|
| Adapter (`GPUAdapter`, from `navigator.gpu.requestAdapter()`) | Identifies one WebGPU implementation on the system: an instance of the platform's compute or rendering functionality, and of the browser's WebGPU implementation on top of it ✅[^spec] |
| Device (`GPUDevice`) | The logical instantiation of an adapter, through which internal objects are created; it is the exclusive owner of those objects, so when it is lost or destroyed, it and every object created on it, directly or indirectly, become unusable ✅[^spec] |
| Queue (`GPUQueue`) | `device.queue` is the device's primary queue; its `submit()` schedules command buffers for execution by the GPU ✅[^spec] |
| Capability | Either a feature (a set of optional functionality not supported on all implementations) or a limit (a numeric limit on the use of WebGPU on a device) ✅[^spec] |
| WebGPU object, valid or invalid | A JavaScript-facing interface plus an internal object that holds its state on the device timeline; internal objects are valid or invalid, and an invalid object never becomes valid again ✅[^spec] |

How the parts relate:

- **One adapter, one device.** Each adapter object can create only one device: after a successful `requestDevice()` its state changes to "consumed", and adapters may also expire at any time, so its `[[state]]` is "valid", "consumed" or "expired" ✅[^spec].
- **The adapter is the ceiling, the device is the contract.** A device's capabilities start from the adapter's defaults (no features and the default limits), add what `requestDevice()` asks for, and are enforced regardless of what the adapter supports ✅[^spec].
- **Three timelines.** The content timeline runs the web script and every method call; the device timeline runs the user agent's GPU operations, such as creating adapters, devices and resources, and can live in a separate OS (operating system) process; the queue timeline runs draw, copy and compute jobs on the GPU; an implementation need not run them in parallel, so it needs neither several processes nor several threads ✅[^spec].

## 3. How it works

### 3.1 Getting an adapter

1. `requestAdapter()` resolves to `null` when the user agent cannot return an adapter or chooses not to, when the system lacks a capability of the requested feature level, and when `forceFallbackAdapter` is true but there is no fallback adapter; the `powerPreference` hint may influence which adapter is chosen, but it must not influence whether an adapter is returned ✅[^spec].

### 3.2 Getting a device

`adapter.requestDevice(descriptor)` first checks features, then the adapter's state and the limits, and only then creates the device; §5.2 lists each outcome. The new device's limits start from the defaults of the adapter's feature level, and each requested value better than the default replaces it; from then on, API calls are validated against the device's limits, "no better or worse", never the adapter's ✅[^spec].

### 3.3 Timelines and asynchrony

An operation is asynchronous (a promise or an event) when its result depends on work on a timeline other than the content timeline; the spec's example is a compute dispatch: the script encodes `dispatchWorkgroups` on the content timeline, `GPUQueue.submit()` hands the command buffer to the user agent, which calls the OS driver on the device timeline, and the GPU scheduler runs it on the queue timeline ✅[^spec].

### 3.4 Validation and contagious invalidity

1. Object creation does not return a promise but is internally asynchronous, and most errors on the device timeline are reported as `GPUError`s on the device rather than as exceptions or rejections ✅[^spec].
2. An object is invalid from creation when its descriptor is invalid, when there is not enough memory, or when it is created with or from another invalid object, which the spec calls contagious invalidity; to be valid to use, an object must be valid, its device must be valid, and its device must be the target's device ✅[^spec].
3. A call that fails validation becomes a no-op except for error reporting, an object it returns is tagged invalid on the GPU-process side, and because every call checks its object arguments, an invalid input yields an invalid output ✅[^explainer].
4. Features are checked against the device: using a non-enabled method or enum value always throws a `TypeError`, while using an existing API in a non-enabled way typically produces a validation error ✅[^spec].
5. Destroyed-ness, after a resource's `destroy()`, is different from invalidity: it can change after creation, is not contagious, and is checked only when work is submitted, for example in `queue.writeBuffer()` or `queue.submit()` ✅[^explainer].

### 3.5 Errors: error scopes and `uncapturederror`

1. **Dispatch.** For a new error, the device maps its class to a filter ("validation", "out-of-memory" or "internal") and walks the error scope stack from the top to the first scope with that filter; if one is found the error is appended to it, and if none is, the user agent may choose to fire an `uncapturederror` event on the device; after dispatching that event, user agents should show uncaptured errors to developers, for example as console warnings, unless `preventDefault()` was called on the event ✅[^spec].
2. **Pop.** `popErrorScope()` pops the top scope and resolves to `null` if it captured nothing, or otherwise to one of its errors ✅[^spec]. Which error it picks is disputed (§6.2).
3. **Timing.** The pop resolves at an unspecified point now or in the future; letting pops resolve in any order allows validation to finish out of order, for example shader compilation on a background thread ✅[^spec].

### 3.6 Device loss

1. **Causes.** Any situation that prevents further use of a device is a loss: `device.destroy()`, an unrecoverable out-of-memory condition, a GPU process crash, a long operation that resets the GPU, a reset caused by another application, a discrete GPU switched off to save power, or an external GPU unplugged ✅[^explainer].
2. **Steps.** Whenever the user agent needs to revoke access, it loses the device with reason "unknown", possibly ahead of queued operations; losing a device invalidates it and resolves `device.lost` with a `GPUDeviceLostInfo` holding the reason and an implementation-defined message, which should never be parsed by applications ✅[^spec].
3. **`destroy()`.** It unmaps all the device's buffers and loses the device with reason "destroyed"; outstanding asynchronous operations fail, and calling it more than once is valid ✅[^spec].
4. **After loss.** Errors are no longer surfaced where possible: object validity becomes unobservable, `popErrorScope()` and `uncapturederror` stop reporting errors, the loss itself generates no error, and `mapAsync()` produces an error because correct mapped data can no longer be provided ✅[^spec].
5. **Adapters expire.** On any system change that could change what `requestAdapter()` returns, such as a GPU plugged or unplugged or a power-setting change, the user agent should expire all previously returned adapters, and it may expire them often even without one, which can help obfuscate real system changes and makes developers more aware that `requestAdapter()` must be called again before every `requestDevice()` ✅[^spec].

### 3.7 How the API lands on Direct3D 12, Metal and Vulkan

The sources read for this doc give no API-by-API table; Chrome's implementation, the Dawn library, shows one concrete mapping.

- **Dawn.** `dawn_native` implements WebGPU by translating to native APIs such as D3D12, Metal or Vulkan, with a frontend that does all the state tracking and validation and backends that translate; it uses the Tint translator to turn WGSL into HLSL (High-Level Shading Language) for D3D12, MSL (Metal Shading Language) for Metal, or SPIR-V (Khronos' binary shader format) for Vulkan; for a client-server architecture, `dawn_wire` has a client that serializes WebGPU commands into a buffer and a server that deserializes them, checks they are well formed, and calls the matching WebGPU commands ✅[^dawn].
- **Platforms.** Chrome 113 first shipped WebGPU on ChromeOS devices with Vulkan support, Windows devices with Direct3D 12 support, and macOS; Android followed in Chrome 121, on devices running Android 12 or later with Qualcomm and ARM GPUs ✅[^chrome-overview].
- **Shared shapes.** WebGPU encodes GPU work into command buffers that `queue.submit()` sends later, a design the native APIs use as well ✅[^explainer].

### 3.8 The security and privacy design

- **Defined behaviour for every input.** The allowed range of behaviours is defined for any input, and an implementation has to validate all user input and reach the driver only with valid workloads ✅[^spec].
- **Out-of-bounds access.** Validation cannot guarantee in-bounds shader access when texture units are not involved, so an implementation may enable the driver's "robust buffer access" mode or insert bounds checks; an out-of-bounds load may then return a value from elsewhere in the resource, return "(0, 0, 0, X)", or partially discard the draw or dispatch ✅[^spec].
- **Timing and denial of service.** Timestamp query values are aligned to a lower precision to mitigate security and privacy concerns; the spec notes that the device timeline typically runs in a process shared by several origins, so cross-origin isolation (COOP/COEP, the Cross-Origin-Opener-Policy and Cross-Origin-Embedder-Policy headers) does not isolate these timers; an implementation may also limit an application's GPU memory and use a "watchdog" timer so that it cannot make the GPU unresponsive for more than a few seconds ✅[^spec].
- **Fingerprinting.** A user agent must not reveal more than 32 distinguishable configurations or buckets; it need not expose the real hardware limits, one strategy being to bin platforms into a few bins, and since all use is validated against the requested limits, the real capabilities are not exposed by accident ✅[^spec].

## 4. Worked examples

### 4.1 Contagious invalidity, step by step

Adapted from the explainer: one bad allocation poisons everything downstream, and nothing throws.

```js
const src = device.createBuffer({ size: BIG_NUMBER, usage: GPUBufferUsage.COPY_SRC }); // out of memory: src is invalid
const encoder = device.createCommandEncoder();                 // valid
encoder.copyBufferToBuffer(src, 0, dst, 0, 4);                 // uses an invalid object: encoder becomes invalid
const commands = encoder.finish();                             // invalid encoder: commands is invalid
device.queue.submit([commands]);                               // references an invalid object: a no-op
```

In the explainer's walk-through, the oversized buffer is invalid, the encoder becomes invalid when it records a command that uses it, `finish()` returns an invalid command buffer, and the submit becomes a no-op ✅[^explainer].

### 4.2 Catching one validation error

```js
device.pushErrorScope('validation');
let sampler = device.createSampler({ maxAnisotropy: 0 });   // invalid: must be at least 1
device.popErrorScope().then((error) => {
  if (error) { sampler = null; console.error(`Sampler failed: ${error.message}`); }
});
```

The spec's example: `createSampler({ maxAnisotropy: 0 })` is invalid because `maxAnisotropy` must be at least 1, so the validation scope's promise resolves to an error and the code discards the sampler and logs `error.message` ✅[^spec].

### 4.3 Asking only for the limits you need

Chrome's compute guide takes an adapter and a flag for buffers up to 1 GiB, requests `shader-f16` only when `adapter.features.has('shader-f16')`, and sets `requiredLimits.maxBufferSize` and `maxStorageBufferBindingSize` to the smaller of the need and the adapter's limit; its comment gives the result: the device enforces exactly what it was created with, so exceeding a default limit fails on every device, not only on users' devices with lower limits than the development machine ✅[^chrome-gpgpu].

### 4.4 Nested scopes for setup, listeners for the rest

```js
device.pushErrorScope('out-of-memory');
device.pushErrorScope('validation');
const dataBuffer = device.createBuffer({ size: data.byteLength,
  usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
const validationError = await device.popErrorScope();   // the inner scope pops first
const oomError = await device.popErrorScope();
if (validationError || oomError) return useFallback();
```

The same guide pops the two scopes in reverse order and falls back if either reports an error; for everything else it adds an `uncapturederror` listener and a `device.lost` handler that ignores reason "destroyed", and both react only while this device is still the active one, because one failure, such as an invalid pass, reports errors from both `finish()` and `submit()` ✅[^chrome-gpgpu].

### 4.5 A second device from one adapter

Chrome 140's release notes show `await adapter.requestDevice()` called twice on one adapter: the second call fails because the adapter has been consumed, where earlier versions returned a device lost at creation ✅[^chrome-140].

## 5. Reference & invariants

### 5.1 Limits

- **Limit classes.** A "maximum" limit: higher is better, only values ≥ the default may be set, and lower values are clamped to the default. An "alignment" limit: lower is better, only powers of 2 ≤ the default may be set, other values are invalid, and higher powers of 2 are clamped to the default ✅[^spec].
- **Example defaults.** `maxTextureDimension2D` 8192 (4096 in compatibility mode), `maxBindGroups` 4, `minUniformBufferOffsetAlignment` 256 bytes (alignment class), `maxBufferSize` 268435456 bytes (256 MiB) ✅[^spec].

### 5.2 `requestDevice()` outcomes

| Condition | Result |
|---|---|
| A required feature the adapter lacks | Rejects with `TypeError`, the same error as for a feature name the browser does not know ✅[^spec] |
| Adapter "consumed"; a `requiredLimits` key that is not a limit name; a value better than the adapter's; an alignment value that is not a power of 2 below 2^32 | Rejects with `OperationError` ✅[^spec] |
| Adapter "expired", or the user agent cannot otherwise fulfill the request | Resolves to a device already lost with reason "unknown", whose `lost` promise resolved before the request's promise ✅[^spec] |
| Otherwise | Resolves to a new device, and the adapter becomes "consumed" ✅[^spec] |

### 5.3 Errors and loss reasons

- `pushErrorScope()` takes a `GPUErrorFilter`: "validation" catches `GPUValidationError`, "out-of-memory" catches `GPUOutOfMemoryError`, and "internal" catches `GPUInternalError`; a validation error always means an application error and is expected to fail the same way on every device with the same features and limits; an out-of-memory error may succeed with a smaller request or after freeing other resources; an internal error means a system or implementation-specific failure although validation passed ✅[^spec].
- `GPUDeviceLostReason` has two values, "unknown" and "destroyed" ✅[^spec].

### 5.4 Rules

- Applications **must not** rely on any promise settlement order other than the two the spec guarantees: `onSubmittedWorkDone()` calls on one queue settle in call order, and a `mapAsync()` settles before a later `onSubmittedWorkDone()` on the same device ✅[^spec].
- Applications **should** generally request only the features they may actually require, and limits better than the defaults only if they may actually require them, because both may have a performance impact, and to improve portability ✅[^spec].
- `uncapturederror` events are for telemetry and unexpected errors and are not necessarily dispatched for every uncaptured error, so they **should not** be used for known error cases; use `pushErrorScope()` and `popErrorScope()` for those ✅[^spec].
- With `powerPreference: "high-performance"`, developers **should** be aware that user agents are more likely to force device loss in order to switch to a lower-power adapter ✅[^spec].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

- **"A WebGPU call throws when I pass it something invalid."** Wrong for most calls (§3.4). Chrome's guide names `createBuffer()`, `createBindGroup()`, encoder commands and `submit()` as calls that do not throw: they report to error scopes or `uncapturederror` and return silently invalid objects, an invalid submit is dropped, and `mapAsync()` can still resolve with stale or zeroed data, which is the harm; one exception is `queue.writeBuffer()`, which throws an `OperationError` when the byte count is not a multiple of 4; instead of relying on exceptions, the guide wraps each run's `encoder.finish()` and `submit()` in a 'validation' error scope and discards the result if the scope reports an error ✅[^chrome-gpgpu].
- **"The error is reported at the call that caused it."** It is not: browsers find it extremely hard to link a GPU error to the JavaScript call behind it, so there is no pause at the offending function and no call stack, usually only a console message; with no error handling at all, that console message is detailed, and for a lot of apps that is probably enough ✅[^toji-errors].
- **"An `await` inside an error scope is fine."** It is not: an `await` pauses the function, so the push and pop no longer enclose the WebGPU calls. Toji's guide shows the harm: an `await` between push and pop can leave the scope covering none of the WebGPU calls, or leave scopes open so that unrelated errors, such as pipeline-creation errors, land in them and scopes pop in an effectively random order; instead, enclose only synchronous code in a scope ✅[^toji-errors].
- **"An adapter can make a second device."** It cannot: the spec rejects the second request with an `OperationError` (§5.2). A participant in gpuweb issue #10469 gives the reason: reusing a consumed adapter is a deterministic program error that a correct program never hits, while expiry can happen at any time and so goes to the device-lost path ✅[^issue-10469]. Instead: request a new adapter each time you create a device, including after a loss ✅[^chrome-gpgpu].
- **"A lost device comes back."** It does not: the device and everything made from it stay unusable (§2). Toji's guide states the harm of ignoring loss: the canvas goes black or freezes on its last frame, and a compute-only page simply stops with no feedback; instead, watch `device.lost`, then get a new adapter and device and upload everything again; state kept only on the GPU is gone, so sync restorable state to JavaScript ✅[^toji-loss].
- **"`await device.lost` is a fine way to watch for loss."** The promise stays pending as long as the device lives (§3.6), so awaiting it in the main flow blocks forever and the program hangs; the guide's advice is to attach a `then` callback ✅[^toji-loss].
- **"`requestAdapter()` always returns an adapter."** It can resolve to `null` (§3.1). A `null` result carries no reason, and it is not necessarily unusual: incompatible hardware or browser configuration can cause it, so the guide says to fall back to a non-WebGPU path or tell the user WebGPU is unsupported, not to ask them to restart ✅[^toji-loss]. The Deno doc under Related records this case in a container with no GPU.
- **"Requesting the adapter's maximum limits is harmless."** Better limits may cost performance and hurt portability (§5.4). Chrome's guide: a device enforces exactly the limits it was created with, so an app that asks only for what it needs gets the same validation errors on every device instead of depending on the development machine, and higher limits can also cost performance on some devices ✅[^chrome-gpgpu].
- **"`adapter.limits` shows what the hardware can do."** It need not (§3.8). In gpuweb discussion #4533 a maintainer calls lower-than-hardware limits completely expected, since browsers must bucket limits and features against fingerprinting and may have their own implementation limits; a user in the same thread reports 64 uniform buffers per stage and 16 vertex buffers in Firefox against 12 and 8 in Chromium, so numbers tuned to one browser do not carry over ✅[^discussion-4533].
- **"`uncapturederror` catches every error I do not scope."** The spec says it may skip some, so known error cases belong in scopes (§5.4). Whether a listener also hides the console message is a conflict between sources (§6.2).
- **"`destroy()` is a faithful test of device loss."** It is not: `destroy()` unmaps mapped buffers while a real loss does not, and a new device can always be created after `destroy()`, while a real loss may prevent it ✅[^toji-loss].
- **"Retrying after a GPU crash always works."** Toji's guide describes Chrome's limits: after a second GPU process crash within two minutes, the page cannot get a new adapter until it is refreshed, and after three crashes within two minutes all pages are blocked until two minutes pass or the browser restarts ✅[^toji-loss].

### 6.2 Conflicts between sources

- **`requestDevice()` on a consumed adapter.** Toji's device-loss guide (Rank 6, updated October 2024) says a consumed or expired adapter returns a lost device ✅[^toji-loss]. The spec (Rank 1, §5.2) rejects the consumed case with an `OperationError`, and Chrome 140 (Rank 1, §4.5) made that change; the guide describes the earlier behaviour.
- **Do all browsers enforce one device per adapter?** In gpuweb issue #10469 (Rank 6, September 2026), a participant notes that Firefox and Safari still give several devices from one adapter, and the meeting notes record that Chromium gives an `OperationError` ✅[^issue-10469]. The spec governs; the issue describes implementations as of that date. Native Dawn also offers an opt-in `MultipleDevicesPerAdapter` feature that lets adapters create several devices without being consumed ✅[^chrome-140]; it is for native Dawn code, not the web API.
- **The values of `GPUDeviceLostInfo.reason`.** MDN Web Docs' reason page (Rank 3, last modified June 2025) says "destroyed" is the only value and that `reason` is `undefined` for other causes ✅[^mdn-reason]. The spec (Rank 1, §5.3) defines "unknown" and "destroyed"; code that tests for `undefined` would miss every real loss.
- **When a required limit is "too high".** MDN's `requestDevice()` page (Rank 3) says it rejects limit values higher than the adapter's ✅[^mdn-requestdevice]. The spec (Rank 1, §5.2) says "better than", and for alignment limits lower is better, so MDN's wording holds only for maximum-class limits.
- **Where validation runs.** MDN (Rank 3) says WebGPU calls are validated asynchronously in the GPU process ✅[^mdn-webgpu]. The spec (Rank 1, §2) needs no separate process; MDN's statement holds for browsers built with a GPU process.
- **The explainer against the spec.** The explainer is a Community Group report, "not a W3C Standard nor ... on the W3C Standards Track" ✅[^explainer], while the spec is a Candidate Recommendation Draft on the Recommendation track ✅[^spec], so the spec settles these points. The explainer lists only the "out-of-memory" and "validation" filters, says `popErrorScope()` resolves once the enclosed operations have completed and reported back, and lists "stale" (its `[[current]]` flag false) as one way an adapter becomes unavailable, beside being unplugged or disabled to save power ✅[^explainer]; the spec has a third filter, "internal" (§5.3), resolves pops "at an unspecified point" (§3.5), and names the unusable state "expired" (§2).
- **Does an `uncapturederror` listener hide the console message?** Toji's error-handling guide (Rank 6) says that listening to the event prevents errors from showing up in the console, and that you must repeat them yourself to keep them there ✅[^toji-errors]. The spec (Rank 1, §3.5) says that after dispatching the event user agents should still surface uncaptured errors to developers unless the event's `defaultPrevented` is true, so the spec governs: a listener alone does not silence the console warning, and calling `preventDefault()` on the event does. The sources read for this doc do not show whether the guide describes one browser's behaviour.
- **Waiting on `popErrorScope()`.** Toji's guide (Rank 6) says asynchronous resolution lets errors be reported without stalling the GPU pipeline ✅[^toji-errors]. Skia's Dawn backend (Rank 1, about Skia) pops its internal, out-of-memory and validation scopes and waits on each: it busy-waits on each pop in its Emscripten (web) build and, in native builds, waits with a `WaitAny` whose timeout is the largest `uint64_t` ✅[^skia]. Both hold: the API is asynchronous, and a caller, in a native build or in an Emscripten build, may still choose to block on each pop.
- ⚖️ open conflict — **What `popErrorScope()` returns in edge cases.** The spec (Rank 1) returns any one of the scope's errors, where an error caused by another in the list should not be the one selected; on a lost device it resolves to `null`; with no scope on the stack it rejects the promise with an `OperationError` ✅[^spec]. gpuweb's error-handling design note (Rank 1) says a scope stores only the first error it captures, that `popErrorScope()` throws an `OperationError` with no scope on the stack, and that it always rejects with an `OperationError` on a lost device ✅[^design-errors]. No other Rank 1 source settles these; Chrome's guide (Rank 4) also says pops resolve to `null` after a loss.
- ⚖️ open conflict — **What later calls do after a loss.** The spec (Rank 1) says operations that send a message back to the content timeline skip their usual steps and most appear to succeed, `mapAsync()` excepted ✅[^spec]. The design note (Rank 1) says all further operations on the device and its objects are errors, and that this makes them no-ops ✅[^design-errors].

## References

- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, Candidate Recommendation Draft of 16 November 2026. Rank 1. Backs: §1–§6, the normative algorithms, notes, and security and privacy sections. [^spec]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, Draft Community Group Report of 14 December 2026. Rank 1. Backs: §1 GPU process, §3.4, §3.6 loss causes, §3.7 command buffers, §4.1, §6.2. [^explainer]
- [Error Handling design note (commit 2492935)](https://github.com/gpuweb/gpuweb/blob/24929350e82dd393c9f2c0be959083708a47153b/design/ErrorHandling.md) — gpuweb, undated. Rank 1. Backs: §6.2 open conflicts. [^design-errors]
- [What's New in WebGPU (Chrome 140)](https://developer.chrome.com/blog/new-in-webgpu-140?hl=en) — Chrome for Developers, 2025. Rank 1. Backs: §4.5, §6.2. [^chrome-140]
- [Dawn repository overview (commit a506814)](https://dawn.googlesource.com/dawn/+/a506814acc9b50d3fc7c7c8583f7624911798579/docs/dawn/overview.md) — Dawn project, living. Rank 1. Backs: §3.7. [^dawn]
- [DawnErrorChecker.cpp (branch chrome/m149)](https://skia.googlesource.com/skia/+/chrome/m149/src/gpu/graphite/dawn/DawnErrorChecker.cpp) — Skia project, living. Rank 1. Backs: §6.2 blocking wait in native code. [^skia]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, 2026. Rank 3. Backs: §6.2. [^mdn-webgpu]
- [GPUDeviceLostInfo: reason property](https://developer.mozilla.org/en-US/docs/Web/API/GPUDeviceLostInfo/reason) — MDN Web Docs, 2025. Rank 3. Backs: §6.2. [^mdn-reason]
- [GPUAdapter: requestDevice() method](https://developer.mozilla.org/en-US/docs/Web/API/GPUAdapter/requestDevice) — MDN Web Docs, 2026. Rank 3. Backs: §6.2. [^mdn-requestdevice]
- [Overview of WebGPU](https://developer.chrome.com/docs/web-platform/webgpu/overview?hl=en) — Chrome for Developers, updated 2025. Rank 4. Backs: §3.7 platforms. [^chrome-overview]
- [Running parallel computations on the GPU](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation) — Chrome for Developers, 2026. Rank 4. Backs: §4.3, §4.4, §6.1. [^chrome-gpgpu]
- [WebGPU Error Handling best practices](https://toji.dev/webgpu-best-practices/error-handling.html) — Brandon Jones (toji.dev), 2024. Rank 6. Backs: §6.1, §6.2. [^toji-errors]
- [WebGPU Device Loss best practices](https://toji.dev/webgpu-best-practices/device-loss.html) — Brandon Jones (toji.dev), 2024. Rank 6. Backs: §6.1, §6.2. [^toji-loss]
- [Adapter state is never set to "consumed" (gpuweb issue #10469)](https://github.com/gpuweb/gpuweb/issues/10469) — gpuweb contributors, 2026. Rank 6. Backs: §6.1, §6.2. [^issue-10469]
- [GPUAdapter.limits seems unable to detect the true capabilities of the GPU (gpuweb discussion #4533)](https://github.com/gpuweb/gpuweb/discussions/4533) — gpuweb contributors, 2024. Rank 6. Backs: §6.1. [^discussion-4533]

## Related

- `knowledge/webgpu/index.md` — the WebGPU topic index.
- `knowledge/deno/releases-stability-and-support.md` — `--unstable-webgpu`, and `requestAdapter()` returning `null` in a container with no GPU (a lab observation).
- `knowledge/deno/fundamentals/web-platform-apis.md` — `navigator.gpu` in Deno.
- `knowledge/deno/std-and-jsr/standard-library.md` — the `@std/webgpu` helpers.
- `knowledge/threejs/` and `knowledge/babylonjs/` — libraries built on WebGPU, each a topic of its own.
