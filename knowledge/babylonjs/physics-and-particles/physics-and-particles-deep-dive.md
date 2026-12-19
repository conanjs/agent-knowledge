---
schema: deep-dive/v1
topic: babylonjs/physics-and-particles
status: verified
applies-to: ["Babylon.js 9 (official docs read 2026-12-16; source files at tag 9.40.0)", "@babylonjs/havok 1.3.14"]
last-verified: 2026-12-16
last-updated: 2026-12-16
synthesized-into:
  - { path: babylonjs/physics-and-particles/havok-physics.md, on: 2026-12-16 }
  - { path: babylonjs/physics-and-particles/physics-reference.md, on: 2026-12-16 }
  - { path: babylonjs/physics-and-particles/particle-systems.md, on: 2026-12-16 }
tags: [babylonjs, physics, havok, webassembly, rigid-body, collision-events, triggers, particles, gpu-particles, solid-particle-system, node-particle-editor]
ranked-sources: true
---

# Babylon.js physics (V2 with Havok) and particle systems

## Summary
**TL;DR:** Babylon.js has two physics architectures; the docs strongly recommend V2, and V2 has a plugin for one engine, Havok, which needs to be enabled before use ✅[^phys-overview]. In V2 a body (`PhysicsBody`: motion type, mass) is separate from its collision shape (`PhysicsShape`, which carries the friction and restitution material), and the `PhysicsAggregate` helper creates all three for you (§2.1). Particles come in three kinds, based on sprites (`ParticleSystem`, with `GPUParticleSystem` as its WebGL2 variant), meshes (the solid particle system, SPS) and points ✅[^particles].
**Use this when:** setting up Havok in a Babylon.js 9 app, choosing a motion type, shape or aggregate, wiring collision or trigger events, moving a physics body by hand, migrating from the V1 `PhysicsImpostor` API, or choosing between `ParticleSystem`, `GPUParticleSystem` and the SPS and tuning them.
**Depth:** Physics V2 objects and how they relate, Havok initialisation, the body life cycle (sleep, pre-step, mass properties, disposal), what the aggregate does, collision and trigger events and filtering, the enums at tag 9.40.0, the documented physics performance tips, V1 to V2 migration; particle life cycle, emitter types, GPU particle limits, SPS update and visibility tuning, the Node Particle Editor entry point. Not covered: constraints beyond their enums, raycast, shape cast, the character controller, sub-emitters (beyond the GPU limit), `ParticleHelper` and particle sets, the SPS build calls, the points cloud system.

## 1. Mental model

**The problem.** A physics engine is a third-party program plugged into Babylon.js; it emulates real-life interactions between objects, which can be meshes, solid particles of the SPS, or some cameras ✅[^phys-overview]. The simulation processes all bodies, makes them behave in a physically realistic way, then updates each body's `TransformNode` to match; collision detection uses a shape that is usually simpler than the render meshes, to keep the calculation small ✅[^rigid].

**The thesis of V2.** V2 separates collision shapes from physical bodies, so one shape can be used by numerous bodies, which the docs say gives a lower memory footprint ✅[^phys-overview].

**Analogy.** A body is an actor: it has a weight and a speed. A shape is the actor's hit box, simpler than the costume the camera sees. A material is the fabric of the hit box: how much it grips (friction) and how much it bounces (restitution). An aggregate is a costume shop that fits all three in one visit. On the particle side, `ParticleSystem` is a hose of camera-facing sprites with many knobs; the SPS is a bag of small meshes glued into one mesh that you animate yourself.

**Scope.** Babylon.js 9, the docs as served on 2026-12-16 and the source at tag 9.40.0; Havok as `@babylonjs/havok` 1.3.14. V1 appears only as the starting point of a migration.

## 2. Concept architecture

### 2.1 Physics objects
- **`PhysicsBody`** represents an object in the simulation and can be associated with a `TransformNode`; **`PhysicsShape`** is its collision geometry, which several bodies can reuse and without which a body cannot collide; **`PhysicsMaterial`** holds a shape's friction and restitution (and density, usable to calculate mass properties); **`PhysicsConstraint`** links two bodies together in some manner ✅[^rigid].
- **`PhysicsAggregate`** is a helper that creates all mandatory physics objects (body, shape and material); it works like the V1 impostors and is less efficient than handling bodies and shapes independently, but good enough for prototyping or a small number of objects ✅[^aggregate-ts].
- **`HavokPlugin`** wraps the initialised Havok engine and is passed to `scene.enablePhysics` (§3.1).

