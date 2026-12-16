---
schema: deep-dive/v1
topic: threejs/post-processing
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "WebGLRenderer with EffectComposer", "WebGPURenderer with RenderPipeline", "pmndrs postprocessing (README and API docs read 2026-12-16, not pinned to a release)", "docs and manual read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into: [threejs/post-processing/post-processing-pipelines.md, threejs/post-processing/set-up-effectcomposer.md, threejs/post-processing/post-processing-reference.md]
tags: [threejs, post-processing, render-target, effect-composer, output-pass, render-pipeline, tsl, pass-node, mrt, tone-mapping, color-space, anti-aliasing, msaa, fxaa, smaa, traa, bloom, pmndrs-postprocessing]
ranked-sources: true
---

# Three.js r187 post-processing: render targets, EffectComposer, RenderPipeline, color output and anti-aliasing

## Summary

**TL;DR:** Post-processing renders the scene into a render target (an off-screen GPU buffer) and then runs effects over that image before it reaches the screen. In r187, `WebGLRenderer` uses the `EffectComposer` addon, whose chain must end with `OutputPass` to get tone mapping and the sRGB output conversion; `WebGPURenderer` uses `RenderPipeline` (the old name `PostProcessing` is deprecated since r183), which applies tone mapping and color space conversion by itself at the end of the node chain unless you turn `outputColorTransform` off. Anti-aliasing (AA) in a pipeline comes from render-target MSAA (multisample anti-aliasing, the `samples` option) or from an AA effect (FXAA, SMAA, TRAA), not from the renderer's `antialias` flag alone.

**Use this when:** you set up `EffectComposer` or `RenderPipeline`; colors look washed out, too dark or too light after adding effects; you choose an anti-aliasing method for a post-processing chain; you resize a canvas that has a composer; you configure a render target's depth texture, MRT (multiple render targets) or `samples`; you port code from `PostProcessing`, `WebGLMultipleRenderTargets` or `WebGLMultisampleRenderTarget`; you decide between three's `EffectComposer` and the pmndrs `postprocessing` library.

**Depth:** `RenderTarget` options and defaults; `EffectComposer` buffers, pass order, `needsSwap`, `renderToScreen`, sizing and pixel ratio, read in the r187 source; `OutputPass`; how `WebGLRenderer` skips tone mapping inside render targets; the r187 `WebGLRenderer.setEffects()` hook; `RenderPipeline`, `pass()`, `PassNode` outputs, MRT and `renderOutput()`; the `bloom`, `fxaa`, `smaa` and `traa` nodes; the migration-guide breaking changes from r105 to r187; the pmndrs library's setup and its opposite tone-mapping rule. Not covered: writing custom shader effects beyond `ShaderPass`, WebXR, React Three Fiber, the parameters of the WebGL passes `UnrealBloomPass`, `SMAAPass` and `TAARenderPass`, and whether three's and pmndrs passes can be mixed in one chain (no first-party source says).

**Version note:** the pmndrs README, wiki and API docs read on 2026-12-16 carry no release number, so the pmndrs claims below are not tied to a specific release of the library.

## 1. Mental model

**The problem.** Some effects (depth of field, bloom, film grain, several kinds of anti-aliasing) cannot be drawn object by object. The three.js manual describes the usual approach: the scene is first rendered to a render target, "a buffer in the video card's memory", and then one or more post-processing passes apply filters and effects to that image before it is rendered to the screen ✅[^m-howto].

**Thesis.** Three.js r187 has two pipelines, one per renderer:

- `EffectComposer` "manages a chain of post-processing passes", runs them "in order of their addition/insertion", and "can only be used with `WebGLRenderer`" ✅[^ec-src].
- For `WebGPURenderer`, an instance of `RenderPipeline` "replaces the previous instance of `EffectComposer`", and the animation loop calls `renderPipeline.render()` instead of `renderer.render( scene, camera )` ✅[^m-webgpu-pp].

In both, the last stage has to turn the linear, high-range working colors into display colors (tone mapping, then the sRGB conversion). The composer leaves that to a pass you add, `OutputPass`, which "is usually the last pass in the chain" and "performs sRGB color space conversion and tone mapping" ✅[^m-howto]; `RenderPipeline` does it automatically at the end of the effect chain ✅[^m-webgpu-pp].

**Analogy.** A darkroom: the camera exposes a negative (the render target), each pass is one bath the print goes through in order, and the last bath fixes the print so it looks right in daylight (tone mapping and color conversion). Skip the fixing bath and the print is wrong; fix it twice and it is wrong the other way.

**Scope.** Both pipelines at r187 and the pmndrs `postprocessing` library for `WebGLRenderer`. Color management in general belongs to the textures-and-color subtopic; `WebGPURenderer` and TSL (Three.js Shading Language) in general to the renderers subtopic (see Related).

