---
schema: knowledge-doc/v1
type: concept
topic: threejs/post-processing
status: verified
applies-to: ["three.js r187 (npm three 0.187.0): WebGLRenderer with EffectComposer, WebGPURenderer with RenderPipeline", "lab: headless Chrome 159 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, post-processing, EffectComposer, RenderPipeline, OutputPass, tone-mapping, color-space, anti-aliasing, msaa, fxaa, smaa, traa]
derived-from: [threejs/post-processing/post-processing-deep-dive.md]
ranked-sources: true
---

# Three.js post-processing: two pipelines, one output conversion

## Summary
**TL;DR:** Post-processing renders the scene into a render target and runs effects on that image. `WebGLRenderer` uses the `EffectComposer` addon, whose chain needs `OutputPass` for tone mapping and the sRGB conversion; `WebGPURenderer` uses `RenderPipeline`, which converts by itself unless you turn `outputColorTransform` off. Convert exactly once. Anti-aliasing in a chain comes from render-target MSAA (`samples`) or an AA effect, not from the `antialias` flag alone.
**Use this when:** you add effects to a three.js scene, colors change once effects are on, or you pick an anti-aliasing method for a chain.
**Not this doc:** the setup steps → `threejs/post-processing/set-up-effectcomposer.md`; options, nodes and renames → `threejs/post-processing/post-processing-reference.md`.

## Problem
Bloom, depth of field and some anti-aliasing methods cannot be drawn object by object, and adding them often makes the scene darker, lighter or jagged. The cause is where the output conversion and the multisampling happen in the chain.

## Mental model
**Analogy:** a darkroom. The camera exposes a negative (the render target), each pass is one bath the print goes through in order, and the last bath fixes the print for daylight (tone mapping and color conversion). Skip the fixing bath and the print is wrong; fix it twice and it is wrong the other way.

**The rule:** the scene is rendered to a render target, "a buffer in the video card's memory", and post-processing passes then apply effects before the image reaches the screen ✅[^m-howto].

## How it works
1. **WebGL: `EffectComposer`.** It manages a chain of passes run in order of addition and can only be used with `WebGLRenderer` ✅[^ec-src]. `RenderPass` normally starts the chain and `OutputPass` is usually the last pass, performing the sRGB conversion and tone mapping ✅[^m-howto].
2. **Why the composer needs `OutputPass`.** While a normal render target is bound, r187 `WebGLRenderer` uses `NoToneMapping` and writes the working color space instead of `outputColorSpace` ✅[^renderer-src]. Since r155, inline tone mapping only works when rendering to screen, and with post-processing `OutputPass` applies both ✅[^migration].
3. **WebGPU: `RenderPipeline`.** It replaces `EffectComposer`, and the loop calls `renderPipeline.render()` instead of `renderer.render()` ✅[^m-webgpu-pp]. With `outputColorTransform` `true` (the default) it wraps the output as `renderOutput( outputNode, toneMapping, outputColorSpace )` from the renderer's values ✅[^rp-src].
4. **Effects as nodes.** WebGPU effects pass one node to the next, for example `dotScreen( scenePass )` then `rgbShift( dotScreenPass )`, and the final node goes into `renderPipeline.outputNode` ✅[^m-webgpu-pp].
5. **Anti-aliasing.** FXAA needs sRGB input, so it runs after the output conversion ✅[^fxaa-src]; SMAA should run before the sRGB conversion and costs more than FXAA ✅[^smaa-src]; TRAA requires MSAA off ✅[^traa-src].

## Worked example
What r187 did in headless Chrome 159 ✅[^lab].

| Setup | Result |
|---|---|
| `WebGLRenderer({ antialias: true })` + `new EffectComposer( renderer )` | context `antialias` true, composer buffers `HalfFloatType` with `samples` 0 |
| `new EffectComposer( renderer, new WebGLRenderTarget( 400, 200, { type: HalfFloatType, samples: 4 } ) )` | both buffers `samples` 4 |
| `WebGPURenderer({ antialias: false })`, `pass( scene, camera )` | `renderer.samples` 0, scene-pass target `samples` 0 |
| `WebGPURenderer({ antialias: true })`, `pass( scene, camera )` | `renderer.samples` 4, scene-pass target `samples` 4 |

So on WebGL the `antialias` flag smooths only the canvas, not the composer's buffers; on WebGPU the scene pass inherits `renderer.samples`, as the r187 `PassNode` source says ✅[^passnode-src].

## Edge cases
- **Double conversion.** "A double conversion to sRGB with post-processing" makes the whole scene look lighter ✅[^m-color]. `RenderPipeline` with `outputColorTransform` on, and `WebGLRenderer.setEffects()`, already convert; `setEffects()` warns that `OutputPass` is not needed there ✅[^renderer-src].
- **Missing conversion.** A missing sRGB conversion makes the whole scene darker, and changing the lighting does not fix it ✅[^m-color].
- **`OutputPass` is not always last.** A pass needing sRGB input, such as FXAA, must follow `OutputPass` ✅[^outpass-src].
- **"The last pass renders to screen."** The r187 composer gives `renderToScreen` to the last *enabled* pass ✅[^ec-src], so disabling the final pass moves screen output to the one before it.
- **pmndrs `postprocessing` reverses the tone-mapping rule.** Its README says `renderer.toneMapping` should stay `NoToneMapping` with high-precision buffers, otherwise colors are clamped to [0, 1] at the start; tone mapping goes in a `ToneMappingEffect` ✅[^pm-readme].

## Trade-offs
- **Merged effects.** pmndrs `EffectPass` merges a combination of effects to minimize render operations ✅[^pm-readme]; the three.js WebGPU stack also combines effects where possible to reduce render passes ✅[^m-webgpu-pp].
- **MSAA vs depth effects.** pmndrs MSAA may cause artifacts with depth-based effects such as SSAO ✅[^pm-aa-wiki]; TRAA cannot be combined with MSAA (How it works 5).
- **Precision.** 8 bits often suffice for sRGB, while Linear-sRGB may need 12 bits or more (half float) ✅[^m-color], which is why the composer's default buffers are `HalfFloatType` ✅[^migration].

## Takeaways
- WebGL: `RenderPass` first, `OutputPass` last (FXAA after it). WebGPU: `RenderPipeline` converts for you.
- For MSAA in a WebGL chain, pass a render target with `samples` to the composer; `antialias: true` does not reach its buffers.
- Never stack two output conversions.

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [How to use post-processing (manual)](https://threejs.org/manual/pages/how-to-use-post-processing.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Mental model, How it works 1. [^m-howto]
- [Post-processing with WebGPURenderer (manual)](https://threejs.org/manual/pages/webgpu-postprocessing.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 3–4, Trade-offs. [^m-webgpu-pp]
- [Color management (manual)](https://threejs.org/manual/pages/color-management.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Edge cases, Trade-offs. [^m-color]
- [examples/jsm/postprocessing/EffectComposer.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/postprocessing/EffectComposer.js) — three.js authors, 2026. Rank 1. Backs: How it works 1, Edge cases. [^ec-src]
- [examples/jsm/postprocessing/OutputPass.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/postprocessing/OutputPass.js) — three.js authors, 2026. Rank 1. Backs: Edge cases. [^outpass-src]
- [src/renderers/WebGLRenderer.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/WebGLRenderer.js) — three.js authors, 2026. Rank 1. Backs: How it works 2, Edge cases. [^renderer-src]
- [src/renderers/common/RenderPipeline.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/common/RenderPipeline.js) — three.js authors, 2026. Rank 1. Backs: How it works 3. [^rp-src]
- [src/nodes/display/PassNode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/nodes/display/PassNode.js) — three.js authors, 2026. Rank 1. Backs: Worked example. [^passnode-src]
- [examples/jsm/tsl/display/FXAANode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/FXAANode.js) — three.js authors, 2026. Rank 1. Backs: How it works 5. [^fxaa-src]
- [examples/jsm/tsl/display/SMAANode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/SMAANode.js) — three.js authors, 2026. Rank 1. Backs: How it works 5. [^smaa-src]
- [examples/jsm/tsl/display/TRAANode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/TRAANode.js) — three.js authors, 2026. Rank 1. Backs: How it works 5. [^traa-src]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: How it works 2 (r155), Trade-offs (r153). [^migration]
- [pmndrs/postprocessing README](https://github.com/pmndrs/postprocessing) — pmndrs, living (read 2026-12-16). Rank 1. Backs: Edge cases, Trade-offs. [^pm-readme]
- [pmndrs postprocessing wiki: Antialiasing](https://github.com/pmndrs/postprocessing/wiki/Antialiasing) — pmndrs, 2022. Rank 1. Backs: Trade-offs. [^pm-aa-wiki]
- `research/threejs/lab-2026-12-16/browser/r6-composer.html`, `browser/r6-webgpu-pipeline.html` and their `out/*.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11 (WebGPU backend), three 0.187.0, 2026-12-16: composer buffer samples, scene-pass samples. [^lab]
- `threejs/post-processing/post-processing-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/textures-color-and-assets/color-management.md` — the color pipeline the output conversion ends.
- `threejs/renderers-and-tsl/node-materials-and-tsl.md` — TSL nodes, which WebGPU effects are built from.
- `threejs/fundamentals/render-loop-and-resizing.md` — the size and pixel ratio a composer must follow.
