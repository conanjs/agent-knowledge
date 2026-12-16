---
schema: knowledge-doc/v1
type: how-to
topic: babylonjs/backends
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; doc.babylonjs.com read on 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/backends/webgl-and-webgpu-deep-dive.md]
tags: [babylonjs, webgpu, webgl, engine-creation, fallback, initasync]
ranked-sources: true
---

# Creating a Babylon.js WebGPU engine with a WebGL fallback

## Summary
**TL;DR:** Await `WebGPUEngine.IsSupportedAsync`; when it is true, create the engine and await `initAsync()`, otherwise create `new Engine(canvas, true)` ✅[^breaking]; `WebGPUEngine.CreateAsync` does the creation and `initAsync()` in one call ✅[^engine-src]. Wrap the WebGPU branch in `try`/`catch`, because `initAsync()` can still throw after the support check, as the Playground does ✅[^engine-src][^pg-src]. Check the result with `engine.name` and `engine.version` ✅[^engine-src][^thin-src].
**Use this when:** you write the engine-creation code of a Babylon.js 9 app that should use WebGPU where available and WebGL elsewhere, or need to confirm which backend a page actually runs.
**Not this doc:** option defaults and the WebGL-to-WebGPU porting rules → `babylonjs/backends/webgl-vs-webgpu.md`; how the WebGPU engine draws once created → `babylonjs/backends/how-the-webgpu-engine-renders.md`.

## Goal & prerequisites
**End state:** one async function returns a ready `WebGPUEngine` when the browser can run it and a WebGL `Engine` otherwise, and the page logs which one it got.

**Prerequisites:**
- `@babylonjs/core` 9.x with ES module imports; the documented import paths are `@babylonjs/core/Engines/engine` and `@babylonjs/core/Engines/webgpuEngine` ✅[^breaking].
- A `<canvas>` element and an async context: creating a WebGPU engine is asynchronous ✅[^breaking].
- If the engine may enter WebXR (the browser API for extended reality): decide that before construction, because `xrCompatible` cannot be turned on later ✅[^engine-src].

## Steps
1. **Import both engines.**
   ```js
   import { Engine } from "@babylonjs/core/Engines/engine";
   import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
   ```
2. **Check support asynchronously.** `WebGPUEngine.IsSupportedAsync` is a static getter returning a `Promise<boolean>`, so await it without parentheses; it resolves `false` when `navigator.gpu` is missing or no adapter comes back ✅[^engine-src]. Do not use `WebGPUEngine.IsSupported`: it always returns `false` ✅[^engine-src].
3. **Create and initialize the WebGPU engine inside `try`.** `WebGPUEngine.CreateAsync(canvas, options)` constructs the engine and awaits `initAsync()`; on failure it disposes the engine and rethrows ✅[^engine-src]. `initAsync()` throws `"Could not retrieve a WebGPU adapter (adapter is null or undefined)."` when no adapter is returned ✅[^engine-src].
4. **Fall back to WebGL in the `catch` and in the unsupported case.** `new Engine(canvas, true)` asks for WebGL2 and falls back to WebGL1 ✅[^breaking][^webgl2]; add `{ disableWebGL2Support: true }` as the third argument to force WebGL1 ✅[^thin-src]. The Playground follows the same shape: it catches any error from the WebGPU constructor or `initAsync()`, logs `"WebGPU not supported. Falling back to WebGL."` and creates an `Engine` ✅[^pg-src].

   ```js
   async function createEngineAsync(canvas) {
     if (await WebGPUEngine.IsSupportedAsync) {
       try {
         return await WebGPUEngine.CreateAsync(canvas);
       } catch (e) {
         console.warn("WebGPU init failed, falling back to WebGL", e);
       }
     }
     return new Engine(canvas, true);
   }
   ```
