---
schema: knowledge-doc/v1
type: reference
topic: babylonjs/physics-and-particles
status: verified
applies-to: ["Babylon.js 9 (official docs read 2026-12-16; source files at tag 9.40.0)", "@babylonjs/havok 1.3.14"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/physics-and-particles/physics-and-particles-deep-dive.md]
tags: [babylonjs, physics, havok, enums, physics-aggregate, mass-properties, collision-events, constraints]
ranked-sources: true
---

# Babylon.js Physics V2 reference: enums, units and options

## Summary
**TL;DR:** The Physics V2 enums as `IPhysicsEnginePlugin.ts` declares them at tag 9.40.0, the units of mass properties, the fields of a collision event, and the options and defaults of `PhysicsAggregate` ✅[^plugin-ts][^aggregate-ts]. The collision-ended event value is `COLLISION_FINISHED` ✅[^plugin-ts].
**Use this when:** you need an exact enum member, the unit or meaning of a mass value, an aggregate option and its default, or the fields a collision observer receives.
**Not this doc:** how bodies, shapes, the pre-step and events work, and their traps → `babylonjs/physics-and-particles/havok-physics.md`; particles → `babylonjs/physics-and-particles/particle-systems.md`.

## Scope
Babylon.js 9 Physics V2 (version 2 of the physics architecture), from the source files `IPhysicsEnginePlugin.ts`, `physicsBody.ts` and `physicsAggregate.ts` at tag 9.40.0 and the docs pages on core concepts (read 2026-12-16) and collision events (docs commit c64b40b). Constraints are listed by type only: their parameters are out of scope. A **pre-step** is the copy of a node's position and rotation into its body before a simulation step.

## Catalog

### `PhysicsMotionType`
Declared in the order `STATIC`, `ANIMATED`, `DYNAMIC` ✅[^plugin-ts].

| Member | Moves | Affected by other bodies | Body-to-node sync |
|---|---|---|---|
| `STATIC` | never ✅[^rigid] | no; still affects others ✅[^rigid] | off (`disableSync = true`) ✅[^body-ts] |
| `ANIMATED` | by its velocity ✅[^rigid] | no; still pushes dynamic bodies and pulls on constraints ✅[^rigid] | on ✅[^body-ts] |
| `DYNAMIC` | by forces and velocity, position updated after each step ✅[^rigid] | yes ✅[^rigid] | on ✅[^body-ts] |

### `PhysicsShapeType`
Declared in the order below ✅[^plugin-ts]. Descriptions from the core-concepts page ✅[^rigid]; aggregate sizing from `physicsAggregate.ts` when the option is not given ✅[^aggregate-ts].

| Member | What it is | `PhysicsAggregate` sizing |
|---|---|---|
| `SPHERE` | simple sphere | `radius` = half the bounding-box extent; under non-uniform scaling, half the biggest extent, with a warning |
| `CAPSULE` | a cylinder with a half sphere at top and bottom | `radius` = half the x extent; `pointA`, `pointB` on the y axis |
| `CYLINDER` | cylinder | `radius` = half the x extent; `pointA`, `pointB` at the bottom and top of the box |
| `BOX` | box | `extents` = bounding-box extents; `rotation` = identity |
| `CONVEX_HULL` | the smallest convex shape containing the points | needs a mesh with vertices, or throws |
| `CONTAINER` | holder of other shapes | — |
| `MESH` | the mesh used for rendering or a simpler version | needs a mesh with vertices, or throws |
| `HEIGHTFIELD` | a 2D (two-dimensional) surface with height data | needs a mesh with vertices, or throws |

### `PhysicsEventType`
A string enum: each member's value is its own name ✅[^plugin-ts].