## 2. Concept architecture

### 2.1 Render targets

- A `RenderTarget` is "a buffer where the video card draws pixels for a scene that is being rendered in the background", used for example to apply post-processing before display ✅[^rt-docs].
- `WebGLRenderTarget` is "A render target used in context of WebGLRenderer"; its docs page shows the chain `EventDispatcher → RenderTarget →` and its constructor takes the same `RenderTarget~Options` ✅[^wgl-rt-docs].
- A target has `texture`, "the default color attachment", and `textures`, one texture per color attachment with at least the default one; the `count` option sets the number of color attachments, and `0` makes a depth-only target with `WebGPURenderer` ✅[^rt-docs].

### 2.2 The WebGL side: `EffectComposer` and passes

- The composer owns two render targets used as a read buffer ("Passes usually read the previous render result from this buffer") and a write buffer ("Passes usually write their result into this buffer") ✅[^ec-src].
- Every pass extends `Pass`, which defines `enabled`, `needsSwap`, `clear` and `renderToScreen`; `Pass.js` also exports `FullScreenQuad` ✅[^pass-src].
- `RenderPass` "is normally placed at the beginning of the chain" to provide the rendered scene, `OutputPass` "is usually the last pass", and `ShaderPass` puts a custom shader into the chain; `CopyShader` only copies the read buffer to the write buffer and is offered as starting code for custom shaders ✅[^m-howto].
- The three.js docs (read 2026-12-16) list, among the post-processing addons, `FXAAPass`, `SMAAPass`, `SSAARenderPass`, `TAARenderPass`, `UnrealBloomPass`, `OutputPass`, `RenderPass` and `ShaderPass` ✅[^docs-index].

### 2.3 The WebGPU side: `RenderPipeline` and effect nodes

- `RenderPipeline` lives in core (`src/renderers/common/RenderPipeline.js`); its `outputNode` is "the final output of the rendering pipeline", "usually the last node in a chain of effect nodes", and `outputColorTransform` switches the default output tone mapping and color space transformation ✅[^rp-src].
- `PostProcessing` is "@deprecated since r183": a class that `extends RenderPipeline`, logs a one-time warning that it "has been renamed to RenderPipeline", and "will be removed in a future version" ✅[^pp-src].
- `PassNode` is the "render pass (sometimes called beauty pass)": it renders a scene and camera and can provide multiple outputs via MRT; its scope decides whether it outputs color or depth, `pass( scene, camera, options )` creates a color pass and `depthPass( scene, camera, options )` a depth pass ✅[^passnode-src].
- Effects are composed by passing one node to the next (`dotScreen( scenePass )`, then `rgbShift( dotScreenPass )`) and assigning the final node to `renderPipeline.outputNode`; the effect functions come from addon files, for example `fxaa` from `three/addons/tsl/display/FXAANode.js` and `traa` from `three/addons/tsl/display/TRAANode.js` ✅[^m-webgpu-pp].

## 3. How it works

### 3.1 `EffectComposer` at r187, step by step

1. **Construction.** The composer copies `renderer.getPixelRatio()` into its own field. Without a target argument it reads the renderer size and creates `new WebGLRenderTarget( width * pixelRatio, height * pixelRatio, { type: HalfFloatType } )`; with one, it stores that target's own `width` and `height` as its size. In both cases the target and a clone of it become the two buffers ✅[^ec-src].
2. **Why a passed-in target matters.** Passing a target is how you choose the buffers' options (for example `samples`): the automatic ones get only `type` (step 1).
3. **Adding passes.** `addPass()` and `insertPass()` call the pass's `setSize( width * pixelRatio, height * pixelRatio )` with the composer's stored size and ratio ✅[^ec-src].
4. **`render( deltaTime )`.** Without a `deltaTime` the composer computes its own; it skips passes whose `enabled` is false, sets `pass.renderToScreen = ( this.renderToScreen && this.isLastEnabledPass( i ) )`, calls `pass.render( renderer, writeBuffer, readBuffer, deltaTime, maskActive )`, swaps the two buffers when `pass.needsSwap` is true, and finally restores the render target that was bound before ✅[^ec-src].
5. **Why the scene comes out linear and untone-mapped.** While a normal render target is bound, `WebGLRenderer` uses `NoToneMapping` (it applies `renderer.toneMapping` only when no render target, or an XR target, is bound) and writes the working color space instead of `renderer.outputColorSpace` ✅[^renderer-src].
6. **`OutputPass` does the output step.** Each frame it reads `readBuffer.texture` and `renderer.toneMappingExposure`; when `renderer.outputColorSpace` or `renderer.toneMapping` changed it rebuilds its shader defines: `SRGB_TRANSFER` if the output color space uses the sRGB transfer, plus one define for the tone mapping in use. With `renderToScreen` true it binds `null` (the canvas); otherwise it draws into `writeBuffer` ✅[^outpass-src].

