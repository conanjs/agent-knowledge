---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/physics-and-particles
status: verified
applies-to: ["Babylon.js 9 (official docs read 2026-12-16; source files at tag 9.40.0)", "@babylonjs/havok 1.3.14"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/physics-and-particles/physics-and-particles-deep-dive.md]
tags: [babylonjs, physics, havok, webassembly, rigid-body, physics-aggregate, collision-events, triggers, prestep, migration]
ranked-sources: true
---

# Havok physics in Babylon.js (Physics V2)

## Summary
**TL;DR:** Babylon.js 9 has two physics architectures; the docs strongly recommend V2 (version 2), whose one engine plugin is Havok, and Havok needs to be enabled before use ✅[^phys-overview]. In V2 a body (`PhysicsBody`: motion type, mass) is separate from its collision shape (`PhysicsShape`), and the shape carries the friction and restitution material ✅[^rigid]; `PhysicsAggregate` creates body, shape and material in one call ✅[^aggregate-ts]. By default, changing the node of a body has no effect on the body, because the node-to-body pre-step is disabled for performance ✅[^perf].
**Use this when:** setting up Havok in a Babylon.js 9 app, choosing a motion type, a shape or an aggregate, wiring collision or trigger events, moving a physics body by hand, or migrating from the V1 (version 1) `PhysicsImpostor` API (application programming interface).
**Not this doc:** enum values, units and aggregate options → `babylonjs/physics-and-particles/physics-reference.md`; particle systems → `babylonjs/physics-and-particles/particle-systems.md`; the full investigation with every source → `babylonjs/physics-and-particles/physics-and-particles-deep-dive.md`.

## Problem
Physics V2 code fails quietly when it is written with the wrong picture in mind:
- Moving a mesh by setting its `position` does not move its physics body: with default settings the change has no effect ✅[^perf].
- An observer added to `body.getCollisionObservable()` is not notified until `setCollisionCallbackEnabled(true)` is called on the body ✅[^body-ts].
- A trigger volume has no body-specific callback at all; its events arrive only on the plugin's world-wide observable ✅[^collisions].
- Havok is a WebAssembly (wasm) module that must be initialised before Babylon.js can use it ✅[^havok-doc], and `HavokPhysics()` returns a promise ✅[^havok-readme], so the plugin is built only after an `await`.

## Mental model
**Analogy:** a body is an actor with a weight and a speed. A shape is the actor's hit box, simpler than the costume the camera sees. The material is the fabric of the hit box: how much it grips (friction) and how much it bounces (restitution). An aggregate is a costume shop that fits all three in one visit. The engine moves the actor and then moves the costume to match; moving the costume by hand does not move the actor unless you open the door for it (the pre-step).

**Artifact:** the objects and the two directions of sync.

```text
HavokPhysics()  ──await──▶ havokInstance ──▶ new HavokPlugin(_, havokInstance) ──▶ scene.enablePhysics(gravity, plugin)

TransformNode (mesh) ◀── sync after each step (DYNAMIC, ANIMATED; not STATIC) ── PhysicsBody { motionType, mass }
TransformNode (mesh) ── pre-step (disablePreStep = true by default: off) ──────▶ PhysicsBody
                                                                                   │ body.shape
                                                                       PhysicsShape { isTrigger, filter masks }
                                                                                   │ shape.material
                                                                       PhysicsMaterial { friction, restitution }
```

## How it works

### Four objects and three motion types
- **`PhysicsBody`** represents an object in the simulation and can be associated with a `TransformNode`; the simulation processes all bodies, attempts to make them behave in a physically realistic manner, then updates the `TransformNode` to match the body ✅[^rigid].
- **`PhysicsShape`** is the collision geometry, usually simpler than the render meshes; several bodies can reuse one shape, and a body needs a shape to collide ✅[^rigid]. V2 separates shapes from bodies so that one shape can be used by numerous bodies ✅[^phys-overview].
- **`PhysicsMaterial`** holds a shape's friction and restitution, plus density, which can be used to calculate mass properties ✅[^rigid].
- **`PhysicsConstraint`** links two bodies and restricts their movement ✅[^rigid].

A body's motion type decides how it moves ✅[^rigid]:
- **STATIC:** never moves, but still affects other bodies; for terrain and fixed objects.
- **DYNAMIC:** moves, takes forces and velocity changes, and has its position updated after each step.
- **ANIMATED:** moves by its velocity but is not affected by other bodies, while it still pushes dynamic bodies out of the way and pulls on constraints, like an elevator that must reach the correct floor.

