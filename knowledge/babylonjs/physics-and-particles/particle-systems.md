---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/physics-and-particles
status: verified
applies-to: ["Babylon.js 9 (official docs read 2026-12-16; source files at tag 9.40.0)", "@babylonjs/havok 1.3.14"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/physics-and-particles/physics-and-particles-deep-dive.md]
tags: [babylonjs, particles, particle-system, gpu-particles, solid-particle-system, emitters, node-particle-editor, frustum-culling]
ranked-sources: true
---

# Particle systems in Babylon.js: CPU, GPU and solid particles

## Summary
**TL;DR:** Babylon.js has three kinds of particles, based on sprites, meshes and points ✅[^particles]. The sprite-based `ParticleSystem` animates on the CPU (central processing unit), `GPUParticleSystem` moves the animation to the GPU (graphics processing unit) through WebGL2 transform feedback ✅[^gpu], and the solid particle system (SPS) merges meshes into one mesh drawn in a single draw call, whose particle behaviour you code yourself ✅[^sps].
**Use this when:** choosing between `ParticleSystem`, `GPUParticleSystem` and an SPS, starting, stopping or pre-warming a system, picking an emitter shape, or tuning an SPS that is slow or disappears from view.
**Not this doc:** physics → `babylonjs/physics-and-particles/havok-physics.md`; the points cloud system, sub-emitters, `ParticleHelper` and the SPS build calls are not covered here (see the deep dive's scope in `babylonjs/physics-and-particles/physics-and-particles-deep-dive.md`).

## Problem
The three kinds look interchangeable but fail differently:
- `stop()` on a `GPUParticleSystem` stops new particles, yet the system keeps rendering particles; only `dispose()` stops it completely ✅[^gpu].
- A GPU system silently lacks several CPU features, such as the mesh emitter, sub emitters and `disposeOnStop` ✅[^gpu].
- An animated SPS can vanish all at once when its small bounding box leaves the camera's view ✅[^sps-vis].
- An SPS update that allocates objects per particle can create tens of thousands of objects per update, inviting garbage-collection pauses ✅[^sps-opt].

## Mental model
**Analogy:** `ParticleSystem` is a garden hose of camera-facing stickers with many knobs: you set rates and lifetimes and it does the rest. `GPUParticleSystem` is the same hose with the pump moved onto the graphics card. The SPS is a bag of small meshes glued into one mesh: drawing it is cheap, but you move each piece yourself.

**Artifact:** where each kind does its work.

```text
ParticleSystem       CPU: emit at a rate, move, recycle after the lifetime ──▶ GPU: draw sprites
GPUParticleSystem    GPU: animate (WebGL2 transform feedback) and draw
Solid particles      your updateParticle(p) for each particle ──▶ setParticles() ──▶ one mesh, one draw call
```

## How it works

### Three kinds of particles
- **Sprites:** the particle system uses small 2D (two-dimensional) sprites that always face the camera and is driven by parameters, while the other two systems need their behaviour coded ✅[^particles].
- **Meshes:** the SPS builds a cloud of particles from one or more base meshes; the result is a single mesh that needs a single draw call per frame, and you implement each particle's behaviour yourself ✅[^sps].
- **Points:** the third kind is based on points ✅[^particles].
- **Node Particle Editor (NPE):** since v8.14, a graph editor whose blocks define creation, update and rendering logic; it produces a `NodeParticleSystemSet` ✅[^particles].

### The CPU particle system
1. **Create.** `new ParticleSystem(name, capacity, scene)`: the capacity is the maximum number of particles alive at the same time; particles emit at a rate, move, and last a set lifetime before they are recycled ✅[^ps-intro].
2. **Place.** The emitter (a mesh, an abstract mesh or a `Vector3`) is the base position; the emitter shape sets the region particles emit from ✅[^ps-intro].
3. **Shape.** Since 3.2 the emitter types are Point, Box, Sphere, Hemisphere, Cylinder, Cone, Mesh and Custom ✅[^emitters]; the table below gives their factories.
4. **Start.** `start()`; `start(3000)` or `startDelay = 3000` delays the start, in milliseconds ✅[^ps-intro]. To pre-warm, set `preWarmCycles` (default 0) before starting; `preWarmStepOffset` (default 1) multiplies the time step ✅[^ps-intro].
5. **Stop.** `stop()` ends emission while live particles last until their lifetime ends; `stop()` then `reset()` also clears them ✅[^ps-intro].

| Emitter | Created with |
|---|---|
| Point | `createPointEmitter(direction1, direction2)` ✅[^emitters] |
| Box | `createBoxEmitter(direction1, direction2, minEmitBox, maxEmitBox)` ✅[^emitters] |
| Sphere, Hemisphere | `createSphereEmitter(radius)`, `createHemisphericEmitter(radius)` ✅[^emitters] |
| Cylinder | `createCylinderEmitter(radius, height, radiusRange, directionRandomizer)` ✅[^emitters] |
| Cone | `createConeEmitter(radius, angle)`: angle in radians, axis along Y, vertex at the bottom ✅[^emitters] |
| Mesh | `new MeshParticleEmitter(mesh)`: emits from the mesh's surface ✅[^emitters] |

### The GPU particle system
- Regular particles animate on the CPU and render on the GPU; `GPUParticleSystem` uses the WebGL2 transform feedback buffer so the GPU does both ✅[^gpu].
- `GPUParticleSystem.IsSupported` tells whether GPU particles can be used ✅[^gpu]; when WebGL2 is not available, a `GPUParticleSystem` falls back to `ParticleSystem` automatically ✅[^particles].
- It is created with an options object, for example `new GPUParticleSystem("particles", { capacity: 1000000, randomTextureSize: 4096 }, scene)`; `activeParticleCount` limits the active particles when you want to limit GPU usage ✅[^gpu].
- Random values come from a texture whose default size is the largest supported (16K); `randomTextureSize` makes it smaller ✅[^gpu].

### The solid particle system
- Any SPS animation calls `setParticles()` on every render frame, and `updateParticle()` is often called each frame for each particle ✅[^sps-opt].
- `setParticles(start, stop, update)` defaults to `0`, `nbParticles - 1` (inclusive) and `true`, which forces the mesh vertex buffer update; a smaller range restricts the particles updated on a frame, which improves performance for an SPS with tens of thousands of particles ✅[^sps-opt].
- The `computeParticleRotation`, `computeParticleTexture` and `computeParticleColor` flags default to `true`, and `computeParticleVertex` (which calls `updateParticleVertex()`) to `false`; setting unused ones to `false` skips their updates, and they affect only `setParticles()` ✅[^sps-manage].
- The SPS mesh has one bounding box; its visibility is managed with `refreshVisibleSize()`, `setVisibilityBox(size)`, `isAlwaysVisible`, `computeBoundingBox`, `isVisibilityBoxLocked` and `autoUpdateSubMeshes` ✅[^sps-vis].

### Loading a Node Particle Editor design
`NodeParticleSystemSet.ParseFromSnippetAsync("#8O4BJ2")` resolves to the node set; `await` its `buildAsync(scene)` to get a particle system set, then call `start()` on that set ✅[^ps-intro].

## Worked example
A 10,000-particle SPS whose update is spread over three frames, from the SPS optimisation page ✅[^sps-opt]:

| Frame | Call | Particles computed | Mesh updated |
|---|---|---|---|
| 1 | `setParticles(0, 3300, false)` | 0 to 3300 | no |
| 2 | `setParticles(3301, 6600, false)` | 3301 to 6600 | no |
| 3 | `setParticles(6601, 9999, true)` | 6601 to 9999 | yes |

Each particle is computed once every three frames, and the mesh is updated only on the third frame ✅[^sps-opt]. A `stop` above 9999 would be clamped to 9999 (`nbParticles - 1`) ✅[^sps-opt].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `stop()` on a `GPUParticleSystem` | No new particles, but particles are still rendered ✅[^gpu] | Only `dispose()` stops a GPU system completely ✅[^gpu] |
| Using `ManualEmitCount`, `disposeOnStop`, two values per gradient, emit rate gradients, start size gradients, the mesh emitter or sub emitters on a GPU system | Not supported ✅[^gpu] | The GPU page lists them as unsupported due to the GPU system's nature ✅[^gpu] |
| Falling back from GPU to CPU particles | Easy, since the two share almost all of their API (application programming interface), but you will probably have to reduce the capacity ✅[^gpu] | The CPU cannot animate as many particles as the GPU ✅[^gpu] |
| Pre-warming with a large `preWarmStepOffset` | A time step larger than a particle's lifetime introduces issues ✅[^ps-intro] | Particles live shorter than one step |
| SPS particles move without updating the SPS mesh's world matrix | The bounding box can stay much smaller than the space the particles fill; once it leaves the frustum, the whole SPS is culled ✅[^sps-vis] | Culling uses the mesh's bounding box ✅[^sps-vis] |
| SPS spread all around the camera (an asteroid field) | Use `isAlwaysVisible`; it does not recompute the box, so picking or collisions still need `refreshVisibleSize()` at least once ✅[^sps-vis] | It forces rendering even when the box is not visible ✅[^sps-vis] |
| `refreshVisibleSize()` every frame | Costly: it iterates over every vertex, so call it once the SPS reaches its limits ✅[^sps-vis] | An SPS commonly has around 20K vertices ✅[^sps-vis] |
| SPS within known limits, or with unknown evolution | Known limits: `setVisibilityBox(size)`, then lock the box; unknown: `computeBoundingBox` (and `autoUpdateSubMeshes` with several materials) ✅[^sps-vis] | `setVisibilityBox` fixes the box size whatever the actual size; `computeBoundingBox` computes the box within `setParticles()` ✅[^sps-vis] |
| `particle.isInFrustum()` to cull SPS particles | Does not cull rendering: all particles are always passed to the GPU; the test has its own CPU cost, and whether it is worth it is up to you ✅[^sps-vis] | With intensive per-particle work, such as `computeParticleVertex`, the test could be faster than the computation it skips ✅[^sps-vis] |
| Turning `computeParticleColor` off after the first `setParticles()` | Colours set in `initParticles()` stay; later colour updates are skipped ✅[^sps-manage] | The flags affect only `setParticles()` ✅[^sps-manage] |
| `new Vector3` and `velocity.add(accel)` inside `updateParticle` with 30,000 particles | Two objects per call, 60,000 over one update ✅[^sps-opt] | Declare `accel` outside and call `particle.velocity.addInPlace(accel)` ✅[^sps-opt] |
| An SPS no longer needed | Call `SPS.dispose()` and set the reference to `null` to free its memory ✅[^sps-manage] | Lets the garbage collector clean up the reference ✅[^sps-manage] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `ParticleSystem` | Parameter-driven sprites, no behaviour code ✅[^particles] | Animated on the CPU ✅[^gpu] |
| `GPUParticleSystem` | GPU animates and renders; capacities such as 1,000,000 ✅[^gpu] | Needs WebGL2; several CPU features unsupported ✅[^gpu] |
| Solid particle system | One mesh, one draw call per frame ✅[^sps] | You code each particle's behaviour ✅[^sps]; bounding-box and update tuning ✅[^sps-vis][^sps-opt] |
| Node Particle Editor | Block graph instead of property code, loaded in a few lines ✅[^particles][^ps-intro] | Since v8.14 only ✅[^particles] |

## Takeaways
- Check `GPUParticleSystem.IsSupported` and lower the capacity for the CPU fallback. [rule-candidate]
- Stop a GPU particle system with `dispose()`, not `stop()`. [rule-candidate]
- Never allocate objects inside `updateParticle`; reuse variables declared outside it. [rule-candidate]
- Give an animated SPS a visibility strategy (`isAlwaysVisible`, a fixed visibility box, or `computeBoundingBox`) before it ships.
- Turn off the `computeParticle*` flags an SPS does not use.

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Particles](https://doc.babylonjs.com/features/featuresDeepDive/particles) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: the three kinds, the GPU fallback, the NPE. [^particles]
- [Particle System Intro](https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/particle_system_intro) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: capacity, emitter, start and stop, pre-warming, loading an NPE set. [^ps-intro]
- [Shape Emitters](https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/shape_emitters) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: emitter types and factories. [^emitters]
- [GPU Particles](https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/gpu_particles) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: transform feedback, `IsSupported`, capacity, the random texture, `stop()` versus `dispose()`, unsupported features. [^gpu]
- [Solid Particle System](https://doc.babylonjs.com/features/featuresDeepDive/particles/solid_particle_system) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: what an SPS is. [^sps]
- [Optimizing Solid Particle Systems](https://doc.babylonjs.com/features/featuresDeepDive/particles/solid_particle_system/optimize_sps) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: `setParticles` ranges, the three-frame example, avoiding garbage. [^sps-opt]
- [Managing The Solid Particle System (docs Markdown at commit c64b40b)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/particles/solid_particle_system/manage_sps.md) — Babylon.js Documentation, living. Rank 1. Backs: the `computeParticle*` flags, disposal. [^sps-manage]
- [Troubleshooting Solid Particle System Visibility Issues (docs Markdown at commit c64b40b)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/particles/solid_particle_system/sps_visibility.md) — Babylon.js Documentation, living. Rank 1. Backs: bounding-box culling and its fixes, `isInFrustum`. [^sps-vis]
- `babylonjs/physics-and-particles/physics-and-particles-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/physics-and-particles/havok-physics.md` — Havok physics.
- `babylonjs/physics-and-particles/physics-and-particles-deep-dive.md` — the full investigation.
- `knowledge/javascript/browser/css-and-javascript-animation.md` — `requestAnimationFrame` and time-based animation in the browser.
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` — performance problem classes for web clients.
