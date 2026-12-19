---
schema: knowledge-doc/v1
type: reference
topic: babylonjs
status: verified
applies-to: ["Babylon.js 9 (9.0.0 to 9.40.0, latest release on 2026-12-16)", "doc.babylonjs.com navigation at BabylonJS/Documentation commit c64b40b (2026-12-14), 820 navigation entries"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [babylonjs, learning-path, map, documentation, coverage]
ranked-sources: true
---

# Babylon.js learning path and map of the official documentation

## Summary
**TL;DR:** A reading order for Babylon.js 9 in seven stages, and a map of the official documentation's sections to the docs in this topic that explain the same ground. The documentation's navigation file defines 16 top-level sections with 820 entries ✅[^nav]; the map says, section by section, which doc here covers it and which sections are not covered yet, so the reader knows when to go to the official page instead.
**Use this when:** you start learning Babylon.js, look for the doc that covers an area, or check what this topic does not cover yet.
**Not this doc:** versions and packages → `babylonjs/foundations/packages-versions-and-tree-shaking.md`; practices to apply → `babylonjs/best-practices.md`.

## Scope
Babylon.js 9: the first 9.x release, 9.0.0, was published on 2026-03-26 ✅[^rel-9-0], and 9.40.0, published on 2026-12-14, was the latest release on 2026-12-16 ✅[^rel-latest]. The map follows `configuration/structure.json` of the documentation repository at commit c64b40b, which defines the site's navigation ✅[^nav]. A count below is the number of navigation entries in a section: the section itself plus every group and page under it.

## Catalog
### Reading order

| Stage | Goal | Read here | Then the official pages | Self-check |
|---|---|---|---|---|
| 1. The base | Engine, scene, one frame of the render loop, observables, packages | `babylonjs/foundations/engine-scene-and-render-loop.md`, `babylonjs/foundations/observables-and-events.md`, `babylonjs/foundations/packages-versions-and-tree-shaking.md` | Setup → Framework Packages; Features → Deep Dive → Scene, Events | Name the order of the scene observables in one `scene.render()` |
| 2. The scene graph | Nodes, transforms, parenting, meshes, picking, cameras | `babylonjs/scene-graph/nodes-transforms-and-parenting.md`, `babylonjs/scene-graph/meshes-and-instances.md`, `babylonjs/scene-graph/cameras-and-inputs.md` | Deep Dive → Mesh, Cameras, Input | Say what `setParent` keeps that `parent =` does not |
| 3. The look | Materials, image-based lighting, lights, shadows | `babylonjs/rendering/materials-standard-pbr-node.md`, `babylonjs/rendering/lights-and-shadows.md` | Deep Dive → Materials, Lights, Environment; Preparing Assets → Controlling Color Space | Explain why a mesh lit by a fifth light ignores it |
| 4. Content | Loading glTF, asset containers, animation, skeletons, morph targets | `babylonjs/assets-and-animation/loading-assets-and-gltf.md`, `babylonjs/assets-and-animation/animation-skeletons-and-morphs.md` | Deep Dive → Importing Assets, Animation; Preparing Assets → Exporting to glTF | Say what the `__root__` node of a loaded glTF does |
| 5. Interaction | GUI, WebXR, physics, particles | `babylonjs/gui-and-xr/gui.md`, `babylonjs/gui-and-xr/webxr.md`, `babylonjs/physics-and-particles/havok-physics.md`, `babylonjs/physics-and-particles/particle-systems.md` | Deep Dive → GUI, WebXR, Physics, Particles | Say why a moved mesh's physics body does not follow it |
| 6. Backends | WebGL or WebGPU, porting, WebGPU-only features | `babylonjs/backends/using-the-webgpu-engine.md`, `babylonjs/backends/webgl-vs-webgpu.md`, `babylonjs/backends/how-the-webgpu-engine-renders.md` | Setup → Support → WebGPU, WebGL2 | Create a `WebGPUEngine` that falls back to `Engine` |
| 7. Performance | Freezing, instancing, culling, disposal, measuring | `babylonjs/performance/instances-and-thin-instances.md`, `babylonjs/performance/freezing-culling-and-the-optimizer.md`, `babylonjs/performance/disposal-and-memory.md`, then `babylonjs/best-practices.md` | Deep Dive → Scene → Optimize Your Scene, Scene Optimizer; Mesh → Copies | Choose between instances and thin instances for 10,000 trees |

Each subtopic also has a deep dive with every source behind its docs: see the subtopic indexes from `babylonjs/index.md`.

### Map of the top-level sections

| Section (entries) | Covered here by |
|---|---|
| Your Journey Starts Here (4) | — (orientation pages) |
| Features (467) | Introduction (the village tutorial): not covered by design; Deep Dive: the table below |
| Adding Babylon.js to Your Web Project (47) | Framework Packages (ES, UMD, CDN, tree shaking): `foundations/packages-versions-and-tree-shaking.md`; Support → WebGPU (13 entries) and WebGL2: `backends/`; templates, scaffolding, server-side, PIX, chunk loading: not yet |
| Tools and Resources (105) | Playground, Sandbox, Inspector V2: `foundations/tooling-inspector-playground-sandbox.md`; GUI Editor: `gui-and-xr/gui.md`; Node Material Editor: `rendering/materials-standard-pbr-node.md`; Node Particle Editor (loading a set only): `physics-and-particles/particle-systems.md`; Flow Graph, Node Geometry, Smart Filter editors, Viewer Configurator, asset libraries, utilities, accessibility, MCP servers: not yet |
| Preparing Assets for Babylon.js (5) | Controlling Color Space: `rendering/materials-standard-pbr-node.md`; Exporting to glTF: `assets-and-animation/`; planning assets and UVs: not yet |
| Babylon.js Cross-Platform (2) | — (Babylon Native: out of scope) |
| Contribute (12), Guided Learning (58), Official Add-ons (5), Community Extensions (85), Legacy (25) | — (not covered by design: contribution guides, tutorials, add-ons, community work, old versions) |
| What's New (1), Breaking Changes (1) | Versions and release rules: `foundations/packages-versions-and-tree-shaking.md` |
| API (1), Search (1), Playground search (1) | — (links to tools) |

### Map of Features → Deep Dive (28 sections)

| Section (entries) | Covered here by |
|---|---|
| Animation (13) | `assets-and-animation/animation-skeletons-and-morphs.md` |
| Audio (3) | not yet |
| Behaviors (3) | not yet |
| Cameras (10) | `scene-graph/cameras-and-inputs.md` |
| 2D Controls (4) | not yet |
| Crowd Navigation System (13) | not yet |
| Environment (8) | image-based lighting and environment textures: `rendering/materials-standard-pbr-node.md`; skyboxes, fog, other pages: not yet |
| Events (5) | `foundations/observables-and-events.md` |
| Exporters (14) | not yet (the glTF exporter API is a gap listed in `assets-and-animation/index.md`) |
| Flow Graph (5) | not yet |
| Frame Graph (18) | not yet |
| Geospatial (3) | not yet |
| GUI (7) | `gui-and-xr/gui.md` |
| Input (4) | camera inputs only: `scene-graph/cameras-and-inputs.md` |
| Importing Assets (18) | `assets-and-animation/loading-assets-and-gltf.md` |
| Lights (8) | `rendering/lights-and-shadows.md` |
| Materials (49) | standard, PBR, OpenPBR and node materials: `rendering/materials-standard-pbr-node.md`; shader writing, procedural textures, other material pages: not yet |
| Mesh (96) | nodes, transforms, parenting: `scene-graph/nodes-transforms-and-parenting.md`; building, bounding info, picking: `scene-graph/meshes-and-instances.md`; instances and thin instances: `performance/instances-and-thin-instances.md`; bones and morph targets: `assets-and-animation/animation-skeletons-and-morphs.md`; other mesh pages: not yet |
| Occlusion Queries (1) | `performance/freezing-culling-and-the-optimizer.md` |
| Particles (42) | `physics-and-particles/particle-systems.md` |
| Physics (17) | `physics-and-particles/havok-physics.md`, `physics-and-particles/physics-reference.md` |
| Post Processes (15) | not yet |
| Scene (20) | the scene and its frame: `foundations/engine-scene-and-render-loop.md`; optimizing, the scene optimizer, octrees, memory: `performance/`; multiple scenes and canvases, offscreen canvas, rendering to files or video: not yet |
| Smart Filters (5) | not yet |
| Sprites (11) | not yet |
| Tags (1) | not yet |
| Viewer (10) | not yet |
| WebXR (16) | `gui-and-xr/webxr.md` |

## Lookup notes
- Paths in the map are relative to `knowledge/babylonjs/`. "Not yet" means no doc here covers the section; read the official page.
- The counts come from the navigation file at one commit ✅[^nav]; the documentation changes often, so a later commit may add or move entries.
- The gaps each subtopic left on purpose (for example physics constraints, texture formats, the character controller) are listed in that subtopic's `index.md`.

## Takeaways
- Read stages 1 and 2 before any other: every later doc assumes the frame order and the world-matrix rules.
- When the map says "not yet", go to the official page; do not infer the behaviour from a neighbouring doc.

## Verification status
- Verified: 5 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [BabylonJS/Documentation `configuration/structure.json` at commit c64b40b](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/configuration/structure.json) — Babylon.js team, 2026. Rank 1. Backs: the 16 sections, their entry counts and the Deep Dive sections. [^nav]
- [GitHub releases API: release 9.0.0](https://api.github.com/repos/BabylonJS/Babylon.js/releases/tags/9.0.0) — Babylon.js team, 2026. Rank 1. Backs: 9.0.0 published 2026-03-26. [^rel-9-0]
- [GitHub releases API: latest release](https://api.github.com/repos/BabylonJS/Babylon.js/releases/latest) — Babylon.js team, 2026. Rank 1. Backs: 9.40.0 the latest release, published 2026-12-14, as read on 2026-12-16. [^rel-latest]
- `research/babylonjs/docs-map-2026-12-16/` — the saved copies of the three pages above (`cache/`, `sources.json`).

## Related
- `babylonjs/index.md` — the topic index and its subtopics.
- `babylonjs/best-practices.md` — the practices drawn from these docs.
- `webgpu/` — the WebGPU API underneath `WebGPUEngine`.
- `threejs/` — another web 3D library.
