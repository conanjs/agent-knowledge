---
schema: knowledge-doc/v1
type: reference
topic: threejs
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "threejs.org manual navigation (list.json) read 2026-12-16: 64 pages in 10 sections"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, learning-path, map, manual, documentation, coverage]
ranked-sources: true
---

# Three.js learning path and map of the official manual

## Summary
**TL;DR:** A reading order for three.js r187 in seven stages, and a map of all 64 pages of the official manual to the docs in this knowledge base that explain or test the same ground ✅[^list]. Where no doc exists here, the map says so; read the official page.
**Use this when:** you start learning three.js, look for the doc that covers a manual page, or check what this knowledge base has not covered.
**Not this doc:** the practices themselves → `threejs/best-practices.md`; versions and upgrades → `threejs/releases-and-ecosystem/releases-and-upgrades.md`.

## Scope
The manual's navigation file, `https://threejs.org/manual/list.json`, read on 2026-12-16, lists 64 pages in 10 named sections, with one empty separator entry not counted ✅[^list]. A saved copy is `research/threejs/manual-list-2026-12-16.json`. "Covered" below means a doc here explains the page's subject with its own sources, and usually a lab run on three 0.187.0; it does not replace the page's tutorial code. Tips that the manual groups on one page (`tips.html`) count as separate entries, as the navigation lists them.

## Catalog
### Reading order

| Stage | Goal | Read here | Then the manual | Self-check |
|---|---|---|---|---|
| 1. A first frame | Scene graph, camera, the loop and resizing | `fundamentals/scene-graph-and-transforms.md`, `fundamentals/render-loop-and-resizing.md`, `fundamentals/cameras-and-depth-precision.md` | Creating a Scene, Fundamentals, Responsive Design, Scenegraph, Cameras | Explain why a child's `matrixWorld` is stale right after its parent moved |
| 2. Shapes and surfaces | Geometry, materials, lights, shadows | `geometry-and-materials/buffergeometry-and-attributes.md`, `geometry-and-materials/materials-and-transparency.md`, `geometry-and-materials/lights-and-shadows.md` | Custom BufferGeometry, Materials, Lights, Shadows, How to Draw Transparent Objects | Say which material changes need `needsUpdate` and why |
| 3. Real assets | Color management, textures, glTF | `textures-color-and-assets/color-management.md`, `textures-color-and-assets/load-a-gltf-model.md` | Color Management, Textures, Loading 3D Models, Load a .GLTF file | Name the textures that get `SRGBColorSpace` and the ones that don't |
| 4. Motion and input | Animation, picking, controls | `animation-and-interaction/animation-system.md`, `animation-and-interaction/pick-objects-with-raycaster.md` | Animation System, Picking, Rendering On Demand | Predict what a crossfade into an action of weight 0 shows |
| 5. Keeping it fast | Draw calls, instancing, memory | `performance/draw-calls-instancing-and-batching.md`, `performance/free-gpu-memory.md` | Optimizing Lots of Objects, How to dispose of Objects, Freeing Resources | Read `renderer.info` before and after an optimization |
| 6. The final image | Post-processing and anti-aliasing | `post-processing/post-processing-pipelines.md`, `post-processing/set-up-effectcomposer.md` | How to use Post Processing, Post Processing, Render Targets | Say where `OutputPass` and FXAA go, and why |
| 7. The next renderer | `WebGPURenderer`, node materials, TSL | `renderers-and-tsl/choosing-a-renderer.md`, `renderers-and-tsl/set-up-webgpurenderer.md`, `renderers-and-tsl/node-materials-and-tsl.md` | WebGPURenderer, Post-Processing (WebGPU) | Decide which renderer an app with `onBeforeCompile` patches should use |

Releases, installation and the ecosystem sit beside every stage: `releases-and-ecosystem/install-and-import-three.md` before stage 1, `releases-and-ecosystem/releases-and-upgrades.md` before any upgrade, and `releases-and-ecosystem/react-three-fiber-overview.md` for React apps.

### Map of the manual

