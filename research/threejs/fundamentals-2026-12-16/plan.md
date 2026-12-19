# Research plan: Three.js fundamentals (r187)

Run: `research/threejs/fundamentals-2026-12-16`, requested 2026-12-16.

## Question

How do the Three.js r187 (npm `three` 0.187.0) fundamentals work end to end: the `Object3D` scene graph and its transforms, the coordinate system and units, the two main cameras and their projection, depth-buffer precision, and the render loop with resizing and timing? What must a user do (and avoid) so objects end up where they expect, cameras do not distort or z-fight, and the loop renders crisply at the right size and pace?

Every Three.js claim must hold for r187. Sources first: the r187 API docs (`https://threejs.org/docs/pages/<Class>.html`) and the r187 source (`https://github.com/mrdoob/three.js/blob/r187/src/...`); the manual (`https://threejs.org/manual/pages/<page>.html`) second. When the manual disagrees with the r187 docs or source, the docs/source govern and the manual's version goes under `## 6.` as outdated. threejs.org and github.com/mrdoob/three.js are rated by tier B guide rule 2 (the project's own docs and repository): Rank 1.

## Sub-questions per profile

- **taxonomy:** Name and define the parts and their official r187 names: `Object3D` (`position`, `rotation`/`quaternion`, `scale`, `matrix`, `matrixWorld`, `parent`/`children`, `matrixAutoUpdate`, `matrixWorldAutoUpdate`, `matrixWorldNeedsUpdate`, `layers`, `up`), `Scene`, `Group`, `Layers`; the coordinate convention (right-handed, +Y up, camera looking down −Z, units); `Camera`, `PerspectiveCamera` (`fov`, `aspect`, `near`, `far`, `zoom`, `filmGauge`/`filmOffset`, `view`), `OrthographicCamera` (`left`/`right`/`top`/`bottom`, `zoom`); `projectionMatrix`, `matrixWorldInverse`; renderer loop terms (`setAnimationLoop`, `setSize`, `setPixelRatio`, `logarithmicDepthBuffer`, `reversedDepthBuffer`), `Timer` and `Clock`. Output: the term list the other workers search with.
- **ground-truth:** The exact r187 mechanism and values: how `updateMatrix`/`updateMatrixWorld(force)`/`updateWorldMatrix(updateParents, updateChildren)` compose local into world matrices and when the renderer calls them; what `add`, `attach`, `remove`, `removeFromParent` do to the world transform; how `Layers` (32 layers, `set`/`enable`/`test`) decide visibility for cameras and raycasting; default values (`fov` 50, `near` 0.1, `far` 2000, `DEFAULT_UP`, ortho defaults); what `updateProjectionMatrix` recomputes and when it must be called; the r187 constructor options and behaviour of `logarithmicDepthBuffer` and `reversedDepthBuffer` (requirements, which renderer); `setAnimationLoop` vs raw `requestAnimationFrame` (WebXR); `setSize(width, height, updateStyle)` and `setPixelRatio`; `Timer` API (`update`, `getDelta`, `getElapsed`, `connect`/Page Visibility) and the status of `Clock` in r187.
- **practitioner:** How the project's manual and maintainers say to do it in practice: the responsive pattern (resize the drawing buffer to the canvas's display size, `clientWidth * pixelRatio`, update `camera.aspect` then `updateProjectionMatrix`), when to use `setPixelRatio(window.devicePixelRatio)` vs computing the size yourself, capping pixel ratio for HiDPI cost; rendering on demand (render only on change, with controls' `change` event and a request-render flag); a minimal loop with `Timer`; choosing near/far for depth precision; using `attach` to re-parent without moving. Concrete code from the r187 manual/examples with inputs and outputs.
- **pitfall:** What goes wrong and why: forgetting `updateProjectionMatrix` after changing camera properties; reading `matrixWorld` before it is updated (stale world position, `getWorldPosition` after a change); `matrixAutoUpdate = false` without calling `updateMatrix`; `add` vs `attach` moving objects unexpectedly; z-fighting from a tiny `near` or huge `far`, and the costs/limits of the logarithmic and reversed depth buffers; blurry or stretched canvas from wrong `setSize`/aspect/pixel ratio; frame-rate-dependent animation and `Clock` delta spikes after a hidden tab; layers not affecting lights/raycaster as expected; misconceptions stated in the FAQ and "how to update things". Each misconception with the source that refutes it and the harm it causes.

## Out of scope

Geometry and materials, textures and color, animation (the `AnimationMixer` system), raycasting beyond its use of layers, renderer internals and TSL (Three.js Shading Language), post-processing, performance tuning, releases. Physics and WebXR in depth.

Docs in `knowledge/` that already cover adjacent ground (link, do not repeat):
- `knowledge/floating-point/ieee-754-deep-dive.md` and `knowledge/floating-point/binary-formats.md`: float32 precision behind depth buffers and matrices.
- `knowledge/javascript/browser/css-and-javascript-animation.md`: `requestAnimationFrame` timing, background-tab throttling, time-based progress.
- `knowledge/performance/runtime-and-client-performance.md` (client performance, in general) and `knowledge/performance/index.md`.
- `knowledge/threejs/index.md` and the sibling subtopics (`renderers-and-tsl/`, `performance/`, `animation-and-interaction/`) for what this doc hands off.
- `knowledge/webgpu/` does not exist yet on 2026-12-16: the doc names it by path only, with no link.

## Settings

- `topic: threejs/fundamentals`
- `MODE: full-verified`
- `CAP: 4` sources per profile
- Seeds:
  - taxonomy: `https://threejs.org/docs/pages/Object3D.html`, `https://threejs.org/manual/pages/scenegraph.html`, `https://threejs.org/docs/pages/PerspectiveCamera.html`
  - ground-truth: `https://threejs.org/manual/pages/matrix-transformations.html`, `https://threejs.org/manual/pages/cameras.html`, `https://threejs.org/docs/pages/WebGLRenderer.html`, `https://threejs.org/docs/pages/Timer.html`, `https://threejs.org/docs/pages/OrthographicCamera.html`
  - practitioner: `https://threejs.org/manual/pages/responsive.html`, `https://threejs.org/manual/pages/rendering-on-demand.html`, `https://threejs.org/manual/pages/fundamentals.html`
  - pitfall: `https://threejs.org/manual/pages/faq.html`, `https://threejs.org/manual/pages/how-to-update-things.html`, `https://github.com/mrdoob/three.js/blob/r187/src/core/Object3D.js`
- Worker instructions: eight other sessions fetch at the same time; on HTTP 429, back off (wait, then retry once or twice) rather than retry hard. Prefer r187 docs and `blob/r187` source over `dev` or older tags.
- Probes: none that import `three` (the harness has no network or npm packages). Behaviour the sources do not settle goes to the report as lab candidates.

## Token estimate

- 4 workers at about 135k each (cap 4): about 540k.
- Judge: up to 80 claims at about 2,600 tokens each: about 210k per round; 1 round expected, up to 3 (2 patch rounds): 210k to 630k.
- Orchestrator (reading passages, writing, scripts): about 150k.
- Total: about 0.9M expected, about 1.3M worst case.