5. **Pass WebGPU options at creation if you need them.** `CreateAsync` takes the same `WebGPUEngineOptions` as the constructor ✅[^engine-src]; for an engine that may enter WebXR, pass `xrCompatible: true` ✅[^breaking]. The option table is in `babylonjs/backends/webgl-vs-webgpu.md`.
6. **For WebXR apps, choose the backend before building the scene.** Babylon does not replace an existing WebGPU engine or scene with WebGL if XR entry fails; select WebGL before creating the scene and its resources, or dispose and rebuild the app with WebGL ✅[^breaking].
7. **Shortcut, if you need no control over the order:** `EngineFactory.CreateAsync(canvas)` (from `@babylonjs/core/Engines/engineFactory`) tries a WebGPU engine if supported, then a WebGL engine, then a null engine ✅[^breaking].
8. **Before shipping, check custom shaders and pixel reads** against the porting table in `babylonjs/backends/webgl-vs-webgpu.md`: on WebGPU, passing a sampler to a function is a compilation error, and pixel-reading methods return promises ✅[^breaking].

## Verify
1. Log what you got:
   ```js
   const engine = await createEngineAsync(canvas);
   console.log(engine.name, engine.version, engine.getCaps().supportComputeShaders);
   ```
   Expected: `WebGPU 1 true` on WebGPU ✅[^engine-src]; `WebGL 2 false` on WebGL2 and `WebGL 1 false` on WebGL1 ✅[^thin-src].
2. On WebGPU the constructor also logs `Babylon.js v<version> - WebGPU1 engine`, since `description` is `name` followed by `version` ✅[^engine-src].
3. Exercise the fallback branch: temporarily change the call in step 4 to `WebGPUEngine.CreateAsync(canvas, { forceFallbackAdapter: true })` and run it in a browser without a fallback adapter. `requestAdapter()` then resolves to null ✅[^engine-src], `initAsync()` throws the adapter error, and the function returns the WebGL engine: step 1 prints `WebGL 2 false`. Where the browser does offer a fallback adapter, the call succeeds instead and step 1 prints `WebGPU 1 true`.
4. Compare with the Playground: it uses WebGPU when the URL query contains `webgpu` and WebGPU is supported, or when its stored engine setting is `"WebGPU"` (the setting defaults to `"WebGL2"`, and `"WebGL"` forces WebGL1); its WebGPU engine is created with `{ enableAllFeatures: true, setMaximumLimits: true, enableGPUDebugMarkers: true }` ✅[^pg-src]. The same scene should render on both.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Console shows `WebGPU is not supported by your browser.` and the engine never renders | The constructor found no `navigator.gpu` and returned early ✅[^engine-src] | Gate creation on `await WebGPUEngine.IsSupportedAsync` (step 2) |
| `initAsync()` rejects with `Could not retrieve a WebGPU adapter (adapter is null or undefined).` | `requestAdapter()` returned no adapter ✅[^engine-src] | Catch it and create a WebGL `Engine` (step 4) |
| Warning `You must call IsSupportedAsync for WebGPU!`, and the check is always false | The synchronous `IsSupported` getter was used ✅[^engine-src] | Await `IsSupportedAsync` instead |
| WebGPU startup far slower than WebGL, the time spent in `scene.executeWhenReady` | One material, a node material in the reported case, was still GLSL; setting its `shaderLanguage` to WGSL brought startup on par with WebGL ✅[^forum-startup]. A GLSL shader is compiled to WGSL, which takes time and downloads a WASM library ✅[^wgsl] | Set `shaderLanguage` to WGSL on every material you create; see `babylonjs/backends/how-the-webgpu-engine-renders.md` |
| A WebGPU app cannot continue when XR entry fails | Babylon does not swap a WebGPU engine or scene to WebGL ✅[^breaking] | Choose WebGL before the scene exists (step 6) |
| `This engine does not support compute shaders!` | The `ComputeShader` was created on a WebGL engine ✅[^cs-src] | Check `engine.getCaps().supportComputeShaders` and provide a fallback |
| `GPUBindGroup` objects and the JavaScript heap keep growing as the page creates and disposes WebGPU engines (single-page apps, editors, tests) | The bind group and render pipeline caches are static fields shared by all WebGPU engines and were not reset by `dispose()`; pull request #18977, merged on Oct 10, 2026, resets them when the last WebGPU engine is disposed. In its repro, 20,060 `GPUBindGroup` objects and an 18.9 MB heap remained before the fix, 0 and 13.1 MB after. It does not cover a long-lived engine with create/dispose churn ✅[^pr18977] | Use a release that contains the fix (whether 9.40.0 does was not checked), and dispose every WebGPU engine you replace |

