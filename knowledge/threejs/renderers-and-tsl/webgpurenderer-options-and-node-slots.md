---
schema: knowledge-doc/v1
type: reference
topic: threejs/renderers-and-tsl
status: verified
applies-to: ["three.js r187 (npm three 0.187.0), WebGPURenderer"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, webgpurenderer, options, nodematerial, slots, tsl, entry-points, migration]
derived-from: [threejs/renderers-and-tsl/renderers-and-tsl-deep-dive.md]
ranked-sources: true
---

# WebGPURenderer options, node material slots and TSL entry points

## Summary
**TL;DR:** The r187 `WebGPURenderer` constructor options with their defaults, the `NodeMaterial` slots with what each replaces, the TSL building blocks, the package entry points, and the renderer and node entries of the migration guide from r171 to r187.
**Use this when:** you need an exact option, slot, signature or migration step while writing `WebGPURenderer` code.
**Not this doc:** how slots and TSL work → `threejs/renderers-and-tsl/node-materials-and-tsl.md`; setup steps → `threejs/renderers-and-tsl/set-up-webgpurenderer.md`.

## Scope
three r187: the `WebGPURenderer` options documentation in `src/renderers/webgpu/WebGPURenderer.js` at tag r187, the threejs.org `NodeMaterial`, `MeshStandardNodeMaterial` and TSL API references read on 2026-12-16, `package.json` at r187, and the Migration Guide wiki.

## Catalog
### `WebGPURenderer` options

| Option | Default | Meaning |
|---|---|---|
| `logarithmicDepthBuffer` | `false` | Ignored when a reversed depth buffer is in use |
| `reversedDepthBuffer` | `false` | Reversed depth buffer |
| `alpha` | `true` | Transparent default framebuffer (on `WebGLRenderer` `alpha` defaults to `false` ✅[^docs-wgl]) |
| `depth` / `stencil` | `true` / `false` | Depth and stencil buffers on the default framebuffer |
| `antialias` | `false` | MSAA (multisample anti-aliasing) |
| `samples` | `0` | With `antialias: true`, 4 unless another non-zero integer is set |
| `forceWebGL` | `false` | `true`: WebGL 2 backend whether or not WebGPU is supported |
| `multiview` | `false` | Multiview in WebXR if supported |
| `outputType` | `undefined` | Canvas output texture type; the device's preferred format by default |
| `outputBufferType` | `HalfFloatType` | `UnsignedByteType` saves memory and bandwidth at lower quality |

All rows: the r187 `WebGPURenderer` options ✅[^src-wgpur].

### `NodeMaterial` slots (all `null` by default)

| Slot | Type | Replaces | Modify instead with |
|---|---|---|---|
| `colorNode` | `Node.<vec3>` | `color` and `map` | `materialColor` |
| `opacityNode` | `Node.<float>` | `opacity` and `alphaMap` | `materialOpacity` |
| `normalNode` | `Node.<vec3>` | `normalMap`/`normalScale` or `bumpMap`/`bumpScale` | `materialNormal` |
| `positionNode` | `Node.<vec3>` | local positions from attributes, morphing, skinning, instancing, batching | `positionLocal` |
| `alphaTestNode` | `Node.<float>` | `alphaTest` | `materialAlphaTest` |
| `outputNode` | `Node.<vec4>` | only the final output color | — |
| `fragmentNode` / `vertexNode` | `Node.<vec4>` | the whole fragment / vertex stage | — |
| `maskNode` | `Node.<bool>` | discards the fragment when `false` | — |

Rows: the `NodeMaterial` reference, which also lists `aoNode`, `backdropNode`, `backdropAlphaNode`, `castShadowNode`, `depthNode`, `envNode`, `geometryNode`, `lightsNode`, `mrtNode` and `receivedShadowNode` ✅[^docs-nm]. `MeshStandardNodeMaterial` adds `emissiveNode` (`Node.<vec3>`), `metalnessNode` and `roughnessNode` (`Node.<float>`) ✅[^docs-msnm].

### Node material classes in r187
`NodeMaterial`, `NodeMaterialInstance`, `LineBasicNodeMaterial`, `LineDashedNodeMaterial`, `Line2NodeMaterial`, `MeshNormalNodeMaterial`, `MeshBasicNodeMaterial`, `MeshLambertNodeMaterial`, `MeshPhongNodeMaterial`, `MeshStandardNodeMaterial`, `MeshPhysicalNodeMaterial`, `MeshSSSNodeMaterial`, `MeshToonNodeMaterial`, `MeshMatcapNodeMaterial`, `PointsNodeMaterial`, `SpriteNodeMaterial`, `ShadowNodeMaterial`, `VolumeNodeMaterial` ✅[^src-nms].

