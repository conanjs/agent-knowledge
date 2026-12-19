---
schema: knowledge-doc/v1
type: how-to
topic: threejs/post-processing
status: verified
applies-to: ["three.js r187 (npm three 0.187.0): WebGLRenderer with EffectComposer; WebGPURenderer with RenderPipeline", "lab: headless Chrome 159 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, post-processing, EffectComposer, OutputPass, FXAAPass, RenderPipeline, resize, pixel-ratio, msaa]
derived-from: [threejs/post-processing/post-processing-deep-dive.md]
ranked-sources: true
---

# Set up EffectComposer (and its WebGPU counterpart)

## Summary
**TL;DR:** Create the composer (passing a render target with `samples` if you want MSAA), add `RenderPass`, your effects and `OutputPass` (FXAA after it), call `composer.render()` in the loop, and on resize call `composer.setSize()` with the same logical width and height you give `renderer.setSize()`, never `canvas.width`. On `WebGPURenderer`, use `RenderPipeline` instead.
**Use this when:** you add the first effect to a `WebGLRenderer` scene, or effects look blurry, oversized or jagged after a resize or pixel-ratio change.
**Not this doc:** why the output conversion matters → `threejs/post-processing/post-processing-pipelines.md`.

## Goal & prerequisites
**End state:** effects render at the canvas's resolution, with one tone-mapping and sRGB conversion, and stay correct after resizes.
**Needs:** three r187; addons imported from `three/addons/postprocessing/`.

## Steps
1. **Create the composer.** Without a target, r187 creates its two buffers from the renderer's size times its pixel ratio with `type: HalfFloatType` ✅[^ec-src]. For MSAA, pass your own target instead: since r138 multisampling means a `WebGLRenderTarget` with `samples` greater than 0 ✅[^migration].
   ```js
   const target = new THREE.WebGLRenderTarget( width * dpr, height * dpr, { type: THREE.HalfFloatType, samples: 4 } );
   const composer = new EffectComposer( renderer, target );   // omit target for no MSAA
   ```
   In the lab both buffers of such a composer had `samples` 4 ✅[^lab].
2. **Add passes in order.** `RenderPass` first, then effects, then `OutputPass`, whose constructor has no parameters since r155 ✅[^migration]; it reads tone mapping and color space from the renderer ✅[^outpass-src]. A pass that needs sRGB input, such as FXAA, goes after `OutputPass` ✅[^outpass-src]. The r187 FXAA example adds `renderPass`, `outputPass`, then `fxaaPass` ✅[^ex-fxaa].
3. **Render each frame.** Call `composer.render()` instead of `renderer.render()`; it runs enabled passes in order and gives screen output to the last enabled pass ✅[^ec-src].
4. **Resize with logical pixels.** `setSize( width, height )` takes logical pixels and multiplies them by the composer's stored pixel ratio ✅[^ec-src]; pass the values you give `renderer.setSize()`, as the r105 migration note says ✅[^migration] and the r187 FXAA example does ✅[^ex-fxaa].
5. **Follow pixel-ratio changes.** The composer copies the renderer's pixel ratio once, in its constructor; after `renderer.setPixelRatio()`, also call `composer.setPixelRatio()` or `composer.reset()` ✅[^ec-src].
6. **On `WebGPURenderer`, use `RenderPipeline`.** The r187 bloom example builds it as below ✅[^ex-bloom].
   ```js
   renderPipeline = new THREE.RenderPipeline( renderer );
   const scenePass = pass( scene, camera );
   const scenePassColor = scenePass.getTextureNode( 'output' );
   renderPipeline.outputNode = scenePassColor.add( bloom( scenePassColor ) );
   // in the loop: renderPipeline.render();
   ```
   Its resize handler only calls `renderer.setSize()`, because the scene pass and the bloom node read the drawing-buffer size every frame ✅[^passnode-src].

## Verify
Read `composer.renderTarget1.width` and `.height` after resizing. In the lab, with the renderer at pixel ratio 2 and size 400 × 200 (canvas 800 × 400), the sizes were as below ✅[^lab].

| Call | Composer buffers |
|---|---|
| `composer.setSize( 400, 200 )` | 800 × 400, matching the canvas |
| `composer.setSize( canvas.width, canvas.height )` | 1600 × 800, twice the canvas |
| `renderer.setPixelRatio( 1 )`, then `composer.setSize( 400, 200 )` | 800 × 400, still the old ratio |
| then `composer.setPixelRatio( 1 )` | 400 × 200 |

## Troubleshooting
- **Buffers twice the canvas size.** You passed `canvas.width`: the post-processing manual resizes that way ✅[^m-pp], but r187 expects logical pixels (Step 4).
- **Jagged edges despite `antialias: true`.** The composer's automatic buffers have no MSAA; pass a target with `samples` (Step 1) or add `FXAAPass` after `OutputPass` ✅[^lab].
- **Washed-out colors.** Two conversions; remove one (`post-processing-pipelines.md`, Edge cases).
- **A `PostProcessing` deprecation warning on WebGPU.** r187 logs "THREE.PostProcessing: "PostProcessing" has been renamed to "RenderPipeline"." once, even for two instances, and `PostProcessing` is a subclass of `RenderPipeline` ✅[^lab]. Rename it; the wrapper "will be removed in a future version" ✅[^pp-src].

## Rollback
Call `renderer.render( scene, camera )` again instead of `composer.render()`; the renderer then applies its own tone mapping and output color space on screen ✅[^renderer-src].

## Takeaways
- `composer.setSize()` takes the same numbers as `renderer.setSize()`.
- Tell the composer about pixel-ratio changes.
- MSAA in a WebGL chain lives on the render target you pass to the composer.

## Verification status
- Verified: 20 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [examples/jsm/postprocessing/EffectComposer.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/postprocessing/EffectComposer.js) — three.js authors, 2026. Rank 1. Backs: Steps 1, 3–5. [^ec-src]
- [examples/jsm/postprocessing/OutputPass.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/postprocessing/OutputPass.js) — three.js authors, 2026. Rank 1. Backs: Step 2. [^outpass-src]
- [examples/webgl_postprocessing_fxaa.html at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/webgl_postprocessing_fxaa.html) — three.js authors, 2026. Rank 1. Backs: Steps 2, 4. [^ex-fxaa]
- [examples/webgpu_postprocessing_bloom.html at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/webgpu_postprocessing_bloom.html) — three.js authors, 2026. Rank 1. Backs: Step 6. [^ex-bloom]
- [src/nodes/display/PassNode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/nodes/display/PassNode.js) — three.js authors, 2026. Rank 1. Backs: Step 6. [^passnode-src]
- [src/renderers/common/PostProcessing.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/common/PostProcessing.js) — three.js authors, 2026. Rank 1. Backs: Troubleshooting. [^pp-src]
- [src/renderers/WebGLRenderer.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/WebGLRenderer.js) — three.js authors, 2026. Rank 1. Backs: Rollback. [^renderer-src]
- [Post processing (manual)](https://threejs.org/manual/pages/post-processing.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Troubleshooting. [^m-pp]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: Steps 1 (r138), 2 (r155), 4 (r105). [^migration]
- `research/threejs/lab-2026-12-16/browser/r6-composer.html`, `browser/r6-webgpu-pipeline.html` and their `out/*.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: composer sizes, samples, the `PostProcessing` warning. [^lab]
- `threejs/post-processing/post-processing-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/post-processing/post-processing-reference.md` — render-target options and effect nodes.
- `threejs/fundamentals/render-loop-and-resizing.md` — the renderer's own resize.
- `threejs/renderers-and-tsl/set-up-webgpurenderer.md` — creating the `WebGPURenderer` a `RenderPipeline` needs.
