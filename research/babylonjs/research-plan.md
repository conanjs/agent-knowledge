# Research plan: Babylon.js in the knowledge base

Status: **approved, in progress** · Written 2026-12-16 · V asked on 2026-12-16 for Babylon.js to be researched end to end and turned into a topic with best practices; that request is the approval for every run's `plan.md` that stays inside this plan (section 5).

## 1. Goal

Explain how Babylon.js works and how to use it well, from the engine and the scene graph to rendering, assets, interaction and performance, as a new topic `knowledge/babylonjs/`: one research run per subtopic group (a verified deep dive), each deep dive synthesized into small typed docs, then a topic index, a learning path and numbered best practices.

| In scope | Out of scope |
|---|---|
| The engine and scene model: `Engine`, `WebGPUEngine`, `Scene`, the render loop, observables | WebGPU as an API in its own right → `knowledge/webgpu/` (another session) |
| Meshes, transform nodes, parenting, instances; cameras and their inputs | Three.js → `knowledge/threejs/` (another session); a comparison only where a Babylon.js source makes it |
| Materials (standard, PBR, Node Material Editor) and textures; lights and shadows | General rendering theory (PBR maths, shadow-map algorithms) beyond what Babylon.js documents |
| Asset loading and glTF; animation, animation groups, skeletons, morph targets | DCC tools (Blender, Maya) beyond the exporter notes Babylon.js gives |
| Physics with the Havok plugin; the GUI; particles; WebXR | Babylon Native, the audio engine, Flow Graph, geospatial, Gaussian splatting, the Viewer (listed in the learning path as not covered) |
| WebGL and WebGPU backends and what differs between them | Per-GPU driver bugs |
| Performance: scene optimizer, freezing, instancing, thin instances, culling, disposal | General performance engineering → `knowledge/performance/` (linked) |
| Tooling: Inspector, Playground, Sandbox; the package layout (`@babylonjs/core` ES modules, tree shaking) and the release model | Framework wrappers (react-babylonjs and others) |

## 2. Versions (taken from the official release pages on 2026-12-16)

| What | Version | Source |
|---|---|---|
| Babylon.js current major | **9** — `9.0.0` published 2026-03-26 | npm registry `@babylonjs/core` `time` field; GitHub releases of `BabylonJS/Babylon.js` |
| Latest release | **9.40.0**, 2026-12-14 (`latest` dist-tag; `preview` is `9.36.1-preview.163731020`) | `npm view @babylonjs/core`; GitHub release `9.40.0` |
| Previous major | 8 — `8.0.0` 2025-03-27, last 8.x `8.56.2` 2026-03-24 | npm `time` |
| Sibling packages | `@babylonjs/gui`, `loaders`, `materials`, `inspector`, `viewer` and the UMD `babylonjs` all at 9.40.0 | npm registry |
| Havok physics | `@babylonjs/havok` **1.3.14** | npm registry |
| Documentation | `BabylonJS/Documentation` at commit `c64b40b` (2026-12-14); `configuration/structure.json` lists 817 pages | GitHub |

Release model as observed in the release list: minor releases roughly weekly within one major, patch releases between them, and one major a year (8.0.0 in March 2025, 9.0.0 in March 2026). The `engine-and-scene` run confirms how the project itself describes it.

## 3. Target layout

```
knowledge/babylonjs/
├── index.md                         topic index
├── learning-path.md                 reference: reading order + map of the documentation's sections to these docs
├── best-practices.md                reference: BJ-1 … BJ-n, each with its evidence
├── versions-and-packages.md         reference: release model, versions, packages (ES vs UMD), tree shaking
├── foundations/                     run 1: engine-and-scene
│   ├── engine-and-scene-deep-dive.md
│   ├── engine-scene-and-render-loop.md      concept
│   ├── observables-and-events.md            concept
│   └── tooling-inspector-playground-sandbox.md   reference
├── scene-graph/                     run 2: meshes-and-cameras
│   ├── meshes-and-cameras-deep-dive.md
│   ├── nodes-transforms-and-parenting.md    concept
│   ├── meshes-and-instances.md              concept
│   └── cameras-and-inputs.md                reference
├── rendering/                       run 3: materials-and-lighting
│   ├── materials-and-lighting-deep-dive.md
│   ├── materials-standard-pbr-node.md       concept
│   ├── textures.md                          reference
│   └── lights-and-shadows.md                concept
├── assets-and-animation/            run 4: assets-and-animation
│   ├── assets-and-animation-deep-dive.md
│   ├── loading-assets-and-gltf.md           how-to + concept as needed
│   └── animation-skeletons-and-morphs.md    concept
├── physics-and-particles/           run 5: physics-and-particles
│   ├── physics-and-particles-deep-dive.md
│   ├── havok-physics.md                     concept
│   └── particle-systems.md                  reference
├── gui-and-xr/                      run 6: gui-and-webxr
│   ├── gui-and-webxr-deep-dive.md
│   ├── gui.md                               concept
│   └── webxr.md                             concept
├── backends/                        run 7: webgl-and-webgpu
│   ├── webgl-and-webgpu-deep-dive.md
│   ├── webgl-vs-webgpu.md                   reference
│   └── using-the-webgpu-engine.md           how-to
└── performance/                     run 8: performance
    ├── performance-deep-dive.md
    ├── instances-and-thin-instances.md      concept
    ├── freezing-culling-and-the-optimizer.md   reference
    └── disposal-and-memory.md               concept
```