### 3.2 `RenderPipeline`, step by step (r187 source; step 5 from the living WebGPU manual)

1. **Update.** On each `render()`, if `renderer.toneMapping` or `renderer.outputColorSpace` differs from the stored value, the pipeline sets `needsUpdate`; when `needsUpdate` is true it rebuilds its full-screen material ✅[^rp-src].
2. **Output transform and draw.** With `outputColorTransform === true` it wraps the output as `renderOutput( outputNode, toneMapping, outputColorSpace )` using the renderer's values; with `false` it only passes those two values on in its context data. While it draws its full-screen quad it sets `renderer.toneMapping = NoToneMapping` and `renderer.outputColorSpace = ColorManagement.workingColorSpace` (and disables XR), then restores the previous values ✅[^rp-src].
3. **Scene pass sizing and MSAA.** Each frame a `PassNode` reads `renderer.getDrawingBufferSize()` (or the XR target's size) and calls its `setSize()`, which multiplies width and height by the pass's resolution scale before resizing its render target. At setup it sets its target's `samples` to `options.samples` when given, otherwise to `renderer.samples` ✅[^passnode-src].
4. **Scene pass depth and outputs.** The pass attaches a depth texture named `depth` (the `options.depthTexture` you pass, otherwise a new `DepthTexture`) when its scope is depth or when `options.depthBuffer !== false`. `getTextureNode( name = 'output' )` returns the texture node of a named output, and asking for a `depth` texture the pass does not have throws "Depth texture is not available for this pass." ✅[^passnode-src]
5. **MRT.** `scenePass.setMRT( mrt( { output, velocity } ) )` adds outputs; scene depth needs no MRT entry, since "You get it for free in your default output pass", and each output is read with `getTextureNode( '<name>' )` ✅[^m-webgpu-pp].
6. **Effect nodes size themselves.** `BloomNode` reads `renderer.getDrawingBufferSize()` each time it renders and sizes its targets from it; its internal targets default to half resolution (`_resolutionScale = 0.5`), use 5 blur mips and are `HalfFloatType` without depth buffers ✅[^bloom-src].

### 3.3 r187 `WebGLRenderer.setEffects()`

`WebGLRenderer` r187 has `setEffects( effects )`, documented as "Sets the post-processing effects to be applied after rendering". It logs "setEffects() requires outputBufferType set to HalfFloatType or FloatType." and returns when `outputBufferType` is `UnsignedByteType`, and warns "OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically." when the list holds an `OutputPass`. When `outputBufferType` is not `UnsignedByteType`, the renderer creates an internal `WebGLOutput` with the canvas size and passes it the `antialias`, `depth` and `stencil` flags ✅[^renderer-src]. The sources read here do not show a full `setEffects()` example (lab candidate in the report).

## 4. Worked examples

These are walkthroughs of the r187 example files and the manual's code; no run of them was recorded for this doc.

### 4.1 WebGL: the r187 FXAA comparison example

The example `webgl_postprocessing_fxaa.html` renders 100 instanced, flat-shaded red tetrahedrons; the left half is drawn without FXAA and the right half with FXAA. The renderer is created as `new THREE.WebGLRenderer()` (no `antialias` option), with `setPixelRatio( window.devicePixelRatio )` and `autoClear = false` ✅[^ex-fxaa].

```js
composer1 = new EffectComposer( renderer );
composer1.addPass( renderPass );
composer1.addPass( outputPass );

composer2 = new EffectComposer( renderer );
composer2.addPass( renderPass );
composer2.addPass( outputPass );
// FXAA is engineered to be applied towards the end of engine post processing
// after conversion to low dynamic range and conversion to the sRGB color space for display.
composer2.addPass( fxaaPass );
```

The two composers share one `RenderPass` and one `OutputPass`; only `composer2` adds `FXAAPass`, after `OutputPass`. On resize it calls `renderer.setSize( container.offsetWidth, container.offsetHeight )` and the same `setSize( container.offsetWidth, container.offsetHeight )` on each composer, and each frame it enables the scissor test and renders `composer1` into the left half and `composer2` into the right half ✅[^ex-fxaa].

### 4.2 WebGPU: the r187 bloom example

```js
import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

renderer = new THREE.WebGPURenderer( { antialias: true } );
renderer.toneMapping = THREE.ReinhardToneMapping;
renderPipeline = new THREE.RenderPipeline( renderer );
const config = { storeMultisampledColorBuffer: false, storeMultisampledDepthBuffer: false,
  storeMultisampledStencilBuffer: false, resolveColorBuffer: true,
  resolveDepthBuffer: false, resolveStencilBuffer: false };
const scenePass = pass( scene, camera, config );
const scenePassColor = scenePass.getTextureNode( 'output' );
const bloomPass = bloom( scenePassColor );
renderPipeline.outputNode = scenePassColor.add( bloomPass );
```

- The example imports from `three/webgpu`, takes `pass` from `three/tsl` and `bloom` from the BloomNode addon, creates `WebGPURenderer( { antialias: true } )` and sets `renderer.toneMapping = THREE.ReinhardToneMapping`; its comment says the `pass()` config "is only relevant when using MSAA and also optional": it stores no multisampled data and only resolves color ✅[^ex-bloom].
- The output is the scene color plus the bloom (`scenePassColor.add( bloomPass )`); the starting values are threshold 0, strength 1, radius 0 and exposure 1, and the GUI changes `bloomPass.threshold.value`, `bloomPass.strength.value` and `bloomPass.radius.value` at run time. Its resize handler only updates the camera and calls `renderer.setSize( width, height )`, and each frame it calls `renderPipeline.render()` ✅[^ex-bloom]. Nothing else needs resizing, because the scene pass and the bloom node read the drawing-buffer size every frame (§3.2 steps 3 and 6).

### 4.3 WebGPU: FXAA after a manual output transform

```js
const renderPipeline = new THREE.RenderPipeline( renderer );
renderPipeline.outputColorTransform = false; // disable default output color transform
const scenePass = pass( scene, camera );
const outputPass = renderOutput( scenePass ); // apply tone mapping and color space conversion here
// FXAA must be computed in sRGB color space
const fxaaPass = fxaa( outputPass );
renderPipeline.outputNode = fxaaPass;
```

This is the manual's setup for when you want full control over when tone mapping and color space conversion run, for example FXAA (`FXAANode`), which "must be computed in sRGB color space", or color grading (`Lut3DNode`) ✅[^m-webgpu-pp].

### 4.4 WebGPU: TRAA with MRT

```js
const scenePass = pass( scene, camera );
scenePass.setMRT( mrt( { output: output, velocity: velocity } ) );
const traaPass = traa( scenePass.getTextureNode( 'output' ), scenePass.getTextureNode( 'depth' ),
  scenePass.getTextureNode( 'velocity' ), camera );
renderPipeline.outputNode = traaPass;
```

The manual's TRAA (temporal reprojection anti-aliasing) setup saves the beauty and the velocity as MRT outputs, takes depth from the default pass, and passes color, depth, velocity and the camera to `traa()`. All MRT attachments are RGBA16 half-float by default; setting an attachment's texture `type` to `THREE.UnsignedByteType` (RGBA8) "cuts down the memory and bandwidth by half" ✅[^m-webgpu-pp].

### 4.5 pmndrs `postprocessing`: the minimal setup

```js
import { WebGLRenderer, HalfFloatType } from "three";
import { BloomEffect, EffectComposer, EffectPass, RenderPass } from "postprocessing";

const renderer = new WebGLRenderer({ powerPreference: "high-performance", antialias: false, stencil: false, depth: false });
const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType });
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new EffectPass(camera, new BloomEffect()));
// each frame: composer.render();
```

The README installs it with `npm install three postprocessing` (`three` is a peer dependency), recommends those renderer attributes, and builds the chain as a `RenderPass` followed by an `EffectPass` with a `BloomEffect`, rendered with `composer.render()`. High-precision buffers are enabled with the `frameBufferType: HalfFloatType` constructor option ✅[^pm-readme].

## 5. Reference & invariants

### 5.1 `RenderTarget` options (docs read 2026-12-16)

| Option | Default | Note |
|---|---|---|
| `width`, `height`; `format`; `type`; `colorSpace` | `1`, `1`; `RGBAFormat`; `UnsignedByteType`; `NoColorSpace` | ✅[^rt-docs] |
| `depthBuffer`; `stencilBuffer`; `depthTexture`; `samples`; `count` | `true`; `false`; `null`; `0` (0 disables MSAA); `1` | A `depthTexture` stores depth in a texture "instead of saving the depth in a renderbuffer", useful for post-processing; `count: 0` is a depth-only target with `WebGPURenderer` ✅[^rt-docs] |
| `resolveDepthBuffer`; `storeMultisampledDepthBuffer` | `true`; `true` | `resolveDepthBuffer` is only relevant for multisampled targets in WebGL, since "WebGPU does not support depth resolves"; `storeMultisampledDepthBuffer` "Must be kept true in WebGPU when the depth texture of a multisampled render target is sampled (e.g. by depth-based post-processing effects)" ✅[^rt-docs] |
| `storeMultisampledColorBuffer` | `true` | `false` is "the recommended setting" for targets fully redrawn each frame and read only through resolved textures, such as scene passes; it "Must be kept true" when the multisampled data are needed after the pass ✅[^rt-docs] |

### 5.2 `EffectComposer`, `Pass` and `OutputPass` (r187)

- `Pass` defaults: `enabled` true, `needsSwap` true, `clear` false, `renderToScreen` false ✅[^pass-src]. Which pass reaches the screen is decided by the composer's `render()`: the last enabled pass, and only when `composer.renderToScreen` is true (§3.1 step 4).
- `EffectComposer.renderToScreen` defaults to `true` ✅[^ec-src].
- `setSize( width, height )` takes "logical pixels", multiplies them by the stored pixel ratio, and resizes both buffers and every pass; `setPixelRatio( pixelRatio )` stores the ratio and calls `setSize()` with the stored logical size; `reset()` without a target re-reads the renderer's size and pixel ratio and rebuilds both buffers ✅[^ec-src].
- `OutputPass`: "In most cases, this pass should be included at the end of each pass chain. If a pass requires sRGB input (e.g. like FXAA), the pass must follow `OutputPass` in the pass chain." Its tone mapping and color space settings "are extracted from the renderer" ✅[^outpass-src].
- Since r155 the `OutputPass` constructor "has no parameters anymore" ✅[^migration].

### 5.3 `RenderPipeline` (r187)

- `new RenderPipeline( renderer, outputNode = vec4( 0, 0, 1, 1 ) )`; it "can only be used with `WebGPURenderer`". `outputColorTransform` is `true` by default, "but it must be disabled for effects that expect to be executed after tone mapping and color space conversion. A typical example is FXAA which requires sRGB input. When set to `false`, the app must control the output transformation with `RenderOutputNode`" ✅[^rp-src].
- `needsUpdate` "Must be set to `true` when the output node changes"; the app "must use this version of `render()` inside its animation loop (not the one from the renderer)"; `renderAsync()` is deprecated (r181) in favour of `render()` with `await renderer.init()` ✅[^rp-src].

### 5.4 Effect nodes (r187)

| Function | Parameters and defaults | Rules |
|---|---|---|
| `bloom( node, strength, radius, threshold )` | `strength = 1`, `radius = 0`, `threshold = 0`; `smoothWidth` uniform `0.01`; `setResolutionScale( 1 )` means full resolution | The radius "Must be in the range `[0,1]`"; selective bloom uses the `emissive` output through MRT ✅[^bloom-src] |
| `fxaa( node )` | the input node only | "This node requires sRGB input so tone mapping and color space conversion must happen before the anti-aliasing" ✅[^fxaa-src] |
| `smaa( node )` | the input node only; preset "SMAA 1x Medium (with color edge detection)" | "Unlike FXAA, this node should be applied before converting colors to sRGB. SMAA should produce better results than FXAA but is also more expensive to execute" ✅[^smaa-src] |
| `traa( beautyNode, depthNode, velocityNode, camera )` | `depthThreshold` `0.0005`, `edgeDepthDiff` `0.001`, `maxVelocityLength` `128`, `useSubpixelCorrection` `true` | "Note: MSAA must be disabled when TRAA is in use." The jitter is applied as a view offset on the scene camera, from 32 Halton offsets; `useSubpixelCorrection` "reduces blurriness under motion, but can introduce a square pattern artifact" ✅[^traa-src] |

### 5.5 Anti-aliasing options at a glance

- `WebGLRenderer`'s `antialias` ("Whether to use the default MSAA or not") defaults to `false` and is passed to the WebGL context as a context attribute ✅[^renderer-src].
- MSAA inside a pipeline: since r138 multisampling means a `WebGLRenderTarget` with `samples` greater than 0 ✅[^migration]; the composer accepts such a target in its constructor (§3.1 step 1).
- Effect AA: FXAA after the output conversion, SMAA before it, TRAA with MSAA off (§5.4); for `WebGLRenderer` the passes are `FXAAPass`, `SMAAPass`, `SSAARenderPass` and `TAARenderPass` (§2.2).

### 5.6 Breaking changes that touch post-processing (migration guide)

- **`WebGLRenderer` and `EffectComposer`.** r105: "EffectComposer.setSize() now respects the pixel ratio" and takes "the same width and height values like WebGLRenderer". r138: `WebGLMultisampleRenderTarget` removed; use `WebGLRenderTarget` with `samples` greater than 0. r153: the default render target type of `EffectComposer` is now `HalfFloatType`, and `AdaptiveToneMappingPass` is removed in favour of `OutputPass`. r155: inline tone mapping through `WebGLRenderer.toneMapping` "only works when rendering to screen now"; "In context of post processing, use OutputPass to apply tone mapping and color space conversion". r162: `WebGLMultipleRenderTargets` removed; "Use the new count property of the render target classes for MRT usage". r175: the `SMAAPass` constructor lost its width and height parameters. r187: `WebGLRenderer.setViewport()` and `setScissor()` "no longer scale by pixel ratio when a render target is bound" ✅[^migration].
- **`WebGPURenderer` and TSL.** r168: TSL chaining removed for tree-shaking, so `outputPass.fxaa()` became `fxaa( outputPass )`. r179: `TRAAPassNode` is now `TRAANode` "and requires a new setup". r181: `PassNode.setResolution()`/`getResolution()` renamed to `setResolutionScale()`/`getResolutionScale()`. r182: the `WebGPURenderer` parameter `colorBufferType` renamed to `outputBufferType`. r183: "PostProcessing has been renamed to RenderPipeline." ✅[^migration]

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "the renderer's tone mapping and output color space still apply when I render through `EffectComposer`"

**Wrong.** Since r155 inline tone mapping "only works when rendering to screen", and with post-processing `OutputPass` must apply tone mapping and color space conversion ✅[^migration]. The r187 renderer uses `NoToneMapping` and the working color space whenever a normal render target is bound (§3.1 step 5). **Harm:** when the output color space is misconfigured, "the entire scene may appear darker (e.g. missing conversion to sRGB)", and "simply increasing/decreasing lighting does not solve it" ✅[^m-color]. **Instead:** end the chain with `OutputPass` (§5.2).

### 6.2 Misconception: "converting to sRGB twice is harmless"

**Wrong.** The color-management manual names "a double conversion to sRGB with post-processing" as a cause of the entire scene appearing lighter ✅[^m-color]. In r187 the paths that convert by themselves are `RenderPipeline` with `outputColorTransform` true (§3.2 step 2) and `WebGLRenderer.setEffects()`, which warns that `OutputPass` "is not needed" there (§3.3). **Instead:** convert exactly once: `OutputPass` in a composer chain, the default transform or one `renderOutput()` in a `RenderPipeline`.

### 6.3 Misconception: "`antialias: true` on the renderer anti-aliases my post-processed image"

**Wrong for an `EffectComposer` chain.** The renderer's `antialias` flag is a WebGL context attribute, that is, a setting of the canvas's drawing buffer ✅[^renderer-src]. The composer's automatic buffers (no target passed) are created with only `{ type: HalfFloatType }` ✅[^ec-src], so their `samples` keep the `RenderTarget` default of `0`, which "disables MSAA" ✅[^rt-docs]. The pmndrs wiki states the same for its library: the default WebGL antialiasing "has no effect in post processing pipelines because it only applies to the canvas", and it recommends `antialias: false` ✅[^pm-aa-wiki]. **Harm:** the scene is drawn into the composer's buffers without MSAA, so the flag does not smooth the post-processed edges. **Instead:** pass a `WebGLRenderTarget` with `samples` greater than 0 to the `EffectComposer` constructor (§5.5), or add an AA pass (`FXAAPass` after `OutputPass`). **When the belief holds in part:** the pmndrs page dates from 2022; in r187 `WebGLRenderer` passes `antialias` to its internal `WebGLOutput` target when `outputBufferType` is not `UnsignedByteType` (§3.3), the path `setEffects()` uses. On the WebGPU side the scene pass takes `renderer.samples` unless `options.samples` is given (§3.2 step 3).

### 6.4 Misconception: "`composer.setSize()` takes the canvas's pixel size"

**Wrong at r187.** The post-processing manual resizes with `composer.setSize(canvas.width, canvas.height)` ✅[^m-pp]. The r187 source documents `setSize` width and height as "logical pixels" and multiplies them by the stored pixel ratio ✅[^ec-src]. **Harm:** `canvas.width` is already the logical width times the pixel ratio, so with a pixel ratio of 2 the composer's buffers and passes would get twice the canvas's width and height. The manual's call gives the intended size only when the pixel ratio stored in the composer is 1. **Instead:** pass the same values as `renderer.setSize()`, as the r105 migration note says ✅[^migration], and as the r187 FXAA example does (§4.1).

### 6.5 Misconception: "the composer follows `renderer.setPixelRatio()`"

**Wrong after construction.** The composer copies `renderer.getPixelRatio()` once, in its constructor, and `setSize()` uses that stored copy ✅[^ec-src]. **Harm:** after a later `renderer.setPixelRatio()`, the composer keeps sizing its buffers with the old ratio. **Instead:** call `composer.setPixelRatio()` too, or `composer.reset()`, which re-reads both size and ratio (§5.2).

### 6.6 Misconception: "`OutputPass` always goes last"

**Not always.** The manual says it "is usually the last pass" ✅[^m-howto]; the r187 source adds that a pass needing sRGB input, such as FXAA, "must follow `OutputPass`" ✅[^outpass-src]. The node pipeline has the same split: `fxaa()` after `renderOutput()`, `smaa()` before the sRGB conversion (§5.4). The sources state the ordering rule, not what a wrongly placed FXAA looks like.

### 6.7 Misconception: "`PostProcessing` is the WebGPU post-processing class"

**Outdated.** It was renamed to `RenderPipeline` in r183; at r187 `PostProcessing` is a deprecated subclass that logs a one-time warning and "will be removed in a future version" ✅[^pp-src]. **Harm:** code using it gets a console warning now and breaks when the wrapper is removed. **Instead:** `new THREE.RenderPipeline( renderer )`. The same holds for `WebGLMultipleRenderTargets` (removed r162, use `count`) and `WebGLMultisampleRenderTarget` (removed r138, use `samples`) (§5.6).

### 6.8 Misconception (pmndrs): "set `renderer.toneMapping` as with three's `OutputPass`"

**Wrong for pmndrs `postprocessing`.** Its README says the renderer's `toneMapping` "should be set to NoToneMapping (default) and high precision frame buffers should be enabled. Otherwise, colors will be mapped to [0.0, 1.0] at the start of the pipeline", and tone mapping goes in a `ToneMappingEffect` at the end ✅[^pm-readme]. Three's `OutputPass` instead reads `renderer.toneMapping` (§5.2), so the same renderer setting means opposite things in the two libraries. **Harm:** HDR (high dynamic range) values are clamped before any effect sees them. **Instead:** with pmndrs keep `NoToneMapping`, use `frameBufferType: HalfFloatType`, and end with `ToneMappingEffect`.

### 6.9 Trade-offs

- **pmndrs buffer precision.** pmndrs stores intermediate results in `UnsignedByteType` sRGB buffers by default; colors are clamped to [0.0, 1.0] and dark scenes show banding, while `HalfFloatType` buffers "are the preferred option for HDR-like workflows on desktop devices" ✅[^pm-readme]. Its composer's `multisampling` option defaults to 0 and requires WebGL 2, and `frameBufferType` defaults to `UnsignedByteType` with `HalfFloatType` recommended "if possible" ✅[^pm-composer].
- **pmndrs merging.** Its `EffectPass` "automatically organizes and merges any given combination of effects", which "minimizes the amount of render operations" compared with chaining one pass per effect ✅[^pm-readme]. Three's WebGPU stack "combines effects if possible which reduces the overall number of render passes" ✅[^m-webgpu-pp].
- **MSAA and depth effects.** pmndrs MSAA "may produce visual artifacts when used with depth-based effects such as SSAO" ✅[^pm-aa-wiki]; in WebGPU a sampled multisampled depth texture needs `storeMultisampledDepthBuffer` kept true (§5.1); TRAA requires MSAA off (§5.4).
- **Render-target precision.** sRGB makes better use of limited precision: "8 bits often suffice for sRGB whereas ≥12 bits (half float) may be required for Linear-sRGB" ✅[^m-color].

### 6.10 Outdated or simplified statements in the official pages

- **"The last pass is automatically rendered to screen."** The `EffectComposer` docs page says this, and the r187 `Pass.js` comment says the last pass "gets automatically rendered to screen, no matter how this property is configured" ✅[^ec-docs][^pass-src]. The manual says "The last enabled pass" ✅[^m-howto], and the r187 `render()` gives `renderToScreen` to the last *enabled* pass (§3.1 step 4): disabling the final pass moves screen output to the pass before it.
- **"By default WebGLRenderTarget creates 2 textures. A color texture and a depth/stencil texture."** The render-targets manual says this ✅[^m-rt]. The `RenderTarget` docs give `depthTexture` default `null` (depth in a renderbuffer) and `stencilBuffer` default `false` (§5.1); the docs govern.
- **"When using post-processing, this requires OutputPass."** The color-management manual says this without naming a renderer ✅[^m-color]. It holds for `EffectComposer`; `RenderPipeline` converts automatically (§3.2) and `setEffects()` needs no `OutputPass` (§3.3).

## References

- [How to use Post Processing](https://threejs.org/manual/pages/how-to-use-post-processing.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §1, §2.2, §6.6, §6.10. [^m-howto]
- [Post Processing (manual)](https://threejs.org/manual/pages/post-processing.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §6.4 (the manual's resize call). [^m-pp]
- [Render Targets (manual)](https://threejs.org/manual/pages/rendertargets.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §6.10 (outdated default). [^m-rt]
- [Post-Processing with WebGPURenderer](https://threejs.org/manual/pages/webgpu-postprocessing.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §1, §2.3, §3.2, §4.3, §4.4, §6.9. [^m-webgpu-pp]
- [Color management](https://threejs.org/manual/pages/color-management.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §6.1, §6.2, §6.9, §6.10. [^m-color]
- [RenderTarget](https://threejs.org/docs/pages/RenderTarget.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §2.1, §5.1, §6.3. [^rt-docs]
- [WebGLRenderTarget](https://threejs.org/docs/pages/WebGLRenderTarget.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §2.1. [^wgl-rt-docs]
- [EffectComposer](https://threejs.org/docs/pages/EffectComposer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §6.10 (simplified "last pass"). [^ec-docs]
- [three.js docs index](https://threejs.org/docs/) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §2.2 (addon pass names). [^docs-index]
- [examples/jsm/postprocessing/EffectComposer.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/postprocessing/EffectComposer.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §1, §2.2, §3.1, §5.2, §6.3, §6.4, §6.5. [^ec-src]
- [examples/jsm/postprocessing/Pass.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/postprocessing/Pass.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §2.2, §5.2. [^pass-src]
- [examples/jsm/postprocessing/OutputPass.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/postprocessing/OutputPass.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §3.1, §5.2, §6.6. [^outpass-src]
- [src/renderers/WebGLRenderer.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/WebGLRenderer.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §3.1 step 5, §3.3, §5.5, §6.3. [^renderer-src]
- [src/renderers/common/RenderPipeline.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/common/RenderPipeline.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §2.3, §3.2, §5.3. [^rp-src]
- [src/renderers/common/PostProcessing.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/common/PostProcessing.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §2.3, §6.7. [^pp-src]
- [src/nodes/display/PassNode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/nodes/display/PassNode.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §2.3, §3.2. [^passnode-src]
- [examples/jsm/tsl/display/BloomNode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/BloomNode.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §2.3, §3.2, §5.4. [^bloom-src]
- [examples/jsm/tsl/display/FXAANode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/FXAANode.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §5.4. [^fxaa-src]
- [examples/jsm/tsl/display/SMAANode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/SMAANode.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §2.3, §5.4. [^smaa-src]
- [examples/jsm/tsl/display/TRAANode.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/display/TRAANode.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: §5.4. [^traa-src]
- [examples/webgl_postprocessing_fxaa.html at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/webgl_postprocessing_fxaa.html) — three.js authors, 2026 (tag r187). Rank 1. Backs: §4.1. [^ex-fxaa]
- [examples/webgpu_postprocessing_bloom.html at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/webgpu_postprocessing_bloom.html) — three.js authors, 2026 (tag r187). Rank 1. Backs: §4.2. [^ex-bloom]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §5.2, §5.5, §5.6, §6.1, §6.4. [^migration]
- [pmndrs/postprocessing README](https://github.com/pmndrs/postprocessing) — pmndrs, living (read 2026-12-16). Rank 1. Backs: §4.5, §6.8, §6.9. [^pm-readme]
- [pmndrs postprocessing API: EffectComposer](https://pmndrs.github.io/postprocessing/public/docs/class/src/core/EffectComposer.js~EffectComposer.html) — pmndrs, living (read 2026-12-16). Rank 1. Backs: §6.9. [^pm-composer]
- [pmndrs postprocessing wiki: Antialiasing](https://github.com/pmndrs/postprocessing/wiki/Antialiasing) — pmndrs, 2022. Rank 1. Backs: §6.3, §6.9. [^pm-aa-wiki]

## Related

- [Three.js post-processing](index.md) and [Three.js](../index.md) — the subtopic and topic indexes.
- [Render loop and resizing](../fundamentals/render-loop-and-resizing.md) and [fundamentals deep dive](../fundamentals/fundamentals-deep-dive.md) — `setSize`, `setPixelRatio` and the manual's advice against `setPixelRatio( window.devicePixelRatio )`, which decide the size a composer must follow.
- [Renderers and TSL](../renderers-and-tsl/index.md) — `WebGPURenderer`, node materials and TSL in general.
- [Textures, color and assets](../textures-color-and-assets/index.md) — color management and tone mapping outside a pipeline.
- [Three.js performance](../performance/index.md) and [performance](../../performance/index.md) — performance tuning in general.
- [WebGPU](../../webgpu/index.md) — `knowledge/webgpu/`, the WebGPU API that `WebGPURenderer` runs on.
