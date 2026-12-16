---
schema: deep-dive/v1
topic: threejs/performance
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "WebGLRenderer; WebGPURenderer only where stated", "docs and manual read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into: [threejs/performance/draw-calls-instancing-and-batching.md, threejs/performance/free-gpu-memory.md, threejs/performance/performance-reference.md]
tags: [threejs, performance, draw-calls, renderer-info, instancedmesh, batchedmesh, mergegeometries, lod, frustum-culling, shader-compilation, dispose, gpu-memory, texture-memory, pixel-ratio]
ranked-sources: true
---

# Three.js r187 performance: draw calls, instancing, batching, LOD, shader compilation and GPU memory

## Summary

**TL;DR:** Every mesh costs at least one request to the GPU (graphics processing unit) to draw, so the main lever is drawing fewer things: merge static geometry with `BufferGeometryUtils.mergeGeometries`, draw many copies of one geometry with `InstancedMesh`, or many geometries that share one material with `BatchedMesh`, then skip what is off screen or far away (frustum culling, and level of detail with `LOD`). While the page lives, three.js does not free GPU buffers, textures and shader programs for you (the browser frees them when you switch pages): removing an object from the scene frees nothing until you call `dispose()` on its geometry, material and textures. `renderer.info` shows the counts, but `WebGLRenderer.info` and the shared `Info` renderer module documented on its own page count differently.

**Use this when:** a scene has many objects and a low frame rate; you choose between merging, `InstancedMesh` and `BatchedMesh`; instances vanish at some camera positions; a `BatchedMesh` throws; `renderer.info` numbers look wrong with post-processing; the first frame that shows a new material stutters; memory grows each time you load and unload a scene; you size a texture budget.

**Depth:** what `WebGLRenderer.info` counts and when it resets, read in the r187 source, and how the `Info` renderer module (`src/renderers/common/Info.js`) differs; the input rules and failure result of `mergeGeometries`; `InstancedMesh` buffers, update flags and bounding volumes; `BatchedMesh` capacity, compatibility checks, per-object culling and sorting; `LOD` level selection with hysteresis; `compile` and `compileAsync`; what each `dispose()` frees; texture memory arithmetic; the drawing-buffer size. Out of scope: the render loop and resize code (see Related), general profiling, TSL (Three.js Shading Language), post-processing pipelines, glTF compression, WebGPU internals.

## 1. Mental model

**The problem.** The manual puts the cost plainly: every `Mesh` you create represents one or more requests by the system to draw something, and drawing 2 things has more overhead than drawing 1 even if the results are the same ✅[^m-opt]. Memory is the second cost: for geometries and materials Three.js creates WebGL entities such as buffers and shader programs, and these objects are not released automatically; the application has to use a special API to free them ✅[^m-dispose].

**Thesis.** Make fewer draw requests (merge, instance, batch), draw less (cull, swap to a cheaper level of detail), pay for shader compilation before the first frame instead of during it, and free GPU objects yourself with `dispose()`. Measure with `renderer.info`.

**Analogy.** Think of the GPU as a post office counter where each visit has a fixed queueing cost. Merging packs every letter into one big parcel (one visit, but you cannot pull one letter out again). Instancing hands over one letter plus a list of a thousand addresses (one visit, every copy the same letter). Batching hands over a sack of different letters sharing one stamp (one visit, one material). `dispose()` is cancelling a post-office box you no longer use: the office never closes it on its own.

**Scope.** `WebGLRenderer` uses WebGL 2, and WebGL 1 is not supported since r163 ✅[^webgl-docs]. Where `WebGPURenderer` behaves differently, this doc says so.

## 2. Concept architecture

