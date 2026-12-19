---
schema: topic-index/v1
kind: subtopic
topic: babylonjs/physics-and-particles
last-updated: 2026-12-16
---

# Babylon.js physics and particles

Physics V2 with the Havok plugin in Babylon.js 9 (docs read 2026-12-16, source at tag 9.40.0, `@babylonjs/havok` 1.3.14): bodies, shapes, materials and aggregates, Havok initialisation, the body life cycle and pre-step, collision and trigger events, the enums and units, performance tips and V1 to V2 migration; and the three particle systems (CPU `ParticleSystem`, `GPUParticleSystem`, the solid particle system) with emitters, GPU limits and SPS tuning. Not covered: physics constraint parameters (enums only), raycast, shape cast, the character controller, `PhysicsMaterial` combine modes and full defaults; particle sub-emitters (beyond the GPU limit), `ParticleHelper` and particle sets, the Node Particle Editor beyond loading a set, the SPS build calls (`addShape`, `buildMesh`), GPU `updateSpeed`, and the points cloud system.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [physics-and-particles-deep-dive.md](physics-and-particles-deep-dive.md) | deep-dive | Physics V2 objects, Havok set-up, body life cycle, events, enums, migration and pitfalls, plus particle life cycles, GPU limits and SPS tuning; synthesized into the three docs below | verified |
| [havok-physics.md](havok-physics.md) | concept | How bodies, shapes, materials and aggregates work with Havok, the pre-step, collision and trigger events, performance tips, and the traps of V1 habits and third-party tutorials | verified |
| [physics-reference.md](physics-reference.md) | reference | The Physics V2 enums at tag 9.40.0, collision event fields, mass property units, material ranges and `PhysicsAggregate` options and defaults | verified |
| [particle-systems.md](particle-systems.md) | concept | CPU, GPU and solid particle systems: life cycles, emitters, GPU limits, SPS updates and visibility | verified |

## References
- [Physics](https://doc.babylonjs.com/features/featuresDeepDive/physics) — Babylon.js Documentation, living. Backs: physics scope.
- [Particles](https://doc.babylonjs.com/features/featuresDeepDive/particles) — Babylon.js Documentation, living. Backs: particles scope.

## Related
- `babylonjs/index.md` — the Babylon.js topic.
- `performance/` — performance engineering in general.
