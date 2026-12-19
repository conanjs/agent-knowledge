# Plan: Three.js r187 renderers, node materials, TSL and compute

Requested by V on 2026-12-16. Version: three r187 (npm `three` 0.187.0, released 2026-10-30).

## Question

For Three.js r187, how do `WebGLRenderer` and `WebGPURenderer` differ, and how do node materials, TSL (Three.js Shading Language) and compute shaders work on `WebGPURenderer`? Covered: the `three/webgpu` and `three/tsl` entry points; the WebGPU backend and its WebGL 2 fallback; `forceWebGL`; `await renderer.init()` and the async render and compute calls; what works on only one renderer, and how to choose; `NodeMaterial` and the `*NodeMaterial` classes with their node slots (`colorNode`, `positionNode`, `normalNode`, `outputNode` and the others); TSL (`Fn`, `uniform`, `attribute`, `varying`, `texture`, operators as methods, `If`/`Loop`, how TSL compiles to WGSL or GLSL); compute (`compute()`, storage buffers, `renderer.compute` / `computeAsync`); and why `ShaderMaterial` and `onBeforeCompile` do not carry over to `WebGPURenderer`.

## Sub-questions per profile

- **taxonomy:** what are the parts and their r187 names: the two renderers, the backends (`WebGPUBackend`, `WebGLBackend`), the entry points (`three`, `three/webgpu`, `three/tsl`), `NodeMaterial` and each `*NodeMaterial` class with the classic material it mirrors, the node slots of `NodeMaterial`, the TSL building blocks (`Fn`, `uniform`, `attribute`, `varying`, `texture`, `storage`, `instancedArray`, `If`, `Loop`, `compute`), and the words the docs use for them (node, node material, TSL function, compute node, storage buffer). Must find the exact class, property and function names as the r187 docs spell them.
- **ground-truth:** what the r187 API docs and source state: `WebGPURenderer` constructor parameters (including `forceWebGL`, `antialias`, `samples` and their defaults), when the WebGL 2 fallback is used, what `init()` does and which calls need it first, `render` vs `renderAsync`, `compute` vs `computeAsync`; each `NodeMaterial` slot, what it replaces and its type; TSL semantics (`Fn` parameters and return, `uniform` updates, `varying`, method-chained operators, `If`/`ElseIf`/`Else`, `Loop` forms, `toVar`/`assign`); how a node graph is built into WGSL or GLSL (`NodeBuilder`, `WGSLNodeBuilder`, `GLSLNodeBuilder`); storage buffers and `compute()` dispatch sizes. Must cite r187 docs or the r187 source for every value and default.
- **practitioner:** how the project's own examples and release notes use these APIs in r187: a minimal `WebGPURenderer` setup with `await renderer.init()` or `setAnimationLoop`, a node material with `colorNode`/`positionNode`, a TSL `Fn`, a compute example with a storage buffer feeding a render, and the r187 release notes items that touch renderers, nodes or TSL. Must give concrete code with real inputs and outputs taken from the pages.
- **pitfall:** what goes wrong or is commonly believed wrongly: `ShaderMaterial`/`RawShaderMaterial`/`onBeforeCompile` with `WebGPURenderer`; calling `render`/`compute` before `init()` resolves; assuming WebGPU is used when the fallback runs (and the reverse with `forceWebGL`); features that exist on only one renderer; mixing `three` and `three/webgpu` imports (duplicate module instances); JavaScript operators on nodes (`a + b` instead of `a.add(b)`), JavaScript `if` inside `Fn`; reading compute results back on the CPU; migration-guide entries for the renderer and nodes, and where the wiki or manual is older than r187. Each misconception must come with the source that refutes it and the harm the source states.

## Out of scope, and docs to link instead

- The WebGPU API itself: link `knowledge/webgpu/` by path. Note: that folder does not exist in this worktree on 2026-12-16; another session is creating it on its own branch and the branches merge later, so the doc links it by path under `## Related` anyway.
- Float precision (half vs full float, depth): link `knowledge/floating-point/` (for example `knowledge/floating-point/ieee-754-deep-dive.md`).
- Performance tuning and measurement: link `knowledge/performance/` and the sibling subtopic `knowledge/threejs/performance/`.
- The classic materials catalog: sibling subtopic `knowledge/threejs/geometry-and-materials/`.
- Post-processing (including node-based post-processing): sibling subtopic `knowledge/threejs/post-processing/`.
- The release and migration model: sibling subtopic `knowledge/threejs/releases-and-ecosystem/` (this doc keeps only the renderer and node migration entries).
- Already covered in `knowledge/`: nothing on Three.js yet (all `knowledge/threejs/` subtopic indexes are empty); `knowledge/deno/` mentions WebGPU only as a Deno API, not relevant here.

## Settings

- `topic: threejs/renderers-and-tsl` (folder exists).
- `MODE: full-verified`. `CAP: 4` sources per profile.
- Source rule: threejs.org and github.com/mrdoob/three.js (wiki included) are Rank 1 by tier B guide rule 2. The r187 docs and source govern; an older manual or wiki statement that disagrees goes under `## 6.` as outdated.
- Probes: none that import `three` (the harness has no network or npm packages). Behaviour claims the sources do not settle go to the report as lab candidates.
- Workers are told to back off on HTTP 429 rather than retry hard (eight other sessions fetch at the same time).

## Seeds per profile

- taxonomy: https://threejs.org/manual/pages/webgpurenderer.html, https://threejs.org/docs/pages/TSL.html, https://threejs.org/docs/pages/NodeMaterial.html
- ground-truth: https://threejs.org/docs/pages/WebGPURenderer.html, https://threejs.org/docs/pages/WebGLRenderer.html, https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language, https://threejs.org/docs/pages/MeshStandardNodeMaterial.html
- practitioner: https://threejs.org/tsl/, https://threejs.org/docs/llms.txt, https://github.com/mrdoob/three.js/releases/tag/r187
- pitfall: https://github.com/mrdoob/three.js/wiki/Migration-Guide, https://github.com/mrdoob/three.js/blob/r187/src/renderers/common/Renderer.js

## Token estimate

- Workers: 4 x about 135k = about 540k.
- Judge: at most 80 claims x about 2,600 = about 210k per round; 1 round expected, up to 3 rounds (2 patches) = about 630k.
- Orchestrator (reading passages, writing, scripts): about 200k.
- Total: about 950k expected, about 1.4M worst case.
