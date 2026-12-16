---
schema: deep-dive/v1
topic: babylonjs/backends
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; doc.babylonjs.com read on 2026-12-16)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: babylonjs/backends/webgl-vs-webgpu.md, on: 2026-12-16 }
  - { path: babylonjs/backends/using-the-webgpu-engine.md, on: 2026-12-16 }
  - { path: babylonjs/backends/how-the-webgpu-engine-renders.md, on: 2026-12-16 }
tags: [babylonjs, webgpu, webgl, webgl2, wgsl, glsl, snapshot-rendering, render-bundles, compute-shaders, fallback]
ranked-sources: true
---

# Babylon.js rendering backends: WebGPU and WebGL compared

## Summary

**TL;DR:** Babylon.js 9 draws a scene through one of two engines: `WebGPUEngine` or the WebGL `Engine`, which tries WebGL2 first and falls back to WebGL1. The documented startup awaits `WebGPUEngine.IsSupportedAsync`, then creates a `WebGPUEngine` and awaits `initAsync()`, or else returns `new Engine(canvas, true)` ✅[^breaking]. Snapshot rendering is a WebGPU-only mode and has no effect on WebGL ✅[^sr]. The other WebGPU-only gains (compute shaders, non compatibility mode bundles, native WGSL shaders) come with rules of their own, listed in §5 and §6.

**Use this when:** you choose or create the rendering engine of a Babylon.js 9 app, port a WebGL scene or custom shaders to WebGPU, write WGSL (WebGPU Shading Language) for `ShaderMaterial` or `ComputeShader`, turn on snapshot rendering or non compatibility mode, or need to know what WebGL1 lacks compared with WebGL2.

**Depth:** engine creation, options and feature detection for both backends; WebGL2 and WebGL1 selection; the documented breaking changes from WebGL to WebGPU; shader languages and the GLSL (OpenGL Shading Language) to WGSL conversion; snapshot rendering (standard and fast modes); non compatibility mode and its render bundles; compute shaders and storage buffers; known WebGPU gaps and WebGL1 gaps; misconceptions and reported bugs. It does not explain the raw WebGPU API, the render loop, or WebGPU in WebXR.

## 1. Mental model

### The problem

An app wants WebGPU where the browser offers it and WebGL everywhere else, without writing its scene twice. Babylon.js maintains WebGL and WebGPU support "side by side for the foreseeable future" ✅[^wgpu]. Its status page calls the WebGPU implementation complete, with all features available on both backends "besides a few exceptions" ✅[^status].

### The thesis

The scene API is the same on both backends; what differs is (1) how the engine is created, (2) a list of rules WebGPU enforces where WebGL was lenient, and (3) optional WebGPU-only fast paths that only pay off when the app follows their rules. The backend is chosen once, before the scene exists: creating a WebGPU engine is asynchronous, and Babylon does not replace an existing WebGPU engine or scene with WebGL if XR entry fails, so an app offering a fallback must select WebGL before creating the scene and its resources, or fully dispose and rebuild the application with WebGL ✅[^breaking].

### Analogy

Think of the engine as the printer driver behind a word processor. The document (the scene) is the same; the driver decides how it reaches the paper. A newer driver (WebGPU) can print faster through special modes such as "print the same page again from memory" (snapshot rendering), but it refuses some things the old driver silently tolerated, such as an unbound sampler.

### Scope

Covered: creating and detecting each backend, the differences an app author must handle, and the WebGPU-only features. Not covered: the WebGPU API itself (`knowledge/webgpu/`), scene and render-loop basics, materials and lights beyond what changes per backend, and WebGPU in WebXR.

## 2. Concept architecture

| Part | What it is |
|---|---|
| `Engine` | The WebGL engine. By default it asks for a WebGL2 context and falls back to WebGL1 when none is available; `engine.webGLVersion` tells which one runs ✅[^webgl2] |
| `WebGPUEngine` | "The main entry point for the WebGPU implementation" ✅[^internals]; created with a `WebGPUEngineOptions` object (§5.1) |
| `EngineFactory` | A helper that first tries a WebGPU engine if supported, then a WebGL engine, and finally a null engine ✅[^breaking] |
| Shader stores | GLSL shaders can be stored in `ShaderStore.ShadersStore`, WGSL shaders in `ShaderStore.ShadersStoreWGSL` ✅[^compute]; `ShaderLanguage.GLSL` or `ShaderLanguage.WGSL` tells the engine which language a shader is in (§3.3) |
| GLSLang and TintWASM (twgsl) | The WebAssembly (WASM) libraries that turn GLSL into WGSL on WebGPU: GLSLang produces SPIR-V, and `WebGPUTintWASM` is "a thin wrapper around the TintWASM bundle" that converts SPIR-V to WGSL ✅[^internals] |
| Snapshot rendering (SR) | A WebGPU-only rendering mode with a standard and a fast mode, built on render bundles (§3.4) |
| Compatibility mode and non compatibility mode (NCM) | `WebGPUEngine.compatibilityMode` is true by default; setting it to false switches to NCM, also called the fast path ✅[^ncm] |
| `ComputeShader`, `StorageBuffer`, `UniformBuffer` | Compute shaders are a WebGPU-only feature (since v5.0); a `ComputeShader` takes textures, storage textures, `UniformBuffer`s, `StorageBuffer`s and samplers as inputs ✅[^compute] |