**Motion types** (`PhysicsMotionType`): STATIC bodies never move but still affect other bodies (terrain, fixed objects); DYNAMIC bodies move, take forces and velocity changes, and have their position updated after each step; ANIMATED bodies move by their velocity but are not affected by other bodies, while still pushing dynamic bodies out of the way and pulling on constraints, as an elevator that must always reach the correct floor ✅[^rigid].

**Collision versus trigger.** A collision either causes a physical response or not; the ones without a response are trigger collisions, and both are reported through the Observable system ✅[^collisions].

### 2.2 Particle objects

| Part | What it is |
|---|---|
| `ParticleSystem` | Created with a name and a capacity, the maximum number of particles alive at the same time; particles emit at a rate, move, and last a set lifetime before they are recycled. Its emitter (a mesh, an abstract mesh or a `Vector3`) is the base position, and the emitter shape sets the region particles emit from ✅[^ps-intro] |
| Emitter types | Since 3.2: Point, Box, Sphere, Hemisphere, Cylinder, Cone, Mesh and Custom ✅[^emitters] |
| `GPUParticleSystem` | Uses the WebGL2 transform feedback buffer so the GPU does both animation and rendering, where regular particles animate on the CPU ✅[^gpu] |
| Solid particle system (SPS) | A cloud of particles made from one or more base meshes; the result is a single mesh that needs a single draw call per frame, and you implement the behaviour of each particle yourself ✅[^sps] |
| Node Particle Editor (NPE) | Since v8.14, a graph editor whose blocks define creation, update and rendering logic; it produces a `NodeParticleSystemSet` ✅[^particles] |

## 3. How it works

### 3.1 Starting Havok
1. Havok for the web is a WebAssembly build, shipped as the npm package `@babylonjs/havok` and on the Babylon CDN; it requires WebAssembly SIMD, which iOS below 16.4 does not support ✅[^havok-doc].
2. The engine must be initialised before Babylon.js can use it: you call the function the package exports (`HavokPhysics()`), which initialises the wasm file and returns the object used to build the plugin ✅[^havok-doc].
3. That function returns a promise; the awaited object goes in as the second argument of `HavokPlugin`, and the plugin goes to `scene.enablePhysics`; the README passes `undefined` for the plugin's first argument and for the gravity, "or the value that fits your usecase" ✅[^havok-readme].
4. The plugin first looks for an initialised instance in the `HK` global variable and uses the instance passed to the constructor only when `HK` is not set; the playgrounds use `HK`, but for a project you fully control the docs recommend passing the instance instead of polluting the global namespace ✅[^havok-doc].

### 3.2 A body's life cycle
- **Creation.** `new PhysicsBody(transformNode, motionType, startsAsleep, scene)`: the source documents `startsAsleep` as "not a guarantee" with a default of `false`, and advises that the node have no parent, for better performance ✅[^body-ts].
- **Node set-up.** The constructor creates a `rotationQuaternion` from the node's Euler `rotation` when the node has none, and turns off the physics-to-node sync for STATIC bodies ("only dynamic and animated body needs sync") ✅[^body-ts].
- **Sleep.** A sleeping body's calculations are skipped until the engine needs it to collide or a force is applied; a nearby awake body can wake it, so the docs say to use sleep only as a performance aid, and the engine also puts resting bodies to sleep by itself ✅[^rigid].
- **Pre-step (node to body).** The pre-step copies the node's translation and orientation into the body; `disablePreStep` is true by default "for maximum performance", and setting it to `false` switches the body to `PhysicsPrestepType.TELEPORT` ✅[^body-ts].
- **Mass properties.** They are mass, center of mass, inertia and inertia orientation; Havok can derive them from the shape, so supplying only the mass is common ✅[^rigid].
- **Disposal.** Disposing the node disposes its body, but not the shape, since other bodies may use it ✅[^rigid].

