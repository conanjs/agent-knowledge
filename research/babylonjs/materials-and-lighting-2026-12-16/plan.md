# Research plan: Babylon.js 9 materials, textures, lights and shadows

Request (V, 2026-12-16): "Research Babylon.js (the current major) and turn the result into a knowledge-base topic knowledge/babylonjs/ with best practices." This run covers materials, textures, lights and shadows.

## Question

How do materials, textures, image-based lighting, lights and shadows work in Babylon.js 9 (9.0.0 to 9.40.0), which option fits which case, what values and rules a user must respect, and what goes wrong in practice?

Versions: Babylon.js major 9 (9.0.0 published 2026-03-26, latest 9.40.0 published 2026-12-14). Source files cited at tag `9.40.0` of github.com/BabylonJS/Babylon.js; docs from doc.babylonjs.com (fallback: github.com/BabylonJS/Documentation at commit c64b40b8a26eddf61fdc54bc1aa132557689be04).

## Sub-questions per profile

- **taxonomy**: Name the parts and the terms the official docs and API use: material classes (`StandardMaterial`, `PBRMaterial`, `PBRMetallicRoughnessMaterial`, `PBRSpecularGlossinessMaterial`, `OpenPBRMaterial` if 9.x ships it, `NodeMaterial`), the two PBR workflows (metallic-roughness, specular-glossiness), environment and image-based lighting (IBL) terms (`environmentTexture`, `.env`, `CubeTexture`, `HDRCubeTexture`, `createDefaultEnvironment`, reflection probe), Node Material Editor (NME) terms (blocks, connection points, `build`, snippet), texture classes and formats (`Texture`, KTX2/Basis Universal, `RenderTargetTexture`, sampling modes, `gammaSpace`), the four light types, and the shadow classes (`ShadowGenerator`, `CascadedShadowGenerator`) and filter names. Must find: one definition per term, from Rank 1 or 3 sources, and the 9.x name where a term was renamed.
- **ground-truth**: The exact behaviour and values from the official docs and the 9.40.0 source: defaults and ranges of PBR properties (`metallic`, `roughness`, `albedoColor`, `environmentIntensity`), how `.env` files and `createDefaultEnvironment` set up IBL, how `NodeMaterial` is built and loaded (`build`, `ParseFromSnippetAsync`, `ParseFromFileAsync`, `loadAsync`), texture sampling-mode constants, KTX2 loading, `gammaSpace` and linear vs sRGB rules, light types and their parameters (`range`, `angle`, `exponent`, `intensity`, falloff, `groundColor`), the default `maxSimultaneousLights` (4) and how to raise it, `includedOnlyMeshes`/`excludedMeshes`, shadow-map size, `addShadowCaster`/`getShadowMap().renderList`, `receiveShadows`, filter modes (PCF, PCSS, ESM, blur variants, poisson), `bias`/`normalBias`, `shadowMinZ`/`shadowMaxZ`, which light types each generator supports, and the CSM properties (`numCascades`, `lambda`, `stabilizeCascades`, `autoCalcDepthBounds`). Must find: each value with its source line and modal verb.
- **practitioner**: How the docs and Babylon.js team members (forum, blog) recommend using these in a real scene: building and loading a Node Material from a snippet or file, setting up CSM for a large outdoor scene, controlling color space for textures and render targets, choosing PBR over Standard, preparing `.env` files (sandbox/IBL tool), and per-mesh light assignment. Must find: concrete code with inputs and outputs, and the reasons the source gives.
- **pitfall**: What goes wrong: shadow acne and peter-panning (bias trade-offs), shadows missing because a mesh is not a caster or `receiveShadows` is false, lights silently ignored past `maxSimultaneousLights`, washed-out or too-dark colours from a wrong gamma/linear setting, a black PBR material with no environment texture, CSM depth-bound mistakes, filter modes not supported on some platforms or light types, and beliefs that are false (e.g. "PBR always looks better", "more lights is free"). Must find: each false belief stated, refuted by a source, and the harm of acting on it.

## Out of scope

- Covered by parallel runs of this same topic (`knowledge/babylonjs/`): engine, scene and render loop; meshes and cameras; asset loading, glTF and animation; physics and particles; GUI and WebXR; WebGL vs WebGPU differences (WGSL shaders belong there); performance tuning in depth (material freezing belongs there). The doc links to those by topic, not by content.
- General physically based rendering (PBR) theory beyond what Babylon.js documents.
- Existing docs in `knowledge/`: none covers Babylon.js, 3D materials, lighting or shadows (grep for babylon, three.js, WebGPU, WebGL, sRGB, gamma, KTX, image-based lighting found only unrelated mentions). `knowledge/javascript/browser/index.md` states it does not cover canvas or WebGL. Related by path only: `knowledge/webgpu/` and `knowledge/threejs/` (other sessions; may not exist yet).

## Settings

- `topic: babylonjs/rendering` (the folder is created at synthesis; it does not exist yet).
- `MODE: full-verified`; `CAP: 4` sources per profile.
- Seeds:
  - taxonomy: https://doc.babylonjs.com/features/featuresDeepDive/materials , https://doc.babylonjs.com/toolsAndResources/nme
  - ground-truth: https://doc.babylonjs.com/features/featuresDeepDive/materials/using/introToPBR , https://doc.babylonjs.com/features/featuresDeepDive/lights/shadows , https://doc.babylonjs.com/features/featuresDeepDive/lights/lights_introduction
  - practitioner: https://doc.babylonjs.com/features/featuresDeepDive/materials/node_material , https://doc.babylonjs.com/features/featuresDeepDive/lights/shadows_csm , https://doc.babylonjs.com/preparingArtForBabylon/controllingColorSpace
  - pitfall: https://doc.babylonjs.com/features/featuresDeepDive/materials/using/masterPBR
- Probes: few or none expected (Babylon.js rendering needs a browser and GPU, which the harness runtimes `node24`, `python3`, `c`, `tsc` lack); a `tsc` probe may check an API signature or a constant's type at 9.40.0 if useful.
- Token estimate: 4 workers x about 135k = about 540k; one judge round at up to 80 claims x 2,600 = about 210k; orchestrator about 150k. Total about 0.9M with one judge round, up to about 1.3M with 2 patch rounds.