## 3. How it works

### 3.1 How `Engine` picks WebGL2 or WebGL1

At tag 9.40.0, unless `options.disableWebGL2Support` is set, the constructor asks the canvas for a `webgl2` (or `experimental-webgl2`) context and sets the version to 2; a context without `deleteQuery` is downgraded to version 1. Without a WebGL2 context it asks for `webgl` (or `experimental-webgl`) and throws `"WebGL not supported"` when none is returned ✅[^thin-src].

### 3.2 How a `WebGPUEngine` comes to life

1. **Constructor.** `new WebGPUEngine(canvas, options)` accepts an `HTMLCanvasElement` or an `OffscreenCanvas`, and antialiasing defaults to true (`options.antialias ?? true`). Without `navigator.gpu` it logs `"WebGPU is not supported by your browser."` and returns early; otherwise it fills `swapChainFormat` with `navigator.gpu.getPreferredCanvasFormat()` when none is given.
2. **`initAsync(glslangOptions?, twgslOptions?)`** returns a `Promise<void>`. It requests an adapter with the engine options and loads the clear shaders, and throws `"Could not retrieve a WebGPU adapter (adapter is null or undefined)."` when no adapter comes back.
3. **Device features and limits.** The requested features (`deviceDescriptor.requiredFeatures`, or every adapter feature when `enableAllFeatures` is set) are filtered down to those the adapter supports; `setMaximumLimits` fills `requiredLimits` from the adapter's limits only when `deviceDescriptor.requiredLimits` is not set.
4. **Engine objects.** Still inside `initAsync`, the engine creates its buffer manager, texture manager and caches, the render bundle list (`WebGPUBundleList`) and the snapshot rendering object with the current snapshot mode.
5. **Device loss.** When the device is lost (and context-loss handling is not turned off), the engine runs `initAsync` again and then restores `snapshotRenderingMode` and `snapshotRendering`.

Steps 1 to 5 are read from the source at tag 9.40.0 ✅[^engine-src].

`WebGPUEngine.CreateAsync(canvas, options = {})` packs steps 1 and 2: it constructs the engine, awaits `initAsync(options.glslangOptions, options.twgslOptions)`, and on failure disposes the engine and rethrows. For detection, `WebGPUEngine.IsSupportedAsync` is a static getter (no call parentheses) returning a `Promise<boolean>`: false without `navigator.gpu`, otherwise whether `navigator.gpu.requestAdapter()` yields an adapter, and false if that request rejects. The synchronous `IsSupported` getter logs `"You must call IsSupportedAsync for WebGPU!"` and always returns false ✅[^engine-src].

### 3.3 How shaders reach each backend

- **WebGL2.** When WebGL2 is enabled, shaders are converted automatically to GLSL v3.0 ✅[^webgl2].
- **WebGPU.** `createEffect` defaults its `shaderLanguage` to `ShaderLanguage.GLSL`, and the engine uses its WGSL shader processor for `ShaderLanguage.WGSL` and the GLSL one otherwise. GLSLang and Tint are loaded the first time a GLSL shader needs them (`if (shaderLanguage === ShaderLanguage.GLSL && !this._glslangAndTintAreFullyLoaded)`), and `convertSpirV2WGSL` runs only when the shader language is GLSL, so WGSL code skips both. By default the glslang JS and WASM files come from Babylon's CDN (content delivery network) under `/glslang/` ✅[^engine-src].
- **Babylon's own shaders.** In 2024 the team rewrote all core engine shaders in native WGSL "to avoid the use of TintWASM in full WGSL applications" ✅[^wgpu]. The WGSL page states that most of the main shaders are written in WGSL, that compatibility with GLSL is actively maintained, and that a GLSL shader is detected and compiled to WGSL with internal tools, which "takes some time and downloads a WASM library" ✅[^wgsl].

### 3.4 How snapshot rendering works

