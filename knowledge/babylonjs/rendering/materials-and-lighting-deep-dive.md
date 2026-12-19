---
schema: deep-dive/v1
topic: babylonjs/rendering
status: verified
applies-to: ["Babylon.js 9.x (source cited at tag 9.40.0)", "doc.babylonjs.com as fetched on 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: babylonjs/rendering/materials-standard-pbr-node.md, on: 2026-12-16 }
  - { path: babylonjs/rendering/lights-and-shadows.md, on: 2026-12-16 }
tags: [babylonjs, materials, pbr, openpbr, node-material, image-based-lighting, color-space, lights, shadows, cascaded-shadow-maps]
ranked-sources: true
---

# Babylon.js 9 materials, image-based lighting, lights and shadows

## Summary
**TL;DR:** A Babylon.js surface's look comes from three parts configured in different places: a material (`StandardMaterial`, the physically based rendering (PBR) family, `OpenPBRMaterial` or a `NodeMaterial`), the light that reaches it (a limited number of analytic lights per material, plus an environment texture for image-based lighting), and the shadow generators that block light. The pitfalls the sources describe come from mismatched assumptions between these parts: colour space, light falloff, the per-material light limit and the shadow depth range.
**Use this when:** choosing a material class or PBR workflow, setting up an `.env` environment, loading a Node Material Editor snippet, deciding which colour space a texture needs, assigning lights to meshes, or tuning `ShadowGenerator` / `CascadedShadowGenerator` (filters, bias, depth range).
**Depth:** material classes and property names, the PBR light model, colour space per material class, building and loading node materials, environment files, the light types and per-material light assignment, the shadow-map mechanism, shadow filters and their fallbacks, bias and normal bias, cascaded shadow maps, defaults at tag 9.40.0, and the misconceptions the sources refute. Not covered (no saved source): texture formats and compression (KTX2, Basis Universal), sampling modes, `RenderTargetTexture` beyond its role as the shadow map, and what `createDefaultEnvironment` creates besides the environment texture.

## 1. Mental model

**The problem.** Materials give meshes colour and texture, and one material can cover as many meshes as you wish ✅[^mat]. A pixel's final colour depends on three things configured in different places: the material, the light that arrives, and whether something blocks that light.

**The thesis (this doc's framing).** Each part carries an assumption about the others: a material assumes a colour space for its textures (§3.2), a PBR material assumes physical light falloff (§3.1), a material listens to a limited number of lights (§3.4), and a shadow generator only sees the depth range it is given (§3.3). The sections below show where each assumption lives and what breaks when they disagree.

**An analogy: a photo studio.** The material is the paint and finish on the object (matte, glossy, metal). The analytic lights are the studio lamps. The environment texture is the room around the set: a shiny object reflects it, and it also adds soft fill light. A shadow generator is a second camera mounted on a lamp: Babylon.js builds a shadow map, a map of the scene generated from the light's point of view ✅[^shadows], and a pixel is in shadow when that camera saw something closer to the lamp.

**Scope.** Babylon.js 9 (9.0.0 to 9.40.0): material classes, PBR workflows, image-based lighting (IBL, lighting a scene from a captured environment image), node materials, colour space, light types and shadows. Engine setup, meshes, cameras, asset loading, WebGL vs WebGPU differences and performance tuning belong to other docs of this topic.

## 2. Concept architecture

### Materials

| Class | What it is |
|---|---|
| `StandardMaterial` | Uses a Blinn-Phong lighting model ingesting specular-glossiness textures ✅[^cs] |
| `PBRMaterial` | Holds all the features required by modern physically based rendering ✅[^pbr] |
| `PBRMetallicRoughnessMaterial`, `PBRSpecularGlossinessMaterial` | Two pre-set simplified versions, each implementing a convention based on the glTF (GL Transmission Format) specifications; the docs call metallic roughness the recommended convention ✅[^pbr] |
| `OpenPBRMaterial` | Present at tag 9.40.0: "A Physically based material that follows the specification of OpenPBR" ✅[^openpbr] |
| `NodeMaterial` | Built from connected blocks; the Node Material Editor (NME), introduced in Babylon.js 4.1, is a visual editor in which you connect blocks together to make shaders ✅[^nme] |

**Two PBR workflows.** In metallic-roughness, the base colour is the measured reflectance at normal incidence (F0) for a metal and the reflected diffuse colour for a non-metal; in specular-glossiness, `specularColor` says how reflective the material is (none to mirror) and `glossiness` says "how sharp is the reflection" ✅[^pbr]. Analogy: metallic-roughness asks "what is it made of?"; specular-glossiness asks "how does it reflect?".

### Environment and textures

The environment texture provides a big part of PBR lighting, in two contributions: radiance, similar to reflection, and irradiance, the diffuse part of image-based lighting ✅[^master].

### Lights

There are five light types ✅[^lights]: **point** (a point in world space emitting in every direction, like a bulb), **directional** (a direction, emitted from everywhere, infinite range), **spot** (a cone from a position toward a direction, set by an angle and an exponent), **hemispheric** (simulated ambient light, defined by a direction, usually up) and **rectangular area** (`RectAreaLight`, a position, width and height, emitting toward -Z).

### Shadows

A `ShadowGenerator` is the required tool to use shadows, each light casting shadows needs its own, and its shadow map is a render target texture (RTT) usually storing depth from the light's point of view ✅[^sg-src]. A `CascadedShadowGenerator` is only available for directional lights and is generally used for large outdoor scenes to simulate the sun ✅[^csm].

## 3. How it works

### 3.1 PBR light falloff and units

Compared with the standard lighting model's arbitrary light range, a PBR light's impact decreases with the inverse of the squared distance, so the farther a surface is, the higher the intensity must be to reach it ✅[^master]. Setting `pbr.usePhysicalLightFalloff = false` makes this compatible with the standard material ✅[^master]. A light's `intensityMode` converts its intensity between lumen, candela (lm/sr), lux (lm/m²) for illuminance and nit (cd/m²) for luminance ✅[^master].

### 3.2 Colour space

A shader should decode a gamma-encoded value to linear before doing arithmetic on it, and the shader does not know whether a value is gamma encoded, so the author has to keep track ✅[^cs]. Each material family handles this differently:

- **`StandardMaterial`** assumes colour-data textures (including the specular texture) are gamma encoded, unless you enable the engine to support sRGB colour space, and non-colour textures are linear; the conversions are baked into the shader and cannot be changed ✅[^cs].
- **PBR materials** read each texture's `gammaSpace` flag to decide whether a colour transfer function is needed, so textures can be exported either gamma encoded or linear ✅[^cs].
- **Node materials** have no expectations about the colour space of any input; the graph's author applies the conversions ✅[^cs].

### 3.3 The shadow map

A shadow generator compares the depth of every pixel with the depth of the shadow casters seen from the light ✅[^shadows]. For a directional light (which uses an orthographic projection), the light frustum is a box, the light's position is set to `-light.direction` at creation, and only things inside the box are rendered into the shadow map ✅[^shadows].

The bias is applied to the normalized depth (0 to 1), so changing the light's near and far values (`shadowMinZ`, `shadowMaxZ`) affects how large the bias should be ✅[^shadows]. When a filter is set at 9.40.0, a light that needs a cube map turns blurred exponential shadow maps (ESM) into ESM, blurred close ESM (CESM) into CESM, and percentage closer filtering (PCF) or percentage closer soft shadows (PCSS) into Poisson sampling; PCF and PCSS also become Poisson sampling when the engine lacks shadow samplers ✅[^sg-src].

**Cascaded shadow maps** (CSM) split the camera's view frustum into sub-frusta called cascades, linearly, logarithmically or a mix set by `lambda` (0 fully linear, 1 fully logarithmic), and generate a shadow map for each ✅[^csm]. Analogy: one detailed map for the street you stand on, coarser maps for the districts farther out.

### 3.4 Which lights reach a material

A single material handles a defined number of simultaneous lights, by default 4, meaning the first four enabled lights in the scene's lights list ✅[^lights].

### 3.5 Building a node material

1. Create it with a name, the scene and options; setting `shaderLanguage` to `ShaderLanguage.WGSL` generates WebGPU shaders directly instead of GLSL ✅[^nm].
2. Connect blocks: `block.connectTo(otherBlock)` picks an output of the first and an available input of the second; to choose, connect a named output to a named input; connecting incompatible connection points throws ✅[^nm].
3. Build: `nodeMaterial.build(true)` builds the vertex and fragment shaders and logs them; `build` throws if the shaders cannot be compiled ✅[^nm].

## 4. Worked examples

### 4.1 From matte to gold with `PBRMetallicRoughnessMaterial`

With `baseColor = new Color3(1.0, 0.766, 0.336)`, `metallic = 0` and `roughness = 1.0`, the sphere shows no reflection and no specular; with `metallic = 1.0` and `roughness = 0`, it needs something to reflect, given by `pbr.environmentTexture = CubeTexture.CreateFromPrefilteredData("/textures/environment.dds", scene)` ✅[^pbr].

### 4.2 An environment from a `.env` file

`scene.createDefaultEnvironment()` loads `environmentSpecular.env` from assets.babylonjs.com; a custom file is set with `scene.environmentTexture = CubeTexture.CreateFromPrefilteredData("textures/environment.env", scene)` ✅[^hdr].

### 4.3 Loading a material from the Node Material Editor

```js
NodeMaterial.ParseFromSnippetAsync("2F999G", scene).then((nodeMaterial) => {
    sphere.material = nodeMaterial;
});
```

Snippet URLs are immutable; `"_BLANK"` starts an empty material, and a file saved from the editor loads with `await NodeMaterial.ParseFromFileAsync("Name For Your Shader", "URL To Your Saved Shader", scene)` ✅[^nm].

### 4.4 Why gamma-encoded values break arithmetic

A value of 0.25 saved to file becomes `pow(0.25, 1/2.2) = 0.5326`. Doubling that in a shader gives 1.0652; decoding first (`pow(0.5326, 2.2) = 0.25`) and then doubling gives the expected 0.5 ✅[^cs].

### 4.5 A basic shadow

`new ShadowGenerator(1024, light)`, then `shadowGenerator.getShadowMap().renderList.push(torus)`, then `ground.receiveShadows = true` ✅[^shadows].

### 4.6 CSM with the wrong camera range

A Playground sample switched from `ShadowGenerator` to `CascadedShadowGenerator` gave very bad shadows because `camera.maxZ` was left at 10000; setting `camera.maxZ` to 200 gave much better shadows ✅[^csm].

### 4.7 Many small lanterns

A game tutorial gives each lantern a `PointLight` with `intensity = 30` and `radius = 2`, then pushes only the meshes that intersect an invisible helper sphere into `light.includedOnlyMeshes` and disposes the sphere, because materials have a default light cap for performance and good performance is possible with many lights when they are small and each affects few meshes; the tutorial notes this is its version before the performance-phase adjustments ✅[^lanterns].

## 5. Reference & invariants

### 5.1 Materials and colour space

- `PBRMaterial` works in specular/glossiness mode by default; at least one of `metallic`, `roughness` or `metallicTexture` has to be set for metallic/roughness mode ✅[^master].
- Moving from `PBRMetallicRoughnessMaterial` to `PBRMaterial` needs renamed properties (not renamed in the richer material, for backward compatibility): `baseColor` → `albedoColor`, `baseTexture` → `albedoTexture`, `metallicRoughnessTexture` → `metallicTexture`, `environmentTexture` → `reflectionTexture`, `normalTexture` → `bumpTexture`, `occlusionTexture` → `ambientTexture` ✅[^master].
- `OpenPBRMaterial` defaults at 9.40.0: `baseWeight` 1, `baseColor` white, `baseMetalness` 0, `specularRoughness` 0.3, `environmentIntensity` 1.0, `maxSimultaneousLights` 4 ✅[^openpbr].
- All colour-data textures (base colour/albedo, specular colour, emissive) should be exported in sRGB; all non-colour textures (roughness, metallic, normal, gloss, ambient occlusion) in linear space ✅[^cs].

### 5.2 Environment textures

- The highly recommended environment texture is an HDR-ready (high dynamic range) DDS or ENV file holding a cube texture with prefiltered mipmaps ✅[^hdr].
- A 512px cube `.env` is around 3 MB against 32 MB unpacked, without significant quality loss ✅[^hdr].

### 5.3 Node materials and lights

- `nodeMaterial.edit()` must be called inside a user interaction, such as a click event ✅[^nm].
- `material.maxSimultaneousLights` changes the per-material light limit (the docs set 6) ✅[^lights].

### 5.4 `ShadowGenerator` (tag 9.40.0)

Rules:
- Casters go into `getShadowMap().renderList`, and receivers need `receiveShadows = true` ✅[^shadows]. `addShadowCaster(mesh, includeDescendants)` adds a caster; `includeDescendants` defaults to true ✅[^sg-src].
- One generator serves one light, and only point, directional and spot lights can cast shadows ✅[^shadows].
- Close ESM and PCSS need the smallest possible `light.shadowMinZ`/`light.shadowMaxZ` range ✅[^shadows].
- `light.autoCalcShadowZBounds` computes `shadowMinZ`/`shadowMaxZ` each frame; it needs `light.autoUpdateExtends` true, and with PCF or PCSS it may miss shadows unless every mesh is both caster and receiver ✅[^shadows].

| Name | Value | |
|---|---|---|
| `FILTER_NONE` … `FILTER_PCSS` | 0 none, 1 ESM, 2 Poisson sampling, 3 blurred ESM, 4 close ESM, 5 blurred close ESM, 6 PCF, 7 PCSS | ✅[^sg-src] |
| `filteringQuality` | default `QUALITY_HIGH`, reserved for PCF and PCSS; HIGH runs PCF on a 5×5 kernel and PCSS with 32 blocker-search taps and 64 PCF taps | ✅[^sg-src] |
| `bias` | default 0.00005: a depth offset in the light direction against acne | ✅[^sg-src] |
| `normalBias` | default 0: an offset along the normal, proportional to the light/normal angle | ✅[^sg-src] |

### 5.5 `CascadedShadowGenerator` (tag 9.40.0)

Rules:
- CSM requires WebGL 2+ ✅[^csm].
- Only `FILTER_NONE`, `FILTER_PCF` and `FILTER_PCSS` are accepted: any other filter logs an error and becomes `FILTER_NONE`, and the constructor turns PCF on when the engine supports shadow samplers ✅[^csm-src].
- After changing `camera.minZ` or `camera.maxZ` once the generator exists, you must call `splitFrustum()` ✅[^csm].
- With `autoCalcDepthBounds = true`, you should raise `lambda`, even to 1, and set `stabilizeCascades` to false, since the splits are recomputed every frame ✅[^csm].

| Name | Default | Notes | |
|---|---|---|---|
| `numCascades` | 4 | allowed values 2 to 4 | ✅[^csm] |
| `lambda` | 0.5 | 0 to 1; the right value depends on the scene and camera use, found by experiment | ✅[^csm] |

## 6. Trade-offs, pitfalls & misconceptions

### Misconceptions

**"`PBRMaterial` is a metallic-roughness material."** Wrong: it works in specular/glossiness mode unless `metallic`, `roughness` or `metallicTexture` is set, and its properties use other names (`albedoColor`, `reflectionTexture`) than `PBRMetallicRoughnessMaterial` (`baseColor`, `environmentTexture`) ✅[^master]. Acting on the belief leaves the material in specular/glossiness mode. Instead, set `metallic` or `roughness` explicitly and use the rename list in §5.1.

**"Switching from `StandardMaterial` to PBR is only a class swap."** The PBR introduction says the simplest setup only changes the class ✅[^pbr], but two things change with it. `StandardMaterial` bakes gamma assumptions into its shader while PBR materials follow each texture's `gammaSpace` ✅[^cs], and PBR uses inverse-square falloff instead of the light's range, so distant surfaces need higher light intensities ✅[^master]. Acting on the belief changes the render: a Babylon.js forum answer notes that the two families render differently because they are not based on the same model ✅[^forum-pbr]. Instead, check each texture's colour space, then re-tune light intensities or set `usePhysicalLightFalloff = false` (§3.1).

**"A light only affects the meshes within its range, so a scene can hold any number of lights."** A forum user with more than four point lights in different places found that only four worked at all ✅[^forum-lights]. The official docs explain why: by default all meshes are considered lit by all lights, even when not physically lit, and more lights produce larger shaders that may not be compatible with phones or small tablets, where Babylon.js tries to recompile with fewer lights ✅[^lights]. The harm is lights that silently do nothing, or, when the limit is raised, heavier shaders. Instead, restrict each light to its meshes with `excludedMeshes` or `includedOnlyMeshes` ✅[^lights], as the lantern example in §4.7 does.

**"Shadow acne is fixed by raising the bias."** Raising the bias removes the acne but introduces peter panning, where shadows are no longer attached to their objects ✅[^shadows]. Instead, bring the bias back to the limit of visible peter panning, then add a little normal bias, which insets the geometry along the normal where the surface is parallel to the light ✅[^shadows].

**"A huge `shadowMinZ`/`shadowMaxZ` range avoids every directional-shadow problem."** The bigger the light frustum in x/y, the less detail the shadow map has, and the more stretched it is in z, the less depth precision; with `shadowMinZ = -100000` and `shadowMaxZ = 5` and no filtering, the shadow disappeared ✅[^shadows]. Instead, keep the range as tight as the scene allows.

**"`CascadedShadowGenerator` uses the light's `shadowMinZ`/`shadowMaxZ`."** Unlike the standard generator, it does not use them, so the docs say not to bother updating them ✅[^csm]. CSM splits the camera range instead (§3.3, §4.6).

### Trade-offs and edge cases

- **Point-light shadows** use cubemap rendering, which can cause performance issues; giving the point light a direction makes Babylon.js use a simple texture instead of the cubemap, when all casters are on one side of the light ✅[^shadows].
- **Strong environment irradiance can wash out shadows**; the docs reduce it separately from the reflection by scaling the polynomials, for example `hdrTexture.sphericalPolynomial.scale(0.1)` once the scene is ready ✅[^master].
- **PBR cost (community view, Rank 6)**: one forum user believes PBR shading is more expensive, mostly noticeable when fill-rate limited (mobile, lower-end GPUs) ✅[^forum-pbr]. This is an opinion, not a measurement.
- **Light units in the PBR pages**: the PBR introduction gives directional and hemispheric illuminance as "(nit, cd/m2)" ✅[^pbr]. That unit is wrong: the docs' own `intensityMode` list ties illuminance to lux (lm/m²) and nit (cd/m²) to luminance (§3.1), as does the 9.40.0 source ✅[^light-src].

### Open conflicts

- ⚖️ open conflict, **default shadow filter**. The Shadows docs page (Rank 1) says the exponential shadow map "is true by default" ✅[^shadows]. The 9.40.0 source (Rank 1) initialises the filter to `FILTER_NONE` ✅[^sg-src].
- ⚖️ open conflict, **highest usable `maxSimultaneousLights`** (both Rank 6, 2019, same forum thread). One user reports an error when going above 12 ✅[^forum-lights]; a reply in the same thread thinks a maximum of 11 lights on a single material cannot currently be exceeded ✅[^forum-lights].

## References
- [Materials](https://doc.babylonjs.com/features/featuresDeepDive/materials) — Babylon.js Documentation, living. Rank 1. Backs: §1 what a material is. [^mat]
- [The Node Material Editor](https://doc.babylonjs.com/toolsAndResources/nme) — Babylon.js Documentation, living. Rank 1. Backs: §2 NME definition. [^nme]
- [Introduction to Physically Based Rendering](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/introToPBR) — Babylon.js Documentation, living. Rank 1. Backs: §2, §4.1, §6 PBR materials and workflows, the light-unit error. [^pbr]
- [Mastering PBR Materials](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/masterPBR) — Babylon.js Documentation, living. Rank 1. Backs: §2, §3.1, §5.1, §6 PBRMaterial modes, renames, falloff, intensity modes, irradiance. [^master]
- [openpbrMaterial.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Materials/PBR/openpbrMaterial.pure.ts) — Babylon.js source, 2026. Rank 1. Backs: §2, §5.1 OpenPBRMaterial and its defaults. [^openpbr]
- [Node Material](https://doc.babylonjs.com/features/featuresDeepDive/materials/node_material/nodeMaterial) — Babylon.js Documentation, living. Rank 1. Backs: §3.5, §4.3, §5.3 building and loading node materials. [^nm]
- [How to Take Control of Color Space](https://doc.babylonjs.com/preparingArtForBabylon/controllingColorSpace) — Babylon.js Documentation, living. Rank 1. Backs: §2, §3.2, §4.4, §5.1, §6 colour space per material. [^cs]
- [Using An HDR Environment For PBR](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/HDREnvironment) — Babylon.js Documentation, living. Rank 1. Backs: §4.2, §5.2 environment files. [^hdr]
- [Introduction To Lights](https://doc.babylonjs.com/features/featuresDeepDive/lights/lights_introduction) — Babylon.js Documentation, living. Rank 1. Backs: §2, §3.4, §5.3, §6 light types, light limit, mesh assignment. [^lights]
- [light.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Lights/light.ts) — Babylon.js source, 2026. Rank 1. Backs: §6 intensity-mode units. [^light-src]
- [Shadows](https://doc.babylonjs.com/features/featuresDeepDive/lights/shadows) — Babylon.js Documentation, living. Rank 1. Backs: §1, §3.3, §4.5, §5.4, §6 shadow generator usage, bias, depth range. [^shadows]
- [shadowGenerator.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Lights/Shadows/shadowGenerator.ts) — Babylon.js source, 2026. Rank 1. Backs: §2, §3.3, §5.4, §6 filter constants, fallbacks, defaults. [^sg-src]
- [Cascaded Shadow Maps](https://doc.babylonjs.com/features/featuresDeepDive/lights/shadows_csm) — Babylon.js Documentation, living. Rank 1. Backs: §2, §3.3, §4.6, §5.5, §6 CSM mechanism and settings. [^csm]
- [cascadedShadowGenerator.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Lights/Shadows/cascadedShadowGenerator.pure.ts) — Babylon.js source, 2026. Rank 1. Backs: §5.5 CSM filter validation and default PCF. [^csm-src]
- [Lanterns (Create a Game guided learning)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/guidedLearning/createAGame/lanterns.md) — Babylon.js Documentation repository, living. Rank 1. Backs: §4.7 lights limited to nearby meshes. [^lanterns]
- [PBR vs Standard Material](https://forum.babylonjs.com/t/pbr-vs-standard-material/20474) — Babylon.js forum, 2021. Rank 6. Backs: §6 Standard vs PBR rendering and cost opinions. [^forum-pbr]
- [Max point lights](https://forum.babylonjs.com/t/max-point-lights/7302) — Babylon.js forum, 2019. Rank 6. Backs: §6 light limit report and open conflict. [^forum-lights]

## Related
- `knowledge/webgpu/`: WebGPU (another session; may not exist yet).
- `knowledge/threejs/`: Three.js, another WebGL/WebGPU scene library (another session; may not exist yet).
- `knowledge/javascript/browser/index.md`: the browser platform; it does not cover canvas or WebGL.
