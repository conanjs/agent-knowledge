---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/rendering
status: verified
applies-to: ["Babylon.js 9.x (source cited at tag 9.40.0)", "doc.babylonjs.com as fetched on 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/rendering/materials-and-lighting-deep-dive.md]
tags: [babylonjs, lights, max-simultaneous-lights, included-only-meshes, light-units, shadows, shadow-generator, shadow-filters, bias, normal-bias, cascaded-shadow-maps]
ranked-sources: true
---

# Babylon.js lights and shadows: light types, light limits, shadow generators and cascaded shadow maps

## Summary
**TL;DR:** Babylon.js has five light types ✅[^lights]. A single material handles a limited number of simultaneous lights, by default the first four enabled lights in the scene's list ✅[^lights], so a scene with many lights restricts each light to the meshes it should reach. Shadows need a `ShadowGenerator` for every light that casts them, which renders a shadow map, usually of depth, from the light's point of view ✅[^sg-src]; its quality depends on the filter, the bias and the depth range it is given ✅[^shadows], and for large outdoor scenes lit by a directional light there is `CascadedShadowGenerator` ✅[^csm].
**Use this when:** picking a light type, finding that some lights in a scene with more than four do nothing, setting light intensities in physical units, adding shadows, fixing shadow acne, peter panning or vanishing shadows, choosing a shadow filter, or setting up cascaded shadow maps.
**Not this doc:** material classes, PBR (physically based rendering) light falloff and the environment texture's share of the lighting → `babylonjs/rendering/materials-standard-pbr-node.md`; every claim with its source in one narrative → `babylonjs/rendering/materials-and-lighting-deep-dive.md`.

## Problem
Lights and shadows fail quietly when one part assumes something the other part does not:
- By default, all meshes are considered lit by all lights, even when they are not physically lit, and a material handles only the first four enabled lights of the scene ✅[^lights]. Placing a fifth lamp far from the others does not give it a free slot.
- Raising the shadow bias removes shadow acne but introduces peter panning, where shadows no longer touch their objects ✅[^shadows].
- A very large light depth range costs shadow-map detail and depth precision; in one docs example the shadow disappeared ✅[^shadows].
- Cascaded shadows split the camera's range, so a Playground camera left at `maxZ` 10000 gives very bad shadows ✅[^csm].

## Mental model
**Analogy:** each material has a small switchboard with four sockets by default, filled by the first four enabled lights in the scene's list; lights you add later stay unplugged for that material unless you add sockets or wire each light only to the props it should reach. A shadow generator is a second camera mounted on a lamp that records how far away everything is; a point on a receiver is in shadow when that camera recorded something closer to the lamp.

**Artifact:** the two wirings you set up.

```text
Lights → materials
  scene.lights: [L1, L2, L3, L4, L5]
  material (maxSimultaneousLights = 4) ◀── first four enabled lights
  L5.includedOnlyMeshes = [lantern]    ◀── restricts L5 to the meshes it should light

Shadows (one generator per light)
  ShadowGenerator(1024, L1) ── renders casters ──▶ shadow map (depth seen from L1)
      casters:   getShadowMap().renderList / addShadowCaster(mesh)
      receivers: mesh.receiveShadows = true ── compare own depth with the map ──▶ lit or shadowed
```

## How it works

### Light types
- **Point:** a unique point in world space emitting in every direction, like a standard light bulb ✅[^lights].
- **Directional:** defined by a direction; the light is emitted from everywhere in that direction and has an infinite range ✅[^lights].
- **Spot:** a cone from a position toward a direction; the angle, in radians, sets the beam's size and the exponent how quickly the light decays with distance ✅[^lights].
- **Hemispheric:** an easy way to simulate ambient environmental light, defined by a direction, usually up toward the sky ✅[^lights].
- **Rectangular area (`RectAreaLight`):** defined by a position, a width and a height, emitting from that surface toward -Z; the current implementation does not cast shadows ✅[^lights].

### Which lights reach a material
1. **The limit.** A single material handles a defined number of simultaneous lights, by default 4, the first four enabled lights in the scene's lights list; `material.maxSimultaneousLights` changes the number (the docs set 6) ✅[^lights].
2. **Why it exists.** Calculating whether a mesh is really lit by a light would be too time-consuming, so all meshes are considered lit by all lights; and more dynamic lights produce larger shaders, which may not be compatible with low-end devices such as phones or small tablets, where Babylon.js tries to recompile the shaders with fewer lights ✅[^lights].
3. **Assigning lights.** A new light lights all current meshes; add meshes to its `excludedMeshes` array, or list the only meshes it should light in `includedOnlyMeshes` ✅[^lights].
4. **Many small lights.** The docs' game tutorial gives each lantern a `PointLight` with `intensity = 30` and `radius = 2`, pushes only the meshes that intersect an invisible helper sphere into `light.includedOnlyMeshes`, then disposes the sphere: materials have a default light cap for performance, and many lights can still perform well when they are small and each affects few meshes. The tutorial notes this is its version from before its performance phase ✅[^lanterns].

### Light intensity and units
- `intensity` defaults to 1 ✅[^lights].
- `light.intensityMode` converts the intensity between lumen (lm), candela (lm/sr), lux (lm/m²) for illuminance and nit (cd/m²) for luminance ✅[^master]. In the 9.40.0 source, `INTENSITYMODE_AUTOMATIC` uses luminous intensity for point and spot lights and illuminance for directional lights ✅[^light-src].
- With PBR materials, a light's impact falls off with the inverse squared distance; see `babylonjs/rendering/materials-standard-pbr-node.md`.

### The shadow map
1. **Create.** `new ShadowGenerator(mapSize, light)` takes the shadow map's size and the light used to compute it ✅[^shadows]. Each light casting shadows needs its own generator, and the shadow map is a render target texture (RTT) usually storing depth from the light's point of view ✅[^sg-src]. Only point, directional and spot lights can cast shadows ✅[^shadows].
2. **Casters.** Push meshes into `shadowGenerator.getShadowMap().renderList` ✅[^shadows], or call `addShadowCaster(mesh, includeDescendants)`, where `includeDescendants` defaults to true ✅[^sg-src].
3. **Receivers.** Set `receiveShadows = true` on each mesh that shows shadows ✅[^shadows].
4. **The test.** To know whether a point is in shadow, it is projected into the light frustum and, if inside, its depth is compared with the depth stored at that position in the shadow map ✅[^shadows].
5. **Projection per light type.** Spot lights use a perspective projection, point lights cubemap rendering ✅[^shadows]. Directional lights use an orthographic projection: the light frustum is a box, the light's position is set to `-light.direction` at creation, and everything in the box, and only that, is rendered into the shadow map ✅[^shadows].
6. **Depth range.** By default the light's projection uses the main camera's `minZ` and `maxZ`; `light.shadowMinZ` and `light.shadowMaxZ` narrow it for a more precise shadow map ✅[^shadows]. `light.autoCalcShadowZBounds = true` (false by default) computes them each frame from the shadow casters only; it needs `light.autoUpdateExtends` true ✅[^shadows].
7. **Bias.** `bias` (default 0.00005) is a depth offset in the light direction against acne, and `normalBias` (default 0) an offset along the normal, proportional to the light/normal angle ✅[^sg-src]. The bias applies to the normalized depth (0 to 1), so changing the light's near and far values changes how large the bias should be ✅[^shadows].

### Shadow filters
A filter softens shadows by removing hard edges ✅[^shadows]. The `filter` property takes these constants at 9.40.0 ✅[^sg-src]:

| Value | Constant | Technique |
|---|---|---|
| 0 | `FILTER_NONE` | no filtering |
| 1 | `FILTER_EXPONENTIALSHADOWMAP` | exponential shadow map (ESM) |
| 2 | `FILTER_POISSONSAMPLING` | Poisson sampling |
| 3 | `FILTER_BLUREXPONENTIALSHADOWMAP` | blurred ESM |
| 4 | `FILTER_CLOSEEXPONENTIALSHADOWMAP` | close ESM (CESM) |
| 5 | `FILTER_BLURCLOSEEXPONENTIALSHADOWMAP` | blurred CESM |
| 6 | `FILTER_PCF` | percentage closer filtering (PCF) |
| 7 | `FILTER_PCSS` | percentage closer soft shadows (PCSS), contact hardening |

- **Quality.** `filteringQuality` defaults to `QUALITY_HIGH` and applies to PCF and PCSS only: HIGH runs PCF on a 5×5 kernel and PCSS with 32 blocker-search taps and 64 PCF taps, MEDIUM a 3×3 kernel and 16 and 32 taps, LOW a 1×1 kernel and 16 and 16 taps ✅[^sg-src].
- **Fallbacks.** When a filter is set on a light that needs a cube map, blurred ESM becomes ESM, blurred CESM becomes CESM, and PCF or PCSS becomes Poisson sampling; PCF and PCSS also become Poisson sampling when the engine lacks shadow samplers ✅[^sg-src].
- **Tight range.** CESM and PCSS need the smallest possible `shadowMinZ`/`shadowMaxZ` range ✅[^shadows].

### Cascaded shadow maps
Cascaded shadow maps (CSM) are only available for directional lights, are generally used for large outdoor scenes to simulate the sun, and require WebGL 2+ ✅[^csm].
1. **Split.** The camera's view frustum is divided into sub-frusta called cascades, linearly, logarithmically or a mix set by `lambda` (0 fully linear, 1 fully logarithmic), and a shadow map is generated for each ✅[^csm].
2. **Swap the class.** `CascadedShadowGenerator` is designed to be interface-compatible with `ShadowGenerator`, apart from its own parameters and its filters ✅[^csm].
3. **Range.** It does not use `light.shadowMinZ` and `light.shadowMaxZ`; it splits the camera range, `camera.maxZ - camera.minZ` ✅[^csm]. After changing `camera.minZ` or `camera.maxZ` once the generator exists, you must call `splitFrustum()` ✅[^csm].
4. **Filters.** Only `FILTER_NONE`, `FILTER_PCF` and `FILTER_PCSS` are accepted; any other filter logs an error and becomes `FILTER_NONE`, and the constructor turns PCF on when the engine supports shadow samplers ✅[^csm-src].
5. **Settings.** `numCascades` defaults to 4, with allowed values 2 to 4; `lambda` defaults to 0.5, and its right value depends on the scene and how the camera is used, found by experiment ✅[^csm]. With `autoCalcDepthBounds = true`, you should raise `lambda`, even to 1, and leave `stabilizeCascades` false, because the splits are recomputed every frame ✅[^csm].

## Worked example
A shadow set up with the standard generator, then moved to cascades:

1. `const shadowGenerator = new ShadowGenerator(1024, light)`, then `shadowGenerator.getShadowMap().renderList.push(torus)`, then `ground.receiveShadows = true`: the torus casts its shadow on the ground ✅[^shadows].
2. In the docs, that same first Shadows sample with `ShadowGenerator` simply changed to `CascadedShadowGenerator` gives very bad shadows, because `camera.maxZ` was not set and so equals 10000 ✅[^csm].
3. Setting `camera.maxZ` to 200 gives much better shadows ✅[^csm].
4. Had `camera.maxZ` been changed after the generator was created, `splitFrustum()` would have been needed to recompute the cascades ✅[^csm].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| More than four point lights, each in a different place | A forum user (Rank 6, 2019) found only four worked at all ✅[^forum-lights] | All meshes are considered lit by all lights by default; restrict each light with `excludedMeshes` or `includedOnlyMeshes` ✅[^lights] |
| `maxSimultaneousLights` raised | Larger shaders, which may not compile on phones or small tablets; Babylon.js then tries fewer lights ✅[^lights] | Each extra dynamic light enlarges the shader ✅[^lights] |
| Bias raised until the acne is gone | Peter panning: shadows detach from their objects ✅[^shadows] | Bring the bias back to the limit of visible peter panning, then add a little normal bias, which insets the geometry along the normal where the surface is parallel to the light ✅[^shadows] |
| `shadowMinZ`/`shadowMaxZ` tightened for PCSS | Acne comes back, even stronger ✅[^shadows] | The bias applies to normalized depth, so it has to be re-tuned for the new range ✅[^shadows] |
| Huge `shadowMinZ`/`shadowMaxZ` range on a directional light | Less detail and less depth precision; with `shadowMinZ = -100000`, `shadowMaxZ = 5` and no filtering, the shadow disappeared ✅[^shadows] | The bigger the frustum in x/y, the more objects share a shadow-map pixel; the more stretched in z, the less depth precision ✅[^shadows] |
| `autoCalcShadowZBounds` with PCF or PCSS | Some shadows may be missing, unless every mesh is both caster and receiver ✅[^shadows] | The bounds are computed from the shadow casters only ✅[^shadows] |
| Shadows from a point light | Cubemap rendering, which can cause performance issues ✅[^shadows]; blurred and PCF filters are downgraded ✅[^sg-src] | Giving the point light a direction makes Babylon.js use a simple texture instead of the cubemap, when all casters are on one side of the light ✅[^shadows] |
| `light.shadowMinZ`/`shadowMaxZ` updated for a `CascadedShadowGenerator` | No effect: the docs say not to bother updating them ✅[^csm] | CSM splits the camera range instead ✅[^csm] |
| ESM, blurred ESM or Poisson set on a `CascadedShadowGenerator` | An error is logged and the filter becomes `FILTER_NONE` ✅[^csm-src] | CSM accepts only none, PCF and PCSS ✅[^csm-src] |
| `RectAreaLight` expected to cast shadows | It does not in the current implementation ✅[^lights] | Only point, directional and spot lights cast shadows ✅[^shadows] |
| Light units read from the PBR pages | The PBR introduction gives directional and hemispheric illuminance as "(nit, cd/m2)" ✅[^pbr]; that unit is wrong | The `intensityMode` list ties illuminance to lux (lm/m²) and nit (cd/m²) to luminance ✅[^master], as does the 9.40.0 source ✅[^light-src] |

### Open conflicts
- ⚖️ open conflict, **default shadow filter**. The Shadows docs page (Rank 1) says the exponential shadow map "is true by default" ✅[^shadows]. The 9.40.0 source (Rank 1) initialises the filter to `FILTER_NONE` ✅[^sg-src]. In a headless run on 9.40.0, `new ShadowGenerator(512, directionalLight)` had `filter` 0 (`FILTER_NONE`) and `useExponentialShadowMap` false ✅[^lab], which matches the 9.40.0 source. Set the filter explicitly rather than rely on either.
- ⚖️ open conflict, **highest usable `maxSimultaneousLights`** (both Rank 6, 2019, same forum thread). One user reports an error when going above 12 ✅[^forum-lights]; a reply in the same thread thinks a maximum of 11 lights on a single material cannot currently be exceeded ✅[^forum-lights]. No official limit was found.

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Poisson sampling | Softer shadows, a better result ✅[^shadows] | Slower ✅[^shadows] |
| ESM | Reduces shadow aliasing ✅[^shadows] | Computation time; turn it off to save it ✅[^shadows] |
| CESM | Accurate self-shadowing ✅[^shadows] | Needs the smallest depth range and the light as close as possible to the casters ✅[^shadows] |
| PCF | WebGL 2 hardware filtering, a smoother version of Poisson sampling ✅[^shadows] | Falls back to Poisson sampling without WebGL 2; lower `filteringQuality` trades quality for speed ✅[^shadows] |
| PCSS | Contact hardening: shadows soften farther from the caster ✅[^shadows] | More processor-intensive, to be reserved for desktop applications ✅[^shadows] |
| `stabilizeCascades = true` (CSM) | Stops shadow edges shimmering when the camera rotates ✅[^csm] | Loses some shadow precision ✅[^csm] |
| `autoCalcDepthBounds = true` (CSM) | Can greatly improve shadows, depending on the scene ✅[^csm] | More GPU work ✅[^csm] |

## Takeaways
- In a scene with more than four lights, give every light `includedOnlyMeshes` or `excludedMeshes` before raising `maxSimultaneousLights`. [rule-candidate]
- Set the shadow filter explicitly; the docs and the 9.40.0 source disagree on the default. [rule-candidate]
- Fix acne with a bias at the edge of peter panning plus a little normal bias, and re-tune the bias whenever `shadowMinZ`/`shadowMaxZ` change.
- Keep a directional light's shadow depth range as tight as the scene allows.
- With `CascadedShadowGenerator`, set `camera.maxZ` to the scene's real depth, and call `splitFrustum()` after changing it later. [rule-candidate]

## Verification status
- Verified: 94 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Introduction To Lights](https://doc.babylonjs.com/features/featuresDeepDive/lights/lights_introduction) — Babylon.js Documentation, living. Rank 1. Backs: light types, intensity default, the per-material light limit, mesh assignment, `RectAreaLight` shadows. [^lights]
- [Mastering PBR Materials](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/masterPBR) — Babylon.js Documentation, living. Rank 1. Backs: `intensityMode` units. [^master]
- [light.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Lights/light.ts) — Babylon.js source, 2026. Rank 1. Backs: intensity-mode units and the automatic mode. [^light-src]
- [Introduction to Physically Based Rendering](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/introToPBR) — Babylon.js Documentation, living. Rank 1. Backs: Edge cases, the wrong light unit. [^pbr]
- [Shadows](https://doc.babylonjs.com/features/featuresDeepDive/lights/shadows) — Babylon.js Documentation, living. Rank 1. Backs: shadow generator usage, projections, depth range, bias and normal bias, filters, the open conflict on the default filter. [^shadows]
- [shadowGenerator.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Lights/Shadows/shadowGenerator.ts) — Babylon.js source, 2026. Rank 1. Backs: filter constants, quality presets, fallbacks, bias defaults, `addShadowCaster`, the source side of the default-filter conflict. [^sg-src]
- [Cascaded Shadow Maps](https://doc.babylonjs.com/features/featuresDeepDive/lights/shadows_csm) — Babylon.js Documentation, living. Rank 1. Backs: CSM mechanism, settings, the `camera.maxZ` example. [^csm]
- [cascadedShadowGenerator.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Lights/Shadows/cascadedShadowGenerator.pure.ts) — Babylon.js source, 2026. Rank 1. Backs: CSM filter validation and default PCF. [^csm-src]
- [Lanterns (Create a Game guided learning)](https://github.com/BabylonJS/Documentation/blob/c64b40b8a26eddf61fdc54bc1aa132557689be04/content/guidedLearning/createAGame/lanterns.md) — Babylon.js Documentation repository, living. Rank 1. Backs: lights limited to nearby meshes. [^lanterns]
- [Max point lights](https://forum.babylonjs.com/t/max-point-lights/7302) — Babylon.js forum, 2019. Rank 6. Backs: Edge cases, the light-limit report and the open conflict. [^forum-lights]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. [^lab]
- `babylonjs/rendering/materials-and-lighting-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/rendering/materials-standard-pbr-node.md` — material classes, PBR falloff and the environment texture.
- `babylonjs/rendering/materials-and-lighting-deep-dive.md` — the full investigation.
- `babylonjs/backends/` — the WebGL and WebGPU engines; PCF, PCSS and CSM depend on WebGL 2 features.
- `performance/` — performance engineering in general.