| Member | Kind | Switched on by | Delivered on |
|---|---|---|---|
| `COLLISION_STARTED` | collision | `body.setCollisionCallbackEnabled(true)` ✅[^collisions] | `body.getCollisionObservable()` or `plugin.onCollisionObservable` ✅[^collisions] |
| `COLLISION_CONTINUED` | collision | `body.setCollisionCallbackEnabled(true)` ✅[^collisions] | same as above ✅[^collisions] |
| `COLLISION_FINISHED` | collision | `body.setCollisionEndedCallbackEnabled(true)` ✅[^collisions] | `body.getCollisionEndedObservable()` ✅[^body-ts] or `plugin.onCollisionEndedObservable` ✅[^plugin-ts] |
| `TRIGGER_ENTERED` | trigger | `shape.isTrigger = true` plus a body for the shape ✅[^collisions] | `plugin.onTriggerCollisionObservable` only ✅[^collisions] |
| `TRIGGER_EXITED` | trigger | same as above ✅[^collisions] | same as above ✅[^collisions] |

### Collision event fields
| Field | In | Meaning |
|---|---|---|
| `collider`, `collidedAgainst` | every event | the first and second body ✅[^plugin-ts] |
| `colliderIndex`, `collidedAgainstIndex` | every event | the index in the instances array ✅[^plugin-ts] |
| `type` | every event | a `PhysicsEventType` ✅[^plugin-ts] |
| `point` | collision events | world position of the collision, nullable ✅[^plugin-ts] |
| `distance` | collision events | penetration distance ✅[^plugin-ts] |
| `impulse` | collision events | impulse computed by the solver ✅[^plugin-ts] |
| `normal` | collision events | world normal direction, nullable ✅[^plugin-ts] |

### `PhysicsPrestepType`
How a change to the node's position or rotation is handled ✅[^plugin-ts].

| Member | Set by |
|---|---|
| `DISABLED` | the default; `body.disablePreStep = true` ✅[^body-ts] |
| `TELEPORT` | `body.disablePreStep = false` ✅[^body-ts] |
| `ACTION` | declared in the enum ✅[^plugin-ts]; none of the cited pages says what sets it or what it does |

### `PhysicsConstraintType` and `PhysicsConstraintMotorType`
| Member | Value | Behaviour |
|---|---|---|
| `BALL_AND_SOCKET` | 1 | lines up the pivots, no restriction on rotation ✅[^plugin-ts] |
| `DISTANCE` | 2 | keeps the pivots within a specified distance ✅[^plugin-ts] |
| `HINGE` | 3 | pivots aligned plus two angular axes; one axis free to rotate ✅[^plugin-ts] |
| `SLIDER` | 4 | translate along and rotate about one axis; the other two locked ✅[^plugin-ts] |
| `LOCK` | 5 | no relative movement ✅[^plugin-ts] |
| `PRISMATIC` | 6 | rotations locked, translation along one axis ✅[^plugin-ts] |
| `SIX_DOF` | 7 | six degrees of freedom: no limits until you add them ✅[^plugin-ts] |

`PhysicsConstraintMotorType` is `NONE`, `VELOCITY` or `POSITION`: an optional motor that moves a body at a velocity or to a position ✅[^plugin-ts].

### Mass properties (`PhysicsMassProperties`)
Any property left out is computed by the engine ✅[^plugin-ts].

| Property | Unit or space | Zero means |
|---|---|---|
| `mass` | kilograms ✅[^plugin-ts] | infinite mass ✅[^plugin-ts] |
| `centerOfMass` | local space; the point the body rotates around ✅[^plugin-ts] | — |
| `inertia` | principal moments of inertia for a unit mass ✅[^plugin-ts] | infinite inertia about that axis ✅[^plugin-ts] |
| `inertiaOrientation` | rotation from the inertia's major axes to parent space ✅[^plugin-ts] | — |

### Material
| Property | Range | `PhysicsAggregate` default |
|---|---|---|
| `friction` | non-negative, usually 0 to 1 ✅[^rigid] | 0.2 ✅[^aggregate-ts] |
| `restitution` | non-negative, usually 0 to 1 ✅[^rigid] | 0.2 ✅[^aggregate-ts] |

### `PhysicsAggregate` options
Constructor: `(transformNode, type: PhysicsShapeType | PhysicsShape, options = { mass: 0 }, scene?)` ✅[^aggregate-ts].