### Starting Havok
Four actors take part:
- **The `@babylonjs/havok` package** — its job: load and initialise the Havok wasm, via the `HavokPhysics()` function it exports.
- **`HavokPlugin`** — its job: wrap the initialised engine for Babylon.js, via its constructor.
- **The scene** — its job: run the physics engine, via `scene.enablePhysics(gravity, plugin)`.
- **Bodies and aggregates** — their job: put objects into the simulation, via their constructors, which need a scene with physics enabled.

1. **Package:** Havok for the web is a wasm build, shipped as the npm package `@babylonjs/havok` and on the Babylon CDN (content delivery network); it requires WebAssembly SIMD (single instruction, multiple data), which iOS below 16.4 does not support ✅[^havok-doc].
2. **Your code → package:** calling `HavokPhysics()` initialises the wasm file and returns the object used to build the plugin ✅[^havok-doc]; it returns a promise, so you `await` it (or use `then`) ✅[^havok-readme].
3. **Your code → plugin → scene:** the awaited object is the second argument of `HavokPlugin`, and the plugin goes to `scene.enablePhysics`; the README passes `undefined` for the plugin's first argument and for the gravity, "or the value that fits your usecase" ✅[^havok-readme].
4. **Plugin:** it first looks for an initialised instance in the `HK` global variable and uses the instance passed to the constructor only when `HK` is not set; the playgrounds use `HK`, but for a project you fully control the docs recommend passing the instance rather than polluting the global namespace ✅[^havok-doc].
5. **Body constructor:** `new PhysicsBody(...)` throws when the scene has no physics engine, when the plugin is not version 2, or when no plugin is available ✅[^body-ts].

### A body's life cycle
- **Creation.** `new PhysicsBody(transformNode, motionType, startsAsleep, scene)`; the source documents `startsAsleep` as "not a guarantee", with a default of `false`, and advises that the node have no parent, for better performance ✅[^body-ts].
- **Node set-up.** The constructor creates a `rotationQuaternion` from the node's Euler `rotation` when the node has none, and turns off the physics-to-node sync for STATIC bodies ("only dynamic and animated body needs sync") ✅[^body-ts].
- **Sleep.** A sleeping body's calculations are skipped until the engine needs it to collide or a force is applied; a nearby awake body can wake it, so the docs say to use sleep only as a performance aid; the engine also puts bodies at rest to sleep by itself ✅[^rigid].
- **Pre-step (node to body).** The pre-step copies the node's translation and orientation into the body; `disablePreStep` is `true` by default "for maximum performance", and setting it to `false` switches the body to `PhysicsPrestepType.TELEPORT` ✅[^body-ts].
- **Mass properties.** They are mass, center of mass, inertia and inertia orientation; Havok can derive them from the shape, so supplying only the mass is common ✅[^rigid].
- **Disposal.** Disposing the node disposes its body, but not the shape, since other bodies may use it ✅[^rigid].

### What `PhysicsAggregate` does
`PhysicsAggregate` is a helper that creates all mandatory physics objects, works like the V1 impostors, and is less efficient than handling bodies and shapes yourself, but good enough for prototyping or a small number of objects ✅[^aggregate-ts]. Its constructor, at tag 9.40.0 ✅[^aggregate-ts]:
1. Fills defaults: mass 0, friction 0.2, restitution 0.2, `startAsleep` false.
2. Creates a STATIC body when the mass is 0 and a DYNAMIC body otherwise.
3. Sizes the shape from the node's bounding box for options you did not give, creates the shape (or uses a `PhysicsShape` you passed), and sets `isTrigger` when `isTriggerShape` is set.
4. Builds the material from friction and restitution, attaches the shape to the body and the material to the shape, and calls `setMassProperties` with the mass only.
5. Subscribes to the node's dispose event, so the aggregate disposes itself with its `TransformNode`.

### Collision and trigger events
1. **Enable.** A body first enables its callbacks: `setCollisionCallbackEnabled` for the started and continued events, `setCollisionEndedCallbackEnabled` for the ended event ✅[^collisions].
2. **Observe.** Either on the body (`getCollisionObservable`, `getCollisionEndedObservable`) or world-wide on the plugin (`plugin.onCollisionObservable`), which requires filtering for the right body but which the docs call more performant ✅[^collisions].
3. **Triggers.** A trigger is a shape with `isTrigger = true` plus a body for that shape; triggers have no body-specific callback, only `plugin.onTriggerCollisionObservable` ✅[^collisions].
4. **Filter.** Two shapes do not collide when `shapeA.filterMembershipMask & shapeB.filterCollideMask` is zero, and the engine also runs the same test with the shapes swapped ✅[^collisions].
5. **Payload.** Every event carries `collider`, `collidedAgainst` and the event type; a collision event adds the world `point`, the penetration `distance`, the solver's `impulse` and the world `normal` ✅[^plugin-ts].

