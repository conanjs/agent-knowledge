---
schema: knowledge-doc/v1
type: reference
topic: babylonjs/backends
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; doc.babylonjs.com read on 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/backends/webgl-and-webgpu-deep-dive.md]
tags: [babylonjs, webgpu, webgl, webgl2, wgsl, glsl, porting, snapshot-rendering, compute-shaders]
ranked-sources: true
---

# WebGL and WebGPU engines in Babylon.js: differences, options and porting rules

## Summary
**TL;DR:** Babylon.js 9 renders through the WebGL `Engine` (WebGL2 first, WebGL1 as fallback) or through `WebGPUEngine`; the scene API is shared, and Babylon maintains both backends side by side ✅[^wgpu]. What differs is the engine's creation and options, a list of rules WebGPU enforces where WebGL was lenient ✅[^breaking], the shader language each path accepts ✅[^wgsl], and features only WebGPU has: compute shaders ✅[^compute], snapshot rendering ✅[^sr] and non compatibility mode ✅[^ncm].
**Use this when:** you look up a `WebGPUEngineOptions` or `EngineOptions` field, check a scene or custom shader against the WebGL-to-WebGPU porting rules, need the rules of WGSL (WebGPU Shading Language) shaders, snapshot rendering, non compatibility mode or compute shaders, or want to know what WebGL1 lacks compared with WebGL2.
**Not this doc:** creating the engine with a fallback, step by step → `babylonjs/backends/using-the-webgpu-engine.md`; why snapshot rendering and non compatibility mode are faster, and how shaders are converted → `babylonjs/backends/how-the-webgpu-engine-renders.md`.

## Scope
Babylon.js 9.x: the engine source read at tag 9.40.0 and the official documentation read on 2026-12-16. Covered: the engine classes and how to detect them, the options of both engines, the documented porting rules, shader languages and the WGSL rules for `ShaderMaterial`, the rules of snapshot rendering (SR), non compatibility mode (NCM) and compute shaders, WebGL1 gaps and known WebGPU gaps. Not covered: the WebGPU API itself, WebGPU in WebXR beyond the one creation rule below, and render-loop basics. Abbreviations used in the tables: GLSL = OpenGL Shading Language; WASM = WebAssembly; CDN = content delivery network; RTT = render target texture; XR = extended reality (as in WebXR).

## Catalog

### Engine classes and how to tell them apart

| Item | WebGL (`Engine`) | WebGPU (`WebGPUEngine`) |
|---|---|---|
| Creation | `new Engine(canvas, antialias?, options?, adaptToDeviceRatio?)`, synchronous ✅[^thin-src] | `new WebGPUEngine(canvas, options)` then `await engine.initAsync()`; the canvas may be an `HTMLCanvasElement` or an `OffscreenCanvas` ✅[^engine-src] |
| One-call creation | — | `WebGPUEngine.CreateAsync(canvas, options)` constructs, awaits `initAsync`, and on failure disposes the engine and rethrows ✅[^engine-src] |
| Support check | The constructor throws `"WebGL not supported"` when no context is returned ✅[^thin-src] | `await WebGPUEngine.IsSupportedAsync`: a static getter (no parentheses) resolving `false` without `navigator.gpu` or when `requestAdapter()` yields no adapter or rejects; the synchronous `IsSupported` warns `"You must call IsSupportedAsync for WebGPU!"` and returns `false` ✅[^engine-src] |
| `engine.name` | `"WebGL"` ✅[^thin-src] | `"WebGPU"` ✅[^engine-src] |
| `engine.version` | The WebGL context version, 1 or 2; `webGLVersion` returns the same and is kept "for back compat" ✅[^thin-src] | Always `1` ✅[^engine-src] |
| `getCaps().supportComputeShaders` | `false` ✅[^thin-src] | `true` ✅[^engine-src] |
| `antialias` default | `undefined`: the browser may or may not enable it ✅[^thin-src] | `true` (`options.antialias ?? true`) ✅[^engine-src] |

`EngineFactory.CreateAsync(canvas)` picks for you: it tries a WebGPU engine if supported, then a WebGL engine, then a null engine ✅[^breaking].

### `WebGPUEngineOptions` (tag 9.40.0)

All rows ✅[^engine-src].