| Section (pages) | Pages | Covered here by |
|---|---|---|
| Getting Started (10) | Installation, Creating a Scene, Creating Text, Drawing Lines, FAQ, Libraries and Plugins, Loading 3D Models, Uniform Types, Useful Links, WebGL Compatibility Check | Installation: `releases-and-ecosystem/install-and-import-three.md`; Libraries and Plugins (React Three Fiber, drei): `releases-and-ecosystem/react-three-fiber-overview.md`, `releases-and-ecosystem/releases-and-ecosystem-deep-dive.md` (§6); Creating a Scene: `fundamentals/render-loop-and-resizing.md`; FAQ (input validation, back faces): `performance/performance-reference.md`, `animation-and-interaction/pick-objects-with-raycaster.md`; Loading 3D Models: `textures-color-and-assets/load-a-gltf-model.md`; Creating Text, Drawing Lines, Uniform Types, Useful Links, WebGL Compatibility Check not yet |
| Next Steps (7) | Animation System, Color Management, How to create VR content, How to dispose of Objects, How to update Things, How to use Post Processing, Matrix Transformations | Animation System: `animation-and-interaction/animation-system.md`; Color Management: `textures-color-and-assets/color-management.md`; How to dispose of Objects: `performance/free-gpu-memory.md`; How to update Things: `geometry-and-materials/buffergeometry-and-attributes.md`, `geometry-and-materials/materials-and-transparency.md`, `fundamentals/cameras-and-depth-precision.md`; How to use Post Processing: `post-processing/post-processing-pipelines.md`; Matrix Transformations: `fundamentals/scene-graph-and-transforms.md`; How to create VR content not yet |
| Basics (4) | Fundamentals, Responsive Design, Prerequisites, Setup | Fundamentals: `fundamentals/cameras-and-depth-precision.md`; Responsive Design: `fundamentals/render-loop-and-resizing.md`; Setup not yet; Prerequisites not covered by design (JavaScript basics: `javascript/`) |
| Fundamentals (11) | Primitives, Scenegraph, Materials, Textures, Lights, Cameras, Shadows, Fog, Render Targets, Custom BufferGeometry, Physics | Scenegraph: `fundamentals/scene-graph-and-transforms.md`; Materials: `geometry-and-materials/materials-and-transparency.md`; Textures: `textures-color-and-assets/textures-and-loaders-reference.md`; Lights, Shadows: `geometry-and-materials/lights-and-shadows.md`; Cameras: `fundamentals/cameras-and-depth-precision.md`; Render Targets: `post-processing/post-processing-reference.md`; Custom BufferGeometry: `geometry-and-materials/buffergeometry-and-attributes.md`; Primitives, Fog, Physics not yet |
| Tips (8) | Rendering On Demand, Debugging JavaScript, Debugging GLSL, Taking a screenshot, Prevent the Canvas Being Cleared, Get Keyboard Input From a Canvas, Make the Canvas Transparent, Use three.js as Background in HTML | Rendering On Demand: `fundamentals/render-loop-and-resizing.md`, `animation-and-interaction/animation-and-interaction-reference.md`; the other seven not yet |
| Optimization (3) | Optimizing Lots of Objects, Optimizing Lots of Objects Animated, Using OffscreenCanvas in a Web Worker | Optimizing Lots of Objects: `performance/draw-calls-instancing-and-batching.md`; Animated: `performance/performance-deep-dive.md` (§4.7); OffscreenCanvas not yet |
| Solutions (15) | Load an .OBJ file, Load a .GLTF file, Add a Background or Skybox, How to Draw Transparent Objects, Multiple Canvases Multiple Scenes, Picking Objects with the mouse, Post Processing, Using Shadertoy shaders, Aligning HTML Elements to 3D, Using Indexed Textures for Picking and Color, Using A Canvas for Dynamic Textures, Billboards and Facades, Freeing Resources, Making Voxel Geometry, Start making a Game | Load a .GLTF file: `textures-color-and-assets/load-a-gltf-model.md`; Transparent Objects: `geometry-and-materials/materials-and-transparency.md`; Picking: `animation-and-interaction/pick-objects-with-raycaster.md`; Post Processing: `post-processing/set-up-effectcomposer.md`; Freeing Resources: `performance/free-gpu-memory.md`; Start making a Game (mixers per clone, delta clamp): `animation-and-interaction/animation-system.md`; the other nine not yet |
| WebGPU (2) | WebGPURenderer, Post-Processing | WebGPURenderer: `renderers-and-tsl/choosing-a-renderer.md`, `renderers-and-tsl/set-up-webgpurenderer.md`; Post-Processing: `post-processing/post-processing-pipelines.md`, `post-processing/post-processing-reference.md` |
| WebXR (3) | VR - Basics, VR - Look To Select, VR - Point To Select | not yet |
| Reference (1) | Material Table | not yet |

## Lookup notes
- **Coverage.** Of the 64 pages, 32 have a doc here, 1 is out of scope by design (Prerequisites), and 31 are not yet covered: Creating Text, Drawing Lines, Uniform Types, Useful Links, WebGL Compatibility Check, How to create VR content, Setup, Primitives, Fog, Physics, seven Tips, OffscreenCanvas, nine Solutions, three WebXR pages and the Material Table.
- **The manual has no release number.** Its pages are the live site; where the r187 source disagrees with a page, the docs here follow the source and say so.

## Takeaways
- Stages 1 to 3 are enough for a static, correctly colored glTF viewer; stages 4 to 6 make it interactive, fast and polished.
- Stage 7 is a choice, not a prerequisite: `WebGLRenderer` remains maintained.

## Verification status
- Verified: 2 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [three.js manual navigation (list.json)](https://threejs.org/manual/list.json) — three.js authors, living (read 2026-12-16; saved as `research/threejs/manual-list-2026-12-16.json`). Rank 1. Backs: Summary, Scope. [^list]

## Related
- `threejs/index.md` — the topic index.
- `threejs/best-practices.md` — the practices these docs back.
- `javascript/` — the JavaScript and browser basics the manual's Prerequisites page assumes.