### What the performance tips say
- Reuse objects: reset bodies to a default state instead of disposing and recreating them, and share one `PhysicsShape` among bodies of the same shape ✅[^perf].
- Whenever possible, do not use the entire mesh as a collision shape, especially a very high-poly one; try compounds or convex hull shapes instead ✅[^perf].
- Keep collision observables simple: they can run as often as every frame, and the simulation waits for them to finish ✅[^perf].

## Worked example
A ball dropped on a floor, then put back for the next throw, as in the docs' bowling advice ✅[^perf]. The scene is the docs' Havok example: a sphere of diameter 2 at y = 4 over a 10 × 10 ground, gravity `(0, -9.8, 0)`, a sphere aggregate with mass 1 and restitution 0.75, and a box aggregate with mass 0 for the ground ✅[^havok-doc].

```javascript
const hk = new HavokPlugin(undefined, await HavokPhysics());
scene.enablePhysics(new Vector3(0, -9.8, 0), hk);
const ball = new PhysicsAggregate(sphere, PhysicsShapeType.SPHERE, { mass: 1, restitution: 0.75 }, scene);
new PhysicsAggregate(ground, PhysicsShapeType.BOX, { mass: 0 }, scene);
// later: put the ball back without recreating it
ball.body.disablePreStep = false;
ball.transformNode.position.set(0, 4, 0);
scene.onAfterRenderObservable.addOnce(() => { ball.body.disablePreStep = true; });
```

| Step | What the code does | Result |
|---|---|---|
| Plugin | `await HavokPhysics()` resolves to the engine; it becomes the plugin's second argument ✅[^havok-readme] | Physics runs in the scene |
| Ball | mass 1 is not 0 ✅[^aggregate-ts] | DYNAMIC body; friction falls back to 0.2 ✅[^aggregate-ts] |
| Ball radius | no `radius` option and a uniform 2 × 2 × 2 bounding box ✅[^aggregate-ts] | radius = 2 / 2 = 1 |
| Ground | mass 0 ✅[^aggregate-ts] | STATIC body; never moves, still stops the ball ✅[^rigid] |
| Reset | `disablePreStep = false` for one frame ✅[^perf] | the new node position reaches the body; then the pre-step is off again |

