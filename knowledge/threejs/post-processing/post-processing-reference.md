---
schema: knowledge-doc/v1
type: reference
topic: threejs/post-processing
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "pmndrs postprocessing (README and API docs read 2026-12-16, not pinned to a release)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, post-processing, RenderTarget, EffectComposer, Pass, RenderPipeline, bloom, fxaa, smaa, traa, migration]
derived-from: [threejs/post-processing/post-processing-deep-dive.md]
ranked-sources: true
---

# Three.js r187 post-processing: options, nodes and renames

## Summary
**TL;DR:** `RenderTarget` options and defaults, `EffectComposer` and `Pass` defaults, `RenderPipeline` rules, the r187 effect nodes (`bloom`, `fxaa`, `smaa`, `traa`) and the breaking changes from r105 to r187, in one place.
**Use this when:** you need a default, a node's parameter, its ordering rule, or the release that renamed a post-processing class.
**Not this doc:** how the pieces fit → `threejs/post-processing/post-processing-pipelines.md`; setup steps → `threejs/post-processing/set-up-effectcomposer.md`.

## Scope
three.js r187. Docs pages are the live threejs.org site read on 2026-12-16; source files are cited at tag `r187`.

## Catalog
### `RenderTarget` options
| Option | Default | Note |
|---|---|---|
| `width`, `height` | 1, 1 | ✅[^rt-docs] |
| `format`, `type`, `colorSpace` | `RGBAFormat`, `UnsignedByteType`, `NoColorSpace` | ✅[^rt-docs] |
| `depthBuffer`, `stencilBuffer` | `true`, `false` | ✅[^rt-docs] |
| `depthTexture` | `null` | stores depth in a texture instead of a renderbuffer, useful for post-processing ✅[^rt-docs] |
| `samples` | 0 | 0 disables MSAA ✅[^rt-docs] |
| `count` | 1 | color attachments; 0 is depth-only with `WebGPURenderer` ✅[^rt-docs] |
| `storeMultisampledColorBuffer` | `true` | `false` recommended for targets fully redrawn each frame and read only through resolved textures ✅[^rt-docs] |
| `storeMultisampledDepthBuffer` | `true` | must stay `true` in WebGPU when a multisampled depth texture is sampled ✅[^rt-docs] |

### `EffectComposer` and `Pass`
| Item | Value |
|---|---|
| `Pass` `enabled`, `needsSwap`, `clear`, `renderToScreen` | `true`, `true`, `false`, `false` ✅[^pass-src] |
| `EffectComposer.renderToScreen` | `true` ✅[^ec-src] |
| automatic buffers | renderer size × pixel ratio, `type: HalfFloatType` ✅[^ec-src] |
| `setSize( w, h )` | logical pixels × stored pixel ratio; resizes both buffers and every pass ✅[^ec-src] |
| `reset()` without a target | re-reads the renderer's size and pixel ratio ✅[^ec-src] |
| `OutputPass` | at the end of most chains; a pass needing sRGB input must follow it ✅[^outpass-src] |

### `RenderPipeline`
- `new RenderPipeline( renderer, outputNode = vec4( 0, 0, 1, 1 ) )`, `WebGPURenderer` only; `outputColorTransform` is `true` by default and must be disabled for effects that need sRGB input, after which the app controls the output with `RenderOutputNode` ✅[^rp-src].
- Set `needsUpdate = true` when the output node changes, and call the pipeline's `render()` in the loop, not the renderer's ✅[^rp-src].
- `pass( scene, camera, options )` creates a color pass and `depthPass()` a depth pass; asking a pass for a `depth` texture it lacks throws "Depth texture is not available for this pass." ✅[^passnode-src].
- MRT: `scenePass.setMRT( mrt( { output, velocity } ) )`; depth needs no MRT entry; MRT attachments are RGBA16 half float by default, and `UnsignedByteType` halves memory and bandwidth ✅[^m-webgpu-pp].

### Effect nodes (r187 addons under `three/addons/tsl/display/`)
| Function | Defaults | Rule |
|---|---|---|
| `bloom( node, strength, radius, threshold )` | 1, 0, 0; internal targets at half resolution | radius in [0, 1] ✅[^bloom-src] |
| `fxaa( node )` | — | needs sRGB input: convert before it ✅[^fxaa-src] |
| `smaa( node )` | preset SMAA 1x Medium | apply before the sRGB conversion; better than FXAA, more expensive ✅[^smaa-src] |
| `traa( beauty, depth, velocity, camera )` | `depthThreshold` 0.0005, `maxVelocityLength` 128 | MSAA must be disabled ✅[^traa-src] |

