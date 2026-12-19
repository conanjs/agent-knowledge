# Plan: Three.js post-processing (r187)

- Request: V, 2026-12-16. Research Three.js post-processing for three r187 (npm `three` 0.187.0, released 2026-10-30) into `knowledge/threejs/post-processing/`.
- Run folder: `research/threejs/post-processing-2026-12-16/`
- `topic: threejs/post-processing` (folder exists, its index lists no docs yet)
- `MODE: full-verified`, `CAP: 4` sources per profile.
- Version rule: every Three.js claim must hold for r187. The r187 API docs (`https://threejs.org/docs/pages/<Class>.html`) and source (`https://github.com/mrdoob/three.js/blob/r187/...`) govern; a manual page that disagrees goes under `## 6.` as outdated. threejs.org and github.com/mrdoob/three.js are Rank 1 (tier B guide rule 2, the project's own docs and repository); the pmndrs `postprocessing` repository and docs are Rank 1 for claims about that library (6.39.6).
- Rate limits: eight other sessions fetch at the same time; every worker backs off on HTTP 429 instead of retrying hard.

## Question

How does post-processing work in Three.js r187: what render targets are and how to configure them (depth textures, multiple render targets, MSAA `samples`); how `EffectComposer` chains passes for `WebGLRenderer` (`RenderPass`, `ShaderPass`, `OutputPass`, pass order, render-target size, pixel ratio, resizing); how the node-based pipeline works for `WebGPURenderer` (`RenderPipeline` vs `PostProcessing` at r187, `pass()`, effect nodes such as bloom); where color space conversion and tone mapping happen inside each pipeline; which anti-aliasing options exist (MSAA, FXAA, SMAA, TAA) and how they fit; and when the pmndrs `postprocessing` library is the better choice for `WebGLRenderer`?

## Sub-questions per profile

- **taxonomy**: the names and relations of the parts at r187, so later workers search for the right terms: `RenderTarget` vs `WebGLRenderTarget` (vs `WebGLMultipleRenderTargets`, if it still exists), `DepthTexture`, `count`/`textures` for MRT, `samples`; `EffectComposer`, `Pass`, `FullScreenQuad`, `RenderPass`, `ShaderPass`, `OutputPass`, `renderToScreen`, `needsSwap`; for WebGPU: which of `RenderPipeline` and `PostProcessing` is the current class at r187 and whether the other is deprecated or an alias, `pass()`, `PassNode`, `getTextureNode`, `mrt()`, `outputColorTransform`, `renderOutput()`; the effect-node names (`bloom`, `fxaa`, `smaa`, `traa`/TAA). Must find: the r187 class and function names with the doc or source line that defines each.
- **ground-truth**: the exact r187 behaviour and defaults: render-target constructor options and defaults (`type`, `format`, `depthBuffer`, `depthTexture`, `samples`, `count`, `colorSpace`); `setSize`/`setPixelRatio` on the composer and what size its internal targets get; what `OutputPass` does (tone mapping and the output color space conversion) and why it must be last; how `RenderPipeline`/`PostProcessing` applies tone mapping and color space (`outputColorTransform`, `renderOutput`) and how `pass()` exposes color, depth and MRT outputs; the r187 parameters of the bloom, FXAA, SMAA and TAA nodes. Must find: each value with its doc or source line at r187.
- **practitioner**: how people build real pipelines at r187: a minimal `EffectComposer` setup with `OutputPass`, a minimal `WebGPURenderer` pipeline with bloom, choosing an anti-aliasing option (renderer `antialias` vs render-target `samples` vs FXAA/SMAA/TAA passes), resizing, and when and how to use pmndrs `postprocessing` 6.39.6 (`EffectComposer`, `EffectPass`, merged effects, its own tone mapping and color handling, `WebGLRenderer` setup it expects). Must find: worked setups with their inputs and what they render, from the three.js examples and manual and the pmndrs docs.
- **pitfall**: what goes wrong and the false beliefs: missing `OutputPass` (washed-out or double-converted colors), tone mapping applied twice, `renderer.antialias` having no effect on composer targets, pixel ratio and resize mismatches, depth texture and MSAA limits, mixing three's `EffectComposer` with pmndrs passes, the `PostProcessing` to `RenderPipeline` rename (if any) and other migration-guide breaking changes that touch post-processing up to r187. Must find: each misconception with the source that refutes it and the harm it causes.

## Out of scope

- Renderers and TSL in general (run for `threejs/renderers-and-tsl`): only what a pipeline needs (`pass()`, nodes used in effects).
- Color management basics (run for `threejs/textures-color-and-assets`): link, keep only where tone mapping and the output conversion happen in a pipeline.
- Performance tuning in general: link `knowledge/performance/` and `knowledge/threejs/performance/`.
- Writing custom shader effects beyond a minimal `ShaderPass` example; WebXR post-processing; React Three Fiber's `@react-three/postprocessing` (mention only if a source ties it to pmndrs).

## Existing docs to link, not repeat

- `knowledge/threejs/index.md` and `knowledge/threejs/post-processing/index.md`: topic and subtopic indexes (no docs yet).
- `knowledge/threejs/renderers-and-tsl/index.md`: `WebGPURenderer` and TSL (no docs yet; link by path).
- `knowledge/threejs/textures-color-and-assets/index.md`: color management and tone mapping (no docs yet; link by path).
- `knowledge/threejs/performance/index.md` and `knowledge/performance/index.md`: performance in general.
- `knowledge/webgpu/`: the request names it, but the folder does not exist in this clone today; the doc will link it by path only if it exists when the doc is written, otherwise it is reported as missing.

## Seeds

- taxonomy: https://threejs.org/manual/pages/how-to-use-post-processing.html, https://threejs.org/docs/pages/EffectComposer.html, https://threejs.org/docs/pages/RenderPipeline.html
- ground-truth: https://threejs.org/manual/pages/post-processing.html, https://threejs.org/manual/pages/rendertargets.html, https://threejs.org/manual/pages/webgpu-postprocessing.html, https://threejs.org/docs/pages/RenderTarget.html, https://threejs.org/docs/pages/WebGLRenderTarget.html, https://threejs.org/docs/pages/PostProcessing.html
- practitioner: https://github.com/pmndrs/postprocessing, https://threejs.org/manual/pages/color-management.html
- pitfall: https://github.com/mrdoob/three.js/wiki/Migration-Guide, https://github.com/mrdoob/three.js/blob/r187/examples/jsm/postprocessing/EffectComposer.js

## Probes

None that import `three`: the harness container has no network and no npm packages. Behaviour claims the sources do not settle go to the report as lab candidates for the caller.

## Token estimate

- 4 workers at CAP 4: about 4 x 135k = 540k.
- Judge: about 2,600 tokens per claim; at up to 80 claims about 210k per round; 1 round expected, up to 3 (2 patch rounds) = 210k to 630k.
- Orchestrator (reading passages, writing, scripts): about 150k to 250k.
- Total: about 0.9M expected, about 1.4M at most.