Setting `engine.snapshotRendering = true` records the draw calls of the next frame and replays that recording in every later frame, until the mode is disabled or `engine.snapshotRenderingReset()` is called ✅[^sr]. Under the hood, `WebGPUSnapshotRendering` creates a bundle for each render texture (a render target texture or the swap chain texture) and keeps a bundle list, because some calls such as `setViewport` and `setScissorRect` are not supported inside bundles ✅[^internals].

The gain is on the JavaScript side only: GPU performance stays "more or less the same", though small GPU gains may show depending on the browser. The two modes differ in what still updates: in standard mode (`Constants.SNAPSHOTRENDERING_STANDARD`) uniform buffers are still updated, so some dynamic behaviour works, such as changing some material parameters; in fast mode (`Constants.SNAPSHOTRENDERING_FAST`) only the scene uniform buffer is updated automatically, so camera moves work, and mesh uniform buffers can still be updated "by hand" ✅[^sr].

### 3.5 How non compatibility mode works

In NCM the engine builds a bundle holding the commands to draw a submesh in a given context and reuses it each time that submesh is drawn there. Building a bundle has a cost, so if the bundle is recreated every frame, NCM "will actually hurt performance". A bundle is recreated when, for example, the material changes, some global context is changed directly on the engine, or vertex data is updated. All draws are postponed to the end of the frame, when `executeBundles()` is called ✅[^ncm].

Instanced draws inside a bundle use an indirect draw buffer, so a change in instance count updates a GPU buffer instead of forcing a bundle re-creation. The internals page calls NCM "the expected way to use WebGPU", since bind groups are then set only once, at bundle creation ✅[^internals].

### 3.6 How compute shaders run

`WebGPUEngine` reports `supportComputeShaders: true` in its caps ✅[^engine-src], while the WebGL engine reports `supportComputeShaders: false` ✅[^thin-src]. The `ComputeShader` constructor checks `engine.getCaps().supportComputeShaders` and, when it is false, logs `"This engine does not support compute shaders!"` and returns ✅[^cs-src].

## 4. Worked examples

### 4.1 WebGPU with a WebGL fallback

The breaking-changes page gives this `createEngine`, and the shorter `return EngineFactory.CreateAsync(document.getElementById("renderCanvas"));` as an alternative ✅[^breaking]:

```js
import { Engine } from "@babylonjs/core/Engines/engine";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";

async function createEngine() {
  const webGPUSupported = await WebGPUEngine.IsSupportedAsync;
  if (webGPUSupported) {
    const engine = new WebGPUEngine(document.getElementById("renderCanvas"));
    await engine.initAsync();
    return engine;
  }
  return new Engine(document.getElementById("renderCanvas"), true);
}
```

Input: a browser without `navigator.gpu`. `IsSupportedAsync` resolves `false` (§3.2), and the function returns a WebGL `Engine`.

### 4.2 How the Playground chooses, step by step

At tag 9.40.0 the Playground's renderer (`rendererComponent.tsx`):

1. awaits `WebGPUEngine.IsSupportedAsync` before each run;
2. uses WebGPU when the URL query contains `webgpu` and WebGPU is supported, or when the stored `engineVersion` setting is `"WebGPU"` (then only if supported); the stored setting defaults to `"WebGL2"`, and `"WebGL"` forces WebGL1;
3. hard-resets the canvas when the engine kind changes between runs;
4. creates `new WebGPUEngine(canvas, { enableAllFeatures: true, setMaximumLimits: true, enableGPUDebugMarkers: true })` and awaits `initAsync()`; if either throws, it logs `"WebGPU not supported. Falling back to WebGL."` and creates `new Engine(canvas, true, { disableWebGL2Support: forceWebGL1, preserveDrawingBuffer: true, stencil: true })`.

Steps 1 to 4 are read from that file ✅[^pg-src]. Unlike 4.1, this also falls back when `initAsync()` fails after `IsSupportedAsync` said yes.

### 4.3 A WGSL `ShaderMaterial`

The WGSL page builds the material with `shaderLanguage: ShaderLanguage.WGSL`, stores the code under `myShaderVertexShader` and `myShaderFragmentShader` in `ShaderStore.ShadersStoreWGSL`, and reads uniforms in the vertex shader through `scene.` and `mesh.`, as in `vertexOutputs.position = scene.viewProjection * mesh.world * vec4<f32>(vertexInputs.position, 1.0);` ✅[^wgsl]:

```js
const mat = new ShaderMaterial("shader", scene, { vertex: "myShader", fragment: "myShader" }, {
  attributes: ["position", "uv", "normal"],
  uniformBuffers: ["Scene", "Mesh"],
  shaderLanguage: ShaderLanguage.WGSL,
});
```

### 4.4 A compute shader with explicit bindings