### Breaking changes (Migration Guide)
| Release | Change |
|---|---|
| r105 | `EffectComposer.setSize()` respects the pixel ratio and takes the same values as `WebGLRenderer.setSize()` |
| r138 | `WebGLMultisampleRenderTarget` removed: `WebGLRenderTarget` with `samples` > 0 |
| r153 | composer buffers default to `HalfFloatType`; `AdaptiveToneMappingPass` removed for `OutputPass` |
| r155 | inline tone mapping only when rendering to screen; `OutputPass` constructor has no parameters |
| r162 | `WebGLMultipleRenderTargets` removed: use the `count` option |
| r168 | certain TSL chaining features removed: `outputPass.fxaa()` → `fxaa( outputPass )` |
| r175 | `SMAAPass` constructor lost its width and height |
| r179 | `TRAAPassNode` → `TRAANode`, with a new setup |
| r181 | `PassNode.setResolution()` → `setResolutionScale()` |
| r182 | `WebGPURenderer` `colorBufferType` → `outputBufferType` |
| r183 | `PostProcessing` → `RenderPipeline` |
| r187 | `setViewport()` and `setScissor()` no longer scale by pixel ratio while a render target is bound |

All rows from the Migration Guide ✅[^migration].

### pmndrs `postprocessing`
| Item | Value |
|---|---|
| install | `npm install three postprocessing` ✅[^pm-readme] |
| renderer | `toneMapping` stays `NoToneMapping`; tone mapping goes in `ToneMappingEffect` ✅[^pm-readme] |
| composer `frameBufferType`, `multisampling` | `UnsignedByteType` (`HalfFloatType` recommended "if possible"), 0 (needs WebGL 2) ✅[^pm-composer] |

## Lookup notes
- **The render-targets manual says a `WebGLRenderTarget` creates a depth/stencil texture by default** ✅[^m-rt]; the `RenderTarget` docs give `depthTexture: null` and `stencilBuffer: false` ✅[^rt-docs]. Use the docs.
- **`setEffects()`.** r187 `WebGLRenderer.setEffects( effects )` needs `outputBufferType` `HalfFloatType` or `FloatType` and warns that `OutputPass` is not needed there ✅[^renderer-src]. No saved source shows a full example.

## Takeaways
- `samples: 0` is the default everywhere: MSAA in a chain is opt-in.
- FXAA after the output conversion, SMAA before it, TRAA without MSAA.
- On pmndrs, the renderer's tone mapping stays off.

## Verification status
- Verified: 29 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [RenderTarget](https://threejs.org/docs/pages/RenderTarget.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog, Lookup notes. [^rt-docs]
- [examples/jsm/postprocessing/Pass.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/postprocessing/Pass.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^pass-src]
- [examples/jsm/postprocessing/EffectComposer.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/postprocessing/EffectComposer.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^ec-src]
- [examples/jsm/postprocessing/OutputPass.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/postprocessing/OutputPass.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^outpass-src]
- [src/renderers/common/RenderPipeline.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/common/RenderPipeline.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^rp-src]
- [src/nodes/display/PassNode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/nodes/display/PassNode.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^passnode-src]
- [Post-processing with WebGPURenderer (manual)](https://threejs.org/manual/pages/webgpu-postprocessing.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Catalog. [^m-webgpu-pp]
- [examples/jsm/tsl/display/BloomNode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/BloomNode.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^bloom-src]
- [examples/jsm/tsl/display/FXAANode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/FXAANode.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^fxaa-src]
- [examples/jsm/tsl/display/SMAANode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/SMAANode.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^smaa-src]
- [examples/jsm/tsl/display/TRAANode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/TRAANode.js) — three.js authors, 2026. Rank 1. Backs: Catalog. [^traa-src]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: Catalog. [^migration]
- [pmndrs/postprocessing README](https://github.com/pmndrs/postprocessing) — pmndrs, living (read 2026-12-16). Rank 1. Backs: Catalog. [^pm-readme]
- [pmndrs postprocessing API: EffectComposer](https://pmndrs.github.io/postprocessing/public/docs/class/src/core/EffectComposer.js~EffectComposer.html) — pmndrs, living (read 2026-12-16). Rank 1. Backs: Catalog. [^pm-composer]
- [Render targets (manual)](https://threejs.org/manual/pages/rendertargets.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Lookup notes. [^m-rt]
- [src/renderers/WebGLRenderer.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/WebGLRenderer.js) — three.js authors, 2026. Rank 1. Backs: Lookup notes. [^renderer-src]
- `threejs/post-processing/post-processing-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/post-processing/post-processing-pipelines.md` — the concepts behind these options.
- `threejs/renderers-and-tsl/webgpurenderer-options-and-node-slots.md` — `outputBufferType` and other renderer options.
