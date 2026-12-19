---
schema: knowledge-doc/v1
type: reference
topic: babylonjs/foundations
status: verified
applies-to: ["Babylon.js 9.x; Inspector V2 (Inspector packages 8.49.0 and later); docs read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/foundations/engine-and-scene-deep-dive.md]
tags: [babylonjs, inspector, inspector-v2, playground, sandbox, debugging, tooling]
ranked-sources: true
---

# Babylon.js tools: Inspector V2, Playground and Sandbox

## Summary
**TL;DR:** The Inspector shows a scene's hierarchy and the properties of its nodes, meshes and materials, and lets you change them in real time; it is built into the Playground and the Sandbox and is also an API (application programming interface), where new code calls `ShowInspector` ✅[^inspector]. The Playground is an online JavaScript or TypeScript editor whose scene code goes in `createScene` ✅[^playground]. The Sandbox is a web viewer for testing 3D asset files before using them in a project ✅[^sandbox].
**Use this when:** you open the Inspector in your own app, pick the Inspector package for ES (ECMAScript module) or UMD (Universal Module Definition) builds, write or share a Playground, or check an asset file in the Sandbox.
**Not this doc:** the engine and scene that the Playground's functions create → `babylonjs/foundations/engine-scene-and-render-loop.md`; the package families and versions → `babylonjs/foundations/packages-versions-and-tree-shaking.md`.

## Scope
The three official tools as the Babylon.js documentation describes them on 2026-12-16: the Inspector V2 (packages 8.49.0 and later), the Playground and the Sandbox ✅[^inspector][^playground][^sandbox]. Not covered: the Inspector's extensibility API beyond `ShowInspector`, the Playground's HTML templates and editor menus, and the Sandbox's URL parameters.

## Catalog

### Inspector
| Item | Value |
|---|---|
| What it is | A diagnostic tool to inspect and change a scene in real time, with a hierarchical view of the scene and the properties of nodes, meshes, materials and other entities ✅[^inspector] |
| Where it runs | Built into the Playground and the Sandbox, toggled from their toolbars; also an API for your own projects ✅[^inspector] |
| Package with the ES packages (`@babylonjs/core`) | `@babylonjs/inspector`; version 8.49.0 and later is Inspector V2 ✅[^inspector] |
| Package with the UMD packages (`babylonjs`) | `babylonjs-inspector`; version 8.49.0 and later is Inspector V2 ✅[^inspector] |
| API for new code | `ShowInspector`, which returns an `InspectorToken` that controls the Inspector's visibility ✅[^inspector] |
| Inspector V1 calls | `Inspector.Show` and `scene.debugLayer.show` keep working in V2 through a compatibility layer that converts V1 options ✅[^inspector] |
| `debugLayer` in an ES app | Install `@babylonjs/inspector`, import `@babylonjs/core/Debug/debugLayer.js` and `@babylonjs/inspector` for their side effects, then call `scene.debugLayer.show()`; the UMD and CDN (content delivery network) Inspector is not compatible with ES6 ✅[^es6] |

### Playground
| Item | Value |
|---|---|
| What it is | An online editor for JavaScript or TypeScript; TypeScript is compiled to JavaScript before rendering ✅[^playground] |
| `createScene` | The function where the scene code goes ✅[^playground] |
| `delayCreateScene` | Replaces `createScene` when the scene may be returned without a camera, for example when the camera is created after an asynchronous mesh load ✅[^playground] |
| `createEngine` | Overrides the engine creation, for example to test a scene without antialiasing ✅[^playground] |
| Saved versions | Saves of an edited Playground are numbered from one in the URL: `https://playground.babylonjs.com/#6F0LKI#1`, then `#2` ✅[^playground] |

### Sandbox
| Item | Value |
|---|---|
| What it is | A web-based 3D asset viewer and debugging tool for testing assets before using them in a project ✅[^sandbox] |
| File formats | `.gltf`, `.glb`, `.obj`, `.stl`, `.babylon`, `.bvh`, `.ply`, `.sog`, `.splat`, `.spz` ✅[^sandbox] |
| Referenced files | Every file an asset references must be dropped or selected too, for example a glTF (GL Transmission Format) file's `.bin` file and all its images ✅[^sandbox] |

## Lookup notes
- ⚖️ **open conflict: which build the Playground runs.** The Playground page (Rank 1) says its Version setting chooses the current stable or the latest preview ✅[^playground]. The versions page (Rank 1) says the Playground uses the preview CDN, which is rebuilt nightly, so the engine version it states is the npm version while the code includes everything on the master branch ✅[^versions]. No saved page says which build is the default, or whether choosing the stable one bypasses the preview CDN.
- **When Inspector V2 arrived.** A Windows Developer Blog post (Rank 4) introduces Inspector v2 with Babylon.js 9.0 ✅[^blog-9]. For which package you need, the Inspector V2 page (Rank 1) governs: Inspector V2 from version 8.49.0 of `@babylonjs/inspector` or `babylonjs-inspector` ✅[^inspector].
- **A bug the Playground cannot reproduce (forum report, Rank 6).** A reporter's error came from two copies of Babylon.js in one Vite bundle, and it could not be reproduced in the Playground, which always uses a single global Babylon instance ✅[^forum-dedupe]. When a bug appears only in your build, check how your bundle includes Babylon.js (see `babylonjs/foundations/packages-versions-and-tree-shaking.md`).

## Takeaways
- In an app on the ES packages, install `@babylonjs/inspector` at the same version as `@babylonjs/core` and open it with `ShowInspector` in new code. [rule-candidate]
- When you share a Playground, share the numbered URL of the save you mean (`#…#2`), not the bare one.
- When the Playground and your own build behave differently, compare the framework builds they run before blaming your code: the docs disagree on which build the Playground serves (Lookup notes).
- In the Sandbox, drop an asset together with every file it references.

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Framework Versions](https://doc.babylonjs.com/setup/frameworkPackages/frameworkVers) — Babylon.js documentation, living. Rank 1. Backs: Lookup notes, the Playground on the preview CDN. [^versions]
- [Babylon.js ES6 support with Tree Shaking](https://doc.babylonjs.com/setup/frameworkPackages/es6Support) — Babylon.js documentation, living. Rank 1. Backs: the `debugLayer` set-up in an ES app. [^es6]
- [Inspector V2](https://doc.babylonjs.com/toolsAndResources/inspectorv2/) — Babylon.js documentation, living. Rank 1. Backs: Summary, Scope, what the Inspector is, its packages and versions, `ShowInspector`, V1 compatibility. [^inspector]
- [Playground](https://doc.babylonjs.com/toolsAndResources/thePlayground) — Babylon.js documentation, living. Rank 1. Backs: Summary, Scope, languages, `createScene`, `delayCreateScene`, `createEngine`, saves, the Version setting. [^playground]
- [Sandbox](https://doc.babylonjs.com/toolsAndResources/sandbox) — Babylon.js documentation, living. Rank 1. Backs: Summary, Scope, what the Sandbox is, its formats, referenced files. [^sandbox]
- [Part 2 - Babylon.js 9.0: Tooling updates and new geospatial features](https://blogs.windows.com/windowsdeveloper/2026/03/30/part-2-babylon-js-9-0-tooling-updates-and-new-geospatial-features/) — Windows Developer Blog, 2026. Rank 4. Backs: Lookup notes, Inspector v2 introduced with 9.0. [^blog-9]
- [Regression in 8.54.1: _releaseRenderPassId is not a function during render](https://forum.babylonjs.com/t/regression-in-8-54-1-releaserenderpassid-is-not-a-function-during-render-breaks-shadows-lighting-and-dispose/62714) — Babylon.js forum, 2026. Rank 6. Backs: Lookup notes, the single global instance in the Playground. [^forum-dedupe]
- `babylonjs/foundations/engine-and-scene-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/foundations/engine-scene-and-render-loop.md` — the engine and scene behind `createEngine` and `createScene`.
- `babylonjs/foundations/packages-versions-and-tree-shaking.md` — package families, versions and the preview channel.
- `babylonjs/foundations/engine-and-scene-deep-dive.md` — the full investigation.
