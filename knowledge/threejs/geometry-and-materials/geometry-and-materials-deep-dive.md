---
schema: deep-dive/v1
topic: threejs/geometry-and-materials
status: verified
applies-to: ["three r187 (npm three 0.187.0), WebGLRenderer", "threejs.org docs and manual as read on 2026-12-16 (pages carry no version mark)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: threejs/geometry-and-materials/buffergeometry-and-attributes.md, on: 2026-12-16 }
  - { path: threejs/geometry-and-materials/materials-and-transparency.md, on: 2026-12-16 }
  - { path: threejs/geometry-and-materials/lights-and-shadows.md, on: 2026-12-16 }
  - { path: threejs/geometry-and-materials/geometry-materials-lights-reference.md, on: 2026-12-16 }
tags: [threejs, buffergeometry, bufferattribute, materials, transparency, lights, shadows, pmrem, webgl]
ranked-sources: true
---

# Three.js r187 geometry, materials, lights and shadows

## Summary

**TL;DR:** A Three.js mesh is a `BufferGeometry` drawn with a `Material`. The geometry holds named `BufferAttribute`s of typed arrays, plus an optional index, groups and bounding volumes.
- **Attributes:** under `WebGLRenderer`, an attribute's GPU buffer is created once, at a fixed size. It is re-uploaded, in full or by update ranges, only when its `version` has risen ✅[^attrs-src].
- **Transparency:** transparent objects are sorted back to front per object, not per triangle ✅[^man-transp].
- **Lights:** point light intensity is in candela, with a default `decay` of 2 (see `## 3.5`).
- **Shadows:** each shadow light draws its casters again into a shadow map, and the default type is `PCFShadowMap` (see `## 3.6`).

**Use this when:** you are building or updating a custom geometry, choosing or patching a built-in material, fixing transparency, sorting or shadow artifacts, moving lights to the units used since r155, or lighting a scene from an HDR (high dynamic range) environment in three r187.

**Depth:**
- **Covered:**
  - the attribute upload and update path, from the r187 source;
  - the material settings that force a shader recompile;
  - transparency, sorting and `renderOrder`;
  - `onBeforeCompile` with `customProgramCacheKey`;
  - light types and units;
  - the shadow pass, from `WebGLShadowMap.js` at r187;
  - `PMREMGenerator`;
  - six worked examples and a list of misconceptions.
- **Not covered:** textures and color management, loaders, node materials and TSL (Three.js Shading Language), and performance tuning such as instancing and batching.

## 1. Mental model

**The problem.** A GPU draws triangles from flat arrays of numbers and runs compiled shader programs. Sending an array again, or compiling a program again, is the expensive part.

**The thesis.** In three r187, most rules in this area come from one fact: the work done on first use is kept. Each attribute becomes a GPU buffer whose size is fixed at creation (`## 3.1`). Some material settings take effect only after a new shader program is built, which you request with `material.needsUpdate = true` (`## 3.2`).

**Analogy.** Think of a geometry as a spreadsheet.
- Each column is an attribute (`position`, `normal`, `uv`), and each row is a vertex.
- On the first render, Three.js hands the GPU a fixed-size copy of each column.
- Editing a cell changes nothing on screen until you flag its column.
- Adding rows means making a new spreadsheet.

**Concrete artifact.** The manual's indexed cube: 24 unique vertices and 36 indices, which make 12 triangles ✅[^man-custom].

**Scope.** This doc covers `WebGLRenderer`. `onBeforeCompile` works only with `WebGLRenderer`, and for customizing materials the docs recommend `WebGPURenderer` with the node material system and TSL instead ✅[^mat-docs].

## 2. Concept architecture

**Geometry**
- **`BufferGeometry`:** holds mesh, line or point geometry (vertex positions, face indices, normals, colors, UVs and custom attributes) in buffers. Its parts are:
  - `attributes`: a dictionary from a name to a buffer attribute;
  - `index`: lets several triangles reuse one vertex; when it is `null`, every three contiguous positions form one triangle;
  - `groups`: each group is a separate draw call, which lets the geometry use an array of materials;
  - `drawRange`: the part of the geometry to render;
  - `boundingBox` / `boundingSphere`: both `null` until computed ✅[^bg-docs].
- **`BufferAttribute`:** stores one attribute's array. `itemSize` is the number of values per vertex (3 for a position, normal or color), and the read-only `count` is the array length divided by `itemSize` ✅[^ba-docs].
- **`InterleavedBufferAttribute`:** several attributes share one `InterleavedBuffer`, each reading it at its own offset ✅[^iba-docs].

**Materials**
- **`Material`:** the base class, holding the shared settings: `side`, `transparent`, `opacity`, `depthWrite`, `alphaTest`, `blending` and the rest (`## 5`).
- **The built-in mesh materials,** from fastest to slowest: `MeshBasicMaterial` (not affected by lights) → `MeshLambertMaterial` → `MeshPhongMaterial` (supports specular highlights) → `MeshStandardMaterial` → `MeshPhysicalMaterial` (Standard plus a clearcoat layer); `MeshToonMaterial` is like Phong but shades through a gradient map ✅[^man-materials].
  - `MeshStandardMaterial` is physically based, a metallic-roughness model, and it shades per fragment ✅[^std-docs].

**Lights, shadows and environment**
- **Lights:** this doc covers `AmbientLight`, `HemisphereLight`, `DirectionalLight`, `PointLight`, `SpotLight` and `RectAreaLight` (`## 3.5`). Three of them can cast shadows: `DirectionalLight`, `PointLight` and `SpotLight` ✅[^man-shadows].
- **`light.shadow`** (a `LightShadow`): the shadow camera and the shadow map settings (`## 5`).
- **`PMREMGenerator`:** turns an environment into a prefiltered, mipmapped radiance environment map (PMREM) for image-based lighting (`## 3.7`). "Image-based" means the lighting comes from a picture of the surroundings rather than from light objects.

**How the parts relate.**
- A `Mesh` pairs one geometry with one material, or with an array of materials chosen per group.
- Lights and the environment feed the material's lighting.
- The shadow pass draws the same geometry again, with an internal depth material.

## 3. How it works

### 3.1 Attribute upload and update (r187 `WebGLAttributes.js`)

1. **First use.** The renderer creates a buffer with `gl.bufferData(bufferType, array, usage)` and records its `byteLength` and `version`.
2. **Later frames.** It re-uploads only when the recorded version is lower than `attribute.version`, and it throws "Resizing buffer attributes is not supported." when the array's `byteLength` no longer matches ✅[^attrs-src]. `version` goes up each time `needsUpdate` is set to `true` ✅[^ba-docs].
3. **Full or partial upload.** With no update ranges, the whole array goes up in one `bufferSubData` call. Otherwise the ranges are sorted, adjacent or overlapping ones are merged, each merged range is uploaded, and the ranges are then cleared ✅[^attrs-src].
4. **`usage` and ranges.** `usage` defaults to `StaticDrawUsage` and cannot change after the buffer's first use (create a new attribute instead); in `addUpdateRange(start, count)`, `count` is the number of components to update ✅[^ba-docs].

### 3.2 Material compilation

1. **What can change freely.** Uniform values (colors, textures, opacity) are sent to the shader every frame, and GL state such as `depthTest` and `blending` can change at any time.
2. **What needs a new program.** Once the material has rendered, these can't easily change: the number and types of uniforms; the use of a texture, fog, vertex colors, morphing or the shadow map; alpha test, `transparent` and `side`. A change needs a new shader program, requested with `material.needsUpdate = true`, which may be slow and cause frame-rate hitches ✅[^man-update].

### 3.3 Transparency and draw order

1. **Opaque first.** Transparent materials are rendered after non-transparent objects; double-sided transparent ones are drawn with two draw calls, back faces first, then front faces, unless `forceSinglePass` is `true` ✅[^mat-docs].
2. **Sorted per object.** Transparent objects such as a `Mesh` are sorted back to front, but their triangles are not, and inside one geometry the triangles draw in the order they were built ✅[^man-transp].
3. **`renderOrder`.** It overrides the default order, lowest first, while opaque and transparent objects stay sorted separately. On a `Group`, all descendants are sorted and rendered together ✅[^obj-docs].
4. **Alpha test.** A pixel below the alpha threshold is not drawn at all. That removes the depth problem for sharp-edged textures such as leaves or grass ✅[^man-transp].

### 3.4 `onBeforeCompile` and `customProgramCacheKey`

1. **The hook.** `onBeforeCompile(shaderobject, renderer)` runs immediately before the shader program is compiled. Its object holds the uniforms and the vertex and fragment shader source, which you edit as text.
2. **The cache key.** `customProgramCacheKey()` identifies the values used in `onBeforeCompile`, so that three.js can reuse a cached shader or recompile it as needed ✅[^mat-docs].

### 3.5 Lights and their units

- **AmbientLight** has no direction: the result is the material color × the light color × the intensity. **HemisphereLight** blends from the sky color, for surfaces that face up, to the ground color, for surfaces that face down. **RectAreaLight** works only with `MeshStandardMaterial` and `MeshPhysicalMaterial` ✅[^man-lights].
- **DirectionalLight** behaves as if it were infinitely far away, with parallel rays, and its direction runs from its `position` to its `target`'s position ✅[^dl-docs].
- **PointLight**
  - `intensity` is in candela (cd) and defaults to 1. `power` is in lumens, and changing it changes `intensity`. `decay` defaults to 2, and for physically correct rendering it should not be changed. With `distance` 0, it attenuates by the inverse-square law to infinity. Otherwise it follows inverse-square until near the cutoff, then drops smoothly to 0, which is not physically correct ✅[^pl-docs].
- **The move to physically based units** went in three steps: in r147, `PointLight` and `SpotLight` got a default `decay` of 2; in r150, `physicallyCorrectLights = true` became `useLegacyLights = false`; in r155, `useLegacyLights` became `false` by default and was deprecated ✅[^migration].

### 3.6 The shadow pass (r187 `WebGLShadowMap.js`)

1. **Defaults.** `renderer.shadowMap` starts with `enabled = false`, `autoUpdate = true` and `type = PCFShadowMap`. Its pass returns early when it is disabled, or when `autoUpdate` and `needsUpdate` are both false, or when there are no shadow lights ✅[^shadowmap-src].
2. **What gets drawn.** For each shadow light, an object is drawn only if it is a visible mesh, line or points, has `castShadow` (or `receiveShadow` under `VSMShadowMap`), and, when `frustumCulled` is on, intersects the shadow camera's frustum ✅[^shadowmap-src].
3. **The depth material.** The pass uses a depth material (a distance material for point lights) and copies the material's `alphaTest`, `alphaMap` and `map` onto it; with `shadowSide: null`, non-VSM types flip `side` (Front→Back, Back→Front, Double→Double), while VSM uses `material.side` ✅[^shadowmap-src].
4. **Map size and type changes.** If the map would exceed the maximum texture size, the renderer shrinks it and writes the clamped value back into `shadow.mapSize`. Changing the shadow map type sets `needsUpdate` on every material in the scene, because PCF and Basic use different sampler types ✅[^shadowmap-src].
5. **Shadow cameras.** A `DirectionalLight` shadow camera is an `OrthographicCamera`, and only what lies inside its box gets shadows; a `SpotLight` shadow camera is a `PerspectiveCamera` whose fov follows the light's `angle` ✅[^man-shadows]. A `PointLight` shadow renders 6 cube faces ✅[^shadowmap-src].

### 3.7 Environment lighting

1. **What a PMREM holds.** A PMREM is a cube render target. Its mip levels store GGX-filtered radiance at increasing roughness, from a mirror at level 0 to roughness 1 ✅[^pmrem-docs]. PMREMs became cube render targets in r187 ✅[^migration].
2. **Face sizes and disposal.** `fromEquirectangular` makes each face one quarter of the image width, and `fromCubemap` matches the input; both round down to a power of two, with 256 as the minimum. `dispose()` frees the generator's internal memory, but the PMREMs it returned belong to the caller and are not disposed ✅[^pmrem-docs].
3. **`envMap`.** On `MeshStandardMaterial`, an `envMap` is pre-processed internally with `PMREMGenerator` ✅[^std-docs].
4. **Intensity.** Since r163, `Scene.environmentIntensity` attenuates `Scene.environment`, and a material's `envMapIntensity` attenuates only its own `envMap` ✅[^migration].

## 4. Worked examples

### 4.1 An indexed cube by hand

A vertex is the combination of all its parts: if any part differs, it must be a different vertex. So a non-indexed cube needs 36 vertices: 6 faces × 2 triangles × 3 vertices. The attribute names must match what three.js expects (`position`, `normal`, `uv`, and `color` for vertex colors), unless you write a custom shader ✅[^man-custom].

```js
const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
geometry.setAttribute('normal',   new THREE.BufferAttribute(new Float32Array(normals), 3));
geometry.setAttribute('uv',       new THREE.BufferAttribute(new Float32Array(uvs), 2));
geometry.setIndex(indices); // 24 unique vertices, 36 indices, 12 triangles
```

### 4.2 A line that grows: preallocate, then widen the draw range

```js
const MAX_POINTS = 500;
const positions = new Float32Array(MAX_POINTS * 3); // 3 floats (x, y, z) per point
geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geometry.setDrawRange(0, 2);                 // draw the first 2 points only
// later, after writing more points:
line.geometry.setDrawRange(0, newValue);
positionAttribute.needsUpdate = true;        // required after the first render
line.geometry.computeBoundingBox();
line.geometry.computeBoundingSphere();
```

The manual reserves room for 500 vertices but draws only 2 at first. After changing positions, it sets `needsUpdate` and recomputes the bounding volumes, so that view frustum culling and helpers keep working ✅[^man-update].

### 4.3 Every-frame deformation

The manual marks the position attribute with `setUsage(THREE.DynamicDrawUsage)`, as a hint that its contents will change often. Each frame it rewrites the positions in place and sets `positionAttribute.needsUpdate = true` ✅[^man-custom].

### 4.4 An interleaved buffer with stride 8

The r187 example packs 8 floats per vertex into one `InterleavedBuffer`. Positions read 3 values from offset 0, and UVs read 2 values from offset 4 ✅[^ex-interleaved].

```js
const vertexBuffer = new THREE.InterleavedBuffer(new Float32Array([...]), 8);
geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(vertexBuffer, 3, 0));
geometry.setAttribute('uv',       new THREE.InterleavedBufferAttribute(vertexBuffer, 2, 4));
```

### 4.5 Patching a built-in material

The r187 `webgl_materials_modified` example patches a `MeshNormalMaterial`:
- In `onBeforeCompile`, it adds a `time` uniform and replaces `#include <begin_vertex>` with a twist.
- It stores the shader object in `material.userData.shader`.
- Its `customProgramCacheKey` returns `amount.toFixed(1)`, under the comment "Make sure WebGLRenderer doesn't reuse a single program" ✅[^ex-modified].

### 4.6 An HDR environment and a shadow camera that fits

**The HDR environment.** The r187 `webgl_pmrem_equirectangular` example sets `map.mapping = THREE.EquirectangularReflectionMapping`, calls `new THREE.PMREMGenerator(renderer).fromEquirectangular(map).texture`, uses the result as `scene.background` (with `backgroundBlurriness = 0.5`) and as the `envMap` of a 6 × 5 grid of `MeshPhysicalMaterial` spheres, and disposes the generator ✅[^ex-pmrem].

**The shadow camera.** In the manual's directional-light demo, a shadow camera about 30 wide and 30 high covers the scene correctly; at 100 the shadows turn blocky, because the area is stretched across the same shadow map texture; after changing the box, the demo calls `light.shadow.camera.updateProjectionMatrix()` ✅[^man-shadows].

## 5. Reference & invariants

| Item | Value / rule |
|---|---|
| `BufferAttribute(array, itemSize, normalized)` | `normalized` defaults to `false` and applies to integer data only. With `true`, a `Uint16Array`'s 0 to 65535 map to 0.0 to 1.0 in GLSL (the OpenGL Shading Language); with `false`, 65535 becomes 65535.0 ✅[^ba-docs] |
| `StaticDrawUsage` / `DynamicDrawUsage` | 35044: specified once and used many times / 35048: respecified repeatedly and used many times ✅[^consts] |
| Buffer size | You cannot resize buffers. If an attribute will grow, you must pre-allocate a buffer large enough. If an update exceeds that capacity, create a new geometry and dispose the old one ✅[^man-update] |
| `groups`, `addGroup(start, count, materialIndex)`, `setDrawRange(start, count)` | Every vertex and index must belong to exactly one group. `start` is the first vertex for non-indexed geometry, otherwise the first index. `materialIndex` defaults to 0. In `setDrawRange`, `count` is vertices for non-indexed and indices for indexed geometry ✅[^bg-docs] |
| Bounding volumes | The engine does not compute `boundingBox`: your app must. The engine computes `boundingSphere` when it is needed, for example for ray casting or view frustum culling. You may need to recompute both after modifying vertices ✅[^bg-docs] |
| `Material` | Defaults: `side` `FrontSide`, `transparent` `false`, `depthWrite` `true`, `alphaTest` 0, `blending` `NormalBlending`. `blendSrc`, `blendDst` and `blendEquation` take effect only when `blending` is `CustomBlending`. Turning `depthTest` off also turns depth writing off. `alphaToCoverage` can only be used with an MSAA (multisample anti-aliasing) context, meaning a renderer created with `antialias: true` ✅[^mat-docs] |
| `MeshStandardMaterial` | `metalness` defaults to 0 and `roughness` to 1 (0 is a smooth mirror, 1 is fully diffuse). The docs say to always specify an environment map with it for best results ✅[^std-docs] |
| `PointLight(color, intensity, distance, decay)` | Defaults: `0xffffff`, 1 cd, 0 (no limit), 2 ✅[^pl-docs] |
| Enabling shadows | `renderer.shadowMap.enabled = true`, `light.castShadow = true`, then `castShadow` / `receiveShadow` on each mesh ✅[^man-shadows] |
| `LightShadow` | `bias` defaults to 0, and tiny adjustments (about 0.0001) may help reduce artifacts. `normalBias` defaults to 0. `radius` defaults to 1 and has no effect with `BasicShadowMap`. `mapSize` defaults to (512, 512), and values must be powers of two ✅[^lightshadow-src] |
| Shadow map types | `BasicShadowMap` (0): unfiltered, fastest, lowest quality. `PCFShadowMap` (1): percentage-closer filtering. `VSMShadowMap` (3): all shadow receivers also cast shadows ✅[^consts] |
| `PCFSoftShadowMap` (2); `VSMShadowMap` with a `PointLight` | Under r187 `WebGLRenderer`, `PCFSoftShadowMap` logs a warning that it "has been removed" and falls back to `PCFShadowMap`. VSM is not supported for point lights: the renderer warns and skips the light ✅[^shadowmap-src] |

## 6. Trade-offs, pitfalls & misconceptions

### Misconceptions

- **"Setting `opacity` makes a material see-through."**
  - Wrong, and the harm: without `transparent = true` the material stays fully opaque ✅[^mat-docs].
  - Do instead: also set `transparent: true`. If you change it after first use, you must also set `needsUpdate = true` (since r137) ✅[^migration].
- **"Three.js sorts transparent triangles."**
  - Wrong: it sorts transparent objects, not triangles. The harm: depending on the view direction, the nearer triangles of one transparent mesh hide its back faces ✅[^man-transp].
  - Do instead: make each transparent part its own object, such as each window of a car, so that three.js can sort them. Or use `alphaTest`. Even then, edge lines can remain: the manual says there is no perfect solution, and to adjust `alphaTest` and/or turn off `transparent` ✅[^man-transp].
- **"A buffer can grow if I assign a bigger array."**
  - Wrong, and the harm: in r187, an uploaded attribute whose array changed size throws "Resizing buffer attributes is not supported." at its next update ✅[^attrs-src].
  - Do instead: pre-allocate and use `setDrawRange`, or build a new geometry and dispose the old one (`## 4.2`).
- **"Editing the array is enough."**
  - Wrong, and the harm: the renderer re-uploads only when `version` has risen, which setting `needsUpdate = true` does ✅[^attrs-src].
  - Stale bounding volumes can also break view frustum culling and helpers ✅[^man-update].
- **"Rotating a `DirectionalLight` aims it."**
  - Wrong, and the harm: setting the rotation has no effect, because the direction runs from the light's position to its target's position. Do instead: move the target, which must be added to the scene for a changed target position to take effect ✅[^dl-docs].
- **"Light intensities from before r155 still look right."**
  - Wrong: the r155 forum announcement (Rank 6) says that with legacy lighting disabled, intensities are no longer scaled internally by π, and point and spot lights decay physically. The harm: apps that had not switched must update their light intensities, and scenes with point and spot lights look slightly different, because their old decay cannot be restored ✅[^forum-r155].
  - Do instead: multiply the old ambient, hemisphere, directional and light-map intensities by π, and give point and spot lights candela values, which are usually much higher. Physically correct results also need a real-world scale (1 unit = 1 metre) and `decay` left at 2. Ambient, hemisphere and directional lights do not use SI units ✅[^forum-r155].
- **"`customProgramCacheKey` is optional when `onBeforeCompile` bakes in a parameter."**
  - Wrong: the key is how three.js decides whether to reuse a cached shader or recompile it ✅[^mat-docs].
  - Without it, materials with different parameters risk sharing one program: the r187 example adds the key precisely to "make sure WebGLRenderer doesn't reuse a single program" (`## 4.5`).
- **"`PCFSoftShadowMap` gives softer shadows than `PCFShadowMap`."** Under `WebGLRenderer` it has been deprecated since r182, because `PCFShadowMap` "is now soft as well" ✅[^migration]. In r187, it falls back to `PCFShadowMap` (`## 5`).

### Trade-offs

- **The cost of shadows.** Every shadow-casting light draws its casters again from its own view, and a point light does it for all 6 cube faces (`## 3.6`). A common practice is several lights, with only one directional light that casts shadows ✅[^man-shadows].
- **Map size against camera area.** A larger `mapSize` takes more memory and is slower to compute. A larger shadow camera area gives blockier shadows. Keep both as small as still covers the scene, within `renderer.capabilities.maxTextureSize` ✅[^man-shadows].
- **Acne against distortion.** Raising `normalBias` reduces shadow acne where light hits geometry at a shallow angle, but the shadows may look distorted ✅[^lightshadow-src]. With `WebGPURenderer` since r183, bias values that were once needed may have to be lowered or removed ✅[^migration].
- **Two-pass double-sided transparency** doubles the draw calls. For flat vegetation such as grass sprites it gains nothing, so set `forceSinglePass = true` there ✅[^mat-docs].
- **Recompiles.** To avoid one, you can emulate a feature change with dummy values: zero-intensity lights, white textures, zero-density fog ✅[^man-update].
- **Older update code.** In r159, `BufferAttribute.updateRange` was replaced by `updateRanges`, with `addUpdateRange()` and `clearUpdateRanges()` ✅[^migration].

### Outdated manual statements (the r187 docs, source or Migration Guide govern)

- **Two meshes for double-sided transparency.** The transparency manual (Rank 1) adds each convex object twice, once with `BackSide` and once with `FrontSide`, and relies on stable sorting ✅[^man-transp]. Since r149, the engine itself draws double-sided transparent materials with two draw calls (`## 3.3`; the Migration Guide dates it to r149), so the trick is no longer needed for that case.
- **Lambert at the vertices.** The materials manual (Rank 1) says `MeshLambertMaterial` "computes lighting only at the vertices" ✅[^man-materials]. The Migration Guide's r144 entry (Rank 1) says it uses per-fragment shading, and points to `MeshGouraudMaterial` in the examples for per-vertex shading ✅[^migration].
- **Point light fade.** The lights manual (Rank 1) says a point light with `distance` > 0 fades from full intensity to no influence at that distance ✅[^man-lights]. The r187 docs (Rank 1) give inverse-square falloff until near the cutoff instead (`## 3.5`).
- **"The entire scene" per shadow light.** The shadows manual (Rank 1) says that with 5 shadow lights, the entire scene is drawn 6 times ✅[^man-shadows]. The r187 source (Rank 1) draws only the shadow casters (and VSM receivers) that lie inside each shadow camera's frustum (`## 3.6`).
- **The `shadowSide` rule.** The `Material` docs (Rank 1) state the flipped-side rule for `shadowSide: null` with no condition ✅[^mat-docs]. The r187 source applies it to non-VSM types only (`## 3.6`).
- **`useLegacyLights` in r187.** The r155 post (Rank 6) said the property would be removed with r165 ✅[^forum-r155]. No saved Rank 1 page shows whether r187 still has it, so this doc does not say.

## References

- [BufferGeometry](https://threejs.org/docs/pages/BufferGeometry.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: attributes, index, groups, draw range, bounding volumes. [^bg-docs]
- [BufferAttribute](https://threejs.org/docs/pages/BufferAttribute.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: itemSize, count, normalized, version, addUpdateRange, usage. [^ba-docs]
- [InterleavedBufferAttribute](https://threejs.org/docs/pages/InterleavedBufferAttribute.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: shared buffer with offsets. [^iba-docs]
- [Material](https://threejs.org/docs/pages/Material.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: side, transparent, opacity, depth, alpha, blending, forceSinglePass, shadowSide, onBeforeCompile, customProgramCacheKey. [^mat-docs]
- [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: PBR model, defaults, envMap. [^std-docs]
- [Object3D](https://threejs.org/docs/pages/Object3D.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: renderOrder. [^obj-docs]
- [PointLight](https://threejs.org/docs/pages/PointLight.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: candela, power, distance, decay. [^pl-docs]
- [DirectionalLight](https://threejs.org/docs/pages/DirectionalLight.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: target-based direction. [^dl-docs]
- [PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: PMREM layout, face sizes, dispose. [^pmrem-docs]
- [src/constants.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/constants.js) — three.js authors, 2026. Rank 1. Backs: shadow map types, usage constants. [^consts]
- [src/renderers/webgl/WebGLAttributes.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLAttributes.js) — three.js authors, 2026. Rank 1. Backs: upload, version check, resize error, update-range merging. [^attrs-src]
- [src/renderers/webgl/WebGLShadowMap.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLShadowMap.js) — three.js authors, 2026. Rank 1. Backs: shadow pass, defaults, PCFSoftShadowMap fallback, VSM limits, mapSize clamp. [^shadowmap-src]
- [src/lights/LightShadow.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/lights/LightShadow.js) — three.js authors, 2026. Rank 1. Backs: bias, normalBias, radius, mapSize. [^lightshadow-src]
- [examples/webgl_materials_modified.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgl_materials_modified.html) — three.js authors, 2026. Rank 1. Backs: onBeforeCompile and customProgramCacheKey example. [^ex-modified]
- [examples/webgl_pmrem_equirectangular.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgl_pmrem_equirectangular.html) — three.js authors, 2026. Rank 1. Backs: HDR to PMREM example. [^ex-pmrem]
- [examples/webgl_buffergeometry_instancing_interleaved.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgl_buffergeometry_instancing_interleaved.html) — three.js authors, 2026. Rank 1. Backs: interleaved stride and offsets. [^ex-interleaved]
- [Custom BufferGeometry (manual)](https://threejs.org/manual/pages/custom-buffergeometry.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: building a cube, index, DynamicDrawUsage example. [^man-custom]
- [How to update things (manual)](https://threejs.org/manual/pages/how-to-update-things.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: buffer resizing, drawRange, needsUpdate, material recompiles. [^man-update]
- [Materials (manual)](https://threejs.org/manual/pages/materials.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: material cost order, toon, physical. [^man-materials]
- [Lights (manual)](https://threejs.org/manual/pages/lights.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: ambient, hemisphere, RectAreaLight, light count. [^man-lights]
- [Shadows (manual)](https://threejs.org/manual/pages/shadows.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: shadow setup, shadow cameras, map size. [^man-shadows]
- [Transparency (manual)](https://threejs.org/manual/pages/transparency.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: per-object sorting, alpha test, workarounds. [^man-transp]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, edited 2026-12-15. Rank 1. Backs: r137, r144, r147, r149, r150, r155, r159, r163, r182, r183, r187 entries. [^migration]
- [Updates to lighting in three.js r155](https://discourse.threejs.org/t/updates-to-lighting-in-three-js-r155/53733) — three.js forum, 2023. Rank 6. Backs: r155 migration details (`## 6.` only). [^forum-r155]

## Related

- `knowledge/threejs/index.md` — the topic index.
- `knowledge/threejs/fundamentals/` — the scene graph, cameras and the render loop.
- `knowledge/threejs/textures-color-and-assets/` — textures, color spaces, tone mapping and loaders.
- `knowledge/threejs/renderers-and-tsl/` — `WebGPURenderer`, node materials and TSL.
- `knowledge/threejs/performance/` — instancing, batching, draw calls and disposal.
- `knowledge/webgpu/` — the WebGPU API under `WebGPURenderer`.
- `knowledge/floating-point/binary-formats.md` — binary32, the format of `Float32Array` attributes.
- `knowledge/javascript/browser/binary-data-blobs-and-files.md` — `ArrayBuffer` and typed arrays.
- `knowledge/performance/` — measuring and profiling in general.