- **`renderer.info` (WebGLRenderer).** A plain object with `memory` (`geometries`, `textures`: the number of active ones), `render` (`frame`, `calls`, `triangles`, `points`, `lines`; `calls` is "the number of draw calls per frame"), `programs` (an array of `WebGLProgram`), `autoReset` (default `true`) and `reset()` ✅[^webgl-docs].
- **The `Info` renderer module** (source `src/renderers/common/Info.js`, a different file from the WebGL one). Same name, different fields: `render.calls` is the number of render calls since the app started, `render.frameCalls` the render calls of the current frame, `render.drawCalls` the draw calls of the current frame; `memory` adds byte sizes such as `texturesSize` and `total`, and counts programs as a number in `memory.programs` ✅[^info-common].
- **Draw-call reducers.**
  - `BufferGeometryUtils.mergeGeometries`, an addon imported from `three/addons/utils/BufferGeometryUtils.js`, combines geometries into one ✅[^m-opt].
  - `InstancedMesh` is for a large number of objects with the same geometry and material(s) but different world transformations, and it reduces the number of draw calls ✅[^im-src].
  - `BatchedMesh` is "a special version of a mesh with multi draw batch rendering support", for many objects with the same material but different geometries or world transformations ✅[^bm-src].
- **Work reducers.** Frustum culling skips an object whose bounding volume lies outside the camera's view volume (the frustum, a pyramid with its tip cut off). `Object3D.frustumCulled` (default `true`) makes an object take part in view frustum culling ✅[^obj-docs]; `BatchedMesh.perObjectFrustumCulled` culls the objects inside a batch one by one ✅[^bm-src]; `LOD` associates each level with an object and switches between them at the distances you give ✅[^lod-docs].
- **Shader compilation.** `renderer.compile()` and `compileAsync()` (§3.6).
- **Memory owners.** `BufferGeometry`, `Material`, `Texture` and `WebGLRenderTarget`, each with its own `dispose()`, plus `ImageBitmap.close()` for bitmap image sources (§3.7).
- **Inspector.** `InspectorBase` is the base class for all inspectors and "Can only be used with WebGPURenderer" ✅[^inspector].

## 3. How it works

### 3.1 How `WebGLRenderer.info` counts

1. The info object's `update(count, mode, instanceCount)` adds 1 to `render.calls` and, for `gl.TRIANGLES`, adds `instanceCount * (count / 3)` to `render.triangles` (lines and points get their own formulas) ✅[^info-src].
2. In the r187 non-indexed buffer renderer, a plain draw (`gl.drawArrays`) reports an instance count of 1; an instanced draw (`gl.drawArraysInstanced`) reports its instance count and is skipped when that count is 0; a multi-draw through the `WEBGL_multi_draw` extension reports once, with the vertex counts of all its sub-draws summed ✅[^bufrend-src]. So an instanced or multi-draw is one call in `render.calls`, while its triangles count in full.
3. `reset()` sets `calls`, `triangles`, `points` and `lines` back to 0; it does not touch `frame` or `memory` ✅[^info-src].
4. By default the data are reset at each render call. With several render passes per frame (post-processing, for example) the docs suggest setting `autoReset` to `false` and calling `reset()` when you have finished rendering a single frame ✅[^webgl-docs].

### 3.2 Merging with `mergeGeometries`

`mergeGeometries(geometries, useGroups = false)` returns the merged `BufferGeometry`, or `null` when the merge does not succeed. It checks each geometry against the first and, on the first mismatch, logs a `.mergeGeometries()` `console.error` naming the geometry's index and returns `null`. Those checks: all geometries indexed or none; every attribute name present in all of them, and the same number of attributes; the same `morphTargetsRelative` and morph attributes. Per-attribute mismatches (array type, `itemSize`, `normalized`, `gpuType`) are caught later by `mergeAttributes`, which logs its own `.mergeAttributes()` error; `mergeGeometries` then logs that it failed while trying to merge that attribute, by name, and returns `null`. With `useGroups` it adds one group per input geometry, covering its index count (or its position count when not indexed), with the input's position in the array as the material index ✅[^bgu-src]. The result is one geometry, drawn by one mesh with one material.

### 3.3 `InstancedMesh`

