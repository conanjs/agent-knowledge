---
schema: topic-index/v1
kind: subtopic
topic: threejs/animation-and-interaction
last-updated: 2026-12-16
---

# Three.js animation and interaction

The animation system (clips, mixer, actions, weights, skinning, morph targets), raycasting and GPU picking, and `OrbitControls`. Written from the threejs.org docs and manual (read 2026-12-16), the r187 source and one lab run on three 0.187.0.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [animation-system.md](animation-system.md) | concept | Clips, mixer and actions; weights and crossfades (with a lab run of a crossfade into weight 0), loops, cloning skinned characters | verified |
| [pick-objects-with-raycaster.md](pick-objects-with-raycaster.md) | how-to | Pointer to NDC, `setFromCamera`, `intersectObjects`, and why moved instances, stale cameras and back faces are missed | verified |
| [animation-and-interaction-reference.md](animation-and-interaction-reference.md) | reference | Defaults, animation constants, track-name syntax, rules for raycasting, skinning and `OrbitControls` | verified |
| [animation-and-interaction-deep-dive.md](animation-and-interaction-deep-dive.md) | deep-dive | The research deep dive behind these docs | verified |

## References
- [Animation system (manual)](https://threejs.org/manual/pages/animation-system.html) — three.js authors, living. Backs: subtopic scope.

## Related
- `threejs/` — the topic index.