| Option | Default | Effect |
|---|---|---|
| `powerPreference` | — | Asks for a discrete or an integrated adapter |
| `featureLevel` | — | Passed as the `featureLevel` of `GPURequestAdapterOptions` |
| `forceFallbackAdapter` | `false` | Only a fallback adapter may be returned; without one, `requestAdapter()` resolves to null |
| `xrCompatible` | `false` | Requests an XR-compatible adapter; experimental; can only be set at creation, never toggled on later |
| `deviceDescriptor` | `{}` | The `GPUDeviceDescriptor` used to create the device |
| `enableAllFeatures` | `false` | Requests every adapter feature; ignored when `deviceDescriptor.requiredFeatures` is set. Requested features the adapter lacks are dropped |
| `setMaximumLimits` | `false` | Requests the adapter's maximum limits; ignored when `deviceDescriptor.requiredLimits` is set |
| `maxWriteTextureUploadSize` | `65536` | Bytes up to which a raw texture upload with aligned rows uses `queue.writeTexture` instead of a staging buffer; `Infinity` always uses `writeTexture`, `0` always the staging buffer |
| `swapChainFormat` | `navigator.gpu.getPreferredCanvasFormat()` | Requested swap chain format |
| `canvasToneMapping` | `{ mode: "standard" }` | Canvas tone mapping; `"extended"` allows HDR (high dynamic range) presentation with `swapChainFormat: "rgba16float"` on supporting browsers and displays |
| `canvasColorSpace` | `"srgb"` | Output color space; `"display-p3"` changes how output colors are interpreted and does not convert them |
| `enableGPUDebugMarkers` | `false` | Adds debug markers to the GPU command lists |
| `glslangOptions`, `twgslOptions` | glslang JS and WASM from Babylon's CDN under `/glslang/` | Where to load the GLSL-to-WGSL libraries from; `GlslangOptions` takes `glslang` (an existing instance), `jsPath` and `wasmPath` |
| `compatibilityMode` (engine property, not an option) | `true` | `false` switches to NCM: "will improve performances but may not work in some scenes if some precautions are not taken" |

Extended tone mapping alone does not make an HDR image: it also needs the `"rgba16float"` swap-chain format, browser and display support, and a pipeline that keeps color values above 1 ✅[^wgpu].

### WebGL `EngineOptions` that pick the context

| Option | Default | Effect |
|---|---|---|
| `disableWebGL2Support` | `false` | Turns WebGL2 off even when supported ✅[^thin-src] |
| `useHighPrecisionFloats` | `true` | Compiles shaders with high-precision floats, if supported ✅[^thin-src] |
| `failIfMajorPerformanceCaveat` | — | Prevents falling back to a software implementation when no hardware device can be created ✅[^thin-src] |
| `adaptToDeviceRatio` (constructor argument) | `false` | Adapts to the device's viewport characteristics ✅[^thin-src] |

Without `disableWebGL2Support` the constructor asks for `webgl2` (or `experimental-webgl2`); a context lacking `deleteQuery` is downgraded to version 1; otherwise it asks for `webgl` (or `experimental-webgl`) ✅[^thin-src].

### Features only WebGPU has

| Feature | On a WebGL engine | On `WebGPUEngine` |
|---|---|---|
| Compute shaders (`ComputeShader`) | Not supported; the constructor logs `"This engine does not support compute shaders!"` and returns ✅[^cs-src] | Supported since v5.0 ✅[^compute] |
| Snapshot rendering (`engine.snapshotRendering = true`) | No effect ✅[^sr] | Records one frame's draw calls and replays them ✅[^sr] |
| Non compatibility mode (`engine.compatibilityMode = false`) | — (the property is marked "(WebGPU only)") ✅[^engine-src] | Reuses a bundle per submesh and context ✅[^ncm] |

### Rules when porting a scene from WebGL to WebGPU

From the breaking-changes page ✅[^breaking], except the first row ✅[^wgpu].