```js
const cs1 = new ComputeShader("myCompute", engine, { computeSource: copyTextureComputeShader }, { bindingsMapping: {
  "dest": { group: 0, binding: 0 },
  "src": { group: 0, binding: 2 }
} });
cs1.setTexture("src", src);
cs1.setStorageTexture("dest", dest);
```

The inputs are set with methods such as `setTexture` and `setStorageTexture`, and the shader runs with `dispatch()` or `dispatchWhenReady()` ✅[^compute]. Playground `#3URR7V#183` (engine `webgpu`) multiplies two matrices with three storage buffers, two for the inputs and one for the result, which it reads back and dumps to the console log; the Boids sample (`#3URR7V#186`) uses its storage buffers as instanced vertex buffers, so it flags them `BUFFER_CREATIONFLAG_VERTEX` when creating them ✅[^computemd].

### 4.5 Fast snapshot rendering with the helper

```js
const sr = new SnapshotRenderingHelper(scene);
// ... make sure the scene is loaded/created
sr.enableSnapshotRendering();
```

After that, the helper's `updateMesh()` applies a mesh's changed position, rotation or scaling, `updateMeshesForEffectLayer()` makes a new glow or highlight layer work in fast mode, and `fixMeshes()` prepares meshes added later; the class exists since Babylon.js 7.32.0 ✅[^sr].

### 4.6 Reading the NCM counters

Output shown on the NCM page: `engine.countersLastFrame` returned `{numEnableEffects: 0, numEnableDrawWrapper: 2, numBundleCreationNonCompatMode: 0, numBundleReuseNonCompatMode: 2}`, that is, two bundles reused and none created in the last frame. The best case is a creation counter of 0, and both counters at 0 mean the engine is not in NCM ✅[^ncm].

## 5. Reference & invariants

### 5.1 `WebGPUEngineOptions` (tag 9.40.0)

| Option | Default | Meaning |
|---|---|---|
| `powerPreference`, `featureLevel` | — | Adapter category (discrete or integrated) and the `featureLevel` of `GPURequestAdapterOptions` |
| `forceFallbackAdapter` | `false` | Only a fallback adapter may be returned; `requestAdapter()` resolves to null if the user agent supports none |
| `xrCompatible` | `false` | Requests an XR-compatible adapter; experimental; must be set when the engine is created and cannot be toggled on later |
| `deviceDescriptor`, `enableAllFeatures`, `setMaximumLimits` | `enableAllFeatures: false`, `setMaximumLimits: false` | The device descriptor; enable every adapter feature, or request the adapter's maximum limits. Each flag is ignored when `deviceDescriptor.requiredFeatures` (resp. `requiredLimits`) is set |
| `maxWriteTextureUploadSize` | `65536` | Largest raw texture upload written with `queue.writeTexture` when its rows could also come from a staging buffer; `Infinity` always uses `writeTexture`, `0` uses the staging buffer for every upload with aligned rows |
| `swapChainFormat` | `navigator.gpu.getPreferredCanvasFormat()` | The requested swap chain format |
| `canvasToneMapping`, `canvasColorSpace` | `{ mode: "standard" }`, `"srgb"` | Canvas presentation tone mapping and output color space; `"display-p3"` changes how colors are interpreted and does not convert them |
| `enableGPUDebugMarkers` | `false` | Adds debug markers to the GPU command lists |
| `glslangOptions`, `twgslOptions` | glslang from Babylon's CDN | How to load the glslang and twgsl libraries; `GlslangOptions` has `glslang` (an existing instance), `jsPath` and `wasmPath` |
| `compatibilityMode` (engine property) | `true` | True renders all existing scenes like WebGL; false "will improve performances but may not work in some scenes if some precautions are not taken" |

Every row is read from the source at tag 9.40.0 ✅[^engine-src]. `canvasToneMapping: { mode: "extended" }` alone does not create an HDR (high dynamic range) image: it needs the `"rgba16float"` swap-chain format, browser and display support, and a rendering pipeline that keeps color values above 1 ✅[^wgpu].

### 5.2 `Engine` (WebGL) options that pick the backend

`EngineOptions` extends `AbstractEngineOptions` and `WebGLContextAttributes`; `disableWebGL2Support` turns WebGL2 off even when supported; `useHighPrecisionFloats` is true by default; `failIfMajorPerformanceCaveat` prevents falling back to a software implementation. The constructor's `antialias` defaults to `undefined` (the browser may or may not enable it) and `adaptToDeviceRatio` to `false`. `webGLVersion` is kept "for back compat", and the source says to use `version` instead ✅[^thin-src].

### 5.3 Rules when porting a scene to WebGPU

Engine initialization "must be asynchronous" ✅[^wgpu]. The rest of the list comes from the breaking-changes page:

| Rule | Source wording |
|---|---|
| Pixel reads | Reading a texture is asynchronous in WebGPU, so `BaseTexture.readPixels`, `ProceduralTexture.getContent`, `ThinEngine.readPixels`, `CubeMapToSphericalPolynomialTools.ConvertCubeMapTextureToSphericalPolynomial` and `CopyTools.GenerateBase64StringFromTexture` return a promise, "even in WebGL mode" |
| Flush before a read | Automatic; pass `flushRenderer = false` when the texture is known to be up to date; a read inside `engine.onEndFrameObservable` needs no flush |
| Texture arrays in shaders | The index must be an immediate value: `myTextures[0]` works, `myTextures[i]` with a loop variable does not |
| Samplers as function arguments | Fail with a compilation error in WebGPU; tag the function with `#define inline` so the pre-pass inliner replaces the call |
| Declared samplers | All must have a bound value, even if unused; a `"numBindings mismatch"` warning probably means one is unbound |
| Custom attributes (`ShaderMaterial`, `CustomMaterial`, `PBRCustomMaterial`) | Must be declared in the list of attributes used by the shader; listing the same attribute several times works in WebGL but fails in WebGPU |
| Viewport | `x, y, w, h` must be >= 0 and <= 1, with `x + w <= 1` and `y + h <= 1` |
| Texture format | `TEXTUREFORMAT_LUMINANCE` is not supported in WebGPU |
| Reverse depth | Set `engine.useReverseDepthBuffer = true` after `initAsync()`; `stencil: false` gives a `depth32float` depth buffer; custom shaders that write or read depth, and materials with their own `depthFunction`, must account for the reversed range |

The rows above are read from the breaking-changes page ✅[^breaking].

### 5.4 Rules for WGSL shaders

- A WGSL `ShaderMaterial` must set `shaderLanguage` to `ShaderLanguage.WGSL`, and shader-store code must go in `ShaderStore.ShadersStoreWGSL` instead of `ShaderStore.ShadersStore`.
- Do not access shader variables through `input.XXX`; always use `vertexInputs.XXX` or `fragmentInputs.XXX`, because the engine may convert some inputs (such as integer positions) and `input.XXX` gives the raw value.
- You must NOT add the `@group(X) @binding(Y)` decorations in `ShaderMaterial` code; the system adds them.
- Do not add `"color"` to the `attributes` option: it is added automatically when a `"color"` vertex buffer is attached, and adding it gives `"Attribute shader location (1) is used more than once"`.
- NDC (normalized device coordinates) z lies in -1..1 in GLSL and 0..1 in WGSL; shaders that use NDC need the z adjustment.
- `CustomMaterial` and `PBRCustomMaterial` still need custom code injected in GLSL, for backward compatibility.
- The page recommends writing shaders directly in WGSL "for faster startup time and smaller download sizes".

All from the WGSL page ✅[^wgsl].

### 5.5 Rules for compute shaders

- A compute shader must be written in WGSL; it can be passed as code or as a key of `ShaderStore.ShadersStoreWGSL`.
- A `UniformBuffer`'s layout must be created with `addUniform` in the order the properties appear in the shader; `update()` then sends it to the GPU.
- A storage texture can be written but not read from a compute shader.
- `StorageBuffer.read` uses `Engine.onEndFrameObservable` by default, so a render loop must be set up, unless `noDelay` (4th parameter) is `true`.

All from the Compute Shaders page ✅[^compute]. `bindingsMapping` "must be provided because browsers don't support reflection for wgsl shaders yet" ✅[^cs-src].

### 5.6 Rules for snapshot rendering

