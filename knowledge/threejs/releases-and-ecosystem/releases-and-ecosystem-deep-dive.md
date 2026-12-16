---
schema: deep-dive/v1
topic: threejs/releases-and-ecosystem
status: verified
applies-to: ["three r187 (npm three 0.187.0)", "@types/three 0.187.0", "@react-three/fiber 9 (docs v9.8.2, read 2026-12-16)", "node-semver 7.7.3 range rules"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into: [threejs/releases-and-ecosystem/releases-and-upgrades.md, threejs/releases-and-ecosystem/install-and-import-three.md, threejs/releases-and-ecosystem/react-three-fiber-overview.md, threejs/releases-and-ecosystem/releases-reference.md]
tags: [threejs, releases, migration-guide, deprecation, npm, semver, exports-map, import-map, cdn, addons, typescript, types-three, definitelytyped, react-three-fiber, r3f, drei]
ranked-sources: true
---

# Three.js r187 releases, installation, types and React Three Fiber

## Summary

**TL;DR:** Three.js ships numbered releases such as `r187`; the `package.json` at tag `r187` is the npm package `three` at version `0.187.0` (§3.1). Releases rename, deprecate and remove APIs: the Migration Guide lists those changes per release and recommends updating old projects in increments of 10, because deprecation warnings last for 10 releases ✅[^wiki-mig]. Three.js is installed with npm and a build tool (the manual's recommendation for most users) or loaded with an import map that points at a CDN (content delivery network) ✅[^install]; the TypeScript types are the separate `@types/three` package (§3.5). React Three Fiber (R3F) is a React renderer for three.js, and `@react-three/fiber@9` pairs with `react@19` ✅[^r3f-intro].

**Use this when:** choosing how to install or import Three.js (npm or import map, `three/addons/` or `three/examples/jsm/`, `three/webgpu`, `three/tsl`); writing the version range for `three` or `@types/three` in `package.json`; planning an upgrade across several releases, or reading the 177 → 178 to 186 → 187 Migration Guide entries; seeing `WARNING: Multiple instances of Three.js being imported.`; starting with React Three Fiber, its `<Canvas>`, `useFrame` and `useThree`, or moving from R3F v8 to v9.

**Depth:** the release name and npm version; the release dates of r178 to r187; deprecation and removal; the `exports` map of `package.json` at r187 and how `three/addons/*` resolves; the manual's two install routes; how npm caret and tilde ranges treat `0.187.0`; how `@types/three` is versioned and published; every Migration Guide section from 177 → 178 to 186 → 187; R3F's `<Canvas>` defaults, its hooks, its render-loop pitfalls and the v8 → v9 breaking changes; misconceptions with what breaks. Not covered: how each API works (renderers, TSL, materials), drei in depth, React itself, semantic versioning and ES modules in general (see Related).

## 1. Mental model

**The problem.** Three.js is consumed as an npm package whose version starts with zero (`0.187.0` at tag r187, §5.1), and every release can break code that worked on the previous one: the Migration Guide's 186 → 187 section, for example, says `CubeUVReflectionMapping` has been removed (§5.3). So a project has to know which release it is on, how its version range lets updates in, and how to walk across several releases without missing a removal.

**The thesis.** Three things carry the model:

1. **The release number is the npm minor number.** `r187` is published as `0.187.0` (§3.1), and on a `0.x` version npm's caret and tilde ranges admit patch updates only, so `^0.187.0` never reaches the next release (§4.4).
2. **Deprecate, warn, then remove.** Deprecation warnings last for 10 releases, and the r187 release notes remove the code deprecated in r177 (§3.2).
3. **One copy of one version.** CDN users must import all dependencies from the same version of three.js and from the same CDN, and the core module prints a warning when a second copy loads on a page (§3.4, §5.6).

**Analogy.** Think of three.js as a magazine with numbered issues. Each issue (`r187`) comes with an errata page (the Migration Guide section 186 → 187). A feature that is going away is first marked "to be withdrawn" (deprecated) and stays, with a warning, for ten issues; then it is gone. Reading many issues of errata at once is hard, so you catch up in steps of ten. Concretely: the Global section of the r187 notes reads "Remove code deprecated in r177" ✅[^rel-r187].

**Scope.** The release and version model, installing and importing, the types package, the 177 → 178 to 186 → 187 migration entries as listed, and an overview of React Three Fiber. `three/webgpu` and `three/tsl` appear only as entry points; how the renderers and TSL (Three.js Shading Language) work is in `knowledge/threejs/renderers-and-tsl/`.

## 2. Concept architecture

| Part | What it is | Relates to |
|---|---|---|
| Release `rNNN` | A GitHub release such as `r187`, with release notes that link to the Migration Guide section 186 → 187 and to a milestone ✅[^rel-r187] | Tags the npm version `0.NNN.0` |
| npm package `three` and its entry points | `three` (the core), `three/addons` and `three/addons/*` (the addons, the same files as `three/examples/jsm/*`), `three/webgpu`, `three/tsl`, all defined in the `exports` map ✅[^pkg] | Resolved by a build tool, or by an import map in the browser |
| Addons | Controls, loaders and post-processing effects in the `addons/` directory; they need no separate install but do need to be imported separately, unlike third-party projects, which must be installed separately ✅[^install] | Reached through `three/addons/...` |
| Migration Guide | A wiki page with one section per release pair, such as `186 → 187`, whose entries say what "has been removed", "has been renamed" or "has been deprecated" ✅[^wiki-mig] | Linked from each release's notes |
| `@types/three` | The TypeScript types. Their home is the three-ts-types repository, whose updates are pushed to DefinitelyTyped periodically and released as the `@types/three` npm package ✅[^ttt] | Versioned against `three` by major and minor only (§3.5) |
| React Three Fiber | `@react-three/fiber`, a React renderer for three.js ✅[^r3f-intro] | `<Canvas>` hosts the scene; hooks such as `useFrame` and `useThree` work only inside it (§5.7) |
| drei | `@react-three/drei`, helpers for R3F (§6) | Built on R3F |

## 3. How it works

### 3.1 From a release to an npm version

1. A release is tagged `r187`; the GitHub releases API records it as published at `2026-10-30T08:03:18Z` from the target branch `dev` ✅[^gh-rel].
2. The `package.json` at that tag names the package `three` with version `0.187.0` ✅[^pkg]. the release number sits in the minor position of a version whose major is 0.
3. The release notes link to the Migration Guide section for that release (`#186--187` for r187) ✅[^rel-r187], where the breaking changes are written out.

### 3.2 Deprecation and removal

1. An API is first marked as deprecated, with its replacement: in 186 → 187, `MeshPhysicalMaterial.iridescenceThicknessRange` "has been deprecated" and is now `iridescenceThicknessMinimum` and `iridescenceThicknessMaximum` ✅[^wiki-mig].
2. Deprecation warnings last for 10 releases. The 140 → 141 section first stated the rule: legacy code is going to be removed from the core after ten releases, so try to avoid too large upgrade steps (not r70 to r140, but r70 -> r80 -> r90 etc.) ✅[^wiki-mig].
3. Then the code goes: the Global section of the r187 notes reads "Remove code deprecated in r177. #34517", ten releases after r177; the notes also list "Exclude deprecated iridescenceThicknessRange." ✅[^rel-r187].

### 3.3 How `three` and `three/addons/...` resolve

- **With a build tool.** The manual's first route installs `three` from npm; when Vite builds the app, it sees imports for `'three'` and pulls the three.js files from `node_modules/` ✅[^install]. A subpath such as `three/addons/controls/OrbitControls.js` is mapped by the `exports` entry `"./addons/*": "./examples/jsm/*"` (§4.3).
- **Without a build tool.** A browser does not know what `'three'` (an npm package) means, so `index.html` needs an import map that defines where to get the package; the manual's map points `three` at `build/three.module.js` and the prefix `three/addons/` at `examples/jsm/`, both on `cdn.jsdelivr.net` with a `<version>` placeholder ✅[^install]. The term for a name like `three` is a bare specifier: since 136 → 137, the ES6 import of three.js and `examples/jsm` modules in web sites requires an import map "to resolve the three bare import specifier" ✅[^wiki-mig].

### 3.4 The one-copy check

At tag r187, `src/Three.Core.js` checks `window.__THREE__` when it loads: if it is already set, it warns `'WARNING: Multiple instances of Three.js being imported.'`; otherwise it stores `REVISION` there ✅[^core]. So it is the second copy of the core on a page that prints the warning.

### 3.5 How `@types/three` gets its version

1. The types are written in three-ts-types and periodically pushed to DefinitelyTyped, which releases them as `@types/three` (§2).
2. DefinitelyTyped's publisher sets an `@types` package's version from the `major.minor.9999` number in its `package.json`; only the major and minor numbers are aligned with the library, and the patch number starts at zero and is incremented each time a new package is published for the same major/minor version of the library ✅[^dt].
3. The npm registry's latest `@types/three` (read 2026-12-16) is `0.187.0`, published from the `types/three` directory of DefinitelyTyped, with `typeScriptVersion` `5.6` ✅[^reg-types].

### 3.6 How React Three Fiber drives three.js

1. R3F expresses three.js in JSX: `<mesh />` dynamically turns into `new THREE.Mesh()` ✅[^r3f-intro].
2. `<Canvas>` creates a `THREE.WebGLRenderer` with `antialias=true`, `alpha=true` and `powerPreference="high-performance"`, sets `outputColorSpace = THREE.SRGBColorSpace` and `toneMapping = THREE.ACESFilmicToneMapping`, and creates a perspective camera (orthographic if `orthographic` is true), a `THREE.Scene` into which all the JSX is rendered, and a `THREE.Raycaster` ✅[^r3f-canvas].
3. `useFrame` runs its callback on every rendered frame, just before the frame is rendered, with the state and a clock delta in seconds, and unsubscribes when the component unmounts. A positive numerical `renderPriority` disables automatic rendering altogether, so the component must render, and callbacks run in ascending priority order; negative indices do not take over the render loop ✅[^r3f-hooks].
4. With `frameloop="demand"`, R3F renders frames whenever it detects prop changes throughout the component tree, and `invalidate()` merely requests a new frame: calling it several times does not render several times ✅[^r3f-perf].

## 4. Worked examples

### 4.1 Install with npm and Vite

The manual's first route, run in the project folder; `npx vite build` writes the production build to `dist/`, and `node_modules/` should not be uploaded to the web host or committed ✅[^install].

```sh
npm install --save three
npm install --save-dev vite
npx vite          # development server, e.g. http://localhost:5173
npx vite build    # production build into dist/
```

### 4.2 An import map pinned to r187

The threejs.org `llms.txt` (read 2026-12-16) calls a `cdnjs` `r128/three.min.js` script tag outdated and gives this as the modern pattern ✅[^llms].

```html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
</script>
```

Both entries carry the same version, as the manual requires (§5.6).

### 4.3 Resolving an addon import through the `exports` map

Input: `import { OrbitControls } from 'three/addons/controls/OrbitControls.js'`, the manual's addon example. The `exports` map at r187 has `"./addons/*": "./examples/jsm/*"` ✅[^pkg], so:

| Import | `exports` key | File in the package |
|---|---|---|
| `three` | `.` | `./build/three.module.js` (import) or `./build/three.cjs` (require) |
| `three/addons/controls/OrbitControls.js` | `./addons/*` | `./examples/jsm/controls/OrbitControls.js` |
| `three/examples/jsm/controls/OrbitControls.js` | `./examples/jsm/*` | `./examples/jsm/controls/OrbitControls.js` (the same file) |
| `three/webgpu` | `./webgpu` | `./build/three.webgpu.js` |

### 4.4 What a version range on `three` admits

node-semver gives `^0.2.3` := `>=0.2.3 <0.3.0-0`, `~0.2.3` := `>=0.2.3 <0.3.0-0` and `^0.x` := `>=0.0.0 <1.0.0-0` ✅[^semver]. Applied to `three`:

| Range in `package.json` | Expands to | Admits `0.187.1`? | Admits `0.188.0` (r188)? |
|---|---|---|---|
| `^0.187.0` | `>=0.187.0 <0.188.0-0` | yes | no |
| `~0.187.0` | `>=0.187.0 <0.188.0-0` | yes | no |
| `^0.x` | `>=0.0.0 <1.0.0-0` | yes | yes |

So on a `0.x` version, the caret and the tilde give the same upper bound.

### 4.5 Upgrading an r165 project to r187

The Migration Guide recommends updating old projects in increments of 10 ✅[^wiki-mig]. r165 → r175 → r185 → r187, reading at each step the sections between the two releases (for the last step, 185 → 186 and 186 → 187) and fixing the deprecation warnings before the code they point at is removed.

### 4.6 An R3F component that animates without re-rendering

The R3F pitfalls page's pattern: mutate through a ref inside `useFrame` and use `delta`, so the app is refresh-rate independent and runs at the same speed everywhere ✅[^r3f-pit].

```jsx
const meshRef = useRef()
useFrame((state, delta) => (meshRef.current.position.x += delta))
return <mesh ref={meshRef} />
```

### 4.7 R3F with `WebGPURenderer`

The R3F Canvas page imports `WebGPURenderer` from `three/webgpu` and creates it in an async `gl` factory that awaits `renderer.init()`; R3F waits for the returned promise before rendering the scene ✅[^r3f-canvas].

```jsx
<Canvas
  gl={async (props) => {
    const renderer = new THREE.WebGPURenderer(props as any)
    await renderer.init()
    return renderer
  }}>
```

## 5. Reference & invariants

### 5.1 `package.json` at r187

| Key | Value ✅[^pkg] |
|---|---|
| `name`, `version`, `type` | `three`, `0.187.0`, `module` |
| `exports["."]` | `import` → `./build/three.module.js`, `require` → `./build/three.cjs` |
| Other `exports` | `./examples/fonts/*`, `./examples/jsm/*`, `./addons` → `./examples/jsm/Addons.js`, `./addons/*` → `./examples/jsm/*`, `./src/*`, `./webgpu` → `./build/three.webgpu.js`, `./tsl` → `./build/three.tsl.js` |
| `sideEffects` | `./src/nodes/**/*` |
| `files` | `build`, `examples/jsm`, `LICENSE`, `package.json`, `README.md`, `src` |

Since 170 → 171, modules related to `WebGPURenderer` and `NodeMaterial` are imported from `three/webgpu`, and modules and functions related to TSL from `three/tsl` ✅[^wiki-mig].

### 5.2 Release dates, r178 to r187

Published dates from the GitHub releases API (UTC) ✅[^gh-rel].

| Release | Published | Release | Published |
|---|---|---|---|
| r178 | 2025-06-30 | r183 | 2026-02-20 |
| r179 | 2025-08-02 | r184 | 2026-04-16 |
| r180 | 2025-09-03 | r185 | 2026-07-01 |
| r181 | 2025-11-19 | r186 | 2026-09-24 |
| r182 | 2025-12-10 | r187 | 2026-10-30 |

From r180 to r187 the gap between two releases ranged from 21 days (r181 to r182) to 85 days (r185 to r186).

### 5.3 Migration Guide, 177 → 178 to 186 → 187

Each row lists the section's entries as the wiki gives them (page last edited 2026-12-15, when it already had a 187 → 188 section above these), shortened ✅[^wiki-mig].

| Section | Entries |
|---|---|
| 177 → 178 | `MultiplyBlending` and `SubtractiveBlending` now require `Material.premultipliedAlpha` set to `true`. |
| 178 → 179 | `Timer` moved into the core (no separate add-on import); `USDZLoader` deprecated (use `USDLoader`); `TRAAPassNode` is now `TRAANode` with a new setup; `WebGLRenderer` parameter `reverseDepthBuffer` renamed `reversedDepthBuffer`; TSL `label()` renamed `setName()`; `GaussianBlurNode` custom sigma values must be doubled to restore the previous blur strength. |
| 179 → 180 | `DepthOfFieldNode` has a new implementation and API; `RGBELoader` renamed `HDRLoader`; `RGBMLoader` removed; the `resolution` properties of `ReflectorNode`, `AnamorphicNode` and `GaussianBlurNode` renamed `resolutionScale` (scalars, not `Vector2`); defines `USE_REVERSEDEPTHBUF` → `USE_REVERSED_DEPTH_BUFFER` and `USE_LOGDEPTHBUF` → `USE_LOGARITHMIC_DEPTH_BUFFER`. |
| 180 → 181 | PBR indirect specular and energy conservation changed (rough materials a bit brighter); PMREM reflections improved; `WebGPURenderer` async methods such as `renderAsync()` deprecated; `waitForGPU()` removed; `KTX2Loader.detectSupportAsync()` deprecated; TSL `PI2` renamed `TWO_PI`; `GTAONode` AO only in the r channel; `PassNode` `setResolution()`/`getResolution()` renamed `setResolutionScale()`/`getResolutionScale()`; `AfterImageNode.damp` is a `Node<float>`; `WaterMesh` `resolution` renamed `resolutionScale`; the API docs are generated from JSDoc and only in English. |
| 181 → 182 | `PCFSoftShadowMap` with `WebGLRenderer` deprecated (`PCFShadowMap` is now soft as well); `WebGPURenderer` `colorBufferType` renamed `outputBufferType`; `VOXLoader.load()` result changed. |
| 182 → 183 | `PostProcessing` renamed `RenderPipeline`; `SSRNode` blend changed to additive blending; `Clock` deprecated (use `Timer`); `WebGPURenderer` shadows improved (shadow bias may need removing or lowering); `RoomEnvironment` scene position updated; a legacy gamma correction of `Sky` and `SkyMesh` removed; `MeshPostProcessingMaterial` removed; `WebGLCubeRenderTarget` no longer usable with `WebGPURenderer` (use `CubeRenderTarget`). |
| 183 → 184 | Background and environment map rotation aligned with how 3D objects are rotated; `FirstPersonControls` has a new interaction model; use `renderer.state.pixelStorei()` for manual pixel storage values; `FBXLoader` converts +Z-up models into +Y-up; `VTKLoader` deprecated; `FileLoader.load()` and `ImageBitmapLoader.load()` have no return value (use `onLoad()`). |
| 184 → 185 | `WebGPURenderer` premultiplied alpha changed; `SSAAPassNode` `clearColor`/`clearAlpha` removed; `SVGLoader.createShapes()` deprecated; `AnamorphicNode` removed; `DRACOLoader.setDecoderConfig()` deprecated; `PLYLoader` and `PLYExporter` honor data types; `GTAONode` AO changed; `LWOLoader` deprecated; TSL `directionToColor()`/`colorToDirection()` renamed `packNormalToRGB()`/`unpackRGBToNormal()`; `inverseTransformDirection()` deprecated in the WebGL shaders; `Object3D.updateWorldMatrix()` honors `matrixWorldNeedsUpdate`; `TiledLighting` removed (use `ClusteredLighting`); `Matrix3.translate()`, `scale()` and `rotate()` deprecated; `DRACOExporter.parse()` replaced with `parseAsync()`; `SSRNode` and `SSGINode` changes. |
| 185 → 186 | `Object3D` has a `dispose()` method; `GTAONode` `distanceExponent` and `distanceFallOff` deprecated; `BufferGeometryUtils.toTrianglesDrawMode()` changes the index in place; `LightProbeGrid` renamed `LightProbeGridWebGL`; `PCFSoftShadowMap` with `WebGPURenderer` removed (use `PCFShadowMap`); `SimplifyModifier` reimplemented and `modify()` now async; `Source` renamed `TextureSource`; the `up` uniform of `Sky` and `SkyMesh` removed; `DotScreenNode` and `RGBShiftNode` parameters can be numbers or node objects. |
| 186 → 187 | TSL implicitly coerces math operands and parameters to broader common types; PMREMs are based on cube render targets and `CubeUVReflectionMapping` has been removed (materials look slightly different); both renderers use `WeakRef` and `FinalizationRegistry` internally; the XR camera's matrices are derived from the first sub camera; `WebGLRenderer.setViewport()` and `setScissor()` no longer scale by pixel ratio when a render target is bound; the `pixelSize` parameter of `pixelationPass()` is just a Number; custom lights are registered with `CustomLight.registerNode( CustomLightNode )`; TSL treats struct storage buffers as arrays (`storage.element( 0 ).get( 'member' )`); `MeshPhysicalMaterial.iridescenceThicknessRange` deprecated. |

Two entries are rules a user must follow: custom 3D object types with their own `dispose()` must call `super.dispose();` (185 → 186), and code that sets `matrixAutoUpdate` to `false` and updates `Object3D.matrix` directly must set `Object3D.matrixWorldNeedsUpdate` to `true` (184 → 185) ✅[^wiki-mig].

### 5.4 Version ranges (node-semver 7.7.3)

| Rule | Text ✅[^semver] |
|---|---|
| Tilde | Allows patch-level changes if a minor version is specified on the comparator, minor-level changes if not. |
| Caret | Allows changes that do not modify the left-most non-zero element: patch and minor updates for `1.0.0` and above, patch updates for `0.X >=0.1.0`, no updates for `0.0.X`. |
| Assumption | Caret ranges presume there will not be breaking changes between `0.2.4` and `0.2.5`. |

### 5.5 `@types/three`

- `@types` packages always type packages of the same version, so `@types/foo@5.4.x` is for `foo@5.4.x`; all changes, breaking or not, are published as patch revisions unless paired with a major/minor bump. If users make sure versions correspond between JavaScript packages and their `@types` packages, `npm update` should typically just work ✅[^dt].

### 5.6 Rules for installing and importing

The manual's installation page states these ✅[^install].

- **Same version, same CDN.** "IMPORTANT: Import all dependencies from the same version of three.js, and from the same CDN."
- **Replace `<version>`.** Do not forget to replace `<version>` in the import map with an actual version of three.js; the npm version list has the most recent one.
- **Keep the import map updated.** Without a build tool, keep the import map updated with any dependencies (and dependencies of dependencies) the application requires.
- **Import addons separately.** Addons do not need to be installed separately, but do need to be imported separately.

### 5.7 React Three Fiber v9

| Item | Value |
|---|---|
| React pairing and install | R3F must pair with a major version of React: `@react-three/fiber@8` with `react@18`, `@react-three/fiber@9` with `react@19`; the install command adds `three`, `@types/three` and `@react-three/fiber` together ✅[^r3f-intro] |
| `<Canvas>` defaults | `gl`, `scene`, `raycaster`: `{}`; `camera`: `{ fov: 75, near: 0.1, far: 1000, position: [0, 0, 5] }`; `shadows`: `false`; `frameloop`: `always` (also `demand`, `never`); `orthographic`: `false`; `dpr`: `[1, 2]`; `legacy`, `linear`, `flat`: `false`; `eventPrefix`: `offset`. `flat` uses `THREE.NoToneMapping` instead of `THREE.ACESFilmicToneMapping`; `linear` switches off automatic sRGB color space and gamma correction ✅[^r3f-canvas] |
| Renderer ownership | A renderer created with a factory function is owned by R3F and disposed automatically; an existing renderer instance passed in is owned by the user ✅[^r3f-canvas] |
| `useFrame` and `useThree` | `useFrame((state, delta, xrFrame) => { ... })`, with an optional numerical `renderPriority` as second argument; `useThree()` returns the state model (renderer, scene, camera, canvas size and more) and is reactive, and a selector such as `useThree((state) => state.camera)` avoids needless re-renders ✅[^r3f-hooks] |

Rules: hooks can only be used inside the `Canvas` element, because they rely on context, and "You should never setState" inside `useFrame` ✅[^r3f-hooks].

## 6. Trade-offs, pitfalls & misconceptions

### Misconception: a caret range on `three` lets the next release in

**False.** On a `0.x` version at or above `0.1.0` a caret allows patch updates only (`^0.2.3` := `>=0.2.3 <0.3.0-0`), while a range like `^0.x` admits any `0.x` version (`>=0.0.0 <1.0.0-0`) ✅[^semver]. So `^0.187.0` stays below `0.188.0` (§4.4). **Harm:** a range that does admit new releases, such as `^0.x`, takes in their removals; the r187 notes, for example, remove the code deprecated in r177 ✅[^rel-r187]. **Instead:** write `^0.187.0` or `~0.187.0` and move to a new release on purpose, with the Migration Guide.

### Misconception: a caret range on `@types/three` keeps out breaking type changes

**False.** node-semver's caret presumes no breaking changes between patch versions ✅[^semver], but DefinitelyTyped publishes all changes, breaking or not, as patch revisions ✅[^dt]. **Harm:** a `^0.187.0` range on `@types/three` can bring breaking type changes in a patch update. **Instead:** keep `three` and `@types/three` on the same major and minor, and expect type changes in `@types/three` patch updates.

### Misconception: the `@types/three` patch number follows the `three` patch number

**False.** The patch version of a type declaration package is unrelated to the library patch version; only major and minor are aligned. **Harm:** the types can fall behind: type package updates may lag library updates by days, weeks or even months, and of the reasons versions get out of sync, DefinitelyTyped calls only this last one typically problematic ✅[^dt]. **Instead:** match the major and minor (`@types/three` `0.187.x` with `three` `0.187.x`).

### Misconception: `@types/three` types every addon

**False.** Complete declaration files for every `examples/jsm` module are not a goal of three-ts-types, because of the number of example modules and how quickly they are modified; for a module without types, the project asks for a PR adding them or an issue requesting them ✅[^ttt]. **Harm:** such an addon has no types in a TypeScript project.

### Misconception: deprecated code can wait, and one big upgrade is as good as small steps

**False.** Legacy code is removed from the core after ten releases, and the guide says not to upgrade from r70 to r140 but in a more incremental fashion (r70 -> r80 -> r90 etc.) ✅[^wiki-mig]. **Harm:** a jump past the removal skips the deprecation warnings that named the replacement, and the removed API is simply gone, as `CubeUVReflectionMapping` is in r187 (§5.3). **Instead:** update in increments of 10 and fix the warnings at each step (§4.5).

### Misconception: mixing CDN versions or CDNs in an import map is harmless

**False.** The manual says mixing files from different sources may cause duplicate code to be included, or even break the application in unexpected ways; it also notes two costs of the CDN route: the import map must be kept updated with dependencies of dependencies, and if the CDN hosting them goes down temporarily, the website stops working too ✅[^install]. **Instead:** import every dependency from the same three.js version and the same CDN (§5.6).

### Misconception: loading three.js twice on a page is harmless

**False.** The r187 core warns `WARNING: Multiple instances of Three.js being imported.` when `window.__THREE__` is already set ✅[^core], and the manual warns that mixing files from different sources may cause duplicate code or break the application (previous entry). **Instead:** treat the warning as a sign that two copies of the core reached the page, and make every import resolve to one copy.

### Misconception: `setState` inside `useFrame` is the React way to animate

**False.** The R3F pitfalls page says there is no reason to: it complicates a simple update by routing it through React's scheduler and triggering component renders. Fixed increments are also wrong: `position.x += 0.1` instead of `position.x += delta` makes the project run at different speeds depending on the end user's system ✅[^r3f-pit]. **Harm:** component renders on every frame, and speed that depends on the system. **Instead:** mutate through a ref inside `useFrame` with `delta` (§4.6); mutating props is considered safe as long as the component is the only entity that mutates ✅[^r3f-pit].

### Misconception: rapidly changing store state can be bound reactively

**False** for fast updates: state managers and selective state are fine, but not for updates that happen rapidly, such as a value animated inside the store at 60 fps; instead, fetch the state directly in `useFrame`, for example `ref.current.position.x = api.getState().x` with Zustand ✅[^r3f-pit].

### Misconception: a `useThree` selector makes three.js internals reactive

**False.** "Reactivity does not include deeper three.js internals": `useThree((state) => state.camera.zoom)` cannot be expected to re-render on a zoom change, while `useThree((state) => state.camera)` re-renders only when the default camera is exchanged ✅[^r3f-hooks]. **Instead:** read fresh state with `get()` where needed.

### Misconception: R3F hooks work anywhere in the React tree

**False.** `useThree` called in the component that renders `<Canvas>` "will just crash"; hooks work only inside the `Canvas` element, so the fix is a child component of `<Canvas>` that calls the hook ✅[^r3f-hooks].

### Misconception: mounting and unmounting objects is cheap

**False.** Creating objects can be expensive: every material or light has to compile and every geometry is processed, and re-mounting makes buffers and materials get re-initialized or compiled. Instead, share materials and geometries (for example with `useMemo`) and toggle `visible` instead of mounting stages conditionally ✅[^r3f-pit].

### Misconception: creating a `Vector3` per frame is free

**False.** `new THREE.Vector3(x, y, z)` inside `useFrame` creates a new vector 60 times a second, which allocates memory and forces the garbage collector to eventually kick in; set up re-used objects in global or local space instead, and the garbage collector stays silent ✅[^r3f-pit].

### Misconception: plain three.js loaders inside a component are fine

**False.** A `TextureLoader` called in a component's effect re-fetches and re-parses for every component instance; `useLoader` caches assets and makes them available throughout the scene ✅[^r3f-pit].

### Misconception: `invalidate()` renders a frame now

**False.** `invalidate()` merely requests a new frame. **Harm:** a synchronous animation started at the same moment has already progressed when the first frame renders, which leads to a visible jump. **Instead:** schedule a render with `invalidate()` first, then start the animation in the next frame ✅[^r3f-perf]. Under `frameloop="demand"`, anything that mutates props outside React, such as camera controls, leaves the display stale unless it calls `invalidate`; drei's controls do this automatically ✅[^r3f-perf].

### R3F v8 → v9 breaking changes

- v9 is a compatibility release for React 19 and contains breaking changes when Strict Mode is used: `StrictMode` is now inherited from a parent renderer such as `react-dom`, which may affect the app's behaviour; if something works in production but fails in development, strict mode has flushed out a side effect ✅[^r3f-v9].
- The `gl` callback now receives constructor parameters instead of just the canvas (`gl={(props) => new WebGLRenderer(props)}`), and automatic sRGB conversion of texture props has been removed: built-in materials handle color textures, while custom materials or shaders must annotate color textures with `texture.colorSpace = THREE.SRGBColorSpace` ✅[^r3f-v9].
- Types: `Props` is now `CanvasProps`; hardcoded exports such as `MeshProps` are removed (use `ThreeElements['mesh']`); the `Node`, `Object3DNode`, `BufferGeometryNode`, `MaterialNode` and `LightNode` helpers are combined into `ThreeElement`; `act` is now exported from React itself ✅[^r3f-v9].

### Edge cases and notes between sources

- **R3F's clock is a deprecated class.** The R3F hooks page types `state.clock` as `THREE.Clock` ✅[^r3f-hooks], while the Migration Guide deprecated `Clock` in 182 → 183 in favour of `Timer` ✅[^wiki-mig]. Both hold: R3F v9's docs still expose a three.js class that three.js has deprecated.
- **R3F's soft shadows use a deprecated type.** `<Canvas shadows>` creates a `THREE.PCFSoftShadowMap` ✅[^r3f-canvas]; since 181 → 182, `PCFSoftShadowMap` with `WebGLRenderer` is deprecated and `PCFShadowMap` is soft as well (§5.3).
- **The `v` in the manual's version example.** The manual's example version is written `"v0.149.0"` ✅[^install], while `llms.txt` pins `three@0.187.0` ✅[^llms] and the version at tag r187 is `0.187.0` with no `v` (§5.1). The npm version has no `v`; whether the CDN also accepts the `v` form is not stated by these sources.
- **An old CDN note.** In 127 → 128 the guide said that `examples/jsm` modules importing the bare specifier `three` breaks working with modules in CDNs such as jsdelivr and unpkg; since 136 → 137 an import map resolves the bare specifier ✅[^wiki-mig], which is what the manual uses on `cdn.jsdelivr.net` (§3.3). The old note holds only for pages without an import map.
- **Dated colour-management advice.** The R3F scaling-performance page still gives `THREE.ColorManagement.enabled = true` for r150 and `THREE.ColorManagement.legacyMode = false` for r139 to r149, for materials or colors created outside the Canvas ✅[^r3f-perf]; the Canvas page says that in recent versions of three.js `THREE.ColorManagement.enabled` will be set to true ✅[^r3f-canvas].
- ⚖️ open conflict: **what `legacy` does.** The R3F Canvas page describes the `legacy` prop as "Enables THREE.ColorManagement in three r139 or later" ✅[^r3f-canvas] (Rank 1); the R3F hooks page describes the `legacy` state as "Disables global color management via THREE.ColorManagement" ✅[^r3f-hooks] (Rank 1). No Rank 1 source here settles it.
- **drei does not use `three/examples/jsm`.** drei, a growing collection of useful helpers and ready-made abstractions for `@react-three/fiber` installed as `@react-three/drei`, uses the stand-alone `three-stdlib` instead of `three/examples/jsm` ✅[^drei].
- **The community list ages.** The manual's Libraries and Plugins page lists externally developed libraries (react-three-fiber under "Wrappers and Frameworks"); the list is maintained by the community and not guaranteed to be up to date ✅[^libs].
- **The wiki runs ahead of r187.** When read, the Migration Guide already had a 187 → 188 section (§5.3); its entries do not apply to r187.

## References

- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living (last edited 2026-12-15). Rank 1. Backs: Summary, §2, §3.2, §3.3, §4.5, §5.1, §5.3, §6. [^wiki-mig]
- [Release r187](https://github.com/mrdoob/three.js/releases/tag/r187) — three.js authors, 2026. Rank 1. Backs: §1, §2, §3.1, §3.2, §6. [^rel-r187]
- [GitHub releases API for mrdoob/three.js](https://api.github.com/repos/mrdoob/three.js/releases?per_page=10) — three.js authors via GitHub, 2026. Rank 1. Backs: §3.1, §5.2. [^gh-rel]
- [package.json at r187](https://github.com/mrdoob/three.js/blob/r187/package.json) — three.js authors, 2026. Rank 1. Backs: §2, §3.1, §4.3, §5.1. [^pkg]
- [src/Three.Core.js at r187](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/Three.Core.js) — three.js authors, 2026. Rank 1. Backs: §3.4, §6. [^core]
- [Installation (manual)](https://threejs.org/manual/pages/installation.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Summary, §2, §3.3, §4.1, §5.6, §6. [^install]
- [Libraries and Plugins (manual)](https://threejs.org/manual/pages/libraries-and-plugins.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §6. [^libs]
- [three.js llms.txt](https://threejs.org/docs/llms.txt) — three.js authors, living (read 2026-12-16). Rank 1. Backs: §4.2, §6. [^llms]
- [Introduction (React Three Fiber)](https://r3f.docs.pmnd.rs/getting-started/introduction) — pmndrs, living (read 2026-12-16). Rank 1. Backs: Summary, §2, §3.6, §5.7. [^r3f-intro]
- [Hooks (React Three Fiber)](https://r3f.docs.pmnd.rs/api/hooks) — pmndrs, living (read 2026-12-16). Rank 1. Backs: §3.6, §5.7, §6. [^r3f-hooks]
- [Canvas (React Three Fiber)](https://r3f.docs.pmnd.rs/api/canvas) — pmndrs, living (read 2026-12-16). Rank 1. Backs: §3.6, §4.7, §5.7, §6. [^r3f-canvas]
- [Scaling performance (React Three Fiber)](https://r3f.docs.pmnd.rs/advanced/scaling-performance) — pmndrs, living (read 2026-12-16, v9.8.2 build). Rank 1. Backs: §3.6, §6. [^r3f-perf]
- [Performance pitfalls (React Three Fiber)](https://r3f.docs.pmnd.rs/advanced/pitfalls) — pmndrs, living (read 2026-12-16). Rank 1. Backs: §4.6, §6. [^r3f-pit]
- [v9 Migration Guide (React Three Fiber)](https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide) — pmndrs, living (read 2026-12-16). Rank 1. Backs: §6. [^r3f-v9]
- [pmndrs/drei](https://github.com/pmndrs/drei) — pmndrs, living (read 2026-12-16). Rank 1. Backs: §6. [^drei]
- [three-types/three-ts-types](https://github.com/three-types/three-ts-types) — three-types, living (read 2026-12-16). Rank 1. Backs: §2, §6. [^ttt]
- [DefinitelyTyped README at 08e6867](https://raw.githubusercontent.com/DefinitelyTyped/DefinitelyTyped/08e6867b99808cb8730702aa549eac3796a0544e/README.md) — DefinitelyTyped, 2026. Rank 1. Backs: §3.5, §5.5, §6. [^dt]
- [node-semver README at v7.7.3](https://raw.githubusercontent.com/npm/node-semver/v7.7.3/README.md) — npm, living (tag v7.7.3). Rank 1. Backs: §4.4, §5.4, §6. [^semver]
- [@types/three latest (npm registry)](https://registry.npmjs.org/@types/three/latest) — npm registry, 2026 (read 2026-12-16). Rank 2. Backs: §3.5. [^reg-types]

## Related

- `knowledge/versioning/semantic-versioning.md` — `MAJOR.MINOR.PATCH` and major version zero, in general.
- `knowledge/javascript/modules/es-modules.md` — ES modules, bare specifiers and import maps in general.
- `knowledge/javascript/best-practices/browser-component-frameworks.md` — React re-render rules behind the R3F pitfalls.
- `knowledge/threejs/index.md` — the Three.js topic.
- `knowledge/threejs/renderers-and-tsl/index.md` — `three/webgpu`, `three/tsl`, `WebGPURenderer` and TSL in depth.
- `knowledge/webgpu/` — the WebGPU API that `WebGPURenderer` runs on (created on a separate branch).