| Area | What WebGPU requires |
|---|---|
| Engine creation | Asynchronous: `await engine.initAsync()` |
| Reading pixels | `BaseTexture.readPixels`, `ProceduralTexture.getContent`, `ThinEngine.readPixels`, `CubeMapToSphericalPolynomialTools.ConvertCubeMapTextureToSphericalPolynomial` and `CopyTools.GenerateBase64StringFromTexture` return a promise, also in WebGL mode |
| Flush before reading | Done automatically; pass `flushRenderer = false` when the texture is known to be up to date; a read inside `engine.onEndFrameObservable` needs none |
| Arrays of textures in shaders | Index with an immediate value (`myTextures[0]`), not a loop variable |
| Samplers passed to functions | A compilation error; mark the function with `#define inline` so the inliner replaces the call |
| Declared samplers | Every declared sampler needs a bound value, even unused; a `"numBindings mismatch"` warning probably means one is unbound |
| Custom attributes in `ShaderMaterial`, `CustomMaterial`, `PBRCustomMaterial` | Must be declared in the attributes the shader uses (for `ShaderMaterial`, the `attributes` array of its options) |
| The same attribute listed several times when creating a `ShaderMaterial` | Worked in WebGL, fails in WebGPU |
| `Viewport(x, y, w, h)` | Each value between 0 and 1, with `x + w <= 1` and `y + h <= 1` |
| `TEXTUREFORMAT_LUMINANCE` | Not supported |
| Z-fighting with a large depth range | If you see it, set `engine.useReverseDepthBuffer = true` after `initAsync()`; keep `camera.minZ` as large as the scene allows; for the best precision use a floating-point depth buffer, which `stencil: false` gives (`depth32float`) when the scene needs no stencil; custom shaders that write or read depth, and materials with their own `depthFunction`, must handle the reversed range |
| WebGPU engine meant for WebXR | Pass `xrCompatible: true` at construction. Babylon does not replace an existing WebGPU engine or scene with WebGL if XR entry fails: select WebGL before creating the scene and its resources, or dispose and rebuild the app with WebGL |

### Which shader language each path takes

| Path | Language | What happens |
|---|---|---|
| Babylon's own core shaders | WGSL | Rewritten in native WGSL in 2024 so full-WGSL apps avoid TintWASM ✅[^wgpu] |
| An effect created without a language | GLSL | `createEffect` defaults `shaderLanguage` to `ShaderLanguage.GLSL` ✅[^engine-src] |
| GLSL code on WebGPU | GLSL | Compiled to WGSL with internal tools, which "takes some time and downloads a WASM library" ✅[^wgsl] |
| `ShaderMaterial` with `shaderLanguage: ShaderLanguage.WGSL` | WGSL | Code goes in `ShaderStore.ShadersStoreWGSL` instead of `ShaderStore.ShadersStore` ✅[^wgsl]; no GLSL conversion runs ✅[^engine-src] |
| `CustomMaterial`, `PBRCustomMaterial` | GLSL | Injected code must stay GLSL, for backward compatibility ✅[^wgsl] |
| `ComputeShader` | WGSL only | Code passed directly, or as a key of `ShaderStore.ShadersStoreWGSL` ✅[^compute] |
| Any shader on WebGL2 | GLSL | Converted automatically to GLSL v3.0; custom GLSL v2.0 works on WebGL1 and WebGL2, v3.0-only code needs WebGL2 ✅[^webgl2] |

### Rules for WGSL in `ShaderMaterial`

All rows ✅[^wgsl].

| Rule | Why |
|---|---|
| Read inputs through `vertexInputs.XXX` and `fragmentInputs.XXX`, never `input.XXX` | The engine may convert some inputs (an integer `position` becomes float); `input.XXX` is the raw value |
| Do not write `@group(X) @binding(Y)` | The system adds the decorations |
| Do not list `"color"` in `attributes` | It is added when a `"color"` vertex buffer is attached; listing it gives `"Attribute shader location (1) is used more than once"` |
| Read scene and mesh uniforms as `scene.xxx` and `mesh.xxx` | After `#include<sceneUboDeclaration>` / `#include<meshUboDeclaration>` and `uniformBuffers: ["Scene", "Mesh"]` |
| Adjust normalized device coordinate (NDC) z | z lies in -1..1 in GLSL and 0..1 in WGSL; x and y do not change |
| Prefer WGSL for new shaders | "for faster startup time and smaller download sizes" |

### Rules for snapshot rendering

All rows ✅[^sr], except the last ✅[^engine-src].