### 3.3 What `PhysicsAggregate` does
1. It fills defaults (mass 0, friction 0.2, restitution 0.2, `startAsleep` false), creates a STATIC body for a mass of 0 and a DYNAMIC one otherwise, builds the material from friction and restitution, attaches the shape to the body and the material to the shape, and calls `setMassProperties` with the mass only ✅[^aggregate-ts].
2. For MESH, CONVEX_HULL and HEIGHTFIELD it needs a mesh with vertices (the node itself or `options.mesh`) and otherwise throws; for a sphere under non-uniform scaling it logs a warning and uses half the biggest bounding-box extent as the radius; it disposes itself when its `TransformNode` is disposed ✅[^aggregate-ts].

### 3.4 Collision and trigger events
1. A body must first enable its callbacks, `setCollisionCallbackEnabled` for the started and continued events and `setCollisionEndedCallbackEnabled` for the ended event, before you observe `getCollisionObservable` or `getCollisionEndedObservable` on it; the world-wide `plugin.onCollisionObservable` is the alternative, which requires filtering for the right body but which the docs call more performant ✅[^collisions].
2. A trigger is a shape with `isTrigger` set to true plus a body for that shape; triggers have no body-specific callback, only the world-wide one (`plugin.onTriggerCollisionObservable`) ✅[^collisions].
3. Filtering: two shapes collide only when `shapeA.filterMembershipMask & shapeB.filterCollideMask` is non-zero, and the engine also runs the same test with the shapes swapped ✅[^collisions].
4. Every event carries `collider`, `collidedAgainst` and the event type; a collision event adds the world `point`, the penetration `distance`, the solver's `impulse` and the world `normal` ✅[^plugin-ts].

### 3.5 Particle life cycles
- **CPU system.** `stop()` ends emission while live particles last until their lifetime ends, and `stop()` then `reset()` also clears them; `start(3000)` or `startDelay = 3000` delays the start, in milliseconds; `preWarmCycles` (default 0) must be set before starting, `preWarmStepOffset` (default 1) multiplies the time step, and a time step larger than a particle's lifetime introduces issues ✅[^ps-intro].
- **GPU system.** `stop()` stops new particles, but particles are still rendered; to stop the system completely you call `dispose()` ✅[^gpu].
- **SPS.** Any SPS animation calls `setParticles()` on every render frame, and its `updateParticle()` function is often called each frame for each particle ✅[^sps-opt].

## 4. Worked examples

