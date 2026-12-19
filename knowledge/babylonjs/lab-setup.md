---
schema: knowledge-doc/v1
type: how-to
topic: babylonjs
status: verified
applies-to: ["@babylonjs/core 9.40.0 with NullEngine", "Node.js 24.22.1 on Windows 11, one run on 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [babylonjs, lab, nullengine, headless, node]
ranked-sources: true
---

# Running Babylon.js behaviour probes headless with NullEngine

## Summary
**TL;DR:** `NullEngine` is the headless engine Babylon.js 9 provides for server-side use or testing; it extends `Engine` and takes no canvas ✅[^null-engine]. In Node.js it ran the scene graph, observables, matrices, picking and dispose code of this lab without a browser or GPU. One script of 17 probes, run once on 2026-12-16 against `@babylonjs/core` 9.40.0, settled the behaviour points the official pages leave open; this doc gives the steps, the expected output and the doc each probe backs ✅[^lab].
**Use this when:** you want to re-run those probes on a newer Babylon.js, or check a scene-graph behaviour without a browser.
**Not this doc:** anything that needs a GPU (shader compilation, WebGPU, visual output): use the Playground (`babylonjs/foundations/tooling-inspector-playground-sandbox.md`).

## Goal & prerequisites
End state: the probe script prints one line per probe, matching the Verify list below.
- Node.js 24 (the run used 24.22.1) and npm.
- `research/babylonjs/lab-2026-12-16/lab.mjs` and its `package.json` (one dependency, `@babylonjs/core` `^9.40.0`).
- About 30 MB of disk for `node_modules`; on the run machine the install took 33 minutes because other processes were using the disk.

## Steps
1. Copy `lab.mjs` and `package.json` from `research/babylonjs/lab-2026-12-16/` into an empty scratch folder outside the repository.
2. In that folder, run `npm install` (installs `@babylonjs/core` 9.40.0 or a later 9.x; pin `9.40.0` to reproduce exactly).
3. Run `node lab.mjs > output.txt`.
4. Compare `output.txt` with `research/babylonjs/lab-2026-12-16/output.txt` and with the list below.
5. Delete the scratch folder.

## Verify
Each line is `<probe>: <value>`; the 2026-12-16 run printed ✅[^lab]:

| Probe | Printed | Backs |
|---|---|---|
| `webgpuEngine.prototypeChain` | `WebGPUEngine > ThinWebGPUEngine > AbstractEngine` | `backends/webgl-vs-webgpu.md` |
| `getFps.beforeFirstFrame` | `60` | `performance/freezing-culling-and-the-optimizer.md` |
| `frameOrder.firstFrame` | engine begin frame, before/after animations, before render, render targets (scene), before camera render, before/after active-mesh evaluation, render targets (camera), before/after draw phase, after camera render, after render, engine end frame | `foundations/observables-and-events.md` |
| `observable.removeOtherDuringNotify` | `first,third,|,first,third` | `foundations/observables-and-events.md` |
| `observable.addOnce` | `once,always,always` | `foundations/observables-and-events.md` |
| `whenReadyAsync.resolvedAfter` | `{"ms":13,"framesRendered":0}` | `foundations/engine-scene-and-render-loop.md` |
| `render.afterSceneDispose` | `no throw`; `engine.scenes` length 0 | `foundations/engine-scene-and-render-loop.md` |
| `freeze.*` | active meshes `["a"]` after adding `b`, still `["a"]` with `b.alwaysSelectAsActiveMesh = true`, `["a","b"]` after unfreeze | `performance/freezing-culling-and-the-optimizer.md` |
| `dispose.default` | parent and child disposed; shared material and its texture still in the scene | `performance/disposal-and-memory.md` |
| `dispose.doNotRecurse_true_disposeMaterialAndTextures_true` | child kept with `parent` null; material and texture gone | `performance/disposal-and-memory.md` |
| `cullingStrategy.default` | `1`, `CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY` | `performance/freezing-culling-and-the-optimizer.md` |
| `shadowGenerator.defaultFilter` | `0`, `FILTER_NONE`; `useExponentialShadowMap` false | `rendering/lights-and-shadows.md` |
| `instance.negativeScale` | batch holds only the positive-scale instance; the mirrored one acts as a regular mesh; `material.backFaceCulling` stays true | `performance/instances-and-thin-instances.md` |
| `rotation.ignoredOnceQuaternionSet` | world matrix unchanged by `rotation.y = π` once a quaternion is set; `rotation.y` still reads 3.142 | `scene-graph/nodes-transforms-and-parenting.md` |
| `worldMatrix.afterPositionChangeBeforeRender` | translation 0 from `getWorldMatrix()` and `absolutePosition` after `position.x += 5`; 5 after `computeWorldMatrix(true)` | `scene-graph/nodes-transforms-and-parenting.md` |
| `parenting` | `parent =`: local 1, world 11; `setParent`: local −9, world 1 (parent at x = 10) | `scene-graph/nodes-transforms-and-parenting.md` |
| `pick.layerMaskHidden` | `pickWithRay` hit the mesh the camera's layer mask hides | `scene-graph/meshes-and-instances.md` |
| `instance.sharesGeometry`, `boundingInfo.children` | same geometry and material; own max x 0.5, hierarchy max x 10.5 | `scene-graph/meshes-and-instances.md` |
| `arcRotate.*` | `lowerBetaLimit` 0.01, `upperBetaLimit` π − 0.01; beta set to −1 read 0.01 after a render | `scene-graph/cameras-and-inputs.md` |

The `getFps.afterFrames` line printed `null`: `NullEngine` frames in Node.js do not give a meaningful rate, so that probe backs nothing.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `(missing onBeforePhysicsObservable)` in the frame order | The physics observables are created only by the physics component, when physics is enabled ✅[^physics-component] | Expected without physics; enable physics (needs the Havok WebAssembly module) to see them |
| A `BJS - … Null engine` banner on every probe | Each probe creates its own `NullEngine` | Expected |
| `npm install` very slow | The package has thousands of files | Wait, or install on a less busy disk |

## Takeaways
- Use `NullEngine` in Node.js for scene-graph, observable and dispose questions before reaching for a browser.
- Record the probe output with the Babylon.js version; one run shows what that version did, not a rule.

## Verification status
- Verified: 4 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Engines/nullEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/nullEngine.pure.ts) — Babylon.js, 2026. Rank 1. Backs: what `NullEngine` is. [^null-engine]
- [joinedPhysicsEngineComponent.pure.js in @babylonjs/core 9.40.0](https://cdn.jsdelivr.net/npm/@babylonjs/core@9.40.0/Physics/joinedPhysicsEngineComponent.pure.js) — Babylon.js, 2026. Rank 1. Backs: the physics observables are created by the physics component. [^physics-component]
- `research/babylonjs/lab-2026-12-16/` — the probe script (`lab.mjs`), its `package.json` and the raw output (`output.txt`) of the run on 2026-12-16: `@babylonjs/core` 9.40.0, Node.js 24.22.1, Windows 11; saved copies of the cited npm files in `cache/`. [^lab]

## Related
- `babylonjs/learning-path.md` — where each probed behaviour fits in the reading order.
- `babylonjs/best-practices.md` — the practices the probes back.