### TSL building blocks

| Function | Returns |
|---|---|
| `uniform( value, type )` | `UniformNode` |
| `attribute( name, nodeType )` | `AttributeNode` |
| `varying( node, name )` | `VaryingNode` |
| `texture( value, uvNode, levelNode, biasNode )` | `TextureNode` |
| `storage( value, type, count )`, `instancedArray( count, type )`, `attributeArray( count, type )` | `StorageBufferNode` |
| `compute( node, count, workgroupSize )` (default `[64]`) | `ComputeNode` |
| `If( … )` / `Loop( … )` | `StackNode` / `LoopNode` |
| `assign( target, source )` / `Var( node, name )` | `AssignNode` / `VarNode` |

Rows: the TSL API reference ✅[^docs-tsl]. `Fn( function, layout = null )` is documented in the TSL wiki ✅[^wiki-tsl].

### Entry points (`package.json` of `three` 0.187.0)

| Import | Target |
|---|---|
| `three` | `./build/three.module.js` (import), `./build/three.cjs` (require) |
| `three/webgpu` | `./build/three.webgpu.js` |
| `three/tsl` | `./build/three.tsl.js` |

Rows: r187 `package.json` ✅[^pkg].

### Migration entries for renderers and nodes

| Release | Change |
|---|---|
| r171 | Import `WebGPURenderer` and node materials from `three/webgpu`, TSL from `three/tsl` ✅[^wiki-mig] |
| r181 | `renderAsync()`, `computeAsync()` (written "computerAsync()"), `clearAsync()`, `initTextureAsync()`, `hasFeatureAsync()` listed as deprecated ✅[^wiki-mig] |
| r183 | `WebGLCubeRenderTarget` not usable with `WebGPURenderer`; use `CubeRenderTarget` ✅[^wiki-mig] |
| r185 | Premultiplied alpha implemented differently (fix blending with an opaque background or clear color); use `positionGeometry`, not `positionLocal`, for pre-transformed vertices in `positionNode` ✅[^wiki-mig] |
| r186 | `PCFSoftShadowMap` removed from `WebGPURenderer`; `PCFShadowMap` is soft ✅[^wiki-mig] |
| r187 | Struct storage buffers are arrays (`storage.element( 0 ).get( 'member' )`); custom lights register with `CustomLight.registerNode( CustomLightNode )`; TSL operands are coerced to broader common types ✅[^wiki-mig] |

## Lookup notes
- In r187 source, `computeAsync()` carries no deprecation marker while `renderAsync()` warns, and `computeAsync()` only awaits `init()` before calling `compute()` ✅[^src-renderer]; treat the r181 list as applying to `renderAsync()` and the others.
- Upgrade in steps of at most 10 releases: deprecation warnings last for 10 releases ✅[^wiki-mig].

## Takeaways
- Check this table's migration rows for every release you skip when upgrading a `WebGPURenderer` app.

## Verification status
- Verified: 16 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [NodeMaterial (API reference)](https://threejs.org/docs/pages/NodeMaterial.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: slots. [^docs-nm]
- [MeshStandardNodeMaterial (API reference)](https://threejs.org/docs/pages/MeshStandardNodeMaterial.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: standard slots. [^docs-msnm]
- [TSL (API reference)](https://threejs.org/docs/pages/TSL.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: building blocks. [^docs-tsl]
- [WebGLRenderer (API reference)](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: `alpha` on `WebGLRenderer`. [^docs-wgl]
- [Three.js Shading Language (wiki)](https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language) — three.js authors, living (last edited 2026-06-24). Rank 1. Backs: `Fn`. [^wiki-tsl]
- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living (read 2026-12-16). Rank 1. Backs: migration entries, Lookup notes. [^wiki-mig]
- [src/renderers/common/Renderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/common/Renderer.js) — three.js authors, 2026. Rank 1. Backs: Lookup notes. [^src-renderer]
- [src/renderers/webgpu/WebGPURenderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgpu/WebGPURenderer.js) — three.js authors, 2026. Rank 1. Backs: options. [^src-wgpur]
- [src/materials/nodes/NodeMaterials.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/materials/nodes/NodeMaterials.js) — three.js authors, 2026. Rank 1. Backs: classes. [^src-nms]
- [package.json at r187](https://github.com/mrdoob/three.js/blob/r187/package.json) — three.js authors, 2026. Rank 1. Backs: entry points. [^pkg]
- `threejs/renderers-and-tsl/renderers-and-tsl-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/renderers-and-tsl/node-materials-and-tsl.md`
- `threejs/renderers-and-tsl/set-up-webgpurenderer.md`
- `threejs/releases-and-ecosystem/` — the release and migration model in general.