**A falling sphere with Havok** (from the docs' Havok page): a sphere of diameter 2 at y = 4 and a 10 x 10 ground, gravity `(0, -9.8, 0)`, a sphere aggregate with mass 1 and restitution 0.75 (its size found automatically), and a static box aggregate with mass 0 ✅[^havok-doc].

```javascript
const havokInstance = await HavokPhysics();
const hk = new BABYLON.HavokPlugin(true, havokInstance);
scene.enablePhysics(new BABYLON.Vector3(0, -9.8, 0), hk);
const sphereAggregate = new BABYLON.PhysicsAggregate(sphere, BABYLON.PhysicsShapeType.SPHERE, { mass: 1, restitution: 0.75 }, scene);
const groundAggregate = new BABYLON.PhysicsAggregate(ground, BABYLON.PhysicsShapeType.BOX, { mass: 0 }, scene);
```

**Teleporting a body for one frame**: set `disablePreStep = false`, set the node's position to `(1, 2, 3)`, and set `disablePreStep = true` again in `scene.onAfterRenderObservable.addOnce(...)` ✅[^perf].

```javascript
body.disablePreStep = false;
body.transformNode.position.set(1, 2, 3);
scene.onAfterRenderObservable.addOnce(() => { body.disablePreStep = true; });
```

**V1 to V2 with an aggregate**: `new PhysicsImpostor(sphere, PhysicsImpostor.SphereImpostor, { mass: 1, friction: 0.2, restitution: 0.3 }, scene)` becomes `new PhysicsAggregate(sphere, PhysicsShapeType.SPHERE, { mass: 1, friction: 0.2, restitution: 0.3 }, scene)` ✅[^migrate].

**V1 to V2 without an aggregate**: a `PhysicsShapeSphere` at `(0, 0, 0)` with radius 1, a DYNAMIC `PhysicsBody` created with `false` as its third argument, the material `{ friction: 0.2, restitution: 0.3 }` on the shape, the shape on the body, then `setMassProperties({ mass: 1 })` ✅[^migrate].

**One million GPU particles**: `new GPUParticleSystem("particles", { capacity: 1000000, randomTextureSize: 4096 }, scene)`; `activeParticleCount` limits the active particles when you want to limit GPU usage ✅[^gpu].

**A 10,000-particle SPS updated over three frames**: `setParticles(0, 3300, false)`, then `setParticles(3301, 6600, false)`, then `setParticles(6601, 9999, true)`, which also updates the mesh ✅[^sps-opt].

**Garbage in an SPS update**: with 30,000 particles, a `new Vector3` plus `velocity.add(accel)` inside `updateParticle` creates two objects per call, 60,000 over the update; the fix declares `accel` outside and calls `particle.velocity.addInPlace(accel)` ✅[^sps-opt].

**Loading an NPE design**: `await NodeParticleSystemSet.ParseFromSnippetAsync("#8O4BJ2")`, then `await npe.buildAsync(scene)`, then `particleSystemSet.start()` ✅[^ps-intro].

## 5. Reference & invariants

### 5.1 Enums at tag 9.40.0
The values below are as `IPhysicsEnginePlugin.ts` declares them at tag 9.40.0, in declaration order ✅[^plugin-ts].

| Enum | Values |
|---|---|
| `PhysicsMotionType` | `STATIC`, `ANIMATED`, `DYNAMIC` |
| `PhysicsShapeType` | `SPHERE`, `CAPSULE`, `CYLINDER`, `BOX`, `CONVEX_HULL`, `CONTAINER`, `MESH`, `HEIGHTFIELD` |
| `PhysicsPrestepType` | `DISABLED`, `TELEPORT`, `ACTION`: how a change to the node's position or rotation is handled |
| `PhysicsEventType` | `COLLISION_STARTED`, `COLLISION_CONTINUED`, `COLLISION_FINISHED`, `TRIGGER_ENTERED`, `TRIGGER_EXITED` |
| `PhysicsConstraintType` | `BALL_AND_SOCKET = 1` (pivots lined up, no rotation limit), `DISTANCE = 2`, `HINGE = 3` (one angular axis free), `SLIDER = 4`, `LOCK = 5` (no relative movement), `PRISMATIC = 6` (rotations locked, translation along one axis), `SIX_DOF = 7` (no limits until you add them) |
| `PhysicsConstraintMotorType` | `NONE`, `VELOCITY`, `POSITION` |

**Shape types in words**: CAPSULE is a cylinder with a half sphere at top and bottom; CONVEX_HULL is the smallest convex shape containing the points; MESH is the mesh used for rendering or a simpler version; CONTAINER holds other shapes; HEIGHTFIELD is a 2D surface with height data ✅[^rigid].

### 5.2 Values and units
- **Mass** is in kilograms, and 0 means infinite mass; **center of mass** is in local space; **inertia** holds the principal moments for a unit mass, and 0 on an axis means infinite inertia about that axis; the engine computes any of these you leave out ✅[^plugin-ts].
- **Friction and restitution** are non-negative, usually between 0 and 1 ✅[^rigid].
- **`PhysicsAggregate` options**: `mass` is required; `friction`, `restitution`, `radius`, `pointA`, `pointB`, `extents`, `rotation`, `center`, `mesh`, `startAsleep` and `isTriggerShape` are optional ✅[^aggregate-ts].
- **`setParticles(start, stop, update)`** defaults to `0`, `nbParticles - 1` (inclusive) and `true` (force the mesh vertex buffer update); a larger `stop` is clamped to `nbParticles - 1` ✅[^sps-opt].
- **SPS flags**: `computeParticleRotation`, `computeParticleTexture` and `computeParticleColor` default to `true`, `computeParticleVertex` (which calls `updateParticleVertex()`) to `false` ✅[^sps-manage].
- **Emitter factories** on a particle system: `createPointEmitter(direction1, direction2)`, `createBoxEmitter(direction1, direction2, minEmitBox, maxEmitBox)`, `createSphereEmitter(radius)`, `createHemisphericEmitter(radius)`, `createCylinderEmitter(radius, height, radiusRange, directionRandomizer)`, and `createConeEmitter(radius, angle)` with the angle in radians, the axis along Y and the vertex at the bottom; `new MeshParticleEmitter(mesh)` emits from a mesh's surface ✅[^emitters].

### 5.3 Rules
- When physics drives thin instances set with `thinInstanceSetBuffer`, you "have to set the last argument to false" so the buffers are not static; different scales per thin instance and a transform on the instanced mesh itself are not supported ✅[^rigid].
- The Babylon CDN "should not be used in production"; serve the packages from your own CDN ✅[^havok-doc].
- `GPUParticleSystem.IsSupported` tells whether GPU particles can be used; GPU particles do not support `ManualEmitCount`, `disposeOnStop`, two values per gradient, emit rate gradients, start size gradients, the mesh emitter, or sub emitters ✅[^gpu].
- Keep collision observables simple: they can run as often as every frame, and the simulation waits for them to finish ✅[^perf].
- Reuse objects: reset bodies to a default state instead of disposing and recreating them, and share one `PhysicsShape` among bodies of the same shape ✅[^perf].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Physics

**The collision-ended event is `COLLISION_FINISHED`.** One sentence of the collision-events page calls it `COLLISION_ENDED`, but the same page's list says `COLLISION_FINISHED` ✅[^collisions], and so does the `PhysicsEventType` enum at tag 9.40.0 ✅[^plugin-ts]. Both are Rank 1; the source code settles it, so compare event types against `COLLISION_FINISHED`.

**Misconception: the third `PhysicsBody` argument makes the body a sensor.** A tutorial page says the third argument decides whether the body starts as a trigger volume ✅[^abratabia]. That is wrong: the third argument is `startsAsleep`, whether the body should start in a sleeping state ✅[^body-ts]. The harm: passing `true` for a "trigger zone" gives an ordinary body that starts asleep, not a trigger. Do instead: set `isTrigger = true` on the shape (or `isTriggerShape` on an aggregate) and create a body for it (§3.4).

**Misconception: trigger zones report through the body's collision observable.** The same page says to listen to the sensor body's collision observable ✅[^abratabia]. That is wrong: triggers have no body-specific callback, only the world-wide `plugin.onTriggerCollisionObservable` ✅[^collisions]. The harm: an observer on the body is not where trigger events are delivered. Do instead: observe `onTriggerCollisionObservable` and filter on `collider` or `collidedAgainst`.

**Misconception: `body.getCollisionObservable().add(...)` is enough.** The page subscribes to the body's observable without enabling anything ✅[^abratabia]. That is wrong: `setCollisionCallbackEnabled(true)` is what makes the body's collisions raise an event and notify the observable, and `setCollisionEndedCallbackEnabled(true)` does the same for the ended event ✅[^body-ts]. The harm: without the call the observer is not notified. Do instead: enable the callback before subscribing.

**Misconception: the filter property is `filterMembership`.** The page names the masks `filterMembership` and `filterCollideMask` ✅[^abratabia]. The official names are `filterMembershipMask` and `filterCollideMask` ✅[^collisions]. No saved page states what setting the shorter name does; use the documented names.

**Misconception: Babylon.js syncs mesh and body both ways every frame.** The page says the plugin synchronises mesh transforms with body states each frame, with no condition ✅[^abratabia]. Only the body-to-node direction is automatic, and not for STATIC bodies; the node-to-body pre-step is disabled by default for performance ✅[^body-ts]. The harm: by default, changing the properties of the node associated with a body has no effect ✅[^perf]. Do instead: the one-frame `disablePreStep` toggle (§4).

**Two claims left unconfirmed.** The same page says the first `HavokPlugin` argument enables debug rendering and that Havok averages friction and takes the maximum restitution when two materials meet ✅[^abratabia]. No saved official page states either rule (the README passes `undefined` for that argument, §3.1), so do not rely on them.

**Toggling the pre-step.** Forum users advise turning the pre-step on right before changing the node and, for a one-time change, off again a frame or so later; one poster found that turning it off in an observer could run before the node was updated; and a reply says `disablePreStep` was introduced to disable unnecessary updates, in particular for heavily instanced meshes, so toggling it for a few objects may not make a huge difference but makes code more complex ✅[^forum-prestep]. The toggle may or may not let the body enter sleep mode, depending on the engine ✅[^perf].

**Mesh shapes.** Avoid using the whole mesh as a collision shape, especially a very high-poly one; use compounds or convex hull shapes instead ✅[^perf]. For triggers, a forum thread of January 2024 reports that a trigger built with `PhysicsShapeMesh` did not fire while a `PhysicsShapeSphere` of the same diameter did; the developer's reply ("my fault") ties it to adding trigger filtering to raycasts, names no fixed version, and adds that mesh triggers cost more CPU than simple shapes and detect only overlap with the mesh surface, so a body wholly inside a mesh sphere raises no trigger event ✅[^forum-trigger].

**Parents and local space.** An aggregate with a non-zero mass on a node that has a parent and thin instances logs that "Babylon physics currently works in local space so unexpected issues may occur" ✅[^aggregate-ts].

**Sleep is not a guarantee.** Do not build behaviour that depends on a body staying asleep (§3.2).

**Havok's wasm under Vite.** A project's pull request reports that `@babylonjs/havok` already contains `new URL("HavokPhysics.wasm", import.meta.url)`, so a Vite build emits a hashed wasm, and a `locateFile` pointing at a copy in `public/` left two 2 MB wasm files in `dist`, only one used; in dev mode, pre-bundling into `node_modules/.vite/deps` changes `import.meta.url` so the wasm is not found, and `optimizeDeps.exclude: ["@babylonjs/havok"]` makes dev load it from the package's own location ✅[^vite-pr].

### 6.2 Particles

**GPU fallback and capacity.** The particles overview says a `GPUParticleSystem` falls back to `ParticleSystem` automatically when WebGL2 is not available ✅[^particles]. The GPU page adds that the CPU cannot animate as many particles as the GPU, so you will probably have to reduce the capacity when not using the GPU system ✅[^gpu].

**An SPS that vanishes at once.** When particles are animated without updating the SPS mesh's world matrix, its bounding box can stay much smaller than the space the particles occupy, and once that box leaves the frustum the whole SPS is culled. The fixes: `isAlwaysVisible` for an SPS spread around the camera (it does not recompute the box, so picking or collisions still need `refreshVisibleSize()` at least once); `refreshVisibleSize()` once the SPS reaches its limits, not every frame, since it iterates over every vertex; `setVisibilityBox(size)` for known limits; `computeBoundingBox` (and `autoUpdateSubMeshes` with several materials) when the evolution is unknown ✅[^sps-vis].

**`isInFrustum()` does not cull SPS particles.** All SPS particles are always passed to the GPU; the test has its own CPU cost and only pays off to skip expensive per-particle work, such as with `computeParticleVertex` ✅[^sps-vis].

**Turning off unused SPS features.** Setting unused `computeParticle*` flags to `false` saves their updates, and the flags affect only `setParticles()`: turning `computeParticleColor` off after the first call keeps the colours set in `initParticles()` and skips later colour updates; to free an SPS's memory, call `SPS.dispose()` and set the reference to `null` ✅[^sps-manage].

## References
- [Physics](https://doc.babylonjs.com/features/featuresDeepDive/physics) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: the V1/V2 split, the recommendation of V2, Havok as the one V2 plugin, shapes shared by bodies. [^phys-overview]
- [Physics V2 core concepts](https://doc.babylonjs.com/features/featuresDeepDive/physics/rigidBodies) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: body, shape, material, constraint, motion types, sleep, mass properties, shape types, thin instances, disposal. [^rigid]
- [Using Havok and the Havok Plugin](https://doc.babylonjs.com/features/featuresDeepDive/physics/havokPlugin) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: the package and CDN, SIMD, initialisation, the `HK` global, the falling-sphere example, the CDN warning. [^havok-doc]
- [Havok for the Web (README of @babylonjs/havok 1.3.14)](https://unpkg.com/@babylonjs/havok@1.3.14/README.md) — Babylon.js team, 2026 (version 1.3.14). Rank 1. Backs: `HavokPhysics()` returns a promise, the plugin's arguments. [^havok-readme]
- [IPhysicsEnginePlugin.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Physics/v2/IPhysicsEnginePlugin.ts) — Babylon.js source, 2026. Rank 1. Backs: the enums, the event payload, mass property units. [^plugin-ts]
- [physicsBody.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Physics/v2/physicsBody.ts) — Babylon.js source, 2026. Rank 1. Backs: constructor parameters and defaults, sync for STATIC bodies, `disablePreStep`, collision callback switches. [^body-ts]
- [physicsAggregate.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Physics/v2/physicsAggregate.ts) — Babylon.js source, 2026. Rank 1. Backs: what the aggregate creates, its defaults and options, its errors and warnings. [^aggregate-ts]
- [Collision Events (docs Markdown at commit c64b40b)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/physics/v2/collisionEvents.md) — Babylon.js Documentation, living. Rank 1. Backs: enabling callbacks, body and world-wide observables, triggers, filter masks. [^collisions]
- [Performance Tips](https://doc.babylonjs.com/features/featuresDeepDive/physics/perfTips) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: reuse, the pre-step default and toggle, simpler shapes, light collision observables. [^perf]
- [Migrate from Physics V1 (docs Markdown at commit c64b40b)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/physics/v2/migrateFromV1.md) — Babylon.js Documentation, living. Rank 1. Backs: both migration paths. [^migrate]
- [Particles](https://doc.babylonjs.com/features/featuresDeepDive/particles) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: the three particle kinds, the GPU fallback, the NPE. [^particles]
- [Particle System Intro](https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/particle_system_intro) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: capacity, emitter, stop/reset, delayed start, pre-warming, loading an NPE set. [^ps-intro]
- [Shape Emitters](https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/shape_emitters) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: emitter types and factories. [^emitters]
- [GPU Particles](https://doc.babylonjs.com/features/featuresDeepDive/particles/particle_system/gpu_particles) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: transform feedback, `IsSupported`, capacity, `stop()` versus `dispose()`, unsupported features. [^gpu]
- [Solid Particle System](https://doc.babylonjs.com/features/featuresDeepDive/particles/solid_particle_system) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: what an SPS is. [^sps]
- [Optimizing Solid Particle Systems](https://doc.babylonjs.com/features/featuresDeepDive/particles/solid_particle_system/optimize_sps) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: `setParticles` ranges, the three-frame example, avoiding garbage. [^sps-opt]
- [Managing The Solid Particle System (docs Markdown at commit c64b40b)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/particles/solid_particle_system/manage_sps.md) — Babylon.js Documentation, living. Rank 1. Backs: the `computeParticle*` flags, disposal. [^sps-manage]
- [Troubleshooting Solid Particle System Visibility Issues (docs Markdown at commit c64b40b)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/particles/solid_particle_system/sps_visibility.md) — Babylon.js Documentation, living. Rank 1. Backs: bounding-box culling and its fixes, `isInFrustum`. [^sps-vis]
- [Moving meshes manually with physics enabled](https://forum.babylonjs.com/t/moving-meshes-manually-with-physics-enabled/51351) — Babylon.js forum, 2024. Rank 6. Backs: the pre-step toggle advice, its timing bug, the reply on its purpose. [^forum-prestep]
- [Using meshes to trigger collision events](https://forum.babylonjs.com/t/using-meshes-to-trigger-collision-events/46965) — Babylon.js forum, 2024. Rank 6. Backs: the mesh-trigger regression, surface-only mesh triggers. [^forum-trigger]
- [perf: Havok wasm 只留一份 (pull request #2, tyler4400/merge-models)](https://github.com/tyler4400/merge-models/pull/2) — GitHub pull request, 2026. Rank 6. Backs: the Vite wasm duplication and dev-mode path. [^vite-pr]
- [Havok Physics in Babylon.js](https://www.abratabia.com/game-physics/havok.php) — abratabia.com, 2026. Rank 6. Backs: the misconceptions quoted in §6.1 (as claims to refute, not as facts). [^abratabia]

## Related
- `knowledge/javascript/browser/css-and-javascript-animation.md` — `requestAnimationFrame` and time-based animation in the browser.
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` — performance problem classes for web clients.
- `knowledge/threejs/` — the Three.js topic (another research session).
- Other runs of `knowledge/babylonjs/`: engine and scene, meshes and cameras, materials and lighting, assets and animation.