| Rule | Detail |
|---|---|
| Enable when everything is ready | A mesh whose textures are not ready in the recorded frame "will never be visible"; set `engine.snapshotRendering = true` inside `scene.executeWhenReady(...)` |
| Set `alwaysSelectAsActiveMesh = true` on all meshes | A mesh not displayed while recording gets no draw calls and stays invisible later |
| No adding or removing meshes | In both modes: disable SR, change the scene, re-enable SR |
| Apply changes the current mode does not support with `engine.snapshotRenderingReset()` | It records a new snapshot on the next frame; call it once that frame renders the new state |
| Fast mode: update non-scene uniform buffers yourself | The page's example is the sky position; `SnapshotRenderingHelper` (since 7.32.0) simplifies fast mode with `updateMesh()` (changed position, rotation or scaling), `updateMeshesForEffectLayer()` (glow and highlight layers) and `fixMeshes()` (meshes added later) |
| Fast mode: Inspector counters | The Active counters and Total vertices stay at 0 |
| `snapshotRenderingReset(forceFullRecording)` | `forceFullRecording` (default `false`) matters only with `snapshotRenderingReuseDraws` (default `false`) on |

### Rules for non compatibility mode

All rows ✅[^ncm].

| Situation | Rule |
|---|---|
| Changing `sideOrientation`, `disableDepthWrite`, `forceDepthWrite`, `depthFunction`, `disableColorWrite`, `zOffset` or `stencil` on a material after switching | Call `mesh.resetDrawCache()` or `scene.resetDrawCache()` |
| Changing `samples` on a post-process or RTT | Call `scene.resetDrawCache()`, or rendering fails with `Attachment state of renderBundles[0] ([RenderBundle]) is not compatible ...` |
| Occlusion queries, `Material.separateCullingPass = true` | Do not work: do not switch to NCM if you need them |
| Meshes with different skeletons or morph targets | Give each its own material (clone it) |
| Two cameras rendering into one RTT through `outputRenderTarget` | Set `rtt.renderPassId = undefined` |
| `Material.needDepthPrePass` | Works, but creates new bundles every frame |
| Deciding to keep NCM | Benchmark: even with no bundle re-creation it may not beat compatibility mode |

Cache counters that should average 0 per frame: `WebGPUCacheBindGroups.NumBindGroupsCreatedLastFrame` ✅[^bgcache] and `WebGPUCacheRenderPipeline.NumPipelineCreationLastFrame` ✅[^rpcache].

### Rules for compute shaders

| Rule | Source |
|---|---|
| Write the shader in WGSL | ✅[^compute] |
| Pass `bindingsMapping` (variable name → `{ group, binding }`): browsers do not support reflection for WGSL yet | ✅[^cs-src] |
| Set inputs with `setTexture`, `setStorageTexture`, `setUniformBuffer`, `setStorageBuffer`, `setTextureSampler`; run with `dispatch()` or `dispatchWhenReady()` | ✅[^compute] |
| A storage texture can be written, not read; pass it as a regular texture to read it | ✅[^compute] |
| Create a `UniformBuffer` layout with `addUniform` in the shader's property order, then `update()` to send it; with a single property, `updateXXX()` also creates the layout | ✅[^compute] |
| `StorageBuffer.read` waits for `Engine.onEndFrameObservable`, so it needs a render loop, unless `noDelay` (4th parameter) is `true` | ✅[^compute] |
| A storage buffer reused as an instanced vertex buffer is created with `BUFFER_CREATIONFLAG_VERTEX` (Boids sample `#3URR7V#186`) | ✅[^computemd] |

### What WebGL1 lacks compared with WebGL2

All rows ✅[^webgl2].

| Feature | WebGL2 | WebGL1 |
|---|---|---|
| Uniform buffer objects | One call sends a typed array of uniforms | Each uniform is sent separately |
| 3D textures, 2D array textures | Yes | Cannot be created |
| Transform feedback (GPU particles) | Yes | Not supported |
| Shadow samplers (hardware depth comparison), 32-bit shadow depth | Yes | Poisson sampling, 16-bit precision |
| `renderTarget.samples > 1` | Multisampling | No effect |
| Non-power-of-two textures | Used as they are | Resized to a power of two, which may cost performance |
| Depth frag, standard derivatives, texture LOD (level of detail), VAO (vertex array objects), MRT (multiple render targets), occlusion queries | Built in | Through an extension |

### Known WebGPU gaps