## Rollback
To go back to WebGL only, return `new Engine(canvas, true)` directly ✅[^breaking]. Code ported for WebGPU's asynchronous pixel reads keeps working, because those methods return a promise in WebGL mode too ✅[^breaking]. When it switches backends between runs on one canvas, the Playground resets that canvas before creating the new engine ✅[^pg-src].

## Takeaways
- Always await `WebGPUEngine.IsSupportedAsync` and never the synchronous `IsSupported`. [rule-candidate]
- Put the WebGPU `initAsync()` (or `CreateAsync`) inside `try`/`catch` with a WebGL fallback: a positive support check does not guarantee initialization succeeds. [rule-candidate]
- Pick the backend once, before the scene and its resources exist, when the app may enter WebXR. [rule-candidate]
- Log `engine.name` and `engine.version` at startup so bug reports say which backend ran.

## Verification status
- Verified: 35 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebGPU Breaking Changes](https://doc.babylonjs.com/setup/support/webGPU/webGPUBreakingChanges) — Babylon.js documentation, living. Rank 1. Backs: Summary, prerequisites, steps 4 to 8, Troubleshooting (WebXR), Rollback. [^breaking]
- [WebGL2 Support](https://doc.babylonjs.com/setup/support/webGL2) — Babylon.js documentation, living. Rank 1. Backs: step 4 (WebGL2 then WebGL1). [^webgl2]
- [Writing shaders for WebGPU in WGSL](https://doc.babylonjs.com/setup/support/webGPU/webGPUWGSL) — Babylon.js documentation, living. Rank 1. Backs: Troubleshooting (GLSL conversion cost). [^wgsl]
- [webgpuEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/webgpuEngine.pure.ts) — Babylon.js repository, 2026. Rank 1. Backs: Summary, prerequisites, steps 2, 3 and 5, Verify, Troubleshooting. [^engine-src]
- [thinEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/thinEngine.pure.ts) — Babylon.js repository, 2026. Rank 1. Backs: Summary, step 4 (`disableWebGL2Support`), Verify. [^thin-src]
- [computeShader.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Compute/computeShader.pure.ts) — Babylon.js repository, 2026. Rank 1. Backs: Troubleshooting (compute shaders on WebGL). [^cs-src]
- [rendererComponent.tsx at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/tools/playground/src/components/rendererComponent.tsx) — Babylon.js repository (Playground), 2026. Rank 1. Backs: Summary, step 4, Verify step 4, Rollback. [^pg-src]
- [Dramatic increase in WebGPU startup time (whenReady)](https://forum.babylonjs.com/t/dramatic-increase-in-webgpu-startup-time-whenready/63620) — Babylon.js forum, 2026. Rank 6. Backs: Troubleshooting (slow startup). [^forum-startup]
- [WebGPU: reset static caches when the last WebGPU engine is disposed (#18977)](https://github.com/BabylonJS/Babylon.js/pull/18977) — Babylon.js pull request, 2026. Rank 6. Backs: Troubleshooting (growing caches). [^pr18977]
- `babylonjs/backends/webgl-and-webgpu-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/backends/webgl-vs-webgpu.md` — options of both engines and the porting rules.
- `babylonjs/backends/how-the-webgpu-engine-renders.md` — what the engine does after `initAsync()`.
- `babylonjs/backends/webgl-and-webgpu-deep-dive.md` — the full investigation.
- `webgpu/` — the WebGPU API underneath `WebGPUEngine`.
