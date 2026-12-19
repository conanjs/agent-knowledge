---
schema: knowledge-doc/v1
type: concept
topic: threejs/textures-color-and-assets
status: verified
applies-to: ["three.js r187 (npm three 0.187.0)", "lab: Node.js 24.22.1 and headless Chrome 159 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, color-management, srgb, linear, colorSpace, outputColorSpace, tone-mapping, OutputPass]
derived-from: [threejs/textures-color-and-assets/textures-color-and-assets-deep-dive.md]
ranked-sources: true
---

# Three.js color management: sRGB in, linear inside, sRGB out

## Summary
**TL;DR:** three.js lights a scene in a linear working space (Linear-sRGB) and converts to `renderer.outputColorSpace` (sRGB by default) once, at the end. Your job is to label inputs: color textures you load yourself get `colorSpace = SRGBColorSpace`, data textures (normal, roughness, metalness) keep `NoColorSpace`, and hex or CSS colors need no manual conversion. With post-processing, the output conversion needs `OutputPass`.
**Use this when:** colors look washed out or too dark, you load textures by hand, you port pre-r152 code (`encoding`, `sRGBEncoding`, `convertSRGBToLinear()`), or you add post-processing.
**Not this doc:** loading glTF models → `threejs/textures-color-and-assets/load-a-gltf-model.md`; every texture default and constant → `threejs/textures-color-and-assets/textures-and-loaders-reference.md`.

## Problem
A photo texture looks pale, a scene looks too dark until the lights are turned up, or a model looks right but shifts color under different lighting. All three come from one mistake: a color used in a color space other than the one three.js assumes.

## Mental model
**Analogy:** a texture is a roll of wallpaper delivered with a label. The label says whether the pattern is a photo to show as it is (sRGB color) or a set of measurements, such as bump heights, that must not be "color-corrected" (non-color data). The renderer trusts the label; a wrong label does not stop the job, the wall just comes out too dark or too light.

**The rule:** lighting must generally be computed in a linear color space, while input textures and the final image generally use the nonlinear sRGB color space ✅[^cmman]. sRGB and Linear-sRGB share primaries, white point and gamut and differ only in the transfer function: Linear-sRGB is linear in physical light intensity, sRGB is closer to how the eye perceives light ✅[^cmman].

## How it works
1. **Input.** Every color supplied to three.js, from color pickers, textures or models, has a color space; colors not already in Linear-sRGB must be converted, and textures must be given the correct `texture.colorSpace`. When `ColorManagement` is enabled, `Color` setters convert hexadecimal and CSS inputs from sRGB to Linear-sRGB ✅[^cmman]. In r187 `ColorManagement` starts with `enabled: true` and `workingColorSpace: LinearSRGBColorSpace` ✅[^cmsrc].
2. **Labels on textures.** `Texture.colorSpace` defaults to `NoColorSpace` in the r187 source ✅[^texsrc], and textures containing color data should be annotated with `SRGBColorSpace` or `LinearSRGBColorSpace` ✅[^tex]. Non-color textures such as `.normalMap` and `.roughnessMap` generally keep `NoColorSpace` ✅[^cmman].
3. **Working space.** Rendering, interpolation and many other operations must run in an open-domain linear working space, values 0 to ∞; in three.js that is Linear-sRGB ✅[^cmman].
4. **Output.** The conversion from the working space to the display is defined by `WebGLRenderer.outputColorSpace`, and with post-processing it requires `OutputPass` ✅[^cmman]. `outputColorSpace` defaults to `SRGBColorSpace`; `toneMapping` defaults to `NoToneMapping` ✅[^renderer]. Since r155, inline tone mapping, like `outputColorSpace`, only works when rendering to screen; with post-processing `OutputPass` applies both and reads them from the renderer ✅[^mig].
5. **The conversion itself.** `ColorManagement.convert(color, source, target)` returns the color unchanged when management is disabled, when source and target match or when either is missing; otherwise it decodes the sRGB transfer function, converts through XYZ if the primaries differ and encodes again ✅[^cmsrc].

## Worked example
What `setHex()` stores, run in Node.js 24.22.1 with three r187 ✅[^lab-node].

```js
new THREE.Color().setHex( 0x808080 ).r;                              // 0.2158605
new THREE.Color().setHex( 0x808080, THREE.LinearSRGBColorSpace ).r;  // 0.5019608
new THREE.Color( 0x808080 ).getHexString();                          // '808080'
```

`0x80` is 128/255 = 0.50196. The default call treats it as sRGB and stores the linear value 0.2158605; passing `LinearSRGBColorSpace` stores it unchanged; `getHexString()` converts back to sRGB, so the hex round-trips. The manual's own example converts 0.5, not 0x80, and gets 0.214041140 ✅[^cmman].

## Edge cases
- **Double conversion.** Since r152, three.js treats CSS and hex colors as sRGB, so the old `setHex( 0x112233 ).convertSRGBToLinear()` habit is dropped in migration ✅[^r152]. Keeping it converts twice, and a misconfigured color appears darker or lighter than expected ✅[^cmman].
- **Both ends wrong.** When input and output are both misconfigured, brightness may look fine while colors shift under different lighting; "these two wrongs do not make a right" ✅[^cmman].
- **PNG and JPEG.** The manual is stricter than the API page: PNG or JPEG textures with color information *must* use `SRGBColorSpace`, while OpenEXR uses `LinearSRGBColorSpace` ✅[^cmman].
- **ICC profiles.** Since r126 `WebGLRenderer` sets `UNPACK_COLORSPACE_CONVERSION_WEBGL` to `NONE`, so color profiles embedded in images are ignored ✅[^mig].
- **Metals that render black.** In a forum case a metallic glTF rendered black without an environment map; online viewers add one, which is why the same file looked lit there ✅[^dark]. The change that lets `AmbientLight` and `HemisphereLight` add specular reflections is in the Migration Guide's "187 → 188" section, so r187 does not have it ✅[^mig].

## Trade-offs
- **Fixing color with lights.** When output color space is wrong, increasing or decreasing the lighting does not solve it; fix the color spaces instead ✅[^cmman].
- **Tone mapping.** r187 has `NoToneMapping` (0) through `NeutralToneMapping` (7), including `ACESFilmicToneMapping` (4) and `AgXToneMapping` (6) ✅[^const]. The saved sources do not compare their looks, so this doc does not recommend one.

## Takeaways
- Label every color texture you load yourself `SRGBColorSpace`; leave data textures at `NoColorSpace`.
- Never call `convertSRGBToLinear()` after `setHex()` or a CSS string: three.js already converts them.
- With post-processing, finish the chain with `OutputPass`, which applies `outputColorSpace` and `toneMapping`.

## Verification status
- Verified: 23 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Color management (manual)](https://threejs.org/manual/pages/color-management.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Mental model, How it works 1–4, Worked example, Edge cases, Trade-offs. [^cmman]
- [src/math/ColorManagement.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/math/ColorManagement.js) — three.js authors, 2026. Rank 1. Backs: How it works 1, 5. [^cmsrc]
- [src/textures/Texture.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/textures/Texture.js) — three.js authors, 2026. Rank 1. Backs: How it works 2. [^texsrc]
- [Texture](https://threejs.org/docs/pages/Texture.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 2. [^tex]
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: How it works 4. [^renderer]
- [src/constants.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/constants.js) — three.js authors, 2026. Rank 1. Backs: Trade-offs. [^const]
- [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, wiki, read 2026-12-16. Rank 1. Backs: How it works 4 (r155), Edge cases (r126, 187 → 188). [^mig]
- [Updates to Color Management in three.js r152](https://discourse.threejs.org/t/updates-to-color-management-in-three-js-r152/50791) — three.js forum, 2023. Rank 6. Backs: Edge cases. [^r152]
- [Loaded GLTF/GLB model always shows dark](https://discourse.threejs.org/t/loaded-gltf-glb-model-always-shows-dark/83404) — three.js forum, 2025. Rank 6. Backs: Edge cases. [^dark]
- `research/threejs/lab-2026-12-16/src/r3-color-and-loaders.mjs` and `out/r3-color-and-loaders.txt` — lab run, Node.js 24.22.1, three 0.187.0, 2026-12-16: what `setHex(0x808080)` stores. [^lab-node]
- `threejs/textures-color-and-assets/textures-color-and-assets-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/textures-color-and-assets/textures-and-loaders-reference.md` — color-space and tone-mapping constants.
- `threejs/post-processing/` — `OutputPass` at the end of an effect chain.
- `threejs/geometry-and-materials/lights-and-shadows.md` — lights and environment maps that metals need.
