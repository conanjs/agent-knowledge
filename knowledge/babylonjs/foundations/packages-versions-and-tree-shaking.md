---
schema: knowledge-doc/v1
type: reference
topic: babylonjs/foundations
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; docs read 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/foundations/engine-and-scene-deep-dive.md]
tags: [babylonjs, npm, es-modules, umd, tree-shaking, side-effects, pure-imports, versioning, release-cadence, preview]
ranked-sources: true
---

# Babylon.js packages, versions and tree shaking

## Summary
**TL;DR:** Babylon.js ships ES (ECMAScript module) packages under the `@babylonjs` npm scope (core: `@babylonjs/core`) and legacy UMD (Universal Module Definition) packages such as `babylonjs`, and the two families cannot be mixed ✅[^npm]. Every release bumps all public packages to one version, a new minor ships each Thursday, and minors make no breaking change to the public API (application programming interface) unless a browser API change forces one ✅[^versions]. With the ES packages, deep imports or the `@babylonjs/core/pure` barrel let a bundler drop unused code; with the pure barrel, features that relied on side effects are turned on by `RegisterXxx()` calls ✅[^es6][^treeshake].
**Use this when:** you add Babylon.js to a project, choose an import style, upgrade or pin versions, or meet an error about a missing side effect or a method that "is not a function".
**Not this doc:** what the engine and the scene do once imported → `babylonjs/foundations/engine-scene-and-render-loop.md`; the Inspector packages and the Playground's build → `babylonjs/foundations/tooling-inspector-playground-sandbox.md`.

## Scope
The npm packages of Babylon.js 9, the release and versioning rules of the Babylon.js documentation, the three import styles of `@babylonjs/core` with their side-effect rules and registration functions, and the errors that missing registrations cause. Source facts are read at tag 9.40.0 and the documentation on 2026-12-16. Tree shaking means the bundler removes the exports your code never uses (dead-code elimination) ✅[^treeshake]. Not covered: the CDN (content delivery network) file layout and the changelog of individual versions.

## Catalog

### Versions and releases
| Item | Value |
|---|---|
| Major version 9 | The GitHub release page shows 9.0.0 released on 26 Mar ✅[^release-9]; a Windows Developer Blog post on Babylon.js 9.0 tooling is dated March 30, 2026 ✅[^blog-9] |
| Version in the source at tag 9.40.0 | `AbstractEngine.Version` returns `"9.40.0"` and `AbstractEngine.NpmPackage` returns `"babylonjs@9.40.0"` ✅[^abstract-engine] |
| Channels | Preview (work in progress; sometimes includes breaking changes) and stable; the docs consider both usable in production ✅[^versions] |
| CDN hosts | Preview on `preview.babylonjs.com`, stable on `cdn.babylonjs.com` ✅[^versions] |
| CDN in production | Not to be used: the Babylon CDN serves learners and small experiments, and a released app serves the packages from its own CDN ✅[^versions] |
| Release cadence | Since 5.0, a new minor each Thursday from the master branch, with patch versions in between when a fix is needed; older minors are not updated ✅[^versions] |
| Compatibility | No public API breaking change between minor versions, except when a browser API change forces one; breaking changes come with major versions ✅[^versions] |
| One version for all packages | Every release bumps all public framework packages, even unchanged ones; keep all Babylon dependencies on the same version, especially the same major ✅[^versions] |
| Version range | A caret (`^`) range, to get the latest release within the major ✅[^versions] |
| Installing the preview | The `@preview` tag, for example `npm install --save babylonjs@preview babylonjs-loaders@preview babylonjs-gui@preview` ✅[^npm] |

### Package families
| Family | Packages | Notes |
|---|---|---|
| ES packages | `@babylonjs/core` (the core), `@babylonjs/materials`, `@babylonjs/loaders`, `@babylonjs/post-processes`, `@babylonjs/procedural-textures`, `@babylonjs/serializers`, `@babylonjs/gui`, `@babylonjs/inspector` ✅[^npm] | Need bundling tooling, in exchange for tree shaking ✅[^es6]; the versions page recommends them because they allow tree shaking ✅[^versions] |
| Legacy UMD packages | `babylonjs` (the core), `babylonjs-materials`, `babylonjs-loaders`, `babylonjs-gui` and others ✅[^npm] | The same files also work with AMD (Asynchronous Module Definition) imports or a plain `<script>` tag ✅[^npm] |
| Mixing the two | Not allowed: "You cannot mix ES6 and our legacy packages" ✅[^npm] | — |

