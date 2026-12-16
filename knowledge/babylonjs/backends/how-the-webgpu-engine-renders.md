---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/backends
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; doc.babylonjs.com read on 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/backends/webgl-and-webgpu-deep-dive.md]
tags: [babylonjs, webgpu, wgsl, glsl, render-bundles, snapshot-rendering, non-compatibility-mode]
ranked-sources: true
---

# How the Babylon.js WebGPU engine renders: shader conversion, bundles and snapshots

## Summary
**TL;DR:** On WebGPU, Babylon.js converts every GLSL (OpenGL Shading Language) shader to WGSL (WebGPU Shading Language) after downloading a WebAssembly converter, while WGSL shaders skip that step ✅[^engine-src][^wgsl]. Drawing runs in compatibility mode by default. Two opt-in paths reuse recorded GPU command bundles instead: non compatibility mode (NCM) keeps one bundle per submesh and context ✅[^ncm], and snapshot rendering (SR) records one whole frame and replays it ✅[^sr]. Both save work only while the recording stays valid, and SR saves it on the JavaScript side only ✅[^sr][^ncm].
**Use this when:** you need to know why a WebGPU port starts slower or runs no faster than WebGL, what a bundle is in Babylon.js, or what NCM and SR record and when that recording goes stale.
**Not this doc:** creating the engine → `babylonjs/backends/using-the-webgpu-engine.md`; the rule lists of SR, NCM and WGSL shaders, and option defaults → `babylonjs/backends/webgl-vs-webgpu.md`.

## Problem
A scene ported to WebGPU renders the same pictures, but its speed depends on mechanisms the scene API hides. A shader left in GLSL "takes some time and downloads a WASM library" (WebAssembly) to be compiled to WGSL ✅[^wgsl]. NCM "will actually hurt performance" when a bundle is recreated every frame ✅[^ncm]. SR can leave a mesh "never visible" if its textures were not ready in the recorded frame ✅[^sr]. Without the mechanism, these look like random slowness or missing meshes.

## Mental model
**Analogy:** a theater company touring with one script.
- *Shader conversion:* scripts written in the house language (WGSL) go straight on stage; a script in the old language (GLSL) waits for a translator, who must first travel in (the WebAssembly download) and then translates it twice (GLSL to SPIR-V, the Standard Portable Intermediate Representation, then SPIR-V to WGSL).
- *Compatibility mode:* the crew builds each scene's set by hand at every performance.
- *NCM:* the crew keeps a prebuilt set piece for each scene in each venue and rolls it out again; it rebuilds the piece only when that scene's script changes. Building a piece has a cost of its own, so a piece rebuilt every night is a loss.
- *SR:* the company films one whole performance and plays the film every night. In fast mode only the camera angle still changes by itself.

**Artifact:** the two paths through the engine.
```
Shader path (once per effect)
  createEffect(..., shaderLanguage = GLSL by default)
    ├─ WGSL ─► WGSL shader processor ───────────────────────────────► GPU shader module
    └─ GLSL ─► first GLSL shader only: load GLSLang + TintWASM (from Babylon's content delivery network)
              ─► GLSL processor ─► GLSLang: GLSL → SPIR-V ─► Tint: SPIR-V → WGSL ─► GPU shader module

Draw path (every frame)
  compatibilityMode = true  (default) : renders every scene WebGL can render, unchanged; no bundle reuse
  compatibilityMode = false (NCM)     : reuse the submesh's bundle, build it if missing or dirty;
                                        all bundles run at frame end via executeBundles()
  snapshotRendering = true  (SR)      : frame N recorded into a bundle list; frames N+1... replay it
```

## How it works
**Four actors:**
- **Your app** — its job: create the engine and scene and set the modes, via `WebGPUEngine` properties.
- **`WebGPUEngine`** — its job: own the device, caches and bundles, via its `initAsync()` setup and its draw calls.
- **Shader processors and converters** — their job: turn shader source into WGSL, via `WebGPUShaderProcessorWGSL`, `WebGPUShaderProcessorGLSL`, GLSLang and `WebGPUTintWASM`.
- **The browser's WebGPU implementation** — its job: provide the adapter and device and run the commands, via `navigator.gpu`.