- Everything must be ready on the frame after `engine.snapshotRendering = true`: a mesh whose textures are not ready is not rendered in the recorded frame and "will never be visible"; the page advises setting it inside a `scene.executeWhenReady(...)` callback.
- Set `alwaysSelectAsActiveMesh = true` on all meshes: a mesh not displayed during recording gets no draw calls, and stays invisible when the camera later shows it.
- In both modes, adding or removing meshes does not work: disable SR, change the scene, and re-enable SR.
- `engine.snapshotRenderingReset()` destroys the snapshot and records a new one on the next frame, "the same as" setting `snapshotRendering` to false then true, so call it once the next frame renders the new state.
- In fast mode the app must handle updates to uniform buffers other than the scene buffer (the page's example: the sky position), and the Inspector's Active counters and Total vertices stay at 0.

All from the snapshot rendering page ✅[^sr]. At tag 9.40.0, `snapshotRenderingReset` also takes `forceFullRecording` (default `false`), which matters only when `snapshotRenderingReuseDraws` (default `false`) is on ✅[^engine-src].

### 5.7 Rules for non compatibility mode

- After switching to NCM, changing `sideOrientation`, `disableDepthWrite`, `forceDepthWrite`, `depthFunction`, `disableColorWrite`, `zOffset` or `stencil` on a material requires `mesh.resetDrawCache()` or `scene.resetDrawCache()`.
- After changing the `samples` of a post-process or render target texture (RTT), call `scene.resetDrawCache()`, otherwise rendering uses the old bundles and fails with an error like `Attachment state of renderBundles[0] ([RenderBundle]) is not compatible ...`.
- Occlusion queries and `Material.separateCullingPass = true` do not work in NCM: "do not switch to NCM if you want to use them".
- A material should not be shared by meshes with different skeletons (or morph targets): clone it as many times as necessary.
- Two cameras rendering into the same RTT through `outputRenderTarget` need `rtt.renderPassId = undefined`; `Material.needDepthPrePass` works but always creates new bundles each frame.
- Even with zero bundle re-creations, NCM may not beat compatibility mode: "you should benchmark".

All from the NCM page ✅[^ncm]. Cache health: `BABYLON.WebGPUCacheBindGroups.NumBindGroupsCreatedLastFrame` should be 0 on average ✅[^bgcache], and so should `BABYLON.WebGPUCacheRenderPipeline.NumPipelineCreationLastFrame` ✅[^rpcache].

### 5.8 What WebGL1 lacks compared with WebGL2

| Feature | On WebGL1 |
|---|---|
| Uniform buffer objects (UBO) | Not available; uniforms are sent to the GPU one by one |
| 3D textures, 2D array textures | Cannot be created |
| Transform feedback buffer (used for GPU particles) | Not supported |
| Shadow samplers; 32-bit shadow depth | Not supported; shadows fall back to Poisson sampling, and shadow precision to 16 bits |
| Multisample render targets (`renderTarget.samples > 1`) | No effect |
| Non-power-of-two textures | Resized to a power of two, which may impact performance |
| Depth frag, standard derivatives, texture LOD, VAO (vertex array objects), MRT (multiple render targets), occlusion queries | Only through an extension |

Custom shaders written as GLSL v2.0 work on both contexts; v3.0-only shaders work only when WebGL2 is enabled. All from the WebGL2 page ✅[^webgl2].

### 5.9 Known WebGPU gaps

- The Point Cloud System ignores any point size other than 1; triangle fan and line loop drawing modes are not implemented; GPU timing in the Inspector needs Chrome started with `--enable-dawn-features=allow_unsafe_apis` ✅[^status].
- glTF vertex buffers in formats other than float (as Meshopt compression produces) are not supported yet ✅[^misc].

## 6. Trade-offs, pitfalls & misconceptions

### Misconception: "porting to WebGPU only means making engine creation asynchronous"

The WebGPU overview page says that "the only difference is that engine initialization must be asynchronous" and that the demos show "no differences besides initialization" ✅[^wgpu]. This is wrong as a porting guide, and other Rank 1 pages contradict it: the status page lists features with incomplete support (§5.9) ✅[^status], and the breaking-changes page lists asynchronous pixel reads, shader rules and viewport limits (§5.3), where passing a sampler to a function fails with a compilation error and listing an attribute twice fails in WebGPU ✅[^breaking]. Acting on the belief breaks custom shaders and pixel-reading code at the switch. Instead, check them against §5.3 before switching.

### Outdated: "WebGPU runs Babylon's GLSL shaders through GLSLang and TintWASM"

The internals overview still says "We currently use the same GLSL shaders in WebGPU that we use in WebGL", converted to SPIR-V by GLSLang and then to WGSL by TintWASM ✅[^internals]. Other Rank 1 sources settle this: the WebGPU overview says all core engine shaders were rewritten in native WGSL in 2024 ✅[^wgpu], and at tag 9.40.0 the conversion runs only for shaders whose language is GLSL (§3.3) ✅[^engine-src]. The page describes an older state; what still holds is that a GLSL shader is detected and compiled to WGSL, at the cost of time and a WASM download ✅[^wgsl].

### Misconception: "after porting my shaders to WGSL, no GLSL conversion happens"

A user who had ported all shaders to WGSL saw a "massive increase" in startup time, spent in `scene.executeWhenReady`; the cause was one node material, which does not live in the shaders directory, left in GLSL, and setting its `shaderLanguage` to WGSL brought startup "on par with WebGL" ✅[^forum-startup]. One forgotten GLSL material is enough to bring back the slow conversion. Instead, set `shaderLanguage` on every material the app creates, node materials included, and look for leftover GLSL shaders when WebGPU startup is slower than WebGL.

### Misconception: "WebGPU is always faster than WebGL"

In 2021 a user measured fewer frames per second and longer initialization on WebGPU than on WebGL with 22,500 non-instanced cubes. The answer in the thread (by Evgeni_Popov) was that WebGL2 sets the vertex and index buffers with one call thanks to a VAO while WebGPU needs 6 to 10 API calls per mesh, that a scene with that many objects is limited by JavaScript whatever the backend, and that the same or better performance than WebGL was expected only if the non compatibility mode work succeeded ✅[^forum-slow]. The thread is from 2021, but the current Rank 1 pages also make the gains conditional: snapshot rendering speeds up the JavaScript side only (§3.4), and NCM may bring no gain, so benchmark (§5.7). Switching backends for speed without measuring can leave an app slower.

### Outdated: "non compatibility mode is a work in progress; don't use it in production"

That was the advice in the same 2021 thread, which warned of rendering artifacts ✅[^forum-slow]. The current internals overview calls NCM "the expected way to use WebGPU" ✅[^internals], and the NCM page documents what does not work in it (§5.7). What still holds: NCM is opt-in and can need code changes.

### Misconception: "compute shaders also run on WebGL2"

They do not: compute shaders are a WebGPU-only feature and "WebGL does not support compute shaders"; the hydraulic-erosion sample, which also runs on WebGL2, does its work on the CPU there and "may freeze your browser" if its parameters are raised too much ✅[^compute]. On a WebGL engine the `ComputeShader` constructor logs an error and returns, so nothing is dispatched (§3.6). Instead, check `engine.getCaps().supportComputeShaders` and provide your own fallback.

### ⚖️ open conflict: which class does `WebGPUEngine` extend?

- The internals overview says `WebGPUEngine` "extends Engine", adding that a mid-term goal is to have all engines extend `ThinEngine` or a specific "thin" version directly ✅[^internals]. Rank 1.
- The source at tag 9.40.0 declares `export class WebGPUEngine extends ThinWebGPUEngine` ✅[^engine-src]. Rank 1.

Both are Rank 1 and no third source settles which describes the current design. Code that relies on `instanceof Engine` to detect a WebGPU engine should be checked against the version in use.

### Edge case: resizing with snapshot rendering on

At tag 9.40.0, `setSize` calls `snapshotRenderingReset()` when snapshot rendering is on, so the next frame records a new list of bundles ✅[^engine-src]. The snapshot rendering page's glow-layer example still disables SR on resize and re-enables it with `setTimeout(..., 1)`, only once the glow layer has had time to recreate its internal texture at the new size ✅[^sr]. The automatic reset records the very next frame; an effect that is not ready by then needs the manual pattern.

### Reported bug: snapshot rendering stuck in standard mode

Pull request #18444 describes a race: disabling SR while a recording was in progress left the mode at STANDARD, after which `engine.snapshotRendering` stayed true while `engine.snapshotRenderingMode` was 0, and disabling and enabling no longer brought FAST mode back; its repro is continuous window resizing; it was merged on May 11, 2026 ✅[^pr18444]. The harm is a scene that silently loses the fast mode.

### Reported bug: `engine.dispose()` did not clear the WebGPU caches

Pull request #18977 reports that the bind group and render pipeline caches are static fields shared by all WebGPU engines and were not reset by `dispose()`; in Chrome they also kept the disposed engine and its scene alive. In its repro (10,000 disposed meshes, then `scene.dispose()` and `engine.dispose()`), master kept 20,060 `GPUBindGroup` objects and an 18.9 MB JavaScript heap, against 0 and 13.1 MB with the fix, which was merged on Oct 10, 2026. The page also says the fix covers teardown only, not a long-lived engine with create/dispose churn, such as a reported Babylon 9.17.1 case that grew from 961 to 229,951 entries in 200 s and then lost its device ✅[^pr18977]. Apps that create several engines in one page (single-page apps, editors, tests) are the ones exposed.

### Rendering differences that remain

Exponential shadow maps use a half-float texture on WebGPU instead of a 32-bit float texture on WebGL, because linear filtering of 32-bit float textures is not supported, which gives a validation test rendering errors that stay under 2.5% ✅[^misc]. With a large depth range the same scene can z-fight more in WebGPU than in WebGL on one machine and less on another; `readPixels` is slow when the width is not divisible by 64 and very slow on half-float textures, so the page advises full-float textures ✅[^breaking].

## References

- [WebGPU Support](https://doc.babylonjs.com/setup/support/webGPU) — Babylon.js documentation, living. Rank 1. Backs: §1, §3.3 WGSL rewrite, §5.1 HDR note, §5.3 async init, §6. [^wgpu]
- [WebGPU Status](https://doc.babylonjs.com/setup/support/webGPU/webGPUStatus) — Babylon.js documentation, living. Rank 1. Backs: §1, §5.9, §6. [^status]
- [WebGPU Breaking Changes](https://doc.babylonjs.com/setup/support/webGPU/webGPUBreakingChanges) — Babylon.js documentation, living. Rank 1. Backs: Summary, §1, §2 EngineFactory, §4.1, §5.3, §6. [^breaking]
- [WebGL2 Support](https://doc.babylonjs.com/setup/support/webGL2) — Babylon.js documentation, living. Rank 1. Backs: §2 Engine, §3.3, §5.8. [^webgl2]
- [Writing shaders for WebGPU in WGSL](https://doc.babylonjs.com/setup/support/webGPU/webGPUWGSL) — Babylon.js documentation, living. Rank 1. Backs: §3.3, §4.3, §5.4, §6. [^wgsl]
- [WebGPU Snapshot Rendering](https://doc.babylonjs.com/setup/support/webGPU/webGPUOptimization/webGPUSnapshotRendering) — Babylon.js documentation, living. Rank 1. Backs: Summary, §3.4, §4.5, §5.6, §6 resize. [^sr]
- [WebGPU Non Compatibility Mode](https://doc.babylonjs.com/setup/support/webGPU/webGPUOptimization/webGPUNonCompatibilityMode) — Babylon.js documentation, living. Rank 1. Backs: §2, §3.5, §4.6, §5.7. [^ncm]
- [WebGPU Internals - Overview](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUOverview) — Babylon.js documentation, living. Rank 1. Backs: §2, §3.4, §3.5, §6. [^internals]
- [WebGPU Internals - Bind Group Cache](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUCacheBindGroup) — Babylon.js documentation, living. Rank 1. Backs: §5.7 cache counter. [^bgcache]
- [WebGPU Internals - Render Pipeline Cache](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUCacheRenderPipeline) — Babylon.js documentation, living. Rank 1. Backs: §5.7 cache counter. [^rpcache]
- [WebGPU Internals - Miscellaneous](https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals/webGPUMiscellaneous) — Babylon.js documentation, living. Rank 1. Backs: §5.9 glTF formats, §6 shadow-map difference. [^misc]
- [Compute Shaders](https://doc.babylonjs.com/features/featuresDeepDive/materials/shaders/computeShader) — Babylon.js documentation, living. Rank 1. Backs: §2, §4.4, §5.5, §6. [^compute]
- [computeShader.md at commit c64b40b](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/materials/shaders/computeShader.md) — Babylon.js Documentation repository, 2026. Rank 1. Backs: §4.4 Playground IDs and samples. [^computemd]
- [webgpuEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/webgpuEngine.pure.ts) — Babylon.js repository, 2026. Rank 1. Backs: §3.2, §3.3, §3.6, §5.1, §5.6, §6. [^engine-src]
- [thinEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/thinEngine.pure.ts) — Babylon.js repository, 2026. Rank 1. Backs: §3.1, §3.6, §5.2. [^thin-src]
- [computeShader.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Compute/computeShader.pure.ts) — Babylon.js repository, 2026. Rank 1. Backs: §3.6, §5.5 bindingsMapping. [^cs-src]
- [rendererComponent.tsx at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/tools/playground/src/components/rendererComponent.tsx) — Babylon.js repository (Playground), 2026. Rank 1. Backs: §4.2. [^pg-src]
- [Why WebGPU backend is slower?](https://forum.babylonjs.com/t/why-webgpu-backend-is-slower/24091) — Babylon.js forum, 2021. Rank 6. Backs: §6 performance and NCM entries. [^forum-slow]
- [Dramatic increase in WebGPU startup time (whenReady)](https://forum.babylonjs.com/t/dramatic-increase-in-webgpu-startup-time-whenready/63620) — Babylon.js forum, 2026. Rank 6. Backs: §6 leftover GLSL entry. [^forum-startup]
- [Fix snapshot rendering permanently falling back to STANDARD mode (#18444)](https://github.com/BabylonJS/Babylon.js/pull/18444) — Babylon.js pull request, 2026. Rank 6. Backs: §6 snapshot bug. [^pr18444]
- [WebGPU: reset static caches when the last WebGPU engine is disposed (#18977)](https://github.com/BabylonJS/Babylon.js/pull/18977) — Babylon.js pull request, 2026. Rank 6. Backs: §6 dispose bug. [^pr18977]

## Related

- `knowledge/webgpu/` — the WebGPU API itself (adapters, devices, pipelines, render bundles); written by another session.
- `knowledge/threejs/` — the other major WebGL and WebGPU 3D library.
- The sibling Babylon.js runs of 2026-12-16 (engine and scene, meshes and cameras, materials and lighting, assets and animation), once synthesized into `knowledge/babylonjs/`.