The reset reuses the ball rather than disposing and recreating it ✅[^perf]. The docs give no observed output for this scene; the results above follow from the aggregate source and the docs' rules.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Setting `mesh.position` on a body's node with default settings | No effect on the body ✅[^perf] | The node-to-body pre-step is disabled by default ✅[^body-ts] |
| Toggling `disablePreStep` for one frame | May or may not let the body enter sleep mode, depending on the engine ✅[^perf] | The pre-step updates the body from the node |
| Turning the pre-step off again inside an observer | One forum poster found the observer could turn the pre-step off before the code updated the node; for a one-time change, forum advice is to turn it off again a frame or so later ✅[^forum-prestep] | Observer timing relative to your node update |
| Pre-step toggling for only a few objects | A forum reply says toggling it for a few objects may not make a huge difference and might make code more complex ✅[^forum-prestep] | The same reply says `disablePreStep` was introduced to disable unnecessary updates, in particular for heavily instanced meshes ✅[^forum-prestep] |
| `body.getCollisionObservable().add(...)` without enabling | The observer is not notified ✅[^body-ts] | `setCollisionCallbackEnabled(true)` is what makes the body's collisions raise events ✅[^body-ts] |
| Comparing an ended event with `"COLLISION_ENDED"` | Matches no `PhysicsEventType` value at tag 9.40.0 ✅[^plugin-ts] | One sentence of the collision-events page says `COLLISION_ENDED`, but its list says `COLLISION_FINISHED` ✅[^collisions], and so does the `PhysicsEventType` enum at tag 9.40.0 ✅[^plugin-ts] |
| Passing `true` as the third `PhysicsBody` argument to get a trigger zone | An ordinary body that starts asleep (not guaranteed), not a trigger ✅[^body-ts] | The argument is `startsAsleep`; a third-party tutorial calls it a sensor flag ✅[^abratabia]. Set `isTrigger` on the shape (or `isTriggerShape` on an aggregate) instead ✅[^collisions][^aggregate-ts] |
| Listening for a trigger on the trigger body's collision observable | Trigger events are not delivered there | Triggers have only the world-wide `onTriggerCollisionObservable` ✅[^collisions]; the same tutorial says otherwise ✅[^abratabia] |
| Naming the filter `filterMembership` | Not the documented property ✅[^collisions] | The tutorial uses that name ✅[^abratabia]; the docs name `filterMembershipMask` and `filterCollideMask` ✅[^collisions] |
| Assuming mesh and body sync both ways every frame | Only body-to-node is automatic, and not for STATIC bodies ✅[^body-ts] | The tutorial states two-way sync with no condition ✅[^abratabia] |
| Relying on the first `HavokPlugin` argument as "debug rendering", or on averaged friction and maximum restitution | Unconfirmed: the tutorial states both ✅[^abratabia]; the README passes `undefined` for that argument ✅[^havok-readme] | No official page cited here states either rule |
| Trigger shape built with `PhysicsShapeMesh` | A January 2024 forum thread reports it did not fire while a `PhysicsShapeSphere` of the same diameter did; the Havok developer's reply calls it a regression from adding trigger filtering to raycasts and names no fixed version ✅[^forum-trigger] | Mesh triggers also cost more CPU (central processing unit) time than simple shapes and detect only overlap with the mesh surface, so a body wholly inside a mesh sphere raises no trigger event ✅[^forum-trigger] |
| Aggregate of type MESH, CONVEX_HULL or HEIGHTFIELD on a node without vertices and no `options.mesh` | The constructor throws ✅[^aggregate-ts] | These shapes need a mesh with vertices |
| Sphere aggregate on a non-uniformly scaled node, no `radius` option | Logs a warning and uses half the biggest bounding-box extent as the radius ✅[^aggregate-ts] | With an explicit `radius` the option is used and nothing is logged ✅[^aggregate-ts] |
| Aggregate with non-zero mass on a node with a parent and thin instances | Logs "Babylon physics currently works in local space so unexpected issues may occur" ✅[^aggregate-ts] | Physics works in local space |
| Physics on thin instances | `thinInstanceSetBuffer` needs `false` as its last argument; different scales per thin instance and a transform on the instanced mesh are not supported ✅[^rigid] | Physics must be able to change the instance buffers |
| Device on iOS below 16.4 | WebAssembly SIMD, which Havok requires, is not supported there ✅[^havok-doc] | Havok for the web is a wasm build ✅[^havok-doc] |
| Loading Havok from the Babylon CDN in production | The docs say not to; serve the packages from your own CDN ✅[^havok-doc] | The CDN is for learning and small experiments |
| `@babylonjs/havok` with Vite | One project's pull request reports a duplicated 2 MB wasm in `dist` when a `locateFile` copy in `public/` was added, and the wasm not found in dev mode until `optimizeDeps.exclude: ["@babylonjs/havok"]` was set ✅[^vite-pr] | The package already holds `new URL("HavokPhysics.wasm", import.meta.url)`, and dev pre-bundling changes `import.meta.url` ✅[^vite-pr] |
| Migrating V1 `PhysicsImpostor` code | Switch the constructor to `PhysicsAggregate` and the shape argument from `PhysicsImpostor.SphereImpostor` to `PhysicsShapeType.SPHERE`, keeping `{ mass, friction, restitution }` ✅[^migrate] | The aggregate works very similarly to the V1 impostors ✅[^migrate] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `PhysicsAggregate` | One call creates body, shape and material; closest to V1 impostors ✅[^aggregate-ts][^migrate] | Less efficient than handling bodies and shapes yourself ✅[^aggregate-ts] |
| Separate `PhysicsShape` + `PhysicsBody` + `setMassProperties({ mass })` | Shapes can be fine-tuned and reused across bodies ✅[^migrate][^perf] | Five statements instead of one constructor in the migration page's sphere example ✅[^migrate] |
| Body-specific collision observable | No filtering in your callback ✅[^collisions] | Less performant than the world-wide observable ✅[^collisions] |
| World-wide `plugin.onCollisionObservable` | More performant ✅[^collisions] | You filter on `collider` or `collidedAgainst` ✅[^collisions] |
| Whole-mesh collision shape (MESH) | Collides against the render mesh or a simpler version of it ✅[^rigid] | Avoided by the docs whenever possible, especially for high-poly meshes; compounds or convex hulls are the advice ✅[^perf] |

