---
schema: knowledge-doc/v1
type: concept
topic: webgpu/model
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "WebGPU Explainer, Draft Community Group Report, 14 December 2026", "Chrome's data-parallel computation guide, last updated 2026-11-24", "lab observation: npm webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, validation, timelines, content-timeline, device-timeline, queue-timeline, contagious-invalidity, error-scopes, uncapturederror, gpuerror, security]
derived-from: [webgpu/model/model-and-validation-deep-dive.md]
ranked-sources: true
---

# WebGPU validation, timelines and errors

## Summary
**TL;DR:** WebGPU validates every call because a web page is untrusted, and it does the checking on a "device timeline", a line of work separate from the page's script ✅[^spec]. So most mistakes do not throw: the call returns an object at once, the object is marked invalid later, everything built from it is invalid too, and the error comes back as a `GPUError` through an error scope or the `uncapturederror` event ✅[^spec].
**Use this when:** a WebGPU call "did nothing" and no exception was thrown; deciding where to put `pushErrorScope()` and `popErrorScope()`; wiring error telemetry; reading the spec's "content timeline" and "device timeline" steps; explaining why WebGPU has no synchronous `getError()`.
**Not this doc:** the adapter, device and queue objects → `webgpu/model/adapter-device-and-queue.md`; limit and feature rules → `webgpu/model/limits-and-features.md`; the lost device → `webgpu/model/device-loss-and-recovery.md`; shader compilation messages → `webgpu/wgsl/`.

## Problem
In most JavaScript APIs a bad argument throws at the line that passed it. In WebGPU, `createBuffer()` with a bad descriptor returns a `GPUBuffer`, the copy that uses it records without complaint, `submit()` returns, and nothing is drawn or computed. Code that wraps WebGPU calls in `try`/`catch` therefore catches almost nothing, and code that reads results back without checking can process data that was never produced.

## Mental model
**Analogy:** ordering in a restaurant. You tell the waiter each dish (a call on the content timeline) and get a numbered slip back at once (the returned object). The kitchen (the device timeline) reads the order later. If a dish cannot be made, its slip is void, and so is every dish that needed it: a sauce ordered "for slip 12" is void when slip 12 is. Nobody shouts across the room (no exception). You hear about it only if you told the waiter to report back on that part of the order (an error scope), or from the manager's general complaints log (the `uncapturederror` event).

**Artifact:** the spec's own example of an error scope around one call ✅[^spec].
```js
gpuDevice.pushErrorScope('validation');
let sampler = gpuDevice.createSampler({
  maxAnisotropy: 0, // Invalid, maxAnisotropy must be at least 1.
});
gpuDevice.popErrorScope().then((error) => {
  if (error) {
    sampler = null;   // discard the invalid sampler
    console.error(`An error occurred while creating sampler: ${error.message}`);
  }
});
```

