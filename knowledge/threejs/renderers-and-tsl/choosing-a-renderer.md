---
schema: knowledge-doc/v1
type: concept
topic: threejs/renderers-and-tsl
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "lab: headless Chrome 159 on Windows 11 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, webglrenderer, webgpurenderer, backend, fallback, webgl2, webgpu, shadermaterial, onBeforeCompile]
derived-from: [threejs/renderers-and-tsl/renderers-and-tsl-deep-dive.md]
ranked-sources: true
---

# Choosing between WebGLRenderer and WebGPURenderer

## Summary
**TL;DR:** `WebGLRenderer` is the mature WebGL 2 renderer, still maintained but getting no large new features; `WebGPURenderer` targets WebGPU, falls back to its own WebGL 2 backend, and runs node materials written in TSL. Classic built-in materials render on both, but `ShaderMaterial`, `RawShaderMaterial`, `onBeforeCompile` and `EffectComposer` work only on `WebGLRenderer`, so the shader and post-processing code you already have decides most choices.
**Use this when:** you start a project or consider moving one to `WebGPURenderer`; you have GLSL shaders, `onBeforeCompile` patches or `EffectComposer` passes; you need compute shaders.
**Not this doc:** setting `WebGPURenderer` up → `threejs/renderers-and-tsl/set-up-webgpurenderer.md`; writing TSL → `threejs/renderers-and-tsl/node-materials-and-tsl.md`; the WebGPU API → `webgpu/`.

## Problem
Teams switch to `WebGPURenderer` expecting the same code to run faster, then find their custom shaders render nothing, `onBeforeCompile` hooks are silently ignored, and the post-processing stack has no equivalent. Or they stay on `WebGLRenderer` and miss compute and the newer effects. The two renderers differ in what code they accept, not only in which GPU API they call.

## Mental model
**Analogy:** two printers. The old one (`WebGLRenderer`) accepts hand-written printer commands (GLSL strings). The new one (`WebGPURenderer`) accepts only documents in its own layout language (node materials and TSL), and translates them for whichever print engine it finds: WebGPU, or WebGL 2 when WebGPU is missing.

**Artifact:** the r187 `WebGPURenderer` constructor picks `WebGLBackend` when `forceWebGL` is set; otherwise `WebGPUBackend`, with a fallback callback that warns "WebGPURenderer: WebGPU is not available, running under WebGL2 backend." and returns a `WebGLBackend` ✅[^src-wgpur].

## How it works
1. **Two renderers.** `WebGLRenderer` uses WebGL 2 ("WebGL 1 is not supported since r163") ✅[^docs-wgl]. `WebGPURenderer` extends a shared `Renderer` base and imports `WebGPUBackend` and a `WebGLBackend` from a `webgl-fallback` folder ✅[^src-wgpur].
2. **Positioning.** The manual calls `WebGPURenderer` the modern alternative, built to fall back to WebGL 2; `WebGLRenderer` stays maintained and recommended for pure WebGL 2 apps, with no larger new features planned; it still calls `WebGPURenderer` experimental, with missing features or better `WebGLRenderer` performance possible depending on the scene ✅[^manual]. The project's `llms.txt` advises `WebGLRenderer` for maximum compatibility and `WebGPURenderer` for TSL materials, compute shaders and advanced node materials ✅[^llms].
3. **Fallback.** `init()` awaits the backend's `init()`; if it throws and a fallback exists, `renderer.backend` is replaced by the fallback backend; if that fails too, the promise rejects ✅[^src-renderer]. The API docs describe the trigger as the browser not supporting WebGPU ✅[^docs-wgpu]; the source falls back whenever the WebGPU backend fails to initialize.
4. **Shaders.** On `WebGPURenderer`, materials are node materials, and TSL "lets developers write shader code with JavaScript in a platform-independent manner"; custom materials based on `ShaderMaterial`, `RawShaderMaterial` or `onBeforeCompile()` are not supported and must be ported ✅[^manual].
5. **Post-processing.** `EffectComposer` and its passes are not supported by `WebGPURenderer`, whose post-processing is a TSL node composition; effects such as SSGI, SSS and a better depth of field exist only there ✅[^manual].

## Worked example
One scene of a 4 × 4 plane rendered to an 8 × 8 render target and its centre pixel read back, on `WebGPURenderer` in headless Chrome 159 ✅[^lab].

| Material | Default backend (`WebGPUBackend`) | `forceWebGL: true` (`WebGLBackend`) |
|---|---|---|
| `MeshBasicMaterial({ color: 0xff0000 })` | (255, 0, 0, 255) | (255, 0, 0, 255) |
| `MeshBasicNodeMaterial` with `colorNode = color(0x00ff00)` | (0, 255, 0, 255) | (0, 255, 0, 255) |
| `ShaderMaterial` writing blue in GLSL | (0, 0, 0, 255), error "THREE.NodeBuilder: Material "ShaderMaterial" is not compatible." | same |
| `MeshBasicMaterial` with an `onBeforeCompile` callback | (255, 255, 255, 255); the callback never ran, no warning | same |