1. **Allocation.** The constructor's `count` sizes `instanceMatrix` as an `InstancedBufferAttribute` over a `Float32Array` of `count * 16` values, sets every instance to the identity matrix, and stores `count` as "The number of instances" ✅[^im-src].
2. **Writes.** `setMatrixAt(index, matrix)` only copies the matrix into `instanceMatrix.array` at `index * 16`, and the update flag is yours to set (§5.2). `instanceColor` is `null` until the first `setColorAt`, which creates it with `instanceMatrix.count * 3` floats filled with 1 ✅[^im-src].
3. **Bounds.** The engine computes the bounding sphere automatically when it is needed, for ray casting or view frustum culling; `computeBoundingSphere()` unions the geometry's sphere moved by each of the first `count` instance matrices, and you "may need to recompute" it after `setMatrixAt` ✅[^im-src].

### 3.4 `BatchedMesh`

1. **Layout.** The first geometry added defines the layout of the batch: later geometries must match its index usage and give their attributes the same `itemSize` and `normalized` values; additional attributes are ignored ✅[^bm-src].
2. **Capacity.** The constructor takes `maxInstanceCount`, `maxVertexCount` and `maxIndexCount` (default `maxVertexCount * 2`). `addGeometry` reserves vertex and index space, by default the geometry's own lengths, and throws "Reserved space request exceeds the maximum buffer size." when the reservation does not fit ✅[^bm-src].
3. **Instances and writes.** `addInstance(geometryId)` reuses a freed instance id if there is one, and throws "Maximum item count reached." when the batch is at `maxInstanceCount` with none free; `setMatrixAt` writes into the matrices texture and sets that texture's `needsUpdate` itself ✅[^bm-src].
4. **Per frame, WebGL.** Before rendering, the batch rebuilds its draw list unless visibility is unchanged and both `perObjectFrustumCulled` and `sortObjects` are off. Each visible instance's bounding sphere is tested against the camera frustum (when `perObjectFrustumCulled`). When `sortObjects` is on, each kept instance's depth along the camera's forward axis is computed and the list is sorted: back to front for a transparent material, front to back otherwise, or by your `setCustomSort` function; when it is off, the visible, unculled instances are listed in id order. With `WebGPURenderer` the batch instead flags an indirect texture for update when visibility changed or culling or sorting is on ✅[^bm-src].

### 3.5 `LOD` level selection

With `autoUpdate` (default `true`) the renderer updates the `LOD` every frame; set it to `false` and you have to call `update(camera)` in the render loop yourself ✅[^lod-docs]. With at least two levels, `update` takes the camera-to-object distance divided by `camera.zoom`, makes level 0 visible, then walks up the levels: a level whose object is currently visible has its switch distance lowered by that level's own distance times its hysteresis (`levelDistance -= levelDistance * levels[ i ].hysteresis`), and the walk moves to that level when the distance reaches the switch distance, else stops; every level past the chosen one is hidden ✅[^lod-src].

### 3.6 Shader programs and compilation

Three.js builds a shader program from a material's definition and, for performance, reuses existing programs where it can, so a program is deleted only when all the materials that use it are disposed ✅[^m-dispose]. `compile(scene, camera, targetScene)` compiles all materials in the scene with the camera, "useful to precompile shaders before the first rendering"; the scene's lighting and environment must be configured first. `compileAsync` uses the `KHR_parallel_shader_compile` WebGL extension and returns a Promise that resolves when the scene "can be rendered without unnecessary stalling due to shader compilation" ✅[^webgl-docs].

### 3.7 GPU memory and `dispose()`

- A geometry gets one `WebGLBuffer` per attribute, deleted only by `BufferGeometry.dispose()`; a `Texture` gets a `WebGLTexture`, deleted only by `Texture.dispose()`; a `WebGLRenderTarget` also allocates framebuffers and renderbuffers, freed only by `WebGLRenderTarget.dispose()` ✅[^m-dispose].
- `Texture.dispose()` cannot call `ImageBitmap.close()` for you, because the bitmap becomes unusable and the engine cannot know whether it is used elsewhere ✅[^m-dispose]. Per the HTML standard, `close()` detaches the bitmap and unsets its bitmap data ✅[^whatwg].
- `InstancedMesh.dispose()` also disposes `instanceMatrix`, `instanceColor` and `morphTexture` when they exist ✅[^im-src].

### 3.8 Pixels drawn