## How it works
1. **Why every call is checked.** Native GPU APIs specify valid usage for their commands and generally guarantee no outcome when those rules are broken (the spec points to Vulkan's `vkCreateDescriptorSetLayout`); the spec calls this undefined behaviour and says an attacker can exploit it to access memory they do not own or to make the driver execute arbitrary code ✅[^spec]. WebGPU's general approach is to validate all commands strictly before they reach the GPU (graphics processing unit), so that a page can only work with its own data: the range of allowed behaviours is defined for any input, and an implementation has to validate all user input and reach the driver only with valid workloads ✅[^spec].
2. **Why the checking is somewhere else.** The explainer describes browsers that run the GPU driver in a GPU process, which is less sandboxed than content processes and typically shared between origins, so it must validate every message; to avoid validating commands twice, WebGPU is designed so that JavaScript calls can be forwarded directly to the GPU process and validated there ✅[^explainer].
3. **Three timelines.** A timeline is an ordered line of work, like one queue at one counter. The content timeline runs the web script and includes every method call of the API; the device timeline runs the GPU device operations issued by the user agent (the browser), including creating adapters, devices, resources and state objects, and can live in a separate OS (operating system) process; the queue timeline runs the draw, copy and compute jobs on the GPU's compute units ✅[^spec]. An implementation need not run timelines in parallel, so it requires neither several processes nor several threads ✅[^spec].
4. **Two halves of every object.** A WebGPU object is a WebGPU interface (the JavaScript-visible part, used on the content timeline) plus an internal object that tracks its state on the device timeline; all reads and writes of an internal object's mutable state happen on one well-ordered device timeline ✅[^spec].
5. **Creation returns at once, validation follows.** Object creation does not return a promise but is internally asynchronous, and most errors on a device timeline are communicated as `GPUError`s generated on the device rather than as exceptions or rejections ✅[^spec]. In the explainer's words the validation is "almost all done asynchronously", and when no error occurs everything looks synchronous to JavaScript ✅[^explainer].
6. **Invalid objects.** An internal object is valid or invalid, and an invalid one never becomes valid later ✅[^spec]. An object is invalid from creation when its descriptor does not describe a valid object, when there is not enough memory to allocate a resource, or when it is created with or from another invalid object, for example `createView()` on an invalid texture; the spec names the last case contagious invalidity ✅[^spec].
7. **Using an object.** An object is valid to use with a target only if the object is valid, its device is valid, and its device equals the target's device ✅[^spec]. When a call fails validation it becomes a no-op except for error reporting, and an object it returns is tagged invalid; because every call validates that its object arguments are valid, a call that takes one object and returns a new one passes the invalidity on ✅[^explainer].
8. **What still throws.** Using a method or enum value of a feature that is not enabled on the device always throws a `TypeError`, while using an existing API surface in a non-enabled way typically results in a validation error ✅[^spec].
9. **Asynchronous results.** An operation is asynchronous, a promise or an event, when its return value depends on work on a timeline other than the content timeline ✅[^spec]. The spec's example: `dispatchWorkgroups()` is encoded on the content timeline, `submit()` hands the command buffer to the user agent, which calls the OS driver on the device timeline, and the GPU's scheduler runs it on the queue timeline ✅[^spec].
10. **Promise order.** The spec guarantees only two orderings: `onSubmittedWorkDone()` calls on one queue settle in call order, and a `mapAsync()` settles before a later `onSubmittedWorkDone()` on the same device; applications must not rely on any other promise settlement order ✅[^spec].
11. **Three kinds of error.** A `GPUValidationError` means an operation did not satisfy all validation requirements; it always indicates an application error and is expected to fail the same way on all devices with the same features and limits ✅[^spec]. A `GPUOutOfMemoryError` means there was not enough free memory; the operation may succeed with a lower memory requirement or after other resources are released ✅[^spec]. A `GPUInternalError` means the operation failed for a system or implementation-specific reason although all validation requirements were met, and the same operation may succeed on other devices ✅[^spec].
12. **Error scopes.** An error scope is a labelled bin that collects errors of one kind while it is open. `pushErrorScope(filter)` pushes a scope with the filter `"validation"`, `"out-of-memory"` or `"internal"` onto the device's error scope stack ✅[^spec]. For each new error the device maps the error's class to a filter and walks the stack from the last-pushed scope downward to the first scope with that filter; if it finds one, the error is appended to that scope's list and goes no further ✅[^spec].
13. **Popping.** `popErrorScope()` pops the top scope and returns a promise that resolves to `null` if the scope holds no errors, or otherwise to any one of them, where an error caused by another in the list should not be the one selected ✅[^spec]. The promise resolves at an unspecified point now or in the future; letting pops resolve in any order allows validation to finish out of order, for example shader compilation on a background thread ✅[^spec].
14. **Errors no scope catches.** If no scope matches, the user agent may choose to fire an `uncapturederror` event on the device ✅[^spec]. After dispatching the event, user agents should surface the error to developers, for example as a console warning, unless `preventDefault()` was called on the event ✅[^spec]. The event is meant for telemetry and unexpected errors and is not necessarily dispatched for every uncaptured error, so it should not be used for known error cases; the spec says to prefer scopes for those ✅[^spec].
15. **What validation cannot do, and the backstops.** Validation cannot guarantee that a shader's data access stays in bounds when texture units are not involved, so an implementation may enable the driver's "robust buffer access" mode or insert bounds checks into the shader ✅[^spec]. Because new memory may hold other applications' leftover data, WebGPU conceptually initializes all resources to zero, though an implementation may skip this when it sees the developer initializing the contents ✅[^spec]. An implementation may also limit an application's GPU memory and use a watchdog timer (a timer that stops work which runs too long) so that it cannot make the GPU unresponsive for more than a few seconds ✅[^spec].

## Worked example
One run under Node.js 24.22.1 with the npm package `webgpu` 0.6.2 (bindings to Dawn, Chrome's WebGPU implementation library) on Direct3D 12, 2026-12-16 ✅[^lab]. The descriptor is invalid because it combines the `MAP_READ` and `MAP_WRITE` usages.

```js
// Run A: inside an error scope
device.pushErrorScope('validation');
let threw = false, buf;
try {
  buf = device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.MAP_WRITE });
} catch (e) { threw = true; }
const error = await device.popErrorScope();

// Run B: the same call with no scope open, and an 'uncapturederror' listener on the device
device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.MAP_WRITE });
```

| Run | Observed |
|---|---|
| A | `threw` stayed `false`; `buf` was a `GPUBuffer`; `error` was a `GPUValidationError` with the message `Buffer usages (BufferUsage::(MapRead\|MapWrite)) is invalid. If a buffer usage contains BufferUsage::MapRead the only other allowed usage is BufferUsage::CopyDst.` |
| B | One `uncapturederror` event on the device, carrying a `GPUValidationError` with the same message |

Read against the mechanism: the call returned an object (step 5), the object is invalid (step 6), the scope with the matching filter captured the error (step 12), and with no scope the error went to the event (step 14). The message wording belongs to Dawn; another implementation may word it differently.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A whole chain built on one bad object | In the explainer's walk-through an oversized `createBuffer()` gives an invalid buffer, `copyBufferToBuffer()` with it makes the encoder invalid, `finish()` returns an invalid command buffer, and `submit()` becomes a no-op; nothing throws ✅[^explainer] | Contagious invalidity (How it works, steps 6 and 7) |
| Calls that do not throw, and one that does | Chrome's guide lists `createBuffer()`, `createBindGroup()`, encoder commands and `submit()` as reporting to error scopes or `uncapturederror` and returning silently invalid objects; `queue.writeBuffer()` throws an `OperationError` when the byte count is not a multiple of 4 ✅[^chrome-gpgpu] | In a lab run of Dawn (npm `webgpu` 0.6.2), a 6-byte `writeBuffer()` threw `OperationError` synchronously and left nothing in the error scope ✅[^lab] |
| Reading results after an invalid submit | An invalid submit is dropped, and `mapAsync()` can still resolve with stale or zeroed data; the guide wraps each run's `encoder.finish()` and `submit()` in a `'validation'` scope and discards the result if the scope reports an error ✅[^chrome-gpgpu] | Invalid encoder commands are reported when the encoder finishes ✅[^chrome-gpgpu] |
| One mistake, several errors | A single invalid pass reports errors from both `finish()` and `submit()` ✅[^chrome-gpgpu] | Each call that touches the invalid object generates its own error; make handlers safe to run more than once |
| An `await` between push and pop | The scope can end up covering none of the WebGPU calls, or stay open so that unrelated errors land in it and scopes pop in an effectively random order; a personal best-practices guide (Rank 6) advises enclosing only synchronous code in a scope ✅[^toji-errors] | An `await` pauses the function; the push and pop no longer bracket the calls |
| Finding the line that caused an error | The same guide says browsers find it extremely difficult to link a GPU error to the JavaScript call behind it: no pause at the offending function and no call stack, usually a console message with no line number ✅[^toji-errors] | The check ran on another timeline, after the call returned |
| A scope around many commands | Error scopes do not identify which command failed; the spec suggests a small scope around one allocation when the response is to free memory and retry, and a wide scope when the response is to fall back ✅[^spec] | A scope reports one error for everything it covered |
| Does an `uncapturederror` listener silence the console? | The guide (Rank 6) says listening to the event prevents errors from showing in the console, so you must repeat them yourself ✅[^toji-errors]. This is the losing side: the spec (Rank 1) says user agents should still surface the error unless the event's `defaultPrevented` is true ✅[^spec] | Per the spec a listener alone does not silence the warning; `preventDefault()` does. The sources read for this doc do not show whether the guide describes one browser's behaviour |
| "Validation runs in the GPU process" | MDN Web Docs (Rank 3) says calls are validated asynchronously in the GPU process ✅[^mdn-webgpu] | True for browsers built with a GPU process; the spec requires no separate process or thread (How it works, step 3) |
| "The scope returns the first error" | MDN (Rank 3) and the explainer say `popErrorScope()` resolves to the first error captured ✅[^mdn-webgpu][^explainer] | The spec returns any one error, preferring a cause over its consequence (step 13). The explainer states it is not on the W3C Standards Track ✅[^explainer], so the spec governs |
| Only two filters in older texts | The explainer lists `"out-of-memory"` and `"validation"` only ✅[^explainer] | The spec has a third, `"internal"` (step 12) |
| ⚖️ open conflict: `popErrorScope()` with no scope on the stack | The spec rejects the returned promise with an `OperationError` ✅[^spec]; gpuweb's error-handling design note says the call throws an `OperationError` ✅[^design-errors] | Both are the project's own documents (Rank 1) and no other Rank 1 source settles it; write code that handles either: `try`/`catch` around an awaited pop covers both |
| ⚖️ open conflict: how many errors a scope keeps | The spec keeps a list and returns any one of them ✅[^spec]; the design note says a scope stores only the first error and silently ignores the rest ✅[^design-errors] | Same two Rank 1 documents; do not rely on which error of several you get |
| A destroyed buffer is not an invalid buffer | Destroyed-ness, after a resource's `destroy()`, can change after creation, is not contagious, and is validated only when work is submitted, for example in `queue.writeBuffer()` or `queue.submit()` ✅[^explainer] | It is a state of a valid object, checked at use, not a failed creation |
| New error types later | `GPUError` may gain new subtypes; applications should use only the error's `message` when possible, specialize with `instanceof`, and use `error.constructor.name` to serialize ✅[^spec] | The three subtypes are not a closed list |
| Blocking on a pop | The Dawn backend of Skia, a 2D graphics library, pops its internal, out-of-memory and validation scopes and waits on each: a busy-wait in its Emscripten (web) build, and in native builds a `WaitAny` whose timeout is the largest `uint64_t` ✅[^skia] | The API reports asynchronously, but a caller may still choose to wait; the guide above (Rank 6) presents asynchronous resolution as what avoids pipeline stalls ✅[^toji-errors] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| No handling: read the console | With no explicit handling, errors show a detailed message in the developer console, and a personal guide (Rank 6) says that for a lot of apps that is probably enough ✅[^toji-errors] | Nothing reaches your code or your telemetry |
| Error scopes around known-fallible work | Isolates the errors of one set of calls, for debugging or to make an operation fault tolerant ✅[^spec] | A pop returns one error and does not identify which command failed ✅[^spec]; the scope must bracket synchronous code only (Edge cases) |
| An `uncapturederror` listener | Telemetry for unexpected errors ✅[^spec] | May not fire for every error; the user agent may throttle or limit the events ✅[^spec] |

## Takeaways
- Do not rely on `try`/`catch` for WebGPU mistakes; wrap known-fallible work in an error scope and check the popped result before using the output. [rule-candidate]
- Put `pushErrorScope()` and `popErrorScope()` around synchronous code only: no `await` between them. [rule-candidate]
- Use `uncapturederror` for telemetry, never for control flow. [rule-candidate]
- Never parse `error.message`; branch on `instanceof`.
- A validation error is a bug that reproduces on every device with the same features and limits: fix it in development instead of handling it at run time.

## Verification status
- Verified: 61 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `webgpu/model/model-and-validation-deep-dive.md` — the deep dive this doc was distilled from.
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend. Probes P1 (invalid descriptor inside a scope), P2 (the same with no scope) and P6 (a 6-byte `writeBuffer()`). [^lab]
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, Candidate Recommendation Draft of 16 November 2026. Rank 1. Backs: security considerations, timelines, WebGPU objects, invalid objects and contagious invalidity, promise ordering, the error types, error scopes, `popErrorScope()`, `uncapturederror`, the sampler example. [^spec]
- [WebGPU Explainer](https://gpuweb.github.io/gpuweb/explainer/) — GPU for the Web Community Group, Draft Community Group Report of 14 December 2026. Rank 1. Backs: the GPU process, calls as no-ops, the contagion walk-through, destroyed-ness, and the superseded two-filter and first-error wording. [^explainer]
- [Error Handling design note (commit 2492935)](https://github.com/gpuweb/gpuweb/blob/24929350e82dd393c9f2c0be959083708a47153b/design/ErrorHandling.md) — gpuweb, undated. Rank 1. Backs: Edge cases, the two open conflicts. [^design-errors]
- [DawnErrorChecker.cpp (branch chrome/m149)](https://skia.googlesource.com/skia/+/chrome/m149/src/gpu/graphite/dawn/DawnErrorChecker.cpp) — Skia project, living. Rank 1. Backs: Edge cases, blocking on a pop. [^skia]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, 2026. Rank 3. Backs: Edge cases, the GPU-process and first-error wording. [^mdn-webgpu]
- [Running parallel computations on the GPU](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation) — Chrome for Developers, 2026. Rank 4. Backs: Edge cases, calls that do not throw, `writeBuffer()`, stale readback, several errors from one mistake. [^chrome-gpgpu]
- [WebGPU Error Handling best practices](https://toji.dev/webgpu-best-practices/error-handling.html) — Brandon Jones (toji.dev), 2024. Rank 6. Backs: Edge cases and Trade-offs, the `await` pitfall, no call stack, the console claims. [^toji-errors]

## Related
- `webgpu/model/device-loss-and-recovery.md` — after a loss, error reporting stops; what to do then.
- `webgpu/model/limits-and-features.md` — the limits and features that validation checks against.
- `webgpu/model/adapter-device-and-queue.md` — the device that owns the error scope stack.
- `webgpu/resources-and-pipelines/` — the objects that become invalid, and pipeline creation errors.
- `webgpu/wgsl/` — shader compilation messages.
- `webgpu/compute-and-performance/` — readback and `mapAsync()` in compute work.
- `webgpu/best-practices.md` — the topic's rules of thumb.
