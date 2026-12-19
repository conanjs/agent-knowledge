# Research plan: Three.js in the knowledge base

Status: **done** (outcome in §10) · Written 2026-12-16 · V asked on 2026-12-16 for Three.js to be researched end to end and turned into a topic with best practices; that request is the approval of each run's `plan.md` that stays inside this plan.

## 1. Goal

Compile how Three.js works and how to use it well, for the release current on 2026-12-16, into a new topic `knowledge/threejs/`: one research run per subtopic group (a verified deep dive), each synthesized into small typed docs, then a topic index, a learning path and numbered best practices.

| In scope | Out of scope |
|---|---|
| The scene graph, cameras, the render loop | WebGPU itself (the API, WGSL, adapters): `knowledge/webgpu/`, its own session |
| `BufferGeometry` and its attributes; materials, lights, shadows, environment lighting | Babylon.js: `knowledge/babylonjs/`, its own session |
| Textures and color management; loaders and glTF; animation | Physics engines, WebXR in depth, game-engine architecture |
| `WebGLRenderer` and `WebGPURenderer`; node materials and TSL (Three.js Shading Language) | Writing GLSL or WGSL by hand beyond what Three.js hooks need |
| Post-processing; raycasting and interaction | Tutorials that teach by building (the official manual and examples do that) |
| Performance: draw calls, instancing, batching, level of detail, disposal and memory | One company's scenes or assets (KB-2) |
| The release and migration model | |
| React Three Fiber: one overview doc, not a topic | drei, react-spring and the rest of the pmndrs ecosystem in depth |

Links, not copies: `knowledge/floating-point/` (depth-buffer precision, `Float32Array` attributes, matrix error), `knowledge/performance/` (measuring frame time, profiling), `knowledge/javascript/` (modules, import maps, the browser platform), `knowledge/webgpu/` and `knowledge/babylonjs/` by path.

## 2. Versions (from the official release pages, 2026-12-16)

| Package | Version | Released | Source |
|---|---|---|---|
| three (GitHub release) | **r187**, the latest | 2026-10-30 | https://github.com/mrdoob/three.js/releases (`gh release list -R mrdoob/three.js`) |
| three (npm) | **0.187.0** (r187 → `0.187.x`) | 2026-10-30 | `npm view three time` |
| @types/three | 0.187.0 | 2026-10-30 | `npm view @types/three` |
| @react-three/fiber | 9.8.2 | 2026-10-14 | `npm view @react-three/fiber` |
| @react-three/drei | 10.7.9 | 2026-09-25 | `npm view @react-three/drei` |
| postprocessing (pmndrs) | 6.39.6 | 2026-11-01 | `npm view postprocessing` |

Earlier releases for the migration window: r180 (2025-09-03), r181 (2025-11-19), r182 (2025-12-10), r183 (2026-02-20), r184 (2026-04-16), r185 (2026-07-01), r186 (2026-09-24). The r187 notes open with "Remove code deprecated in r177", the deprecation window a run must confirm from the migration guide.

