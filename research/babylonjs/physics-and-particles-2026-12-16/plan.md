# Plan: Babylon.js physics (v2, Havok) and particles

## Question
How do physics (Physics v2 with the Havok plugin) and particles (`ParticleSystem`, `GPUParticleSystem`, `SolidParticleSystem`, Node Particle Editor) work in Babylon.js 9 (9.0.0 to 9.40.0, `@babylonjs/havok` 1.3.14), and what are the documented rules, limits and best practices for using them?

## Sub-questions per profile

- **taxonomy**: name the parts and the official terms. Physics v2: `PhysicsBody`, `PhysicsShape` (and its kinds: box, sphere, capsule, cylinder, convex hull, mesh, container), `PhysicsAggregate`, `PhysicsMotionType` (STATIC, ANIMATED, DYNAMIC), mass properties, `PhysicsMaterial` (friction, restitution, combine modes), `HavokPlugin`, `PhysicsEngine` v2, constraints (and their kinds), collision observables and triggers, shape casts, raycasts, the character controller (`PhysicsCharacterController`). Particles: `ParticleSystem`, `GPUParticleSystem`, `SolidParticleSystem`, emitter types (point, box, sphere, hemispheric, cylinder, cone, mesh), sub-emitters, `ParticleHelper` and particle sets, the Node Particle Editor (and its runtime class). Must find: the definition of each term on doc.babylonjs.com and the matching class at tag `9.40.0`, and how the parts relate (which owns which).
- **ground-truth**: the mechanism and exact API, from the official docs and source at tag `9.40.0`. Physics: how `HavokPhysics()` loads the WASM and `new HavokPlugin(true, instance)` with `scene.enablePhysics(gravity, plugin)` start the engine; how a body, shape and aggregate are created and tied to a transform node; what each motion type does; mass properties (mass, center of mass, inertia) and when they are computed; material fields and their defaults; how collision and trigger events are enabled and observed (`setCollisionCallbackEnabled`, `getCollisionObservable`, trigger events); raycast and shape cast signatures and results; constraint kinds and their parameters; the character controller's API. Particles: the life cycle of a `ParticleSystem` (capacity, `emitRate`, `start`/`stop`, `minLifeTime`, size, color, gradients), emitter type APIs, sub-emitter types and how they fire, `ParticleHelper.CreateAsync` and particle sets, the `GPUParticleSystem` constructor, `IsSupported` and capacity, the `SolidParticleSystem` build/update cycle (`addShape`, `buildMesh`, `setParticles`, `updateParticle`). Must find: exact signatures, defaults, units and every MUST/SHOULD the pages state.
- **practitioner**: the documented performance tips and best practices: Physics v2 performance tips (instances, shape reuse, static bodies, sleeping, `disablePreStep`, mesh vs convex hull shapes, sub-stepping or fixed time step if documented), GPU particles guidance (when to prefer GPU, `activeParticleCount`, update speed), SPS tips (`computeParticleTexture`/color/vertex flags, `isAlwaysVisible`, freezing), and particle-set and NPE workflow. Must find: each tip with its stated reason and the conditions where it holds; worked examples (Playground snippets the docs quote) with real values.
- **pitfall**: what goes wrong and false beliefs: differences and traps when migrating from the v1 physics API (`PhysicsImpostor`, plugins such as Cannon/Ammo/Oimo, what was removed or renamed), loading Havok WASM (the npm package, `locateFile`/bundler issues, async init before `enablePhysics`), `disablePreStep` and moving bodies by transform, scaling and parenting of physics bodies, mesh shapes on dynamic bodies, triggers not firing, collision callbacks needing to be enabled, `GPUParticleSystem` limits (features it lacks versus the CPU system, WebGL2 requirement, no sub-emitters or the like as the docs state), SPS pitfalls (bounding box, picking, memory). Must find: each misconception stated as a belief, what holds instead, the harm, and the source; issue or forum threads only as Rank 5-6 support.

## Out of scope
- Other runs of this same topic: engine/scene/render loop, meshes and cameras, materials, lights and shadows, assets and animation, GUI and WebXR, WebGL vs WebGPU backends, performance tuning in general. Physics- and particle-specific performance tips stay in.
- Physics v1 except as the "what changed" contrast in the migration section.
- Three.js: `knowledge/threejs/` (another session, may not exist yet), named in Related by path only.

## Existing coverage in `knowledge/`
No doc covers Babylon.js, Havok, physics engines or particle systems (grep of `knowledge/` for babylon, havok, physics, particle, rigid body, collision: no relevant hit). Related, by link only:
- `knowledge/javascript/browser/css-and-javascript-animation.md` — `requestAnimationFrame` and time-based animation (frame-rate independence background).
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` — web client performance problem classes.

## Settings
- `topic: babylonjs/physics-and-particles` (folder created at synthesis; does not exist yet).
- `MODE: full-verified`, `CAP: 4`.
- Versions: Babylon.js 9 (9.0.0, 2026-03-26; latest 9.40.0, 2026-12-14); `@babylonjs/havok` 1.3.14. Source citations at tag `9.40.0` of github.com/BabylonJS/Babylon.js; docs fallback github.com/BabylonJS/Documentation at commit c64b40b8a26eddf61fdc54bc1aa132557689be04.
- Probes: none (the harness image has no `@babylonjs/core` or `@babylonjs/havok`); claims stay source-backed.

## Seeds per profile
- taxonomy: https://doc.babylonjs.com/features/featuresDeepDive/physics/v2 , https://doc.babylonjs.com/features/featuresDeepDive/particles
- ground-truth: https://doc.babylonjs.com/features/featuresDeepDive/physics/v2/rigidBodies , https://doc.babylonjs.com/features/featuresDeepDive/physics/v2/usingHavok , https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/particle_system_intro
- practitioner: https://doc.babylonjs.com/features/featuresDeepDive/physics/v2/perfTips , https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/gpu_particles , https://doc.babylonjs.com/features/featuresDeepDive/particles/solid_particle_system
- pitfall: https://doc.babylonjs.com/features/featuresDeepDive/physics/v2/migrateFromV1 , https://www.npmjs.com/package/@babylonjs/havok

## Token estimate
- 4 workers x about 135k = about 540k.
- Judge: at most 80 claims x about 2,600 = about 210k per round; 1 to 3 rounds = 210k to 630k.
- Orchestrator (reading passages, writing, patching): about 150k to 250k.
- Total: about 0.9M (one judge round) to 1.4M (three rounds).

## Risk
The request is wide (two subsystems, about 20 sub-areas) for a cap of 4 sources per profile and an 80-claim doc. Each profile may need more than one doc page within its 4 sources; sub-areas the saved pages do not back (for example the Node Particle Editor or the character controller) are left out and listed in the report rather than written thin.