The drawing buffer is `width * pixelRatio` by `height * pixelRatio`, `setPixelRatio` "Sets the given pixel ratio and resizes the canvas if necessary", and `getDrawingBufferSize` returns physical pixels ✅[^webgl-docs]. Doubling the ratio therefore draws 4 times the pixels. Choosing and capping the ratio is covered in the fundamentals docs (Related).

## 4. Worked examples

### 4.1 Merging 19,000 boxes (manual)

The manual's population globe has up to 360 x 145 boxes, about 52,000, of which about 19,000 are drawn after "NO_DATA" points are skipped; on the author's machine it ran under 20 frames per second, and merging the boxes into one geometry removes 18,999 draw operations ✅[^m-opt]. Each box geometry is moved into place with `applyMatrix4`, pushed into an array, and the array merged once:

```js
const mergedGeometry = BufferGeometryUtils.mergeGeometries(geometries, false);
const material = new THREE.MeshBasicMaterial({color:'red'});
const mesh = new THREE.Mesh(mergedGeometry, material);
```

After the merge the author reports 60 frames per second on the same machine; the cost is one material and so one color, which the manual restores with a per-vertex `color` attribute ✅[^m-opt].

### 4.2 Instanced, merged and naive side by side (r187 example)

`webgl_instancing_performance` builds `count` copies (1,000 by default, 1 to 10,000 in its graphical user interface, GUI) three ways: one `InstancedMesh` filled with `setMatrixAt`, one mesh from `mergeGeometries` over cloned and transformed geometries, and one `Mesh` per copy ✅[^ex-instancing]. Its stats panel prints "GPU draw calls: 1" for the instanced and merged methods and `api.count` for the naive one; these numbers are written by the example's code, not read from `renderer.info`. Between runs it calls `material.dispose()`, `geometry.dispose()` and `scene.remove()` on every mesh ✅[^ex-instancing].

### 4.3 A `BatchedMesh` of 256 objects (r187 example)

`webgl_mesh_batch` starts with `count: 256` and sizes the batch as `new THREE.BatchedMesh(geometryCount, vertexCount, indexCount, createMaterial())` with `geometryCount = api.count`, `vertexCount = geometries.length * 512` and `indexCount = geometries.length * 1024` ✅[^ex-batch]. It sets `mesh.frustumCulled = false` because "all of the objects can be dynamic", adds 3 geometries with `addGeometry`, then for each object calls `addInstance`, `setMatrixAt` and `setColorAt` with a `Vector4` whose alpha makes about 20% of the objects transparent. Its GUI toggles `sortObjects`, `perObjectFrustumCulled` and `setCustomSort` before each render ✅[^ex-batch].

### 4.4 What `renderer.info` would show (worked from the r187 source)

Take a non-indexed geometry of 36 vertices drawn as triangles (12 triangles). Per §3.1, 1,000 plain `drawArrays` calls of it add 1,000 to `render.calls` and 1,000 x 12 = 12,000 to `render.triangles`; one instanced draw of 1,000 instances adds 1 call and the same 12,000 triangles ✅[^info-src][^bufrend-src]. Three parts were not read, so these are assumptions: that a plain single-material `Mesh` issues exactly one such draw (the manual says a mesh is "1 or more" draw requests, §1), that an `InstancedMesh` passes its `count` as the instance count, and how the separate renderer for indexed geometry counts.

### 4.5 `LOD` with three spheres (docs, then by hand)

The docs' example adds three `IcosahedronGeometry(10, 3 - i)` meshes with `lod.addLevel(mesh, i * 75)`, so levels sit at distances 0, 75 and 150 ✅[^lod-docs]. Working §3.5 by hand with `camera.zoom` 1: at distance 100, level 1 shows (75 ≤ 100 < 150). Give level 2 a hysteresis of 0.1: once level 2 is visible its switch distance becomes 150 − 15 = 135, so at 140 the `LOD` stays on level 2 instead of flickering back.

### 4.6 Texture memory (manual)

