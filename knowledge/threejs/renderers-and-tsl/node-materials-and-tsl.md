---
schema: knowledge-doc/v1
type: concept
topic: threejs/renderers-and-tsl
status: verified
applies-to: ["three.js r187 (npm three 0.187.0), WebGPURenderer", "lab: headless Chrome 159 on Windows 11 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, tsl, node-material, colorNode, positionNode, Fn, uniform, compute, storage-buffer, wgsl, glsl]
derived-from: [threejs/renderers-and-tsl/renderers-and-tsl-deep-dive.md]
ranked-sources: true
---

# Three.js node materials and TSL

## Summary
**TL;DR:** On `WebGPURenderer` a material is a node material whose `...Node` slots (`colorNode`, `positionNode`, `normalNode`, `outputNode` …) replace parts of the built-in shader with graphs of nodes written in TSL, JavaScript that is compiled to WGSL or GLSL. Operators are methods (`a.add(b)`, never `a + b`), statements and TSL `If` live inside `Fn()`, a JavaScript `if` picks which shader to build, and compute nodes run the same TSL on storage buffers that a render can read.
**Use this when:** you write or review a node material, a TSL function or a compute shader, or port GLSL to TSL.
**Not this doc:** the renderer choice → `threejs/renderers-and-tsl/choosing-a-renderer.md`; every option and slot in one table → `threejs/renderers-and-tsl/webgpurenderer-options-and-node-slots.md`.

## Problem
GLSL habits break in TSL: `a + b` on two nodes yields a string, an `if` on a node value is decided once when the shader is built, `If` outside `Fn` crashes, and `.discard()` outside `Fn` does nothing. Without the model of "JavaScript builds a graph, the graph becomes shader code", these look like random failures.

## Mental model
**Analogy:** TSL is a query builder. Instead of concatenating SQL strings you call methods on objects, and a builder later prints the query for the database at hand. Here the objects are nodes and the "database" is the GPU backend: WGSL for WebGPU, GLSL for WebGL 2 ✅[^wiki-tsl].

**Artifact:** one line from the TSL wiki sets a material's color to a texture times a detail texture ✅[^wiki-tsl].
```js
material.colorNode = texture( colorMap ).mul( detail );
```

## How it works
1. **Nodes.** TSL is a node-based shader abstraction written in JavaScript; all its components extend `Node` ✅[^wiki-tsl]. `NodeMaterial` extends `Material`, most classic materials have a node counterpart (`MeshBasicNodeMaterial` for `MeshBasicMaterial`), and its `...Node` slots are `null` by default; setting one overwrites that part of the built-in logic ✅[^docs-nm].
2. **Slots.** `colorNode` replaces the color from `color` and `map` (modify it through `materialColor`), `positionNode` the local vertex position (modify through `positionLocal`), `outputNode` only the final color while lighting still runs, and `fragmentNode` / `vertexNode` the whole stage ✅[^docs-nm].
3. **Building.** `NodeBuilder` writes the shader code, through `WGSLNodeBuilder` for WebGPU and `GLSLNodeBuilder` for WebGL 2 ✅[^wiki-tsl]. The build has three phases (setup, analyze, generate), and a node used in several places, such as `positionWorld`, is computed once ✅[^wiki-tsl].
4. **Uniforms.** A uniform changes without recreating the program; it updates itself via `.onObjectUpdate()`, `.onRenderUpdate()` or `.onFrameUpdate()`, or by setting `.value` ✅[^wiki-tsl].
5. **`Fn` and statements.** `Fn()` creates an environment with a stack where `assign` and conditionals work; parameters come as an array or an object ✅[^wiki-tsl]. Method chaining covers operators, conversions and math on any node: `t.add( 0.75 ).mul( Math.PI * 2 ).sin().mul( 0.5 ).add( 0.5 )` ✅[^wiki-tsl]. `.toVar()` makes a reusable variable, `.assign()` and `.addAssign()` write ✅[^wiki-tsl].
6. **Control flow.** `If( cond, fn ).ElseIf( … ).Else( … )`, with a capital `I`, is used within `Fn()`; `select()` returns a value and also works outside `Fn()`; `Loop( count, ( { i } ) => { } )` loops ✅[^wiki-tsl].
7. **Varyings.** `varying( node, name )` passes an interpolated value to the fragment stage; one used only in `positionNode` creates no varying, since that slot already runs in the vertex stage ✅[^wiki-tsl].
8. **Compute.** `compute( node, count, workgroupSize )` builds a compute node with a default workgroup size of `[64]`, and `instanceIndex` is an invocation's global index ✅[^docs-tsl]; `renderer.compute( nodes, dispatchSize )` dispatches it and throws when a dispatch size is passed for a node made with `compute( count )` (use `computeKernel()`); `getArrayBufferAsync()` reads a storage buffer back to the CPU ✅[^src-renderer].

## Worked example
**Dispatch arithmetic** from the TSL reference ✅[^docs-tsl]. `compute( 12, [ 4 ] )` writes `invocationLocalIndex` as `[0,1,2,3, 0,1,2,3, 0,1,2,3]` and `workgroupId.x` as `[0,0,0,0, 1,1,1,1, 2,2,2,2]`; `compute( 512, [ 128 ] )` gives `numWorkgroups.x = 4` (512 / 128) and `compute( 512 )` gives 8 (512 / 64).

**A compute simulation that feeds a render**, the r187 `webgpu_compute_particles` example ✅[^ex-particles]. 200,000 particles in three `instancedArray( particleCount, 'vec3' )` storage buffers; an update kernel built with `Fn` adds gravity to the velocity and the velocity to the position, and bounces particles below `y = 0` with a TSL `If`; a `SpriteNodeMaterial` reads the same buffers (`positionNode = positions.toAttribute()`); each frame runs `renderer.compute( computeParticles )` then `renderer.render( scene, camera )`.
```js
const computeUpdate = Fn( () => {
  const position = positions.element( instanceIndex );
  const velocity = velocities.element( instanceIndex );
  velocity.addAssign( vec3( 0.00, gravity, 0.00 ) );
  position.addAssign( velocity );
  If( position.y.lessThan( 0 ), () => { position.y = 0; velocity.y = velocity.y.negate().mul( bounce ); } );
} );
computeParticles = computeUpdate().compute( particleCount );
```

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `float(1) + float(2)` | A string, "[object Object][object Object]" ✅[^lab] | JavaScript has no operator overloading; use `.add()` ✅[^wiki-tsl] |
| A JavaScript `if` on a node inside `Fn` | Only the branch taken at build time is in the shader (forum answer, Rank 6) ✅[^forum-fn] | JavaScript runs while the graph is built; use `If` or `select()` |
| TSL `If` outside `Fn` | `Uncaught TypeError: Cannot read properties of null (reading 'If')` ✅[^forum-fn] | `If` needs the current stack |
| `.discard()` outside `Fn` | No error and no discard ✅[^forum-fn] | Same |
| `positionLocal` in `positionNode` on a `SkinnedMesh` | Skinning transforms are not applied; use `positionGeometry` (r185) | Migration Guide ✅[^wiki-mig] |
| Struct storage buffers in r187 | Always arrays: `storage.get( 'member' )` becomes `storage.element( 0 ).get( 'member' )` | Migration Guide r187 ✅[^wiki-mig] |
| The TSL wiki types `colorNode` as `vec4` ✅[^wiki-tsl] | The r187 reference types it `Node.<vec3>` ✅[^docs-nm] | The wiki was last edited on 2026-06-24, before r187; the reference governs |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| A slot such as `colorNode` | Keeps the built-in lighting and features | Only that part is yours |
| `fragmentNode` / `vertexNode` | Full control of a stage ✅[^docs-nm] | You rebuild what the material did |
| `select()` | Works inside and outside `Fn` ✅[^wiki-tsl] | Both values are computed |
| Compute on the GPU | Simulation data never leaves GPU memory ✅[^ex-particles] | Readback is asynchronous (`getArrayBufferAsync`) ✅[^src-renderer] |

## Takeaways
- Write node arithmetic with methods (`.add`, `.mul`), never JavaScript operators. [rule-candidate]
- Put statements, `If` and `.discard()` inside `Fn()`; use `select()` for conditional values outside it. [rule-candidate]
- Prefer the narrowest slot (`colorNode`, `positionNode`) over replacing a whole stage.

## Verification status
- Verified: 30 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [TSL (API reference)](https://threejs.org/docs/pages/TSL.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 8, Worked example. [^docs-tsl]
- [NodeMaterial (API reference)](https://threejs.org/docs/pages/NodeMaterial.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 1–2, Edge cases, Trade-offs. [^docs-nm]
- [Three.js Shading Language (wiki)](https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language) — three.js authors, living (last edited 2026-06-24). Rank 1. Backs: Mental model, How it works 1, 3–7. [^wiki-tsl]
- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Edge cases (r185, r187). [^wiki-mig]
- [src/renderers/common/Renderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/common/Renderer.js) — three.js authors, 2026. Rank 1. Backs: How it works 8, Trade-offs. [^src-renderer]
- [examples/webgpu_compute_particles.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgpu_compute_particles.html) — three.js authors, 2026. Rank 1. Backs: Worked example. [^ex-particles]
- [What's the purpose of `Fn()` in TSL?](https://discourse.threejs.org/t/whats-the-purpose-of-fn-in-tsl/88894) — three.js forum, 2025. Rank 6. Backs: Edge cases. [^forum-fn]
- `research/threejs/lab-2026-12-16/browser/r5-webgpu.html` and `out/r5-webgpu.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: `typeof (float(1) + float(2))` is `string`. [^lab]
- `threejs/renderers-and-tsl/renderers-and-tsl-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/renderers-and-tsl/webgpurenderer-options-and-node-slots.md` — the full slot catalog.
- `threejs/geometry-and-materials/materials-and-transparency.md` — the classic materials the node materials mirror.
- `threejs/post-processing/` — post-processing as a TSL node composition.
- `webgpu/` — WGSL and the WebGPU compute model.