The typed docs per run are the plan; synthesis may merge or split them by what the judged deep dive holds (one type per doc, KB-5).

## 4. How each run works

The `research-orchestrator` agent (`frameworks/knowledge/agents/research-orchestrator/body.md`), with `RUN = research/babylonjs/<slug>-2026-12-16`, `REPO` = this worktree's root, `MODE: full-verified`, `CAP` 4. Each orchestrator writes `RUN/plan.md`; this session checks it against section 5 and restarts it with `APPROVED: yes`. Profiles, as in every run:

| Profile | Must find |
|---|---|
| `taxonomy` | Babylon.js's own names for the parts (class names, option names), and how the docs group them |
| `ground-truth` | What the documentation, the API reference and the source (`BabylonJS/Babylon.js` at tag `9.40.0`) say each part does, with defaults and limits |
| `practitioner` | How the team and experienced users apply it: official blog posts, forum answers by the core team, Playground examples, with what result |
| `pitfall` | What people get wrong (leaks, wrong order, wrong backend assumptions), what breaks, what to do instead |

Rank 1 sources: `doc.babylonjs.com`, the API reference (`doc.babylonjs.com/typedoc/`), the `BabylonJS/Babylon.js` and `BabylonJS/Documentation` repositories, the official blog (`babylonjs.medium.com`, tier B rule 2 for claims about Babylon.js), the Khronos glTF specification, W3C WebXR and WebGPU specs. The forum (`forum.babylonjs.com`) is Rank 6 unless a page shows a core-team author (then tier B, writer's choice, the judge re-rates).

## 5. Runs

| # | Slug | Subtopic | Sub-questions (the orchestrator turns these into its profile questions) | Seeds |
|---|---|---|---|---|
| 1 | `engine-and-scene-2026-12-16` | `babylonjs/foundations` | `Engine` vs `WebGPUEngine` vs `NullEngine` creation and options; `Scene` lifecycle; `runRenderLoop`, what one frame does in order (`beforeRender`, animations, render targets, `afterRender`); observables (`Observable`, masks, `onBeforeRenderObservable` and friends, removal); `executeWhenReady`; the packages (`@babylonjs/core` ES modules vs UMD `babylonjs`), side-effect imports and tree shaking; the release model; Inspector, Playground, Sandbox | doc.babylonjs.com: setup/frameworkPackages/es6Support and treeShaking, features/featuresDeepDive/scene, features/featuresDeepDive/events, toolsAndResources/inspector.v2, thePlayground, sandbox; `packages/dev/core/src/scene.ts`, `Misc/observable.ts`; What's new in 9.0 blog post |
| 2 | `meshes-and-cameras-2026-12-16` | `babylonjs/scene-graph` | `Node`, `TransformNode`, `AbstractMesh`, `Mesh`: hierarchy, parenting, world matrix computation, pivots, `rotation` vs `rotationQuaternion`; `MeshBuilder`, vertex data, submeshes, bounding info; clones vs instances (intro only); picking; cameras (`ArcRotateCamera`, `UniversalCamera`, `FreeCamera`, `FollowCamera`), inputs manager, attaching controls, multiple cameras and viewports, layer masks | featuresDeepDive/mesh, featuresDeepDive/cameras, featuresDeepDive/input, scene/layermask; `Meshes/transformNode.ts`, `Cameras/` |
| 3 | `materials-and-lighting-2026-12-16` | `babylonjs/rendering` | `StandardMaterial` vs `PBRMaterial` (and `OpenPBRMaterial` if 9.x has it) parameters, metallic-roughness vs specular-glossiness; image-based lighting and environment textures (`.env`, `createDefaultEnvironment`); Node Material Editor and `NodeMaterial` (blocks, build, snippets); textures (formats, KTX2/Basis, color space, sampling, `RenderTargetTexture`); lights (point, directional, spot, hemispheric), light limits per material, `includedOnlyMeshes`; shadows (`ShadowGenerator`, `CascadedShadowGenerator`, filtering, bias, `shadowMinZ/MaxZ`) | featuresDeepDive/materials, featuresDeepDive/lights, featuresDeepDive/environment, toolsAndResources/nme, preparingArtForBabylon/controllingColorSpace |
| 4 | `assets-and-animation-2026-12-16` | `babylonjs/assets-and-animation` | Loading: `SceneLoader`/`ImportMeshAsync`/`LoadAssetContainerAsync`/`AppendAsync` and the module-level loaders of 9.x, `AssetContainer`, `AssetsManager`, registering loaders (`@babylonjs/loaders`), glTF loader options and extensions, what glTF maps to (root `__root__`, handedness), the glTF exporter; animation: `Animation`, keys, easing, `AnimationGroup`, blending and weights, `scene.beginAnimation`; skeletons and bones, skinning limits, morph targets | featuresDeepDive/importers, featuresDeepDive/animation, featuresDeepDive/Exporters, preparingArtForBabylon/dccToGltf; Khronos glTF 2.0 spec |
| 5 | `physics-and-particles-2026-12-16` | `babylonjs/physics-and-particles` | Physics v2 architecture (`PhysicsBody`, `PhysicsShape`, `PhysicsAggregate`, motion types, mass properties), enabling Havok (`HavokPhysics()` WASM load, `HavokPlugin`), collisions and triggers, constraints, character controller, performance tips, migration from v1; particles: `ParticleSystem` vs `GPUParticleSystem` vs `SolidParticleSystem`, emitters, sub-emitters, `ParticleHelper`, Node Particle Editor | featuresDeepDive/physics (v2), featuresDeepDive/particles; `@babylonjs/havok` README |
| 6 | `gui-and-webxr-2026-12-16` | `babylonjs/gui-and-xr` | GUI: `AdvancedDynamicTexture` fullscreen vs mesh texture, controls and containers, layout, scaling (`idealWidth`, `renderScale`), GUI Editor and snippets, 3D GUI; cost of GUI updates; WebXR: `createDefaultXRExperienceAsync`, session modes, features manager (teleportation, pointer selection, hand tracking, hit test, anchors), controllers and input sources, reference spaces | featuresDeepDive/gui, toolsAndResources/guiEditor, featuresDeepDive/webXR; W3C WebXR Device API |
| 7 | `webgl-and-webgpu-2026-12-16` | `babylonjs/backends` | `WebGPUEngine` creation (`await engine.initAsync()`, `isSupportedAsync`), status and breaking changes vs WebGL, GLSL to WGSL (glslang/twgsl or native WGSL), shader stores, snapshot rendering (fast and standard), render bundles, compute shaders, non-compatibility mode, WebGL2 vs WebGL1 support, feature detection and fallback | setup/support/webGPU (status, breaking changes, WGSL, optimizations, internals), setup/support/webGL2; link to `knowledge/webgpu/` for the API itself |
| 8 | `performance-2026-12-16` | `babylonjs/performance` | Optimize Your Scene page end to end; `SceneOptimizer` and its options; `freezeActiveMeshes`, `freezeWorldMatrix`, `material.freeze()`, `doNotSyncBoundingInfo`, `skipPointerMovePicking`, `blockMaterialDirtyMechanism`; instances vs thin instances (limits, per-instance attributes, picking, culling); culling strategies, octrees, occlusion queries; `dispose()` semantics, what it frees, leaks through observers and caches; reducing memory footprint; `SceneInstrumentation`/`EngineInstrumentation` and Performance Profiler | scene/optimize_your_scene, scene/sceneOptimizer, scene/optimizeOctrees, scene/reducingMemoryUsage, mesh/copies (instances, thin instances), occlusionQueries; link to `knowledge/performance/` |

Waves (eight other sessions fetch at the same time; rate limits): runs 1–4 planned and started first; runs 5–8 were planned while 1–4 fetched, and their plans were approved as soon as they were checked, so all eight ran at once from 2026-12-16 (each told to wait on a 429 or 503). A run that hits a rate limit waits and is resumed, not restarted.

## 6. Synthesis, practices and lab

1. After each PASS, synthesize the deep dive into the typed docs of section 3 (`deep-dive.schema.md` §Synthesis): `derived-from` / `synthesized-into` both ways, facts cite the original sources.
2. Then `versions-and-packages.md`, `learning-path.md` (reading order + a map of the documentation's Features → Deep Dive sections, Setup and Tools to these docs, saying what is not covered) and `best-practices.md` (`BJ-1` …, each with situation, practice, applies, evidence → the typed doc and its source).
3. Lab: only for behaviour claims the docs leave open, one run each (V's standing preference), in Node.js 24 with `NullEngine` where the claim does not need a GPU (observable order, dispose, freeze flags), in the scratchpad, versions recorded; removed afterwards.

## 7. Cost estimate

From the software-roles outcome (8 runs, 6.4M tokens, 0.64M–1.06M per run) and its syntheses (1.86M for 32 docs):

| Part | Arithmetic | Tokens |
|---|---|---|
| One run | 4 workers × 135k + judge ~200k + orchestrator ~250k | ~1.0M |
| 8 runs | 8 × 1.0M | ~8.0M |
| Synthesis (about 26 typed docs) + topic docs | 8 × 0.2M | ~1.6M |
| Lab, review | assumed | ~0.3M |
| **Total** | | **~9.9M** |

## 8. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| The docs site might render client-side | Workers save empty pages | Checked 2026-12-16: `fetch-source.mjs` saved 19k characters of text from a doc.babylonjs.com page, so pages are server-rendered; the Markdown in `BabylonJS/Documentation` stays the fallback |
| Docs pages lag behind 9.x code | A doc claim is wrong for 9.40 | The source at tag `9.40.0` governs (Rank 1, lower number wins on a tie only with a Rank 1 settle); the losing claim goes under pitfalls |
| Forum answers are most of the practitioner material | Rank 6, pitfalls only | Prefer core-team blog posts and docs; forum only under `## 6.` |
| GPU-dependent behaviour (WebGPU, shadows) | No lab without a browser GPU | Claims stay docs-backed; no ⚠️ in verified docs |
| Rate limits from nine parallel sessions | Runs stall | Waves of four; resume rather than restart |

## 9. Done means

- `knowledge/babylonjs/` has eight subtopics, each with a deep dive judged PASS (`verified`) or `draft` with a **Known issues:** line, and its typed docs.
- `learning-path.md`, `versions-and-packages.md` and `best-practices.md` exist; every practice cites the doc and source behind it.
- `knowledge/index.md` has one new row; `pnpm run verify-before-commit` passes; the `review-knowledge-doc` skill ran; committed locally on `claude/kb-babylonjs-ded36f`, not pushed.

## 10. Outcome (2026-12-16)

**Layout changes against section 3:** the topic-level `versions-and-packages.md` became `foundations/packages-versions-and-tree-shaking.md`, next to the engine docs it belongs with; `lab-setup.md` (how-to) was added at the topic level for the `NullEngine` lab; `rendering/` has no `textures.md` and `assets-and-animation/` no how-to (both listed as open in the tracker).

| Run | Verdict | Judge score | Tokens (workers and judges) |
|---|---|---|---|
| engine-and-scene | PASS, round 2 | 4.25 | 874k |
| meshes-and-cameras | PASS, round 2 | 4.5 | 844k |
| materials-and-lighting | PASS, round 2 | 4.75 | 774k |
| assets-and-animation | PASS, round 3 | 4.5 | 981k |
| physics-and-particles | PASS, round 1 | 4.5 | 503k |
| gui-and-webxr | PASS, round 1 | 4.25 | 585k |
| webgl-and-webgpu | PASS, round 1 | 4.5 | 578k |
| performance | PASS, round 2 | 4.5 | 825k |

Workers and judges used about 5.96M tokens; each orchestrator added about 0.2–0.3M of its own (about 2.2M for the eight), and the synthesis agents and the lab came on top. Each run's `report.md` has the detail.

**Lab:** one run in Node.js 24.22.1 with `@babylonjs/core` 9.40.0 and `NullEngine` (`lab-2026-12-16/`); its findings are cited as `[^lab]` in the typed docs and in `best-practices.md`. The scratchpad copy and its `node_modules` were removed afterwards.

**Source-rank rules** (proposed on 2026-12-16; added to `frameworks/knowledge/tools/classify-source/source-ranks.json` on 2026-12-19 on V's instruction to complete them, with `abratabia.com/` → 6; `forum.babylonjs.com` keeps no rule, as a forum where many people post): `doc.babylonjs.com/` → 1; `github.com/BabylonJS/` → 1 (issues and pull requests stay 6); `raw.githubusercontent.com/BabylonJS/Babylon.js/`, `cdn.jsdelivr.net/npm/@babylonjs/`, `cdn.jsdelivr.net/npm/babylonjs@` and `unpkg.com/@babylonjs/` → 1; `registry.khronos.org/glTF/` → 1; `blogs.windows.com/windowsdeveloper/` → 4.