The manual's rule of thumb is `width * height * 4 * 1.33` bytes per texture, whatever the file's compression: a 157 KB JPEG of 3024 x 3761 pixels gives 3024 * 3761 * 4 * 1.33 = 60505764.5, about 60 MB, because the GPU in general needs the texture data uncompressed ✅[^m-textures]. The same formula gives 1024 * 1024 * 4 * 1.33 ≈ 5.58 million bytes for a 1024 x 1024 texture, inside the cleanup page's "4 to 6meg" ✅[^m-cleanup].

### 4.7 Animating merged data on demand (manual)

To animate between data sets without unmerging, the manual merges one geometry per data set, takes the first as the base, and sets the `position` and `color` attributes of all of them as its morph targets; morph targets must all have exactly the same number of vertices. A tween drives `mesh.morphTargetInfluences` over 1,000 ms, and since the page renders on demand, the render function asks for another frame while `tweenManager.update()` returns true ✅[^m-opt-anim]. The on-demand loop itself (`requestRenderIfNotRequested`) is in the fundamentals deep dive (Related).

### 4.8 A resource tracker (manual)

The cleanup page's `ResourceTracker` keeps a `Set` of every resource that has a `dispose` method; its `dispose()` removes tracked `Object3D`s from their parent and calls `dispose()` on everything, and its `track()` walks a material's values and uniforms for textures. To load two or more files and free them at any time, use one tracker per file ✅[^m-cleanup].

## 5. Reference & invariants

### 5.1 Values and defaults

| Item | Value in r187 |
|---|---|
| `renderer.info.autoReset` (WebGL); `render.calls` (WebGL) | `true`; draw calls per frame ✅[^webgl-docs] |
| `Object3D.frustumCulled` | `true` ✅[^obj-docs] |
| `InstancedMesh.instanceColor`, `boundingBox`, `boundingSphere` | `null` until created ✅[^im-src] |
| `BatchedMesh` `maxIndexCount`; `perObjectFrustumCulled`, `sortObjects` | `maxVertexCount * 2`; `true`, `true` ✅[^bm-src] |
| `LOD.autoUpdate`; `addLevel` `distance` and `hysteresis` | `true`; 0 and 0 ✅[^lod-docs] |

`mergeGeometries` (`useGroups` default `false`, `null` on failure) and the fields of the shared `Info` module are in §3.2 and §2.

### 5.2 Rules

- **`InstancedMesh`.** You have to set `instanceMatrix.needsUpdate` (or `instanceColor.needsUpdate`) to `true` after changing data with `setMatrixAt` (or `setColorAt`). The bounding box is not computed automatically: `computeBoundingBox()` must be called by your app, and you may need to recompute it after `setMatrixAt` ✅[^im-src].
- **`BatchedMesh`.** Every geometry after the first must match its index usage and attribute `itemSize` and `normalized` values. The bounding sphere is computed once when needed and must be recomputed when instances change; the bounding box is not computed by default and must also be recomputed when instances change. Negatively scaled matrices are not supported by `setMatrixAt` ✅[^bm-src].
- **The shared `Info` module.** Its `autoReset` should be set to `false` by apps that manage their own animation loop, and they must then call `renderer.info.reset()` once per frame ✅[^info-common].
- **Compilation.** Configure the scene's lighting and environment before `compile`; `compileAsync` "is recommended … whenever possible" ✅[^webgl-docs].
- **Disposal.** Call `dispose()` on geometries, materials, textures and render targets you no longer need; for an `ImageBitmap` source you have to call `ImageBitmap.close()` at the application level. Controls and renderers cannot be used after `dispose()`: create new instances ✅[^m-dispose].
- **Inputs.** For performance, three.js does not validate inputs in most cases, and making them valid is the app's responsibility ✅[^m-faq].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "removing a mesh from the scene frees its memory"

**False.** Removing a mesh does not dispose its geometry and material; you have to call `dispose()` on them, keeping in mind that geometries and materials can be shared between meshes ✅[^m-dispose]. **Harm:** three.js apps often use lots of memory, and three.js cannot clean these resources up automatically: the browser frees them when you switch pages, otherwise managing them is up to you ✅[^m-cleanup]. **Do instead:** dispose what you no longer need, or track resources as in §4.8.