The status page calls the WebGPU implementation complete, with all features available on both backends besides a few exceptions ✅[^status]:

| Gap | Source |
|---|---|
| Point Cloud System: point sizes other than 1 are ignored | ✅[^status] |
| Triangle fan and line loop drawing modes: not implemented | ✅[^status] |
| GPU timing in the Inspector: does not work in Chrome unless Chrome is started with `--enable-dawn-features=allow_unsafe_apis` | ✅[^status] |
| glTF vertex buffers in non-float formats (as Meshopt compression produces): not supported yet | ✅[^misc] |

## Lookup notes
- **"Migration only means async creation" is wrong as a porting guide.** The WebGPU overview says initialization is "the only difference" ✅[^wgpu], but the breaking-changes page lists asynchronous pixel reads and shader rules that fail in WebGPU ✅[^breaking], and the status page lists incomplete features ✅[^status]. Check the porting table above before switching.
- **Compute shaders never run on WebGL2.** "WebGL does not support compute shaders"; the hydraulic-erosion sample also runs on WebGL2 only because it does its work on the CPU there ✅[^compute]. Check `engine.getCaps().supportComputeShaders` and write your own fallback.
- **The internals overview's shader paragraph is outdated.** It still says WebGPU uses the same GLSL shaders as WebGL, converted through GLSLang and TintWASM ✅[^internals]; the core shaders were rewritten in WGSL in 2024 ✅[^wgpu], and at tag 9.40.0 the conversion runs only for GLSL shaders ✅[^engine-src].
- **WebGPU is not automatically faster.** In a 2021 thread, 22,500 non-instanced cubes ran slower on WebGPU; the answer was that WebGL2 binds buffers in one call through a VAO while WebGPU needs 6 to 10 calls per mesh, that such a scene is bound by JavaScript on both backends, and that same or better performance than WebGL was expected if the non compatibility mode work succeeded ✅[^forum-slow]. The current pages still make the gains conditional: SR speeds up the JavaScript side only ✅[^sr], and NCM needs benchmarking ✅[^ncm].
- **"NCM is a work in progress, not for production" is outdated.** That was the 2021 advice ✅[^forum-slow]; the internals overview now calls NCM "the expected way to use WebGPU" ✅[^internals]. It stays opt-in, with the rules above.
- **Rendering differences that remain.** Exponential shadow maps use a half-float texture on WebGPU (linear filtering of 32-bit float textures is not supported) instead of 32-bit float on WebGL, giving under 2.5% errors in a validation test ✅[^misc]. The same scene can z-fight more in WebGPU than in WebGL on one machine and less on another; `readPixels` is slow when the width is not divisible by 64 and very slow on half-float textures ✅[^breaking].
- **⚖️ open conflict: which class `WebGPUEngine` extends.** The internals overview says it "extends Engine", with a mid-term goal of having engines extend `ThinEngine` or a thin version directly ✅[^internals] (Rank 1). The source at tag 9.40.0 declares `export class WebGPUEngine extends ThinWebGPUEngine` ✅[^engine-src] (Rank 1). In a headless run on 9.40.0, walking the prototype chain of `WebGPUEngine` printed `WebGPUEngine > ThinWebGPUEngine > AbstractEngine` ✅[^lab], which matches the 9.40.0 source: `Engine` is not in that chain. No third source settles which describes the current design; code that uses `instanceof Engine` to detect a WebGPU engine should be checked against the version in use, and `engine.name` (table above) avoids the question.

## Takeaways
- Run every custom shader and every pixel-reading call through the porting table before switching an app to WebGPU. [rule-candidate]
- Write new `ShaderMaterial` and compute shaders in WGSL, and set `shaderLanguage: ShaderLanguage.WGSL` on each WGSL material. [rule-candidate]
- Never assume compute shaders exist: test `engine.getCaps().supportComputeShaders` first. [rule-candidate]
- Treat snapshot rendering and non compatibility mode as opt-in optimizations with rules, and benchmark them.
- Detect the backend with `engine.name`, not with `instanceof`.