## Takeaways
- Initialise Havok with `await HavokPhysics()` and pass the instance to `HavokPlugin`; do not rely on the `HK` global in an app you control. [rule-candidate]
- Enable a body's collision callbacks before subscribing to its observables, and compare ended events with `COLLISION_FINISHED`. [rule-candidate]
- Make triggers with `isTrigger` on the shape and listen on `plugin.onTriggerCollisionObservable`. [rule-candidate]
- To move a body by hand, turn the pre-step on for one frame; otherwise the node change is ignored.
- Reuse bodies and shapes, and prefer convex hulls or compounds to whole-mesh shapes. [rule-candidate]

## Verification status
- Verified: 94 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Physics](https://doc.babylonjs.com/features/featuresDeepDive/physics) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: Summary (V2, Havok), How it works (shared shapes). [^phys-overview]
- [Physics V2 core concepts](https://doc.babylonjs.com/features/featuresDeepDive/physics/rigidBodies) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: the four objects, motion types, sleep, mass properties, disposal, thin instances. [^rigid]
- [Using Havok and the Havok Plugin](https://doc.babylonjs.com/features/featuresDeepDive/physics/havokPlugin) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: the package, SIMD, initialisation, the `HK` global, the worked example's scene, the CDN warning. [^havok-doc]
- [Havok for the Web (README of @babylonjs/havok 1.3.14)](https://unpkg.com/@babylonjs/havok@1.3.14/README.md) — Babylon.js team, 2026 (version 1.3.14). Rank 1. Backs: the promise and the plugin's arguments. [^havok-readme]
- [IPhysicsEnginePlugin.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Physics/v2/IPhysicsEnginePlugin.ts) — Babylon.js source, 2026. Rank 1. Backs: the event payload, `COLLISION_FINISHED`. [^plugin-ts]
- [physicsBody.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Physics/v2/physicsBody.ts) — Babylon.js source, 2026. Rank 1. Backs: constructor errors and defaults, STATIC sync, `disablePreStep`, collision callback switches. [^body-ts]
- [physicsAggregate.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Physics/v2/physicsAggregate.ts) — Babylon.js source, 2026. Rank 1. Backs: what the aggregate creates, defaults, errors and warnings. [^aggregate-ts]
- [Collision Events (docs Markdown at commit c64b40b)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/physics/v2/collisionEvents.md) — Babylon.js Documentation, living. Rank 1. Backs: enabling callbacks, observables, triggers, filter masks. [^collisions]
- [Performance Tips](https://doc.babylonjs.com/features/featuresDeepDive/physics/perfTips) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: reuse, the pre-step default and toggle, simpler shapes, light observables. [^perf]
- [Migrate from Physics V1 (docs Markdown at commit c64b40b)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/physics/v2/migrateFromV1.md) — Babylon.js Documentation, living. Rank 1. Backs: both migration paths. [^migrate]
- [Moving meshes manually with physics enabled](https://forum.babylonjs.com/t/moving-meshes-manually-with-physics-enabled/51351) — Babylon.js forum, 2024. Rank 6. Backs: Edge cases, the pre-step toggle advice, its timing bug, the reply on its purpose. [^forum-prestep]
- [Using meshes to trigger collision events](https://forum.babylonjs.com/t/using-meshes-to-trigger-collision-events/46965) — Babylon.js forum, 2024. Rank 6. Backs: Edge cases, the mesh-trigger regression, surface-only mesh triggers. [^forum-trigger]
- [perf: Havok wasm 只留一份 (pull request #2, tyler4400/merge-models)](https://github.com/tyler4400/merge-models/pull/2) — GitHub pull request, 2026. Rank 6. Backs: Edge cases, the Vite wasm duplication and dev-mode path. [^vite-pr]
- [Havok Physics in Babylon.js](https://www.abratabia.com/game-physics/havok.php) — abratabia.com, 2026. Rank 6. Backs: Edge cases, the tutorial claims refuted there (as claims, not facts). [^abratabia]
- `babylonjs/physics-and-particles/physics-and-particles-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/physics-and-particles/physics-reference.md` — enum values, units, aggregate options and event fields.
- `babylonjs/physics-and-particles/particle-systems.md` — CPU, GPU and solid particle systems.
- `babylonjs/physics-and-particles/physics-and-particles-deep-dive.md` — the full investigation.
- `knowledge/javascript/browser/css-and-javascript-animation.md` — `requestAnimationFrame` and time-based animation in the browser.
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` — performance problem classes for web clients.