### 6.2 Misconception: "disposing a material frees its textures"

**False.** Disposing a material has no effect on textures; a texture is deleted only by `Texture.dispose()`, because one texture can be used by several materials at once ✅[^m-dispose]. **Harm:** textures are often the part of an app that uses the most memory ✅[^m-textures], so they are the largest thing left behind. **Do instead:** dispose textures yourself once no material uses them; the tracker of §4.8 finds them in material values and uniforms.

### 6.3 Misconception: "`renderer.info.memory` above zero after a full cleanup means a leak"

**False.** Some textures and geometries used internally, for example for `material.envMap`, `scene.background` or `scene.environment`, cannot be reached by traversing the scene; `renderer.info.memory` is expected to still report them, and they do not leak but are reused on the next cleanup and repopulation ✅[^m-dispose]. **Harm of acting on the belief:** time spent chasing a leak that is not there.

### 6.4 Misconception: "disposing an object that is still in use is always harmless"

**Mostly true, with an exception.** For geometries, materials, textures, render targets and post-processing passes, the engine re-creates the deleted resources, so there is no runtime error, only a performance drop for the current frame, especially when shader programs must be compiled again. **False for controls and renderers:** they cannot be used after `dispose()` at all ✅[^m-dispose]. **Do instead:** dispose at natural breaks, such as switching game levels, as the manual suggests ✅[^m-dispose].

### 6.5 Misconception: "instances that vanish at some camera positions are a three.js bug"

A forum user reported that all instances of an `InstancedMesh` disappeared at once when the camera passed certain world positions, while a normal mesh did not, and asked whether it was a bug; the answer was frustum culling, fixed by `frustumCulled = false` or, as the asker concluded, by updating the instanced mesh's bounds ✅[^forum-culled]. **What holds (Rank 1):** the bounding sphere used for frustum culling is computed automatically when needed, from the instance matrices at that moment, and you may need to recompute it after `setMatrixAt` ✅[^im-src]. **Harm:** the whole set of instances vanishes, as in that report. **Do instead:** call `computeBoundingSphere()` after moving instances; turning culling off works too and is what the r187 batch example does for its fully dynamic objects ✅[^ex-batch].

### 6.6 Misconception: "JPG textures use less GPU memory than PNG"

**False.** In WebGL a JPG does not use less memory than a PNG: compression only shrinks the download, and the GPU in general needs the texture data uncompressed ✅[^m-textures]. **Harm:** the manual's 157 KB JPEG costs about 60 MB, and "A few textures like that and you'll be out of memory". **Do instead:** make textures small in dimensions, not only in file size ✅[^m-textures].

### 6.7 Pitfall: `setMatrixAt` has two different contracts

The same method name behaves differently. `InstancedMesh.setMatrixAt` only writes the array and leaves `instanceMatrix.needsUpdate` to you, while `BatchedMesh.setMatrixAt` sets its matrices texture's `needsUpdate` itself ✅[^im-src][^bm-src]. Code moved from a batch to an instanced mesh needs the flag added.

### 6.8 Pitfall: `info` with several `render()` calls per frame

Because the WebGL counts reset at each render call by default ✅[^webgl-docs], a frame that calls `render()` several times (a post-processing chain, say) leaves only the last call's numbers in `info.render`. Set `autoReset = false` and call `reset()` once per frame (§3.1).

### 6.9 Pitfall: two `info` objects with the same field names

`render.calls` is per frame in `WebGLRenderer.info` but cumulative since start in the shared `Info` module, whose per-frame draw count is `render.drawCalls`; `programs` is an array in one and a count under `memory.programs` in the other (§2) ✅[^webgl-docs][^info-common]. Compare like with like when switching renderers. The two docs also give different reasons to turn `autoReset` off: several render passes per frame (`WebGLRenderer`), or an app that runs its own animation loop (the `Info` module) ✅[^webgl-docs][^info-common].

### 6.10 Pitfall: a failed merge returns `null`

`mergeGeometries` does not throw on incompatible inputs; it logs a `console.error` and returns `null` ✅[^bgu-src]. Check the result before passing it to a `Mesh`. Typical causes are mixing indexed and non-indexed geometries, or one geometry missing an attribute that the others have (§3.2).