**Official sources** (tier B in `source-ranks.json`: no rule covers them; rule 2 of the tier B guide makes the project's own docs, manual, wiki and repository Rank 1 for claims about Three.js):
- Manual: `https://threejs.org/manual/pages/<page>.html` (the site's `#<page>` routes load these files; the page list is `https://threejs.org/manual/list.json`).
- API docs: `https://threejs.org/docs/pages/<Class>.html`, TSL reference `https://threejs.org/docs/pages/TSL.html`, `https://threejs.org/docs/llms.txt`.
- Wiki: `https://github.com/mrdoob/three.js/wiki/Migration-Guide`, `https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language`.
- Source at tag r187: `https://github.com/mrdoob/three.js/blob/r187/src/...`; release notes `https://github.com/mrdoob/three.js/releases/tag/r187`.
- glTF 2.0 specification (Khronos, Rank 1 for the format); R3F docs `https://r3f.docs.pmnd.rs/`.

## 3. Target layout

```
knowledge/threejs/
├── index.md                         topic index
├── learning-path.md                 reference: reading order + map of the manual's pages to these docs
├── best-practices.md                reference: TB-1 … TB-n, each with its evidence
├── <subtopic>/                      one per run (one level deep, per the framework)
│   ├── index.md
│   ├── <name>-deep-dive.md          deep-dive/v1, ranked-sources: true (from the run's doc.md)
│   └── <slug>.md                    knowledge-doc/v1, synthesized from the deep dive
```

| Run | Subtopic | Covers | Expected typed docs |
|---|---|---|---|
| R1 | `fundamentals/` | `Object3D` and the scene graph (local and world matrices, `matrixAutoUpdate`, `updateMatrixWorld`), coordinate system and units, `PerspectiveCamera` and `OrthographicCamera` (frustum, aspect, near/far, `updateProjectionMatrix`), depth precision (logarithmic and reversed depth), the render loop (`setAnimationLoop`, resizing, pixel ratio, `Timer`/`Clock`, rendering on demand) | scene-graph-and-transforms (concept), cameras-and-depth-precision (concept), render-loop-and-resizing (how-to) |
| R2 | `geometry-and-materials/` | `BufferGeometry`, `BufferAttribute` (itemSize, normalized, usage, update ranges, interleaved, index), bounding volumes; built-in materials and their cost, transparency and sorting, `side`, `onBeforeCompile`; lights (types, physical units), shadows (shadow cameras, bias, map size, cost), environment lighting (`PMREMGenerator`, `scene.environment`) | buffergeometry-and-attributes (concept), materials-catalog (reference), lights-and-shadows (concept), transparency-and-render-order (concept) |
| R3 | `textures-color-and-assets/` | `Texture` (colorSpace, mipmaps, filtering, anisotropy, flipY), compressed textures (KTX2/Basis), color management (`ColorManagement`, working vs output color space, tone mapping), loaders (`LoadingManager`, `Cache`), glTF 2.0 and `GLTFLoader` with Draco, Meshopt and KTX2 | color-management (concept), textures-reference (reference), load-a-gltf-model (how-to), gltf-pipeline-and-compression (concept) |
| R4 | `animation-and-interaction/` | `AnimationMixer`, `AnimationClip`, `AnimationAction`, `KeyframeTrack`, skinning and morph targets, crossfading; `Raycaster` (pointer to NDC, layers, `firstHitOnly`-style limits, instanced and skinned hits), controls (`OrbitControls` and others) | animation-system (concept), raycasting-and-picking (concept), pick-objects-with-the-pointer (how-to) |
| R5 | `renderers-and-tsl/` | `WebGLRenderer` vs `WebGPURenderer` (backends, WebGL 2 fallback, `init()`, `three/webgpu` and `three/tsl` entry points, feature gaps), node materials, TSL (`Fn`, uniforms, attributes, varyings, control flow), compute shaders, `onBeforeCompile` vs nodes | choosing-a-renderer (concept), node-materials-and-tsl (concept), migrate-a-material-to-tsl (how-to) |
| R6 | `post-processing/` | Render targets, `EffectComposer` and passes for `WebGLRenderer`, the node-based post-processing pipeline for `WebGPURenderer`, color space and tone mapping in a pipeline, anti-aliasing options, the pmndrs `postprocessing` library as the common alternative | post-processing-pipelines (concept), render-targets (reference) |
| R7 | `performance/` | Draw calls and `renderer.info`, `InstancedMesh`, `BatchedMesh`, merging geometry, `LOD`, frustum culling, shader compilation (`compile`, `compileAsync`), disposal (`dispose()` on geometries, materials, textures, render targets) and GPU memory, texture budgets, the Inspector | draw-calls-instancing-and-batching (concept), dispose-and-gpu-memory (concept), profile-a-scene (how-to) |
| R8 | `releases-and-ecosystem/` | The release model (monthly `rNNN`, npm `0.NNN.x`, deprecation window, migration guide), addons (`three/addons/`) and import maps, TypeScript types (`@types/three`), the r177–r187 migration notes; React Three Fiber overview (reconciler, `<Canvas>`, `useFrame`, v9 and React 19, drei) | release-and-migration-model (reference), react-three-fiber-overview (concept) |

Topic-level docs written after the runs: `learning-path.md`, `best-practices.md`, and `lab-setup.md` if the lab (section 6) runs.

## 4. How each run works

The `research-orchestrator` agent (`frameworks/knowledge/agents/research-orchestrator/body.md`), started with `REQUEST` (the run's row of section 3 plus this section), `RUN = <REPO>/research/threejs/<subtopic>-2026-12-16`, `REPO` = the worktree root, `MODE: full-verified`, `CAP: 4`. It writes `RUN/plan.md` and stops; this session checks that the plan stays inside section 3's row and then continues it with `APPROVED: yes`.

| Profile | Sub-question template | Must find |
|---|---|---|
| `taxonomy` | What do the Three.js docs and manual call each part, and which class or property names hold them at r187? | Exact class, property and constant names; renamed or deprecated names since r177 |
| `ground-truth` | What do the r187 docs, manual and source say each part does, with its defaults and rules? | Defaults, units, invariants, the conditions the docs attach ("must call `updateProjectionMatrix()` after …") |
| `practitioner` | What do the official examples, the manual's tips pages and the maintainers recommend, with what measured or stated result? | Practices with a stated result (fewer draw calls, less memory), not opinion lists |
| `pitfall` | What do users believe about this part that is wrong, and what breaks? | Each misconception, refuted from a Rank 1 source, with its harm and what to do instead |

The orchestrator's code probes run in a container with no network and no `three` package, so they cannot import Three.js; behaviour claims the docs do not settle go to the lab (section 6) instead.

## 5. Order and parallelism

All eight runs are independent. To stay gentle on rate limits while eight other sessions fetch sources, the plans (step 1, cheap) are written in parallel, then the runs go in two waves of four: **wave A** R1, R2, R3, R5; **wave B** R4, R6, R7, R8. Each deep dive is synthesized right after its PASS.

## 6. Lab

Where a deep dive leaves a behaviour claim unsettled, one small lab in `research/threejs/lab-2026-12-16/` runs it once:
- **Node.js 24** with `three@0.187.0` for what needs no GPU: matrices and the scene graph, `Raycaster` against meshes and `InstancedMesh`, `BufferGeometry` attributes, color conversions, `AnimationMixer`.
- **The desktop app's built-in browser** (Chromium) for renderer behaviour: `renderer.info` draw calls with and without instancing, what `dispose()` frees, `WebGPURenderer` falling back to its WebGL 2 backend.
The lab records the versions it ran; `node_modules` and build output are removed afterwards, the sources and outputs stay.

## 7. Cost estimate

From the software-roles runs (section 10 of `research/software-roles/research-plan.md`): a run took 0.64M to 1.06M tokens, a synthesis about 0.23M.

| Part | Arithmetic | Tokens |
|---|---|---|
| Runs | 8 × ~0.85M | ~6.8M |
| Syntheses (typed docs + review) | 8 × ~0.2M | ~1.6M |
| Topic docs (index, learning path, best practices) and lab | assumed | ~0.6M |
| **All** | | **~9.0M** |

## 8. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| The manual lags the API (many pages predate `WebGPURenderer` and r155's light units) | A page states old defaults | Prefer the r187 API docs and source; a manual claim that the source contradicts goes under the pitfalls section |
| `WebGPURenderer` and TSL change every release | Docs go stale fast | `applies-to: ["three r187"]`; the release-model doc says what to re-check on upgrade |
| Monthly releases | A new release (r188) may appear during the work | Versions are pinned to r187 as of 2026-12-16 |
| Practitioner advice is Rank 4–6 (forum posts, blogs) | It may back only the pitfalls section | Prefer the manual's tips pages, the official examples and the maintainers' own words in release notes |
| Rate limits shared with eight sessions | Workers fail to fetch | Two waves; workers back off instead of retrying hard |

## 9. Done means

- Each subtopic has a deep dive with judge verdict PASS (`status: verified`), or `draft` with a **Known issues:** line.
- Each deep dive is synthesized into typed docs listed in its subtopic `index.md`.
- `learning-path.md` maps every page of the manual (`manual/list.json`) to a doc here or says "not covered".
- `best-practices.md` numbers each practice (`TB-1` …) with its evidence.
- `pnpm run verify-before-commit` passes and the `review-knowledge-doc` skill ran before the commit.

## 10. Outcome (2026-12-16)

All eight runs finished; each deep dive was synthesized into typed docs, and the topic got `learning-path.md` and `best-practices.md` (TB-1 to TB-28). Tokens are the orchestrator's agents plus its own count from the task notification; the caller's own synthesis and lab work is not counted.

| Run | Verdict | Deep dive | Typed docs | Tokens |
|---|---|---|---|---|
| R1 fundamentals | PASS round 1, 4.5 | verified | 3 | 743,915 |
| R2 geometry-and-materials | PASS round 1, 4.25 | verified | 4 | 813,768 |
| R3 textures-color-and-assets | FAIL rounds 1–3 (4.0, 3.75, 4.25); round 4 PASS 4.5 (2026-12-19, T-swtdwt) | verified after round 4 (was draft, 3 ⚠️ with a Known issues line) | 3 | ~1,250,800 |
| R4 animation-and-interaction | PASS round 3, 4.5 | verified | 3 | 1,154,163 |
| R5 renderers-and-tsl | PASS round 2, 4.5 | verified | 4 | 969,979 |
| R6 post-processing | PASS round 2, 4.5 | verified | 3 | 935,820 |
| R7 performance | PASS round 2, 4.5 | verified | 3 | 929,654 |
| R8 releases-and-ecosystem | PASS round 1, 4.5 | verified | 4 | 661,909 |
| **All runs** | 7 PASS, 1 draft | | 27 | **~7.46M** (estimate 6.8M) |

- **Lab** (`lab-2026-12-16/`, three 0.187.0, Node.js 24.22.1 and headless Chrome 159.0.8154.59 on Windows 11, WebGL 2 and WebGPU): every lab candidate the reports named and the docs use was run once; outputs are in `lab-2026-12-16/out/`. The in-app browser was not available, so the browser probes ran in local headless Chrome, posting results to `serve.mjs`.
- **Typed docs from the R3 draft.** The three typed R3 docs restate the three ⚠️ claims from the pages that state them (the textures manual on memory, the r187 `Texture.js` comment, glTF Transform's "generally") and are `verified`; the deep dive itself stays `draft` until it is re-judged.
- **Not covered** (see `knowledge/threejs/learning-path.md`): 31 of the 64 manual pages, among them WebXR, physics, fog, text, lines, OffscreenCanvas and most Tips and Solutions pages.
- **`source-ranks.json` rules** (proposed here; on 2026-12-19 V asked for every reference host to get a rule, so 16 were added, `discourse.threejs.org` as Rank 6 and `registry.npmjs.org/@types/` as Rank 2): `threejs.org/docs/` and `threejs.org/manual/` Rank 1; `github.com/mrdoob/three.js/` and `raw.githubusercontent.com/mrdoob/three.js/` Rank 1 (issues and pull requests stay Rank 6); `registry.khronos.org/glTF/` Rank 1; `gltf-transform.dev/` Rank 1 for the tool only; `r3f.docs.pmnd.rs/`, `github.com/pmndrs/postprocessing/`, `pmndrs.github.io/postprocessing/`, `github.com/pmndrs/drei/`, `github.com/three-types/` Rank 1; no rule for discourse.threejs.org.
- **Process notes:** the orchestrators started on the caller's `APPROVED: yes` (V's request of 2026-12-16 approved run plans inside this research plan), not on a chat approval of each `plan.md`; `fetch-source.mjs` rewrites `sources.json` without a lock, so parallel workers erased each other's entries (R8); the ledger check takes one `--cap` for all profiles, so runs with a ground-truth cap of 6 need `--cap 6`.