| Option | Required | Default | Effect |
|---|---|---|---|
| `mass` | yes ✅[^aggregate-ts] | 0 ✅[^aggregate-ts] | 0 → STATIC body, otherwise DYNAMIC ✅[^aggregate-ts] |
| `friction`, `restitution` | no ✅[^aggregate-ts] | 0.2 each ✅[^aggregate-ts] | the shape's material ✅[^aggregate-ts] |
| `startAsleep` | no ✅[^aggregate-ts] | false ✅[^aggregate-ts] | passed to the body ✅[^aggregate-ts] |
| `isTriggerShape` | no ✅[^aggregate-ts] | unset ✅[^aggregate-ts] | sets `shape.isTrigger = true` ✅[^aggregate-ts] |
| `radius`, `pointA`, `pointB`, `extents`, `rotation`, `center` | no ✅[^aggregate-ts] | from the bounding box (table above) ✅[^aggregate-ts] | shape size ✅[^aggregate-ts] |
| `mesh` | no ✅[^aggregate-ts] | the node, if it has vertices ✅[^aggregate-ts] | geometry for MESH, CONVEX_HULL, HEIGHTFIELD ✅[^aggregate-ts] |

## Lookup notes
- Compare event types with `COLLISION_FINISHED`: one sentence of the collision-events page says `COLLISION_ENDED`, but the same page's list ✅[^collisions] and the enum at tag 9.40.0 ✅[^plugin-ts] say `COLLISION_FINISHED`.
- `disableSync` is documented in a comment as set when the body "is not dynamic", but the code at tag 9.40.0 sets it only for STATIC, in the constructor and in `setMotionType` when no instance index is given ✅[^body-ts]; ANIMATED bodies keep the body-to-node sync.
- Only the constraint enum has explicit numbers; the other numeric enums are declared without values, so read them by name ✅[^plugin-ts].
- An aggregate disposes the shape it created when it is disposed; a `PhysicsShape` you pass in instead of a `PhysicsShapeType` is used as is and not disposed with the aggregate ✅[^aggregate-ts].
- The third `PhysicsBody` constructor argument is `startsAsleep`, default `false`, "not a guarantee" ✅[^body-ts]; it is not a trigger flag.

## Takeaways
- Read enum members by name, never by position or number, except constraint types. [rule-candidate]
- Give mass in kilograms; 0 makes a body immovable (infinite mass) and an aggregate STATIC.
- Set `radius` (or `extents`) on an aggregate when the node is scaled non-uniformly, so no bounding-box guess is made.

## Verification status
- Verified: 82 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Physics V2 core concepts](https://doc.babylonjs.com/features/featuresDeepDive/physics/rigidBodies) — Babylon.js Documentation, living (read 2026-12-16). Rank 1. Backs: motion types, shape descriptions, material ranges. [^rigid]
- [IPhysicsEnginePlugin.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Physics/v2/IPhysicsEnginePlugin.ts) — Babylon.js source, 2026. Rank 1. Backs: the enums, the event fields, mass property units, the plugin observables. [^plugin-ts]
- [physicsBody.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Physics/v2/physicsBody.ts) — Babylon.js source, 2026. Rank 1. Backs: sync per motion type, `disablePreStep`, `startsAsleep`, the ended observable. [^body-ts]
- [physicsAggregate.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Physics/v2/physicsAggregate.ts) — Babylon.js source, 2026. Rank 1. Backs: the constructor, options, defaults and sizing. [^aggregate-ts]
- [Collision Events (docs Markdown at commit c64b40b)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/features/featuresDeepDive/physics/v2/collisionEvents.md) — Babylon.js Documentation, living. Rank 1. Backs: which call switches on each event and where it is delivered. [^collisions]
- `babylonjs/physics-and-particles/physics-and-particles-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/physics-and-particles/havok-physics.md` — how these objects work together, and their traps.
- `babylonjs/physics-and-particles/particle-systems.md` — particle systems.
- `babylonjs/physics-and-particles/physics-and-particles-deep-dive.md` — the full investigation.
