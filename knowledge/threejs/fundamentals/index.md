---
schema: topic-index/v1
kind: subtopic
topic: threejs/fundamentals
last-updated: 2026-12-16
---

# Three.js fundamentals

The scene graph and transforms, cameras and depth precision, the render loop and resizing. Written from the r187 documentation, manual and source, with behaviours run in Node.js 24 with three 0.187.0. Not covered: geometry, materials, animation and renderer internals (see the sibling subtopics).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [scene-graph-and-transforms.md](scene-graph-and-transforms.md) | concept | Local and world matrices, when they update, `updateMatrixWorld` vs `updateWorldMatrix`, `add` vs `attach`, layers | verified |
| [cameras-and-depth-precision.md](cameras-and-depth-precision.md) | concept | Perspective and orthographic cameras, `updateProjectionMatrix()`, depth precision between `near` and `far`, `near = 0`, logarithmic and reversed depth | verified |
| [render-loop-and-resizing.md](render-loop-and-resizing.md) | how-to | `setAnimationLoop`, `Timer` with `connect(document)`, resizing the drawing buffer with a pixel cap, rendering on demand | verified |
| [fundamentals-deep-dive.md](fundamentals-deep-dive.md) | deep-dive | The scene graph, cameras, depth precision and the render loop end to end, from the r187 docs, manual and source; judge PASS 4.5 | verified |

## References
- [three.js manual](https://threejs.org/manual/) — three.js authors, living. Backs: subtopic scope.

## Related
- `threejs/` — the topic index.