**Steps:**
1. **App → engine (local):** `new WebGPUEngine(canvas, options)` returns early with a logged error when `navigator.gpu` is missing; otherwise it fills `swapChainFormat` with the browser's preferred canvas format ✅[^engine-src].
2. **Engine → browser (WebGPU API):** `initAsync()` requests an adapter with the engine options and throws when none comes back; it filters the requested features down to those the adapter supports ✅[^engine-src].
3. **Engine (local):** still in `initAsync()`, it creates its buffer manager, texture manager, caches, the bundle list (`WebGPUBundleList`) and the snapshot rendering object ✅[^engine-src].
4. **Engine → shader processors (local):** `createEffect` defaults to `ShaderLanguage.GLSL`; the engine hands WGSL to its WGSL processor and anything else to the GLSL one ✅[^engine-src].
5. **Engine → Babylon's CDN (network), GLSL only:** the first GLSL shader triggers loading GLSLang and Tint; by default the glslang JS and WASM files come from Babylon's CDN (content delivery network) under `/glslang/` ✅[^engine-src]. GLSLang produces SPIR-V, and `WebGPUTintWASM`, "a thin wrapper around the TintWASM bundle", converts it to WGSL ✅[^internals]. `convertSpirV2WGSL` runs only for GLSL, so WGSL skips both libraries ✅[^engine-src]. Babylon's own core shaders were rewritten in native WGSL in 2024 to avoid TintWASM in full-WGSL applications ✅[^wgpu].
6. **Engine → render pass (local), compatibility mode:** `compatibilityMode` is `true` by default, and every scene WebGL can render also renders on WebGPU without changes ✅[^ncm].
7. **Engine (local), NCM:** with `compatibilityMode = false`, the engine builds a bundle holding the commands to draw a submesh in a given context and reuses it each time that submesh is drawn there. It rebuilds the bundle when, for example, the material changes, a global context is changed on the engine, or vertex data is updated. All draws wait until `executeBundles()` at the end of the frame ✅[^ncm].
   - Instanced draws in a bundle use an indirect draw buffer, so a new instance count updates a GPU buffer instead of rebuilding the bundle ✅[^internals].
   - In this mode `setBindGroup` calls are made only once, at bundle creation; the internals page calls NCM "the expected way to use WebGPU" ✅[^internals].
8. **Engine (local), SR:** `engine.snapshotRendering = true` records the next frame's draw calls and replays them in every later frame, until SR is disabled or `engine.snapshotRenderingReset()` is called ✅[^sr]. `WebGPUSnapshotRendering` builds a bundle for each render texture and keeps a bundle list, because calls such as `setViewport` and `setScissorRect` are not allowed inside a bundle ✅[^internals].
   - Standard mode (`Constants.SNAPSHOTRENDERING_STANDARD`) still updates uniform buffers, so some material parameters can change; fast mode (`Constants.SNAPSHOTRENDERING_FAST`) updates only the scene uniform buffer, so the camera can move, and mesh uniform buffers can be updated "by hand" ✅[^sr].
   - The gain is on the JavaScript side; GPU time stays "more or less the same" ✅[^sr].
9. **Engine (local), compute shaders:** to run a compute shader, the engine closes the current render pass, runs the compute shader, then reopens the render pass ✅[^internals].
10. **Browser → engine, device loss:** unless context-loss handling is turned off, the engine runs `initAsync()` again and restores `snapshotRenderingMode` and `snapshotRendering` ✅[^engine-src].

## Worked example
Switching a scene to NCM and reading the engine's counters, with the output the NCM page shows ✅[^ncm]:

```js
engine.compatibilityMode = false;
// ... let at least one frame render, then in the console:
engine.countersLastFrame
// {numEnableEffects: 0, numEnableDrawWrapper: 2, numBundleCreationNonCompatMode: 0, numBundleReuseNonCompatMode: 2}
```

Reading it ✅[^ncm]:
- `numBundleReuseNonCompatMode: 2`: two bundles were reused in the last frame.
- `numBundleCreationNonCompatMode: 0`: none was built, which is the best case.
- If both counters were 0, the engine would not be in NCM at all.