### 6.11 Pitfall: `BatchedMesh` capacity and layout errors

Unlike the merge, a batch throws: on index or attribute mismatch, on a reservation past `maxVertexCount` or `maxIndexCount`, on `addInstance` at capacity. More edges from the r187 source ✅[^bm-src].
- `setGeometryAt` throws when not enough space was reserved, so reserve extra space in `addGeometry` if a geometry will later be replaced by a larger one.
- `deleteGeometry` also removes every instance that uses the geometry.
- `optimize()` repacks the batch to reclaim the space of deleted geometries.
- `setInstanceCount` throws when shrinking would drop instance ids still in use.

### 6.12 Pitfall: `InstancedMesh.count` above the constructor's count

`instanceMatrix` is sized once from the constructor's `count`, and `setMatrixAt` writes at `index * 16` with no range check, and the FAQ warns that three.js does not validate inputs in most cases ✅[^im-src][^m-faq]. What happens when `count` is raised above the allocated size is not stated by any saved source: treat the constructor's count as a maximum.

### 6.13 Trade-off: merge, instance or batch

Merging gives one draw but one material, and it is "no longer easy to move any part that was previously separate" ✅[^m-opt]. The other cells restate the sections named:

| | Merge (`mergeGeometries`) | `InstancedMesh` | `BatchedMesh` |
|---|---|---|---|
| Geometries | many, fused into one (§3.2) | one (§2) | many, same layout (§3.4) |
| Materials | one per mesh, or groups with `useGroups` (§3.2) | one or an array (§2) | one (§2) |
| Moving one object | hard; morph targets animate whole states (§4.7) | `setMatrixAt` plus `needsUpdate` (§5.2) | `setMatrixAt` (§3.4) |
| Capacity | fixed once merged | the constructor's `count` (§6.12) | `maxInstanceCount`, `maxVertexCount`, `maxIndexCount`; throws when full (§3.4) |
| Per-object culling | none inside the mesh | none inside the mesh; one bounding sphere (§3.3) | `perObjectFrustumCulled`, in JavaScript each frame under `WebGLRenderer` (§3.4) |

### 6.14 Pitfall: the instancing example's memory figure

The "GPU memory" line of `webgl_instancing_performance` adds `api.count * 16` to the geometry's byte length, while the r187 `instanceMatrix` holds `count * 16` 32-bit floats, which is 64 bytes per instance ✅[^ex-instancing][^im-src]. Read the panel as a rough, example-made estimate, not a measurement.

### 6.15 Note: what `ImageBitmap.close()` frees

The dispose guide says `close()` disposes "all CPU-side resources" (CPU: central processing unit) ✅[^m-dispose]; the HTML standard, which governs what `close()` does, only says it releases the bitmap's underlying data and detaches it, after which its `width` reads 0 ✅[^whatwg].

### 6.16 Pitfall: an uncapped pixel ratio

Both r187 examples above call `renderer.setPixelRatio(window.devicePixelRatio)` with no cap ✅[^ex-instancing][^ex-batch]. With the drawing-buffer formula of §3.8, a device ratio of 3 draws 9 times the pixels of ratio 1. The fundamentals docs (Related) give the manual's pixel-count cap and its open conflict with this example style.

## References

- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: `info` fields and reset, `compile`/`compileAsync`, pixel ratio and drawing-buffer size, WebGL 2 scope. [^webgl-docs]
- [src/renderers/webgl/WebGLInfo.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/webgl/WebGLInfo.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: `update` and `reset` code. [^info-src]
- [src/renderers/webgl/WebGLBufferRenderer.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/webgl/WebGLBufferRenderer.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: plain, instanced and multi-draw counting. [^bufrend-src]
- [Info](https://threejs.org/docs/pages/Info.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: the fields and `autoReset` rule of the shared `Info` renderer module. [^info-common]
- [InspectorBase](https://threejs.org/docs/pages/InspectorBase.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: inspectors are `WebGPURenderer` only. [^inspector]
- [src/objects/InstancedMesh.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/objects/InstancedMesh.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: allocation, `setMatrixAt`, `setColorAt`, bounds, `dispose`. [^im-src]
- [src/objects/BatchedMesh.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/BatchedMesh.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: layout rule, capacity and errors, culling and sorting, WebGPU branch. [^bm-src]
- [examples/jsm/utils/BufferGeometryUtils.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/utils/BufferGeometryUtils.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: `mergeGeometries` checks, groups, `null` result. [^bgu-src]
- [LOD](https://threejs.org/docs/pages/LOD.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: `LOD` purpose, `autoUpdate`, `addLevel` defaults, example. [^lod-docs]
- [src/objects/LOD.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/objects/LOD.js) — three.js authors, 2026 (tag r187). Rank 1. Backs: `update` algorithm with zoom and hysteresis. [^lod-src]
- [Object3D](https://threejs.org/docs/pages/Object3D.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: `frustumCulled`. [^obj-docs]
- [ImageBitmap and animations](https://html.spec.whatwg.org/multipage/imagebitmap-and-animations.html) — WHATWG, living (read 2026-12-16). Rank 1. Backs: `ImageBitmap.close()` steps. [^whatwg]
- [How to dispose of Objects](https://threejs.org/manual/pages/how-to-dispose-of-objects.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: what each `dispose()` frees, program reuse, `info.memory` after cleanup, re-use after dispose. [^m-dispose]
- [Optimize Lots of Objects](https://threejs.org/manual/pages/optimize-lots-of-objects.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: draw cost, the 19,000-box merge, merge trade-offs. [^m-opt]
- [Optimize Lots of Objects Animated](https://threejs.org/manual/pages/optimize-lots-of-objects-animated.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: morph targets over merged data, tweening on demand. [^m-opt-anim]
- [Cleanup](https://threejs.org/manual/pages/cleanup.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: no automatic cleanup, `ResourceTracker`, 1024x1024 texture size. [^m-cleanup]
- [Textures](https://threejs.org/manual/pages/textures.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: texture memory formula, JPG versus PNG. [^m-textures]
- [FAQ](https://threejs.org/manual/pages/faq.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: no input validation. [^m-faq]
- [examples/webgl_instancing_performance.html at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/webgl_instancing_performance.html) — three.js authors, 2026 (tag r187). Rank 1. Backs: instanced, merged and naive builds, stats panel, uncapped pixel ratio. [^ex-instancing]
- [examples/webgl_mesh_batch.html at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/webgl_mesh_batch.html) — three.js authors, 2026 (tag r187). Rank 1. Backs: `BatchedMesh` sizing and use, culling turned off for dynamic objects. [^ex-batch]
- [[Solved] InstancedMesh dissapeared because of frustum](https://discourse.threejs.org/t/solved-instancedmesh-dissapeared-because-of-frustum/53651) — three.js forum thread, 2023. Rank 6. Backs: §6.5 the reported symptom and its fix. [^forum-culled]

## Related

- [Three.js performance](../performance/index.md) — this subtopic's index; [Three.js](../index.md) — the topic index.
- [Three.js fundamentals deep dive](../fundamentals/fundamentals-deep-dive.md) and [render loop and resizing](../fundamentals/render-loop-and-resizing.md) — the render-on-demand loop, resizing, choosing and capping the pixel ratio.
- [Geometry and materials deep dive](../geometry-and-materials/geometry-and-materials-deep-dive.md) and [BufferGeometry and attributes](../geometry-and-materials/buffergeometry-and-attributes.md) — attributes, `needsUpdate`, buffer sizes.
- [WebGPU](../../webgpu/index.md) — `knowledge/webgpu/`, the API under `WebGPURenderer` (created on another branch).
- [Performance](../../performance/index.md), [benchmarking methodology](../../performance/measurement/benchmarking-methodology.md), [profiling and flame graphs](../../performance/measurement/profiling-and-flame-graphs.md), [runtime and client performance](../../performance/runtime-and-client-performance.md) — measuring and profiling in general.
- [Floating point](../../floating-point/index.md) — float precision behind matrices and attributes.