So classic built-in materials work on both backends, while GLSL materials fail loudly and `onBeforeCompile` fails silently, whichever backend is active.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Believing the fallback is `WebGLRenderer`, so GLSL hooks work there | They do not ✅[^lab] | The fallback is a `WebGLBackend` inside `WebGPURenderer` ✅[^src-wgpur]; a collaborator confirmed the built-in shader is not converted ✅[^issue-26719] |
| Importing from both `three` and `three/webgpu` | Two builds in the bundle; the "Multiple instances of Three.js being imported" warning; breakage in modified classes such as `PMREMGenerator` (forum report, Rank 6) ✅[^forum-imports] | `three` and `three/webgpu` are different files ✅[^pkg] |
| Expecting GLSL to be translated for WebGPU | It is not | A collaborator: WebGPU uses WGSL, not GLSL, and no GLSL-to-WGSL transpiling is planned ✅[^issue-26719] |
| `WebGLCubeRenderTarget` with `WebGPURenderer` | Not usable since r183; use `CubeRenderTarget` | Migration Guide ✅[^wiki-mig] |
| `setViewport()` `minDepth` / `maxDepth` | WebGPU only | r187 source docs ✅[^src-renderer] |
| Detecting the active backend | `renderer.backend.isWebGPUBackend` or `isWebGLBackend` after `init()` ✅[^lab] | Backend classes set these flags |

## Trade-offs
| Choose | When | Costs |
|---|---|---|
| `WebGLRenderer` | Existing GLSL, `onBeforeCompile`, `EffectComposer`; widest compatibility ✅[^llms] | No compute, no new TSL-only effects; no large new features planned ✅[^manual] |
| `WebGPURenderer` | New projects that want TSL, compute, node post-processing ✅[^llms] | Port every GLSL material and pass; still called experimental ✅[^manual] |
| `WebGPURenderer` with `forceWebGL: true` | Testing the fallback path | No WebGPU even where available ✅[^src-wgpur] |

## Takeaways
- Inventory `ShaderMaterial`, `RawShaderMaterial`, `onBeforeCompile` and `EffectComposer` use before moving to `WebGPURenderer`: each must be ported to TSL. [rule-candidate]
- Import from `three/webgpu` and `three/tsl` only when using `WebGPURenderer`; never mix with `three`. [rule-candidate]

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebGPURenderer (manual)](https://threejs.org/manual/pages/webgpurenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 2, 4, 5, Trade-offs. [^manual]
- [WebGPURenderer (API reference)](https://threejs.org/docs/pages/WebGPURenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 3. [^docs-wgpu]
- [WebGLRenderer (API reference)](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 1. [^docs-wgl]
- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Edge cases (r183). [^wiki-mig]
- [src/renderers/common/Renderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/common/Renderer.js) — three.js authors, 2026. Rank 1. Backs: How it works 3, Edge cases. [^src-renderer]
- [src/renderers/webgpu/WebGPURenderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgpu/WebGPURenderer.js) — three.js authors, 2026. Rank 1. Backs: Mental model, How it works 1, Edge cases, Trade-offs. [^src-wgpur]
- [package.json at r187](https://github.com/mrdoob/three.js/blob/r187/package.json) — three.js authors, 2026. Rank 1. Backs: Edge cases (entry points). [^pkg]
- [three.js llms.txt](https://threejs.org/docs/llms.txt) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 2, Trade-offs. [^llms]
- [Custom shader support for WebGPURenderer (issue #26719)](https://github.com/mrdoob/three.js/issues/26719) — issue thread with three.js collaborators, 2023. Rank 6. Backs: Edge cases. [^issue-26719]
- [`import from 'three/tsl'`, WARNING: Multiple instances of Three.js being imported](https://discourse.threejs.org/t/import-from-three-tsl-warning-multiple-instances-of-three-js-being-imported/70303) — three.js forum, 2024. Rank 6. Backs: Edge cases. [^forum-imports]
- `research/threejs/lab-2026-12-16/browser/r5-webgpu.html` and `out/r5-webgpu.json` — lab run, headless Chrome 159.0.8154.59 (WebGPU available) on Windows 11, three 0.187.0, 2026-12-16: the material table and backend flags. [^lab]
- `threejs/renderers-and-tsl/renderers-and-tsl-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/renderers-and-tsl/set-up-webgpurenderer.md` — imports, `init()`, fallback.
- `threejs/renderers-and-tsl/node-materials-and-tsl.md` — what replaces GLSL materials.
- `threejs/post-processing/` — `EffectComposer` and the node pipeline.
- `webgpu/` — the WebGPU API under `WebGPUBackend`.