### Import styles of `@babylonjs/core`
| Style | Example path | Tree shaking | Side effects |
|---|---|---|---|
| Top-level barrel | `@babylonjs/core` | Limited ✅[^treeshake]: importing from the index follows and includes every import ✅[^es6] | Automatic ✅[^treeshake] |
| Deep imports | `@babylonjs/core/Engines/engine.js` | Yes ✅[^treeshake] | Imported explicitly ✅[^treeshake] |
| Pure barrel | `@babylonjs/core/pure` | Yes ✅[^treeshake] | Registered explicitly with `RegisterXxx()` ✅[^treeshake] |

### Bundle sizes reported by the docs
| Case | Size |
|---|---|
| All of `@babylonjs/core` | About 6+ MB minified ✅[^troubleshooting] |
| A typical app on `@babylonjs/core/pure` | About 1.5–3 MB minified ✅[^troubleshooting] |
| A minimal scene on `@babylonjs/core/pure`, few registrations | About 1–1.5 MB minified ✅[^troubleshooting] |
| The ES6 guide's example app with deep imports | About 700 KB, against 2.3 MB before ✅[^es6] |

### Side effects and the file split
| Item | Value |
|---|---|
| Kinds of side effect | Class registration, such as `RegisterClass("BABYLON.Camera", Camera)`, which lets the engine recreate objects by name when it loads saved scenes; prototype augmentation, such as `Scene.prototype.enablePhysics = …` ✅[^treeshake] |
| `package.json` `sideEffects` | `@babylonjs/core` historically declared `["**/*"]`: every file might have side effects ✅[^treeshake] |
| A module with side effects | Split into up to three files: `X.pure.ts` (the code and a registration function; nothing runs on import), `X.types.ts` (type augmentations only, when needed) and `X.ts` (re-exports the pure module and calls the registration, to keep the old import behaviour) ✅[^treeshake] |
| A module without side effects | A plain `.ts` file, with no `.pure.ts` or `.types.ts` ✅[^treeshake] |
| The pure barrel | Re-exports the pure modules without running their side effects ✅[^treeshake] |

### Registration functions
| Function | What it turns on |
|---|---|
| `RegisterCoreEngineExtensions()` | DOM (Document Object Model) binding, render passes, GPU (graphics processing unit) states and stencil ✅[^treeshake] |
| `RegisterStandardEngineExtensions()` | Core, plus textures, file loading, alpha, render targets and uniform buffers; the right choice for most applications ✅[^treeshake] |
| `RegisterFullEngineExtensions()` | Standard, plus cube, raw and dynamic textures, multi-render, multiview, queries, compute, video and debug; for compute shaders, cube textures or multiview ✅[^treeshake] |
| `RegisterScene()` | The scene's side effects; safe to call several times, only the first call has an effect ✅[^scene-src] |
| `RegisterStandardMaterial()` | `StandardMaterial`; the fix for the error naming it ✅[^troubleshooting] |
| `CheckMissingImports()` | Not a registration: a development helper the docs advise for finding missing registrations ✅[^troubleshooting] |
| `SetMissingSideEffectWarningsEnabled(true)` from `@babylonjs/core/Misc/devTools` | Makes each missing-side-effect stub log at most once ✅[^troubleshooting] |

## Lookup notes
- **Register before use.** With pure imports, register side effects before you use them, for example grouped near the top of the entry point ✅[^troubleshooting].
- **"X needs to be imported before as it contains a side-effect required by your code".** The code reached a feature whose registration function was never called; for `StandardMaterial`, import `RegisterStandardMaterial` from `@babylonjs/core/pure` and call it. Fixing one missing registration can reveal the next ✅[^troubleshooting].
- **A missing registration can fail silently.** Until registration, augmented methods can be represented by lightweight stubs that return `undefined` and log nothing by default ✅[^troubleshooting]; at 9.40.0, `Scene` methods that a side-effect module provides, such as `beginAnimation`, are `_MissingSideEffect` stubs until their module is registered ✅[^scene-src]. Related symptoms: loaded materials appear black or default when their material class was not registered, and a shader compilation error `include "X" not found` means a shader include was not registered in the shader store ✅[^troubleshooting].
- **"My IDE offers the method, so it exists."** Methods added by module augmentation exist only after their module is imported; some IDEs cannot detect them at all, while others, like VS Code, seem to be able to find them even when they are not available ✅[^es6]. The result is a runtime `TypeError` such as `scene.enablePhysics is not a function`; register the component, and for TypeScript also import its `.types` module, because a runtime registration does not give TypeScript the augmented types ✅[^troubleshooting].
- **"Tree shaking is not very effective."** The NPM Support page says so, because Babylon's internal objects are deeply connected, so a bundle is at least the size of minified Babylon.js ✅[^npm]. That page is about the legacy UMD `babylonjs` package; for the ES packages, the versions page recommends them because they allow tree shaking, and the tree-shaking page rates deep imports and the pure barrel as tree-shakeable ✅[^versions][^treeshake].
- **Two copies of Babylon.js in one bundle (forum report, Rank 6).** After upgrading from 8.53.1 to 8.54.1, a Vite app that used both `babylonjs` and `@babylonjs/core` threw `TypeError: _releaseRenderPassId is not a function`; one type import from `@babylonjs/core` had pulled a second, independent copy of Babylon.js into the bundle, and objects from the two copies met. Disposal paths threw, so cleanup was incomplete. The reporter concluded it was not a Babylon.js bug, removed `@babylonjs/core`, imported the type from `babylonjs`, and kept a Vite `resolve.dedupe` for `babylonjs` ✅[^forum-dedupe].

