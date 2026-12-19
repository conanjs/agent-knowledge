---
schema: knowledge-doc/v1
type: concept
topic: threejs/geometry-and-materials
status: verified
applies-to: ["three.js r187 (npm three 0.187.0), WebGLRenderer", "lab: headless Chrome 159 and Node.js 24.22.1 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, buffergeometry, bufferattribute, needsUpdate, drawRange, interleaved, bounding-volumes]
derived-from: [threejs/geometry-and-materials/geometry-and-materials-deep-dive.md]
ranked-sources: true
---

# Three.js BufferGeometry and buffer attributes

## Summary
**TL;DR:** A `BufferGeometry` is a set of named `BufferAttribute`s (typed arrays with an `itemSize`), plus an optional index, groups and bounding volumes. Under `WebGLRenderer` each attribute becomes a GPU buffer of fixed size on first render and is re-uploaded only when its `version` rises, which `needsUpdate = true` does; a buffer cannot grow, so preallocate and widen `drawRange`.
**Use this when:** you build a geometry by hand, change vertices after the first render, grow a line or point cloud, interleave attributes, or see a mesh vanish after its vertices moved.
**Not this doc:** materials and transparency → `threejs/geometry-and-materials/materials-and-transparency.md`; instancing, batching and merging → `threejs/performance/`.

## Problem
Edits to a position array do not show; assigning a bigger array throws "Resizing buffer attributes is not supported."; a deformed mesh disappears at the edge of the screen. Each follows from how attributes are uploaded once, at a fixed size, and how culling uses bounding volumes.

## Mental model
**Analogy:** a geometry is a spreadsheet. Each column is an attribute (`position`, `normal`, `uv`), each row a vertex. On the first render Three.js hands the GPU a fixed-size copy of each column; editing a cell changes nothing on screen until you flag its column, and adding rows means making a new spreadsheet.

**Artifact:** the manual's indexed cube has 24 unique vertices and 36 indices, which make 12 triangles ✅[^man-custom].
```js
const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
geometry.setAttribute('normal',   new THREE.BufferAttribute(new Float32Array(normals), 3));
geometry.setAttribute('uv',       new THREE.BufferAttribute(new Float32Array(uvs), 2));
geometry.setIndex(indices);
```

## How it works
1. **Parts.** `attributes` maps names to buffer attributes; `index` lets triangles reuse vertices (with `null`, every three contiguous positions form one triangle); each entry of `groups` is a separate draw call, so a mesh can use an array of materials; `drawRange` limits what renders; `boundingBox` and `boundingSphere` are `null` until computed ✅[^bg-docs].
2. **An attribute.** `itemSize` is the number of values per vertex, and the read-only `count` is the array length divided by `itemSize` ✅[^ba-docs]. A vertex is the combination of all its parts, so a cube with flat faces needs separate vertices per face, and attribute names must be the ones three.js expects (`position`, `normal`, `uv`, `color`) unless you write the shader ✅[^man-custom].
3. **First upload.** `WebGLAttributes` creates the buffer with `gl.bufferData(bufferType, array, usage)` and records its `byteLength` and `version` ✅[^attrs-src].
4. **Later frames.** It re-uploads only when the recorded version is lower than `attribute.version`, and throws "Resizing buffer attributes is not supported." when the `byteLength` no longer matches ✅[^attrs-src]; setting `needsUpdate = true` raises `version` ✅[^ba-docs].
5. **Partial uploads.** With no update ranges the whole array is uploaded in one `bufferSubData` call; otherwise the ranges are sorted, adjacent or overlapping ones merged, each uploaded, and the ranges cleared ✅[^attrs-src]. In `addUpdateRange(start, count)`, `count` counts components, and `usage` (default `StaticDrawUsage`) cannot change after first use ✅[^ba-docs].
6. **Interleaving.** `InterleavedBufferAttribute`s share one `InterleavedBuffer`, each reading at its own offset ✅[^iba-docs]; the r187 example packs 8 floats per vertex, positions 3 values from offset 0, UVs 2 values from offset 4 ✅[^ex-interleaved].
7. **Bounding volumes.** The engine does not compute `boundingBox`; it computes `boundingSphere` when needed, for ray casting or view frustum culling; you may need to recompute both after modifying vertices ✅[^bg-docs].

## Worked example
A line that grows to at most 500 points, from the manual ✅[^man-update].
```js
const MAX_POINTS = 500;
const positions = new Float32Array(MAX_POINTS * 3);   // 1,500 floats reserved
geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geometry.setDrawRange(0, 2);                          // draw 2 points at first
// later, after writing more points into `positions`:
line.geometry.setDrawRange(0, newValue);
line.geometry.attributes.position.needsUpdate = true;
line.geometry.computeBoundingBox();
line.geometry.computeBoundingSphere();
```
What happens instead when the array is replaced by a bigger one after the first render, run in headless Chrome 159 ✅[^lab-browser].

| Step | Result |
|---|---|
| `attr.array = new Float32Array(18)` (was 9), then render | No error, and the GPU keeps the old 9 floats |
| `attr.needsUpdate = true`, then render | Throws "THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported." |

In Node.js, `needsUpdate = true` moved a fresh attribute's `version` from 0 to 1 ✅[^lab-node].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Edited the array, no `needsUpdate` | Old data stays on the GPU | Upload only when `version` rose ✅[^attrs-src] |
| Bigger array after first render | Silent until `needsUpdate`, then throws ✅[^lab-browser] | Buffers keep their first size; preallocate, or build a new geometry and dispose the old one ✅[^man-update] |
| Vertices moved, bounding sphere stale | Mesh can be culled while visible; helpers wrong | Culling and helpers use the bounding volumes ✅[^man-update] |
| `normalized: true` on a `Uint16Array` | 0–65535 reads as 0.0–1.0 in the shader; with `false`, 65535 reads as 65535.0 | `normalized` applies to integer data only, default `false` ✅[^ba-docs] |
| `addGroup` coverage | Every vertex and index must belong to exactly one group | `BufferGeometry` docs ✅[^bg-docs] |
| Code using `updateRange` | Replaced in r159 by `updateRanges`, `addUpdateRange()`, `clearUpdateRanges()` | Migration Guide ✅[^migration] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Indexed geometry | Shared vertices, smaller buffers | Needs the same normal/UV at shared corners |
| `DynamicDrawUsage` for data rewritten every frame | A hint that contents change often ✅[^man-custom] | Must be chosen before first use ✅[^ba-docs] |
| Update ranges | Upload only what changed | Bookkeeping; ranges are cleared after each upload ✅[^attrs-src] |
| Interleaved buffer | One buffer for several attributes | Harder to update one attribute alone |

## Takeaways
- After changing vertex data, set `needsUpdate = true` and recompute the bounding volumes. [rule-candidate]
- Preallocate for the largest size and grow with `setDrawRange`; never assign a bigger array. [rule-candidate]

## Verification status
- Verified: 25 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [BufferGeometry](https://threejs.org/docs/pages/BufferGeometry.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 1, 7, Edge cases. [^bg-docs]
- [BufferAttribute](https://threejs.org/docs/pages/BufferAttribute.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 2, 4, 5, Edge cases. [^ba-docs]
- [InterleavedBufferAttribute](https://threejs.org/docs/pages/InterleavedBufferAttribute.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 6. [^iba-docs]
- [src/renderers/webgl/WebGLAttributes.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLAttributes.js) — three.js authors, 2026. Rank 1. Backs: How it works 3–5. [^attrs-src]
- [examples/webgl_buffergeometry_instancing_interleaved.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgl_buffergeometry_instancing_interleaved.html) — three.js authors, 2026. Rank 1. Backs: How it works 6. [^ex-interleaved]
- [Custom BufferGeometry (manual)](https://threejs.org/manual/pages/custom-buffergeometry.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Mental model, How it works 2, Trade-offs. [^man-custom]
- [How to update things (manual)](https://threejs.org/manual/pages/how-to-update-things.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Worked example, Edge cases. [^man-update]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: Edge cases (r159). [^migration]
- `research/threejs/lab-2026-12-16/browser/r1-r2-webgl.html` and `out/r1-r2-webgl.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: the resize results. [^lab-browser]
- `research/threejs/lab-2026-12-16/src/r2-source-checks.mjs` and `out/r2-source-checks.txt` — lab run, Node.js 24.22.1, three 0.187.0, 2026-12-16: `version` 0 → 1. [^lab-node]
- `threejs/geometry-and-materials/geometry-and-materials-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/geometry-and-materials/materials-and-transparency.md` — the material drawn with the geometry.
- `threejs/performance/` — merging, instancing and batching geometry.
- `floating-point/binary-formats.md` — binary32, the format of `Float32Array` attributes.
- `javascript/browser/binary-data-blobs-and-files.md` — `ArrayBuffer` and typed arrays.