A creation counter above 0 in every frame means some bundle is rebuilt each frame, the case in which NCM costs more than it saves ✅[^ncm].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A mesh's textures are not ready in the frame SR records | The mesh "will never be visible" ✅[^sr] | It is missing from the recording that every later frame replays ✅[^sr] |
| A mesh is outside the view when SR records, and the camera later turns to it | It stays invisible unless `alwaysSelectAsActiveMesh = true` ✅[^sr] | No draw calls were recorded for it ✅[^sr] |
| Meshes are added or removed while SR is on | Does not work in either mode ✅[^sr] | The replay holds only the recorded draw calls ✅[^sr] |
| The canvas is resized with SR on | At tag 9.40.0, `setSize` calls `snapshotRenderingReset()`, so the next frame is recorded again ✅[^engine-src]. The page's glow-layer example still disables SR on resize and re-enables it with `setTimeout(..., 1)` once the glow layer has recreated its texture ✅[^sr] | The automatic reset records the very next frame ✅[^engine-src]; an effect still rebuilding then is not in it |
| SR is disabled while a recording is in progress, such as during rapid resizes | Before pull request #18444 (merged May 11, 2026), the mode stayed at STANDARD: `engine.snapshotRendering` was true, `engine.snapshotRenderingMode` was 0, and toggling SR no longer restored FAST ✅[^pr18444] | `WebGPUSnapshotRendering` sets STANDARD temporarily while recording; the interrupted recording left it there, and the next enable saved STANDARD as the requested mode ✅[^pr18444] |
| An NCM bundle is rebuilt every frame | NCM "will actually hurt performance" ✅[^ncm] | Building a bundle has a cost that only a bundle living long enough makes up for ✅[^ncm] |
| Occlusion queries in NCM | Do not work ✅[^ncm] | Queries run where they are called, but NCM postpones all draws to `executeBundles()` ✅[^ncm] |
| One material left in GLSL in an app otherwise ported to WGSL | In a reported case, a single node material made WebGPU startup much slower, in `scene.executeWhenReady`; setting its `shaderLanguage` to WGSL brought it on par with WebGL ✅[^forum-startup] | A single GLSL shader is enough to load GLSLang and Tint and run the conversion (How it works, step 5) ✅[^engine-src] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Compatibility mode (default) | Every scene WebGL renders also renders, with no changes ✅[^ncm] | Gives up the NCM code path, which may improve performance ✅[^ncm] |
| NCM | Bundles reused across frames; bind groups set once per bundle ✅[^ncm][^internals] | Some code reorganization, features that stop working, and a gain to confirm by benchmark ✅[^ncm] |
| SR, standard mode | Uniform buffers still update, so some material changes work ✅[^sr] | No adding or removing meshes; gain on the JavaScript side only ✅[^sr] |
| SR, fast mode | The page says a scene can be handled "several orders of magnitude faster" than without SR ✅[^sr] | Only the scene uniform buffer updates by itself; mesh updates go through `SnapshotRenderingHelper` (since 7.32.0) or by hand ✅[^sr] |
| WGSL shaders | Faster startup, smaller downloads ✅[^wgsl] | `CustomMaterial` and `PBRCustomMaterial` still take GLSL ✅[^wgsl] |
| GLSL shaders kept from WebGL | GLSL compatibility is actively maintained ✅[^wgsl] | Conversion time and a WASM download at first use ✅[^wgsl] |

## Takeaways
- Write shaders in WGSL and set `shaderLanguage` on every material, node materials included, when an app targets WebGPU. [rule-candidate]
- Turn SR on inside `scene.executeWhenReady(...)` and set `alwaysSelectAsActiveMesh = true` on every mesh it should show. [rule-candidate]
- After switching to NCM, watch `engine.countersLastFrame`: a bundle-creation count above 0 in every frame means NCM is costing time. [rule-candidate]
- Expect SR to cut JavaScript time, not GPU time.

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebGPU Support](https://doc.babylonjs.com/setup/support/webGPU) — Babylon.js documentation, living. Rank 1. Backs: How it works step 5 (core shaders in WGSL). [^wgpu]
- [Writing shaders for WebGPU in WGSL](https://doc.babylonjs.com/setup/support/webGPU/webGPUWGSL) — Babylon.js documentation, living. Rank 1. Backs: Summary, Problem, Trade-offs. [^wgsl]
- [WebGPU Snapshot Rendering](https://doc.babylonjs.com/setup/support/webGPU/webGPUOptimization/webGPUSnapshotRendering) — Babylon.js documentation, living. Rank 1. Backs: Summary, Problem, How it works step 8, Edge cases, Trade-offs. [^sr]
- [WebGPU Non Compatibility Mode](https://doc.babylonjs.com/setup/support/webGPU/webGPUOptimization/webGPUNonCompatibilityMode) — Babylon.js documentation, living. Rank 1. Backs: Summary, Problem, How it works steps 6 and 7, Worked example, Edge cases, Trade-offs. [^ncm]
- [WebGPU Internals - Overview](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUOverview) — Babylon.js documentation, living. Rank 1. Backs: How it works steps 5, 7, 8 and 9, Trade-offs. [^internals]
- [webgpuEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/webgpuEngine.pure.ts) — Babylon.js repository, 2026. Rank 1. Backs: Summary, How it works steps 1 to 5 and 10, Edge cases. [^engine-src]
- [Dramatic increase in WebGPU startup time (whenReady)](https://forum.babylonjs.com/t/dramatic-increase-in-webgpu-startup-time-whenready/63620) — Babylon.js forum, 2026. Rank 6. Backs: Edge cases (leftover GLSL material). [^forum-startup]
- [Fix snapshot rendering permanently falling back to STANDARD mode (#18444)](https://github.com/BabylonJS/Babylon.js/pull/18444) — Babylon.js pull request, 2026. Rank 6. Backs: Edge cases (SR stuck in standard mode). [^pr18444]
- `babylonjs/backends/webgl-and-webgpu-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/backends/webgl-vs-webgpu.md` — the rule lists for SR, NCM, WGSL and compute shaders.
- `babylonjs/backends/using-the-webgpu-engine.md` — creating the engine with a WebGL fallback.
- `babylonjs/backends/webgl-and-webgpu-deep-dive.md` — the full investigation.
- `webgpu/` — the WebGPU API itself, including render bundles.
- `performance/` — performance engineering in general.