## Takeaways
- Use one package family per app, ES or UMD, never both, including for type-only imports. [rule-candidate]
- Keep every Babylon.js package on the same version with a caret range, and upgrade them together. [rule-candidate]
- Serve Babylon.js from your own bundle or CDN in production, not from the Babylon CDN. [rule-candidate]
- For a size-sensitive app, import from `@babylonjs/core/pure`, call `RegisterStandardEngineExtensions()` and the feature registrations at the top of the entry point, and turn on `SetMissingSideEffectWarningsEnabled(true)` during development.
- When a method "is not a function" or a material renders black, look for a missing registration before suspecting a bug.

## Verification status
- Verified: 54 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Engines/abstractEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/abstractEngine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: the version strings at tag 9.40.0. [^abstract-engine]
- [scene.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/scene.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `RegisterScene`, the missing-side-effect stubs. [^scene-src]
- [Release 9.0.0](https://github.com/BabylonJS/Babylon.js/releases/tag/9.0.0) — Babylon.js project, 2026. Rank 1. Backs: the 9.0.0 release date. [^release-9]
- [Framework Versions](https://doc.babylonjs.com/setup/frameworkPackages/frameworkVers) — Babylon.js documentation, living. Rank 1. Backs: Summary, channels, CDN hosts and the CDN rule, cadence, compatibility, one version, caret range, the ES packages' tree shaking. [^versions]
- [NPM Support](https://doc.babylonjs.com/setup/frameworkPackages/npmSupport) — Babylon.js documentation, living. Rank 1. Backs: Summary, package names, no mixing, the `@preview` tag, the UMD tree-shaking note. [^npm]
- [Babylon.js ES6 support with Tree Shaking](https://doc.babylonjs.com/setup/frameworkPackages/es6Support) — Babylon.js documentation, living. Rank 1. Backs: Summary, bundling tooling, index imports, the 700 KB example, module augmentation and IDEs. [^es6]
- [Tree-Shaking with Pure Imports](https://doc.babylonjs.com/setup/frameworkPackages/es6Support/treeShaking) — Babylon.js documentation, living. Rank 1. Backs: Summary, Scope, import styles, side-effect kinds, `sideEffects`, the file split, the pure barrel, the engine registration tiers. [^treeshake]
- [Troubleshooting Pure Imports](https://doc.babylonjs.com/setup/frameworkPackages/es6Support/treeShaking/troubleshooting) — Babylon.js documentation, living. Rank 1. Backs: bundle sizes, `RegisterStandardMaterial`, `CheckMissingImports`, stub warnings, registration timing, the error notes. [^troubleshooting]
- [Part 2 - Babylon.js 9.0: Tooling updates and new geospatial features](https://blogs.windows.com/windowsdeveloper/2026/03/30/part-2-babylon-js-9-0-tooling-updates-and-new-geospatial-features/) — Windows Developer Blog, 2026. Rank 4. Backs: the year of the 9.0 release. [^blog-9]
- [Regression in 8.54.1: _releaseRenderPassId is not a function during render](https://forum.babylonjs.com/t/regression-in-8-54-1-releaserenderpassid-is-not-a-function-during-render-breaks-shadows-lighting-and-dispose/62714) — Babylon.js forum, 2026. Rank 6. Backs: Lookup notes, two copies of Babylon.js in one bundle. [^forum-dedupe]
- `babylonjs/foundations/engine-and-scene-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/foundations/engine-scene-and-render-loop.md` — the `Engine` and `Scene` these packages provide.
- `babylonjs/foundations/tooling-inspector-playground-sandbox.md` — the Inspector packages and the Playground's build.
- `babylonjs/foundations/engine-and-scene-deep-dive.md` — the full investigation.
- `javascript/modules/es-modules.md` — ES module `import` and `export`.
- `js-runtime/barrel-files.md` — what a barrel file costs a bundler.
- `javascript/best-practices/browser-loading-and-delivery.md` — tree shaking as dead-code elimination.
- `versioning/semantic-versioning.md` — MAJOR.MINOR.PATCH and pre-release labels.
