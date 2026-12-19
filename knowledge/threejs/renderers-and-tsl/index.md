---
schema: topic-index/v1
kind: subtopic
topic: threejs/renderers-and-tsl
last-updated: 2026-12-16
---

# Three.js renderers and TSL

WebGLRenderer and WebGPURenderer, node materials, the Three.js Shading Language (TSL) and compute. Written from the r187 documentation, manual, wiki and source, with behaviours run in headless Chrome 159 (WebGPU available) with three 0.187.0. Not covered: the WebGPU API itself (see `webgpu/`), node post-processing (see `threejs/post-processing/`), `geometryNode` in depth.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [choosing-a-renderer.md](choosing-a-renderer.md) | concept | `WebGLRenderer` vs `WebGPURenderer`: backends and the WebGL 2 fallback, what each accepts (GLSL, `onBeforeCompile`, `EffectComposer`, TSL), measured on both backends | verified |
| [set-up-webgpurenderer.md](set-up-webgpurenderer.md) | how-to | Imports and import map, `init()` vs `setAnimationLoop()`, `forceWebGL`, detecting the active backend, before-init errors | verified |
| [node-materials-and-tsl.md](node-materials-and-tsl.md) | concept | Node material slots, how TSL builds WGSL or GLSL, `Fn`, methods as operators, `If`/`select`, varyings, uniforms, compute and storage buffers | verified |
| [webgpurenderer-options-and-node-slots.md](webgpurenderer-options-and-node-slots.md) | reference | `WebGPURenderer` options, `NodeMaterial` slots, node material classes, TSL building blocks, entry points, migration entries r171–r187 | verified |
| [renderers-and-tsl-deep-dive.md](renderers-and-tsl-deep-dive.md) | deep-dive | Renderers, backends, node materials, TSL and compute end to end from the r187 sources; judge FAIL then PASS 4.5 | verified |

## References
- [three.js manual](https://threejs.org/manual/) — three.js authors, living. Backs: subtopic scope.

## Related
- `threejs/` — the topic index.