## Verification status
- Verified: 79 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebGPU Support](https://doc.babylonjs.com/setup/support/webGPU) — Babylon.js documentation, living. Rank 1. Backs: Summary, porting table (async creation), shader languages (core shaders), HDR note, Lookup notes. [^wgpu]
- [WebGPU Status](https://doc.babylonjs.com/setup/support/webGPU/webGPUStatus) — Babylon.js documentation, living. Rank 1. Backs: Known WebGPU gaps, Lookup notes. [^status]
- [WebGPU Breaking Changes](https://doc.babylonjs.com/setup/support/webGPU/webGPUBreakingChanges) — Babylon.js documentation, living. Rank 1. Backs: Summary, `EngineFactory`, porting table, Lookup notes. [^breaking]
- [WebGL2 Support](https://doc.babylonjs.com/setup/support/webGL2) — Babylon.js documentation, living. Rank 1. Backs: shader languages (WebGL2), WebGL1 table. [^webgl2]
- [Writing shaders for WebGPU in WGSL](https://doc.babylonjs.com/setup/support/webGPU/webGPUWGSL) — Babylon.js documentation, living. Rank 1. Backs: Summary, shader languages, WGSL rules. [^wgsl]
- [WebGPU Snapshot Rendering](https://doc.babylonjs.com/setup/support/webGPU/webGPUOptimization/webGPUSnapshotRendering) — Babylon.js documentation, living. Rank 1. Backs: Summary, WebGPU-only features, SR rules, Lookup notes. [^sr]
- [WebGPU Non Compatibility Mode](https://doc.babylonjs.com/setup/support/webGPU/webGPUOptimization/webGPUNonCompatibilityMode) — Babylon.js documentation, living. Rank 1. Backs: Summary, WebGPU-only features, NCM rules, Lookup notes. [^ncm]
- [WebGPU Internals - Overview](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUOverview) — Babylon.js documentation, living. Rank 1. Backs: Lookup notes (outdated shader paragraph, NCM, open conflict). [^internals]
- [WebGPU Internals - Bind Group Cache](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUCacheBindGroup) — Babylon.js documentation, living. Rank 1. Backs: NCM cache counter. [^bgcache]
- [WebGPU Internals - Render Pipeline Cache](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUCacheRenderPipeline) — Babylon.js documentation, living. Rank 1. Backs: NCM cache counter. [^rpcache]
- [WebGPU Internals - Miscellaneous](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUMiscellaneous) — Babylon.js documentation, living. Rank 1. Backs: Known WebGPU gaps (glTF), Lookup notes (shadow maps). [^misc]
- [Compute Shaders](https://doc.babylonjs.com/features/featuresDeepDive/materials/shaders/computeShader) — Babylon.js documentation, living. Rank 1. Backs: Summary, WebGPU-only features, shader languages, compute rules, Lookup notes. [^compute]
- [computeShader.md at commit c64b40b](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/materials/shaders/computeShader.md) — Babylon.js Documentation repository, 2026. Rank 1. Backs: compute rules (Boids sample). [^computemd]
- [webgpuEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/webgpuEngine.pure.ts) — Babylon.js repository, 2026. Rank 1. Backs: engine classes table, `WebGPUEngineOptions`, WebGPU-only features, shader languages, SR rules, Lookup notes. [^engine-src]
- [thinEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/thinEngine.pure.ts) — Babylon.js repository, 2026. Rank 1. Backs: engine classes table, `EngineOptions`. [^thin-src]
- [computeShader.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Compute/computeShader.pure.ts) — Babylon.js repository, 2026. Rank 1. Backs: WebGPU-only features, compute rules (`bindingsMapping`). [^cs-src]
- [Why WebGPU backend is slower?](https://forum.babylonjs.com/t/why-webgpu-backend-is-slower/24091) — Babylon.js forum, 2021. Rank 6. Backs: Lookup notes (performance, NCM). [^forum-slow]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. [^lab]
- `babylonjs/backends/webgl-and-webgpu-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/backends/using-the-webgpu-engine.md` — create a `WebGPUEngine` with a WebGL fallback and check which backend runs.
- `babylonjs/backends/how-the-webgpu-engine-renders.md` — shader conversion, compatibility and non compatibility mode, snapshot rendering.
- `babylonjs/backends/webgl-and-webgpu-deep-dive.md` — the full investigation.
- `webgpu/` — the WebGPU API underneath `WebGPUEngine`.
- `threejs/` — another web 3D library with WebGL and WebGPU renderers.
- `performance/` — performance engineering in general.
