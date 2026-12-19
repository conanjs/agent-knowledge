---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/rendering
status: verified
applies-to: ["Babylon.js 9.x (source cited at tag 9.40.0)", "doc.babylonjs.com as fetched on 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/rendering/materials-and-lighting-deep-dive.md]
tags: [babylonjs, materials, standard-material, pbr, openpbr, node-material, node-material-editor, image-based-lighting, environment-texture, color-space, textures]
ranked-sources: true
---

# Babylon.js materials: StandardMaterial, PBR, OpenPBR and node materials

## Summary
**TL;DR:** A material gives meshes colour and texture, and one material can cover as many meshes as you wish ✅[^mat]. Babylon.js 9 offers `StandardMaterial`, a Blinn-Phong model ✅[^cs], the physically based rendering (PBR) family led by `PBRMaterial` ✅[^pbr], `OpenPBRMaterial` in the 9.40.0 source ✅[^openpbr], and `NodeMaterial`, built by connecting blocks ✅[^nme]. The families differ less in their API than in their assumptions: how a texture's colour space is handled ✅[^cs], how light falls off with distance, and how much of the lighting the environment texture provides ✅[^master].
**Use this when:** choosing a material class or a PBR workflow, moving from `StandardMaterial` or `PBRMetallicRoughnessMaterial` to `PBRMaterial`, setting up an environment texture for image-based lighting, deciding which colour space a texture is exported in, or building or loading a node material.
**Not this doc:** light types, the per-material light limit, light units and shadows → `babylonjs/rendering/lights-and-shadows.md`; every claim with its source in one narrative → `babylonjs/rendering/materials-and-lighting-deep-dive.md`. Texture formats and compression (KTX2, Basis Universal) and texture sampling modes are not covered.

## Problem
Changing the material class looks like a rename, but each family brings its own assumptions, and a wrong one changes the render:
- `PBRMaterial` works in specular/glossiness mode unless at least one of `metallic`, `roughness` or `metallicTexture` is set, and several of its properties carry other names than on `PBRMetallicRoughnessMaterial` ✅[^master].
- `StandardMaterial` bakes its colour-space conversions into the shader, and they cannot be changed, so every texture has to match the colour space the shader expects ✅[^cs].
- A PBR light's impact decreases with the inverse of the squared distance instead of following an arbitrary light range, so the farther a surface is, the higher the light intensity needs to be to reach it ✅[^master].
- A metallic, smooth PBR surface needs something to reflect, which an environment texture provides ✅[^pbr].

## Mental model
**Analogy:** a material is a recipe for a surface. `StandardMaterial` is a fixed recipe whose ingredients come pre-measured: it decides for you how each texture's colours are decoded. A PBR material describes what the surface is made of (metal or not, rough or smooth) and expects a room around it to reflect, the environment texture. A node material is an empty kitchen: you write every step, including each colour conversion.

**Artifact:** where each family keeps its assumptions.

```text
                ┌─ StandardMaterial ── Blinn-Phong; colour-space conversions fixed in the shader
mesh.material ──┼─ PBR family ──────── reads each texture's gammaSpace flag; inverse-square light falloff;
                │                      environment texture = reflection (radiance) + diffuse fill (irradiance)
                ├─ OpenPBRMaterial ─── follows the OpenPBR specification (9.40.0 source)
                └─ NodeMaterial ────── your graph of blocks; you insert every colour conversion
```

## How it works

### The material classes
- **`StandardMaterial`** uses a Blinn-Phong lighting model that ingests specular-glossiness textures ✅[^cs].
- **`PBRMaterial`** contains all the features modern physically based rendering requires ✅[^pbr], and it can be configured for either the metallic-roughness or the specular-glossiness model ✅[^cs].
- **`PBRMetallicRoughnessMaterial`** and **`PBRSpecularGlossinessMaterial`** are two pre-set simplified versions, each implementing a convention based on the glTF (GL Transmission Format) specifications; the docs call metallic-roughness the recommended convention ✅[^pbr]. For a `StandardMaterial` user, the simplest PBR setup only changes the class to `PBRMetallicRoughnessMaterial` ✅[^pbr]; the Edge cases below list what changes with it.
- **`OpenPBRMaterial`** is, in the 9.40.0 source, "A Physically based material that follows the specification of OpenPBR" ✅[^openpbr]. Its defaults there: `baseWeight` 1, `baseColor` white, `baseMetalness` 0, `specularRoughness` 0.3, `environmentIntensity` 1.0 and `maxSimultaneousLights` 4 ✅[^openpbr].
- **`NodeMaterial`** lets you create a material based on custom shaders without dealing with shader code ✅[^mat]. Its visual editor, the Node Material Editor (NME), was introduced in Babylon.js 4.1: you connect blocks together to make shaders ✅[^nme].

### Two PBR workflows
- **Metallic-roughness** asks what the surface is made of. `baseColor` is the measured reflectance at normal incidence (F0) when the material is a metal, and the reflected diffuse colour for a non-metal; `metallic` and `roughness` are scalar values ✅[^pbr].
- **Specular-glossiness** asks how the surface reflects. `specularColor` says how reflective the material is, from none to mirror, and `glossiness` says how sharp the reflection is ✅[^pbr].
- **`PBRMaterial` picks the workflow from what you set:** metallic-roughness needs at least one of `metallic`, `roughness` or `metallicTexture`; otherwise it works in specular/glossiness mode by default ✅[^master].

### Image-based lighting and environment textures
Image-based lighting (IBL) lights a surface from an image of its surroundings.
- A big part of PBR lighting comes from the environment texture, in two contributions: radiance, similar to reflection, and irradiance, the diffuse component of IBL ✅[^master].
- The docs highly recommend an HDR-ready (high dynamic range) file, DDS or ENV, holding a cube texture with prefiltered mipmaps ✅[^hdr].
- `scene.createDefaultEnvironment()` loads `environmentSpecular.env` from assets.babylonjs.com; your own file is set with `scene.environmentTexture = CubeTexture.CreateFromPrefilteredData("textures/environment.env", scene)` ✅[^hdr].
- A 512px cube in `.env` form takes around 3 MB against 32 MB unpacked, without significant quality loss ✅[^hdr].

### Textures and colour space
Images saved to file need to be gamma encoded, so a base-colour texture will likely hold gamma-encoded values; a shader should decode them to linear values before calculating with them, and since the shader does not know whether a value is gamma encoded, the author has to keep track ✅[^cs]. Sorting textures into two kinds tells you which is which:

- **Colour data** (base colour/albedo, specular colour, emissive) should be exported in sRGB (standard RGB, the colour space of monitors); **non-colour data** (roughness, metallic, normal, gloss, ambient occlusion) in linear space ✅[^cs].

Each material family then reads textures differently:
- **`StandardMaterial`** assumes colour-data textures, the specular texture included, are gamma encoded, unless you enable the engine to support the sRGB colour space; non-colour textures are assumed linear ✅[^cs].
- **PBR materials** read each texture's `gammaSpace` accessor to know whether a colour transfer function is needed, so textures can be exported either gamma encoded or linear ✅[^cs].
- **Node materials** have no expectations about the colour space of any input: the graph's author applies the conversions ✅[^cs].

### Building and loading a node material
1. **Create** it with `new NodeMaterial(name, scene, options)`. With the option `shaderLanguage` set to `ShaderLanguage.WGSL`, it generates WebGPU shaders (WGSL, WebGPU Shading Language) directly instead of GLSL (OpenGL Shading Language) shaders ✅[^nm].
2. **Connect** blocks. `block.connectTo(otherBlock)` picks an output of the first block and an available input of the second; to choose, connect a named output to a named input, such as `worldInput.output.connectTo(boneBlock.world)`. Connecting two incompatible connection points throws ✅[^nm].
3. **Build** with `nodeMaterial.build(true)`, which builds the vertex and fragment shaders and, with `true`, logs them; `build` throws if the shaders cannot be compiled ✅[^nm].
4. **Or load** an NME result. `NodeMaterial.ParseFromSnippetAsync(id, scene)` loads a snippet, an immutable unique URL the editor saves to, and the id `"_BLANK"` starts an empty material; `NodeMaterial.ParseFromFileAsync(name, url, scene)` loads a file saved from the editor ✅[^nm].
5. **Edit** with `nodeMaterial.edit()`, which must be called inside a user interaction, such as a click event ✅[^nm].

## Worked example
A sphere turned from matte to gold with the metallic-roughness preset, then moved to `PBRMaterial`:

1. `const pbr = new PBRMetallicRoughnessMaterial("pbr", scene)` with `baseColor = new Color3(1.0, 0.766, 0.336)`, `metallic = 0` and `roughness = 1.0`: the sphere shows no reflection at all and no specular ✅[^pbr].
2. Set `metallic = 1.0` and `roughness = 0`: the material now needs something to reflect ✅[^pbr].
3. Add `pbr.environmentTexture = CubeTexture.CreateFromPrefilteredData("/textures/environment.dds", scene)`, a call that creates all the data the materials need ✅[^pbr].
4. To reach the full feature set, move to `PBRMaterial` and rename: `baseColor` becomes `albedoColor`, `metallicRoughnessTexture` becomes `metallicTexture` and `environmentTexture` becomes `reflectionTexture` ✅[^master]. Because `metallic` and `roughness` are set, the material stays in metallic-roughness mode ✅[^master]:

```js
const gold = new PBRMaterial("gold", scene);
gold.albedoColor = new Color3(1.0, 0.766, 0.336);
gold.metallic = 1.0;
gold.roughness = 0;
gold.reflectionTexture = CubeTexture.CreateFromPrefilteredData("/textures/environment.dds", scene);
```

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `PBRMaterial` with only colours and textures set, no `metallic`, `roughness` or `metallicTexture` | It works in specular/glossiness mode ✅[^master] | That mode is the default until one of the three is set ✅[^master] |
| `PBRMetallicRoughnessMaterial` names reused on `PBRMaterial` | Renames needed beyond step 4 above: `baseTexture` → `albedoTexture`, `normalTexture` → `bumpTexture`, `occlusionTexture` → `ambientTexture` ✅[^master] | The richer material kept its names for backward compatibility ✅[^master] |
| `StandardMaterial` swapped for a PBR material | The render changes; a Babylon.js forum answer (Rank 6) says the two render differently because they are not based on the same model ✅[^forum-pbr] | Gamma handling differs per family ✅[^cs], and PBR uses inverse-square falloff; `pbr.usePhysicalLightFalloff = false` makes the falloff compatible with the standard material ✅[^master] |
| Gamma-encoded value used in arithmetic | 0.25 saved to file becomes `pow(0.25, 1/2.2) = 0.5326`; doubled, it gives 1.0652 instead of the expected 0.5 ✅[^cs] | Decode first: `pow(0.5326, 2.2) = 0.25`, then `0.25 * 2.0 = 0.5` ✅[^cs] |
| Normal texture exported with sRGB encoding | Each stored vector aims in a slightly different direction than authored, and the render is incorrect ✅[^cs] | A normal texture is non-colour data, which belongs in linear space ✅[^cs] |
| Gamma-encoded texture fed into a node material | Nothing converts it ✅[^cs] | Node materials have no colour-space expectations; the author applies the transfer functions ✅[^cs] |
| Strong environment lighting | The irradiance can wash out shadows ✅[^master] | Reduce it separately from the reflection by scaling the polynomials, for example `hdrTexture.sphericalPolynomial.scale(0.1)` in `scene.onReadyObservable.addOnce` ✅[^master] |
| `nodeMaterial.edit()` called from page-load code | Not supported by the docs: it must be called inside a user interaction such as a click ✅[^nm] | The editor can also be opened through the Inspector ✅[^nm] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `StandardMaterial` | A forum user (Rank 6) believes PBR shading is more expensive, mostly noticeable when fill-rate limited (mobile, lower-end GPUs); an opinion, not a measurement ✅[^forum-pbr] | Colour-space conversions are baked into the shader and cannot be changed ✅[^cs] |
| `PBRMetallicRoughnessMaterial` | The recommended convention, and the simplest switch from `StandardMaterial` ✅[^pbr] | A simplified preset: `PBRMaterial` is the more fully featured material ✅[^master] |
| `PBRMaterial` | All the features of modern PBR ✅[^pbr]; either workflow ✅[^cs] | Renamed properties, and a mode decided by which properties are set ✅[^master] |
| `OpenPBRMaterial` | Follows the OpenPBR specification ✅[^openpbr] | The sources read on 2026-12-16 do not compare it with `PBRMaterial` |
| `NodeMaterial` | Custom shaders without shader code ✅[^mat]; WGSL generated directly for WebGPU ✅[^nm] | You apply every colour conversion ✅[^cs]; `build` throws on shaders that cannot compile ✅[^nm] |

## Takeaways
- On a `PBRMaterial` meant to be metallic-roughness, always set `metallic` or `roughness` (or `metallicTexture`) explicitly. [rule-candidate]
- Export colour textures in sRGB and data textures (normal, roughness, metallic, ambient occlusion) in linear space; on PBR materials, make each texture's `gammaSpace` match. [rule-candidate]
- Give every reflective PBR material an environment texture, preferably a prefiltered `.env` or `.dds` cube. [rule-candidate]
- After moving from `StandardMaterial` to PBR, re-tune light intensities, or set `usePhysicalLightFalloff = false`.
- In a node material, convert colour space explicitly: nothing is converted for you.

## Verification status
- Verified: 71 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Materials](https://doc.babylonjs.com/features/featuresDeepDive/materials) — Babylon.js Documentation, living. Rank 1. Backs: what a material is, node materials without shader code. [^mat]
- [The Node Material Editor](https://doc.babylonjs.com/toolsAndResources/nme) — Babylon.js Documentation, living. Rank 1. Backs: the NME and its version. [^nme]
- [Introduction to Physically Based Rendering](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/introToPBR) — Babylon.js Documentation, living. Rank 1. Backs: the PBR classes and conventions, the two workflows, the gold-sphere example. [^pbr]
- [Mastering PBR Materials](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/masterPBR) — Babylon.js Documentation, living. Rank 1. Backs: `PBRMaterial` modes and renames, inverse-square falloff, environment radiance and irradiance. [^master]
- [openpbrMaterial.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Materials/PBR/openpbrMaterial.pure.ts) — Babylon.js source, 2026. Rank 1. Backs: `OpenPBRMaterial` and its defaults. [^openpbr]
- [Node Material](https://doc.babylonjs.com/features/featuresDeepDive/materials/node_material/nodeMaterial) — Babylon.js Documentation, living. Rank 1. Backs: creating, connecting, building, loading and editing node materials. [^nm]
- [How to Take Control of Color Space](https://doc.babylonjs.com/preparingArtForBabylon/controllingColorSpace) — Babylon.js Documentation, living. Rank 1. Backs: colour space per material family, export rules, the gamma arithmetic. [^cs]
- [Using An HDR Environment For PBR](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/HDREnvironment) — Babylon.js Documentation, living. Rank 1. Backs: environment files and sizes. [^hdr]
- [PBR vs Standard Material](https://forum.babylonjs.com/t/pbr-vs-standard-material/20474) — Babylon.js forum, 2021. Rank 6. Backs: Edge cases and Trade-offs, the rendering difference and the cost opinion. [^forum-pbr]
- `babylonjs/rendering/materials-and-lighting-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/rendering/lights-and-shadows.md` — the lights a material listens to, light units and shadows.
- `babylonjs/rendering/materials-and-lighting-deep-dive.md` — the full investigation.
- `babylonjs/backends/` — the WebGL and WebGPU engines that compile these materials' shaders.
- `performance/` — performance engineering in general.
