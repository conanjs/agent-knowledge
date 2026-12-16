---
schema: deep-dive/v1
topic: threejs/textures-color-and-assets
status: draft
applies-to: ["three r187 (npm three 0.187.0)", "glTF 2.0", "glTF Transform (docs fetched 2026-12-16)"]
last-updated: 2026-12-16
synthesized-into: []
tags: [threejs, texture, color-management, srgb, tone-mapping, loaders, gltf, glb, ktx2, basis-universal, draco, meshopt]
ranked-sources: true
---

# Three.js r187 textures, color management, loaders and glTF assets

## Summary
**TL;DR:** A three.js `Texture` is an image plus the settings that tell the GPU how to sample it. In the r187 source its `colorSpace` defaults to `NoColorSpace`, and a texture that holds color data should be labelled with `SRGBColorSpace` (or `LinearSRGBColorSpace`) ✅[^texsrc]. Lighting runs in a linear working color space, Linear-sRGB. The conversion to the output color space is defined by `renderer.outputColorSpace`, and with post-processing it requires `OutputPass` ✅[^cmman]. glTF is the asset format the project recommends ✅[^faq]. `GLTFLoader` loads it, with a `DRACOLoader`, a Meshopt decoder or a `KTX2Loader` attached for compressed content (§3.5).
**Known issues:** the independent judge failed round 3 of 3. Three claims are marked ⚠️ unverified: the §1 remark that images are the heaviest thing to load (the source speaks of memory), the §5.4 remark about the r187 source comment (cited to the wrong page), and the §6.2 Meshopt workflow advice (drops the source's "generally"). Status stays draft until they are fixed and re-judged.
**Use this when:** you load images or glTF/GLB models into three.js r187 and need to know any of these:
- why colors come out washed out, too dark or upside down;
- why a compressed model or texture fails to decode;
- how to build a loading progress bar;
- how to choose between Draco, Meshopt and KTX2.

**Depth:**
- the `Texture` settings and their r187 defaults: color space, filters, mipmaps, anisotropy, `flipY`, wrapping and `needsUpdate`;
- the color pipeline from input to output, including the `ColorManagement` conversion code and the tone-mapping settings;
- `Loader`, `LoadingManager` and `Cache`;
- glTF 2.0 and the GLB container, from the Khronos spec;
- `GLTFLoader` with Draco, Meshopt and KTX2, and preparing assets with glTF Transform;
- the renames from r50 to r187, and the common misconceptions with their harm.

Not covered: materials, lights and environment maps beyond what loading needs, animation playback, renderer internals and TSL (Three.js Shading Language), post-processing, and performance tuning.

## 1. Mental model

**The problem.** Images are often the heaviest thing a three.js app loads: textures are "often the part of a three.js app that use the most memory" ⚠️ unverified (the judge found that the cited manual speaks of memory, not of what is heaviest to load; see [^texman]). They also carry color in different encodings. Lighting must generally be computed in a linear color space, but input textures and the final rendered image generally use the nonlinear sRGB color space ✅[^cmman].

**The thesis.** Treat every image you load as data with a declared meaning, and declare it when you load it:
- A *color* image, such as a base color map or a JPEG photo, is labelled `SRGBColorSpace`.
- A *non-color* image, such as a normal, roughness, metalness or occlusion map, keeps the default `NoColorSpace`.
- The sampling settings and the compression format are chosen for how large the texture appears on screen and how much GPU memory you can spend.

three.js then converts all inputs into one linear working space, renders, and converts once on output.

**An analogy.** A texture is like a roll of wallpaper delivered with a label. The label says whether the pattern is a photo to show as it is (sRGB color), or a set of measurements that must not be "color-corrected", such as bump heights (non-color data). The installer, here the renderer, trusts the label. A wrong label does not stop the job: the wall just comes out too dark or too light.

**Scope.** three r187 (npm `three` 0.187.0). Source files are cited at the repository's `r187` tag; the threejs.org docs and manual pages are the live site as fetched on 2026-12-16. Further reading lives in other docs:
- precision of half-float data: `floating-point/binary-formats.md`;
- GPU memory budgets and draw calls: `threejs/performance/` and `performance/`;
- the WebGPU API itself: `webgpu/`.

## 2. Concept architecture

| Part | What it is | Relations |
|---|---|---|
| `Texture` | The base class for all textures ✅[^tex] | Holds an image and its sampling settings (§5.1); `CompressedTexture` is the variant for GPU-compressed data |
| `ColorManagement` | A singleton object; its r187 source starts with `enabled: true` and `workingColorSpace: LinearSRGBColorSpace` ✅[^cmsrc] | Converts colors between declared color spaces and the working space (§3.3) |
| `LoadingManager` | Handles and keeps track of loaded and pending data; loaders use a default global instance unless one is supplied ✅[^lm] | Every loader reports to its manager, which raises progress callbacks (§3.4) |
| glTF 2.0 | An API-neutral runtime asset delivery format: a `.gltf` JSON scene description plus `.bin` buffers and image files, or all of it in one GLB container ✅[^spec] | Read by `GLTFLoader`, which delegates compressed content to helpers (§3.5) |

## 3. How it works

### 3.1 A texture's life: load, upload, update

1. `TextureLoader.load()` returns a texture at once. The texture stays transparent until three.js has loaded the image asynchronously, and then updates it with the downloaded image ✅[^texman].
2. When the texture is uploaded to the GPU, `flipY` (on by default) flips it along the vertical axis. `flipY` has no effect on an `ImageBitmap`, whose flip is set when the bitmap is created ✅[^tex].
3. Setting `texture.needsUpdate = true` tells the engine that the texture must be updated in the next render, which triggers an upload to the GPU and ensures correct parameter configuration. After the texture's first use, its dimensions, format and type cannot be changed: call `dispose()` on it and create a new one ✅[^tex].

### 3.2 Sampling: filters, mipmaps and anisotropy

`magFilter` decides how the texture is sampled when a texel covers more than one pixel, and `minFilter` when a texel covers less than one pixel. `generateMipmaps` makes the renderer generate mipmaps "if possible"; set it to `false` when you create the mipmaps yourself ✅[^tex].

The textures manual describes the filters ✅[^texman].
- `NearestFilter` picks the closest single pixel, which looks pixelated on a low-resolution texture.
- `LinearFilter` blends the 4 closest pixels by distance.
- Mips are copies of the texture, each half as wide and half as tall as the previous one, down to a 1×1 mip.
- `LinearMipmapLinearFilter` chooses 2 mips, takes 4 pixels from each and blends all 8 into 1 pixel.
- `NearestFilter` and `LinearFilter` do not use the mips, so a texture far away flickers.

`anisotropy` is the number of samples taken along the axis through the pixel that has the highest density of texels. A higher value gives a less blurry result than a basic mipmap, at the cost of more texture samples ✅[^tex].

### 3.3 The color pipeline

sRGB and Linear-sRGB share primaries, white point and gamut, and differ only in the transfer function. Linear-sRGB is linear with respect to physical light intensity. sRGB is nonlinear and closer to how the eye perceives light ✅[^cmman]. A color passes through three roles:

1. **Input.** Every color supplied to three.js, from color pickers, textures or models, has a color space. Colors not already in Linear-sRGB must be converted, and textures must be given the correct `texture.colorSpace`. When `ColorManagement` is enabled, `Color` setters convert hexadecimal and CSS inputs from sRGB to Linear-sRGB ✅[^cmman].
2. **Working space.** Rendering, interpolation and many other operations must be performed in an open-domain linear working color space, where values run from 0 to ∞. In three.js that space is Linear-sRGB ✅[^cmman].
3. **Output.** The conversion from the working space to the display, image or video is defined by `WebGLRenderer.outputColorSpace`. With post-processing it requires `OutputPass` ✅[^cmman].

The conversion itself is `ColorManagement.convert(color, source, target)` in the r187 source ✅[^cmsrc].
- It returns the color unchanged when management is disabled, when source and target are the same, or when either one is missing.
- Otherwise it decodes the sRGB transfer function if the source uses it.
- It converts through XYZ when the primaries differ.
- It encodes with the sRGB transfer function if the target uses it.
- `getTransfer(NoColorSpace)` returns `LinearTransfer`.

### 3.4 The loading layer

A `LoadingManager` fires four callbacks ✅[^lm].
- `onStart` when an item starts loading;
- `onProgress` when a single item has loaded;
- `onLoad` when all items have loaded;
- `onError` when an error occurs.

`setURLModifier()` rewrites each resource URL before the request is sent, for example to load assets from ZIP files, drag-and-drop or data URIs. `addHandler()` registers a loader for file names that match a regular expression, typically to replace the default texture loader ✅[^lm].

`Cache` is separate from the browser's HTTP cache. `Loader.cache` is the HTTP cache mode passed to `fetch()`, and that mode does not affect `Cache`, nor loaders that use `HTMLImageElement` ✅[^loader].

### 3.5 Loading glTF with compressed content

`GLTFLoader` resolves to a result object ✅[^gltfl].
- `scene`: the default scene, a `Group`;
- `scenes`: all of the asset's scenes, since an asset may define several;
- `animations`: an array of `AnimationClip`;
- `cameras`;
- `asset`: the asset's metadata;
- `parser`: the internal parser.

The `GLTFLoader` docs page (live site, fetched 2026-12-16) marks three helpers as required, and its list of supported extensions names both `KHR_meshopt_compression` and `EXT_meshopt_compression` ✅[^gltfl].
- `setDRACOLoader()` for `KHR_draco_mesh_compression`;
- `setMeshoptDecoder()` for `EXT_meshopt_compression`;
- `setKTX2Loader()` for KTX2 compressed textures.

| Helper | What it does |
|---|---|
| `DRACOLoader` | `GLTFLoader` uses the instance internally; it picks the JS or the WASM decoding library by browser capability ✅[^draco] |
| Meshopt decoder | Decompresses before upload to the GPU, considerably faster than Draco decoding ✅[^gtmo] |
| `KTX2Loader` | Parses the KTX 2.0 container and transcodes Basis Universal data to a GPU compressed format the hardware supports. It does not yet parse KTX 2.0's other hardware-specific formats ✅[^ktx2] |

## 4. Worked examples

§4.1–§4.3 and §4.5 are the documented snippets, quoted and not run here: they need three.js in a browser or the glTF Transform CLI. §4.4 and §4.6 are runs, with their output.

### 4.1 A color texture, labelled ✅[^texman]

```js
const loader = new THREE.TextureLoader();
const texture = loader.load( 'resources/images/wall.jpg' );
texture.colorSpace = THREE.SRGBColorSpace;
```

The third line is the one a JPEG photo needs. Without it the texture keeps the default `NoColorSpace` (§5.1).

### 4.2 Many textures, one manager, a progress bar ✅[^texman]

```js
const loadManager = new THREE.LoadingManager();
const loader = new THREE.TextureLoader( loadManager );
// … six loader.load( 'resources/images/flower-N.jpg' ) calls, one per material
loadManager.onLoad = () => { /* build the mesh and add it to the scene */ };
loadManager.onProgress = ( urlOfLastItemLoaded, itemsLoaded, itemsTotal ) => {
  const progress = itemsLoaded / itemsTotal;
  progressBarElem.style.transform = `scaleX(${progress})`;
};
```

### 4.3 A Draco-compressed glTF, and the KTX2 loader setup

The `GLTFLoader` docs example (live site, fetched 2026-12-16) ✅[^gltfl].

```js
const loader = new GLTFLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath( '/examples/jsm/libs/draco/' );
loader.setDRACOLoader( dracoLoader );
const gltf = await loader.loadAsync( 'models/gltf/duck/duck.gltf' );
scene.add( gltf.scene );
```

The `KTX2Loader` docs example (live site, fetched 2026-12-16) ✅[^ktx2].

```js
const loader = new KTX2Loader();
loader.setTranscoderPath( 'examples/jsm/libs/basis/' );
loader.detectSupport( renderer );
const texture = loader.loadAsync( 'diffuse.ktx2' );
```

As printed, the KTX2 example leaves out `await`, so `texture` holds the promise that `loadAsync` returns. For a glTF with KTX2 textures, the configured `KTX2Loader` is handed to `gltfLoader.setKTX2Loader()` (§3.5).

### 4.4 What "sRGB to linear" does to one number

The color-management manual converts a mid-grey component by hand: after `color.r = 0.5; color.convertSRGBToLinear();`, `color.r` is 0.214041140 ✅[^cmman]. The probe below copies the r187 `SRGBToLinear()` and `LinearToSRGB()` from `src/math/ColorManagement.js` unchanged and runs them in Node.js 24:

```js verify id=probe-01 runtime=node24 expect=stdout:0.214041140
// SRGBToLinear and LinearToSRGB copied from three r187 src/math/ColorManagement.js
function SRGBToLinear( c ) {
  return ( c < 0.04045 ) ? c * 0.0773993808 : Math.pow( c * 0.9478672986 + 0.0521327014, 2.4 );
}
function LinearToSRGB( c ) {
  return ( c < 0.0031308 ) ? c * 12.92 : 1.055 * ( Math.pow( c, 0.41666 ) ) - 0.055;
}
console.log( SRGBToLinear( 0.5 ).toFixed( 9 ) );
console.log( LinearToSRGB( SRGBToLinear( 0.5 ) ).toFixed( 6 ) );
```

On Node.js 24.22.1 it printed `0.214041140`, matching the manual, and `0.500006` for the round trip ✅[^probe-01].

### 4.5 Compressing a glTF with glTF Transform

The glTF Transform command-line tool is installed with `npm install --global @gltf-transform/cli`. Its home page documents these commands ✅[^gt].

```sh
gltf-transform optimize input.glb output.glb --texture-compress webp
gltf-transform draco input.glb output.glb --method edgebreaker
gltf-transform meshopt input.glb output.glb --level medium
gltf-transform uastc input.glb output1.glb --slots "{normalTexture,occlusionTexture,metallicRoughnessTexture}" --level 4 --rdo --rdo-lambda 4 --zstd 18 --verbose
gltf-transform etc1s output1.glb output2.glb --quality 255 --verbose
```

The last two lines compress the data maps (normal, occlusion, metallic-roughness) with UASTC, then the remaining textures with ETC1S. §6.2 explains why.

### 4.6 Recognising a GLB file by its first four bytes

The GLB header's `magic` field must equal `0x46546C67`, the ASCII string `glTF` read as a little-endian `uint32` (§5.6).

```js verify id=probe-03 runtime=node24 expect=stdout:0x46546C67
const header = Buffer.from( 'glTF', 'ascii' );
console.log( '0x' + header.readUInt32LE( 0 ).toString( 16 ).toUpperCase() );
```

Reading the bytes `g l T F` as a little-endian `uint32` printed `0x46546C67` on Node.js 24.22.1 ✅[^probe-03].

## 5. Reference & invariants

### 5.1 `Texture` properties and r187 defaults

| Property | Values | Default |
|---|---|---|
| `colorSpace` | a color-space string (§5.2) | `NoColorSpace` |
| `flipY` | boolean | `true` |
| `generateMipmaps` | boolean | `true` |
| `magFilter` | the filter constants of §5.2 | `LinearFilter` |
| `minFilter` | the filter constants of §5.2 | `LinearMipmapLinearFilter` |
| `wrapS` (U), `wrapT` (V) | `RepeatWrapping`, `ClampToEdgeWrapping`, `MirroredRepeatWrapping` | `ClampToEdgeWrapping` |
| `anisotropy` | number | `Texture.DEFAULT_ANISOTROPY`, which is 1 |
| `needsUpdate` | boolean | `false` |
| `version` | number, read-only: how many times `needsUpdate` was set to `true` | 0 |

Source: the `Texture` API page (live site, fetched 2026-12-16) ✅[^tex]. The r187 source agrees ✅[^texsrc].
- its constructor defaults `wrapS` and `wrapT` to `ClampToEdgeWrapping`, `magFilter` to `LinearFilter` and `minFilter` to `LinearMipmapLinearFilter`;
- it sets `generateMipmaps = true`, `flipY = true` and `Texture.DEFAULT_ANISOTROPY = 1`;
- its `needsUpdate` setter, given `true`, increments `version` and sets `source.needsUpdate = true`.

On a `CompressedTexture`, `flipY` and `generateMipmaps` are read-only and default to `false`: compressed textures cannot be flipped, and mipmaps cannot be generated for compressed data, so they must be embedded in the compressed texture file ✅[^ctex].

### 5.2 Constants (`src/constants.js`, r187)

- Color spaces: `NoColorSpace = ''`, `SRGBColorSpace = 'srgb'`, `LinearSRGBColorSpace = 'srgb-linear'`.
- Tone mapping:
  - `NoToneMapping = 0`;
  - `LinearToneMapping = 1`;
  - `ReinhardToneMapping = 2`;
  - `CineonToneMapping = 3`;
  - `ACESFilmicToneMapping = 4`;
  - `CustomToneMapping = 5`, which expects a custom implementation made by modifying the material's fragment shader code;
  - `AgXToneMapping = 6`;
  - `NeutralToneMapping = 7` ✅[^const].

- Wrapping:
  - `RepeatWrapping = 1000`;
  - `ClampToEdgeWrapping = 1001`: the last pixel stretches to the edge of the mesh;
  - `MirroredRepeatWrapping = 1002`: the texture repeats, mirroring on each repeat.
- Filters: `NearestFilter = 1003`, `NearestMipmapNearestFilter = 1004`, `NearestMipmapLinearFilter = 1005`, `LinearFilter = 1006`, `LinearMipmapNearestFilter = 1007`, `LinearMipmapLinearFilter = 1008`. The older `MipMap` spellings remain as aliases marked "legacy" ✅[^const].

### 5.3 Renderer and cache defaults

- `WebGLRenderer.outputColorSpace` accepts `SRGBColorSpace` or `LinearSRGBColorSpace` and defaults to `SRGBColorSpace`. `toneMapping` defaults to `NoToneMapping` and `toneMappingExposure` to 1. The renderer's capabilities object has `getMaxAnisotropy()`, which returns the maximum available anisotropy ✅[^renderer].
- `Cache` is used internally by `FileLoader` and is off by default (`Cache.enabled` is `false`). Set `THREE.Cache.enabled = true` once to cache across all loaders that use `FileLoader`. Its `files` dictionary holds the cached files ✅[^cache].

### 5.4 Rules for textures and color

- From the `Texture` API docs (live site; the r187 source comment for `colorSpace` has the same wording) ⚠️ unverified (the judge found that the cited API page cannot back the remark about the source comment, which only the r187 `Texture.js` shows; see [^tex]).
  - textures containing color data **should** be annotated with `SRGBColorSpace` or `LinearSRGBColorSpace`;
  - if `repeat` is greater than 1 in a direction, the matching wrap parameter **should** be `RepeatWrapping` or `MirroredRepeatWrapping` to get tiling.
- Non-color textures (`.normalMap`, `.roughnessMap`) generally use the default `NoColorSpace`; in rare cases non-color data may use another nonlinear encoding for technical reasons. Colors written to a WebGL canvas for display **should** be in the sRGB color space ✅[^cmman].
- If you change `wrapS` or `wrapT` on a texture, you **must** also set `texture.needsUpdate`; the manual says the other settings are applied automatically ✅[^texman].
- A `DataTexture`, `DataArrayTexture` or `Data3DTexture` (named `DataTexture2DArray` and `DataTexture3D` before r138) needs `needsUpdate` set to `true` as soon as its data are ready (since r136) ✅[^mig].

### 5.5 Rules for loaders

- `GLTFLoader` is an addon and must be imported explicitly: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';` ✅[^gltfl].
- `KTX2Loader` ✅[^ktx2].
  - `detectSupport(renderer)` **must** be called before loading a texture; it detects the compressed formats the hardware supports, to pick the transcoder's output format;
  - the WASM transcoder and its JS wrapper load from `examples/jsm/libs/basis` by default, and `setTranscoderPath()` points elsewhere, for example to a CDN;
  - the loader relies on WebAssembly, which older browsers do not support;
  - `dispose()` **should** be called when the loader is no longer required.
- `DRACOLoader` ✅[^draco].
  - the docs recommend creating one instance and reusing it, to avoid loading and creating several decoder instances;
  - `setDecoderPath()` takes a path or a config object with explicit URLs for each decoder file;
  - the configuration cannot be changed after decoding begins.

### 5.6 glTF 2.0 rules (Khronos specification)

- Texture encoding ✅[^spec].
  - Base color and emissive textures **MUST** contain 8-bit values encoded with the sRGB transfer function, and their RGB values **MUST** be decoded to linear before any computation; for correct filtering, the decoding **SHOULD** happen before linear interpolation.
  - The metallic-roughness texture (roughness in green, metalness in blue) **MUST** use a linear transfer function and **MAY** use more than 8 bits per channel.
  - Normal textures store XYZ with a linear transfer function.
- All linear distances are in meters and angles in radians. The coordinate system is right-handed, with +Y up, +Z forward and -X right; the front of an asset faces +Z ✅[^spec].
- Extensions required to load or render an asset **MUST** be listed in `extensionsRequired`, which is a subset of `extensionsUsed` ✅[^spec].
- GLB header ✅[^spec].
  - GLB files **SHOULD** use the `.glb` extension and the `model/gltf-binary` media type;
  - GLB is little endian, with a 12-byte header of three `uint32` fields (`magic`, `version`, `length`);
  - `magic` **MUST** equal `0x46546C67` (ASCII `glTF`);
  - `version` is the container version, so a loader **MUST** also check the asset version in the JSON chunk.
- GLB chunks ✅[^spec].
  - chunks are 4-byte aligned and come in a fixed order;
  - the JSON chunk **MUST** be first and is padded with spaces (`0x20`);
  - the binary chunk **MUST** be second, is padded with zeros, and **SHOULD** be omitted when empty;
  - clients **MUST** ignore chunks of unknown types.

### 5.7 Renames and removals that old code hits (Migration Guide)

| Release | Change |
|---|---|
| r50 | Geometries no longer flip texture coordinates; textures have `flipY`, `true` by default |
| r126 | `WebGLRenderer` sets `gl.UNPACK_COLORSPACE_CONVERSION_WEBGL` to `gl.NONE`, so ICC profiles embedded in texture images are ignored |
| r148 | Draco and Basis library files moved from `examples/js/libs` to `examples/jsm/libs` |
| r150 | `BasisTextureLoader` removed; use Basis Universal in `.ktx2` files with `KTX2Loader` |
| r152 | `outputEncoding` → `outputColorSpace` (default `SRGBColorSpace`); `Texture.encoding` → `Texture.colorSpace` (default `NoColorSpace`); `sRGBEncoding` → `SRGBColorSpace`; `LinearEncoding` → `LinearSRGBColorSpace`; `ColorManagement.enabled` now `true` by default |
| r153 | `CubeTextureLoader` loads cube textures in sRGB by default |
| r154 | Shader chunk `encodings_fragment` renamed `colorspace_fragment` |
| r155 | Inline tone mapping via `WebGLRenderer.toneMapping` only works when rendering to screen, like `outputColorSpace`; with post-processing, `OutputPass` applies both, and its constructor has no parameters: it reads them from the renderer |
| r177 | `ColorManagement.fromWorkingColorSpace()` → `workingToColorSpace()`; `toWorkingColorSpace()` → `colorSpaceToWorking()` |
| r180 | `RGBELoader` renamed `HDRLoader`; `RGBMLoader` removed |
| r181 | `KTX2Loader.detectSupportAsync()` deprecated: use `detectSupport()` after `await renderer.init()` |
| r184 | `FileLoader.load()` and `ImageBitmapLoader.load()` no longer return a value; use the `onLoad` callback |
| r185 | `DRACOLoader.setDecoderConfig()` deprecated; the guide says `DRACOLoader` will always use WASM in the future |

Source: the Migration Guide sections "r49 → r50" through "184 → 185"; the same guide recommends updating old projects in increments of 10 releases, because deprecation warnings last for 10 releases ✅[^mig].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

**"A loaded texture knows it is sRGB."**
- **Wrong:** `Texture.colorSpace` defaults to `NoColorSpace` in the r187 source ✅[^texsrc].
- **Harm:** a misconfigured color or texture appears darker or lighter than expected ✅[^cmman].
- **Instead:** set `texture.colorSpace = THREE.SRGBColorSpace` on every color texture you load yourself (§4.1).

**"To be safe, mark every texture sRGB."**
- **Wrong:** textures that store no color information, such as `.normalMap` or `.roughnessMap`, have no color space and generally keep `NoColorSpace`. Labelling one sRGB is a misconfiguration that makes it read darker or lighter than intended ✅[^cmman].
- **Harm:** what breaks is the data that drives shading.
- **Instead:** label only the textures that hold color.

**"Hex colors must be converted to linear by hand."** The old habit was `setHex( 0x112233 ).convertSRGBToLinear()`.
- **Wrong:** since r152, three.js recognises CSS and hex colors as sRGB, so there is no need to convert them yourself; the migration is to drop the `convertSRGBToLinear()` call ✅[^r152].
- **Harm:** `setHex()` already converts from sRGB (§3.3), so an extra `convertSRGBToLinear()` applies the conversion a second time, and a misconfigured color appears darker or lighter than expected (see the first entry).
- **Instead:** call `setHex()` alone.

**"Wrong colors can be fixed by turning the lights up or down."**
- **Wrong:** when the output color space is misconfigured, the whole scene can look darker (a missing conversion to sRGB) or lighter (a double conversion with post-processing). The error may not be uniform, and increasing or decreasing the lighting does not solve it.
- **Harm:** when both the input and the output are wrong, overall brightness may look fine while colors shift under different lighting and shading looks blown out; "these two wrongs do not make a right" ✅[^cmman].
- **Instead:** fix the color spaces. Keep the working space linear and the output nonlinear.

**"`THREE.Cache` is the browser cache, and it is on."**
- **Wrong:** `Cache` is off by default and is not the HTTP cache (§3.4, §5.3).
- **Harm:** issue #27301 shows what a URL-keyed cache can do. It was reported on r159 and closed by #31315 for the r178 milestone. `FileLoader`, `ImageBitmapLoader` and `ImageLoader` all stored entries in `THREE.Cache` keyed by URL alone, so loading the same URL a second time through a different loader produced an incorrect result ✅[^i27301].
- **Instead:** enable the cache deliberately, on r178 or later.

**"A model that renders black in three.js but fine in an online viewer is broken."**
- **Wrong:** not necessarily. In one forum case a model loaded without errors but rendered black. A reply suggested that the material's metalness was close to 1 and that the scene needed an environment map for the metal to reflect, or metalness set to 0. Another reply explained that online glTF viewers load such a map and usually add an ambient or directional light, which is why the same file looks lit there. The asker's own fix was different: their cleanup code, run on each model load, disposed of the scene's light ✅[^dark].
- **Harm:** the model renders black. The change that stops this, `AmbientLight` and `HemisphereLight` adding specular reflections so that metals no longer render black without an environment map, is in the Migration Guide's "187 → 188" section, so r187 does not have it ✅[^mig].
- **Instead:** check that the scene still has its lights, then add an environment map (or lower the metalness) for metallic materials.

**"Draco or Meshopt compression makes the scene render faster."**
- **Wrong:** decompression happens before upload to the GPU, and neither method improves runtime performance directly. To improve the frame rate you simplify the geometry by reducing vertex count or draw calls ✅[^gtmo].
- **Harm:** the download shrinks but the frame rate does not improve.
- **Instead:** simplify the geometry, and use compression for transfer size.

**"A small JPEG is a small texture."**
- **Wrong:** the GPU in general requires the texture data uncompressed. A texture takes about width × height × 4 × 1.33 bytes, so a 3024 × 3761 image takes 3024 × 3761 × 4 × 1.33 = 60505764.5 bytes, about 60 MB, whatever its file size. **Harm:** "a few textures like that and you'll be out of memory" ✅[^texman].
- **Instead:** make textures small in dimensions, not only in file size, or use a GPU-compressed format (§6.3).

**"Draco's decoder files come with my bundle."**
- **Wrong, at least as of the issue:** in issue #26403 (opened July 2023), bundlers did not detect `DRACOLoader`'s worker JS and WASM files. `setDecoderPath()` names a folder at runtime, which bundlers cannot follow. The files had to be placed by hand or referenced from external hosting ✅[^i26403].
- **Harm:** the build output does not include the decoder files `DRACOLoader` needs ✅[^i26403].
- **Status:** the issue was closed as completed by #33564 on May 18, 2026; the saved page does not say what that change does. A collaborator noted that Meshopt compression does not have these bundler difficulties ✅[^i26403].
- **Instead:** check that the decoder folder is actually served at the path you set.

### 6.2 Trade-offs

- **Draco or Meshopt.** Meshopt has a lightweight decoder with very fast runtime decompression, suits models of any size, and is lossy. So compress as the last stage of the art workflow and keep the uncompressed originals. Its full size benefit needs gzip, brotli or another lossless compression on top ⚠️ unverified (the judge found that the source says compression should *generally* be the last stage, a qualifier this sentence drops; see [^gtmo]). Draco needs its decoder files served (§5.5, §6.1).
- **KTX2: UASTC or ETC1S, and no fallback.** ETC1S may give poor results on 3-component (RGB) normal maps and on occlusion, roughness and metalness maps. The larger UASTC option often avoids this, which is why §4.5 compresses those slots with UASTC. glTF Transform's docs say that when the tool adds `KHR_texture_basisu`, the extension should always be required, and that the tool does not support writing PNG or JPEG fallbacks. The same page describes a required extension as telling the client whether it is OK to load the asset when the extension is not recognized ✅[^gtbu]. None of the saved sources give measured sizes or decode times.

### 6.3 Conflicts and outdated advice

**Should or must, for labelling color textures.**
- The `Texture` API page says color textures *should* be annotated with `SRGBColorSpace` or `LinearSRGBColorSpace` ✅[^tex].
- The color-management manual (Rank 1) is stricter about one case: PNG or JPEG textures with color information *must* be annotated with `SRGBColorSpace`, while OpenEXR uses `LinearSRGBColorSpace` ✅[^cmman].
- Under this doc's rule, the API wording governs §5. The manual's "must" is the right practice for PNG and JPEG, but it is not the API's wording.

**⚖️ open conflict: which way `wrapT` wraps.**
- The `Texture` API page describes `wrapT` as wrapping "horizontally" and corresponding to V ✅[^tex].
- The r187 source comment says the same, and uses "horizontally" for `wrapS` (U) too ✅[^texsrc].
- The textures manual calls `wrapS` horizontal wrapping and `wrapT` vertical wrapping ✅[^texman].

All three sources are Rank 1, so this doc states only the U and V mapping (§5.1).

**Uncompressed GPU memory.**
- The textures manual says the GPU "in general" requires uncompressed texture data ✅[^texman].
- glTF Transform's KTX2 page (Rank 4 for GPU formats in general) says GPU texture formats remain compressed in GPU memory, so they upload faster and need much less GPU memory. They may also be smaller files than PNG or JPEG, but that is not guaranteed ✅[^gtbu].
- Both hold: the 4 × 1.33 bytes-per-pixel rule is for ordinary images, not KTX2/Basis textures.

**Outdated r152 forum advice** (Rank 6). The r152 announcement post told `ShaderMaterial` users to `#include <encodings_fragment>`. For three.js post-processing it said to set `renderer.outputColorSpace = THREE.LinearSRGBColorSpace` and enable a `GammaCorrectionShader` pass; the saved text also names `OutputPass` in the same sentence ✅[^r152]. Both were replaced later: see the r154 and r155 rows of §5.7, which the Migration Guide backs.

**`RGBELoader` in older code.** In a 2025 forum thread, the asker quotes a three.js example that loads an `.hdr` environment map with `RGBELoader` ✅[^dark]. That class was renamed `HDRLoader` in r180 (§5.7).

## References
- [Texture](https://threejs.org/docs/pages/Texture.html) — three.js authors, living. Rank 1. Backs: §2, §3.1, §3.2, §5.1, §5.4, §6. [^tex]
- [src/textures/Texture.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/textures/Texture.js) — three.js authors, 2026. Rank 1. Backs: Summary, §5.1, §6.1, §6.3. [^texsrc]
- [src/constants.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/constants.js) — three.js authors, 2026. Rank 1. Backs: §5.2. [^const]
- [src/math/ColorManagement.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/math/ColorManagement.js) — three.js authors, 2026. Rank 1. Backs: §2, §3.3, §4.4. [^cmsrc]
- [Color management (manual)](https://threejs.org/manual/pages/color-management.html) — three.js authors, living. Rank 1. Backs: Summary, §1, §3.3, §4.4, §5.4, §6. [^cmman]
- [Textures (manual)](https://threejs.org/manual/pages/textures.html) — three.js authors, living. Rank 1. Backs: §1, §3.1, §3.2, §4.1, §4.2, §5.4, §6. [^texman]
- [FAQ (manual)](https://threejs.org/manual/pages/faq.html) — three.js authors, living. Rank 1. Backs: Summary. [^faq]
- [CompressedTexture](https://threejs.org/docs/pages/CompressedTexture.html) — three.js authors, living. Rank 1. Backs: §5.1. [^ctex]
- [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html) — three.js authors, living. Rank 1. Backs: §3.5, §4.3, §5.5. [^ktx2]
- [DRACOLoader](https://threejs.org/docs/pages/DRACOLoader.html) — three.js authors, living. Rank 1. Backs: §3.5, §5.5. [^draco]
- [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) — three.js authors, living. Rank 1. Backs: §3.5, §4.3, §5.5. [^gltfl]
- [LoadingManager](https://threejs.org/docs/pages/LoadingManager.html) — three.js authors, living. Rank 1. Backs: §2, §3.4. [^lm]
- [Cache](https://threejs.org/docs/pages/Cache.html) — three.js authors, living. Rank 1. Backs: §5.3. [^cache]
- [Loader](https://threejs.org/docs/pages/Loader.html) — three.js authors, living. Rank 1. Backs: §3.4. [^loader]
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living. Rank 1. Backs: §5.3. [^renderer]
- [glTF 2.0 Specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) — The Khronos Group, living. Rank 1. Backs: §2, §5.6. [^spec]
- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, 2026 (page edited Dec 15, 2026). Rank 1. Backs: §5.4, §5.7, §6.1. [^mig]
- [glTF Transform](https://gltf-transform.dev/) — glTF Transform authors, living. Rank 1. Backs: §4.5. [^gt]
- [EXTMeshoptCompression (glTF Transform)](https://gltf-transform.dev/modules/extensions/classes/EXTMeshoptCompression) — glTF Transform authors, living. Rank 1. Backs: §3.5, §6.1, §6.2 (Rank 1 for glTF Transform itself, Rank 4 for the Meshopt codec in general). [^gtmo]
- [KHRTextureBasisu (glTF Transform)](https://gltf-transform.dev/modules/extensions/classes/KHRTextureBasisu) — glTF Transform authors, living. Rank 1. Backs: §6.2, §6.3 (Rank 1 for glTF Transform itself, Rank 4 for GPU texture formats in general). [^gtbu]
- [Updates to Color Management in three.js r152](https://discourse.threejs.org/t/updates-to-color-management-in-three-js-r152/50791) — three.js forum, 2023. Rank 6. Backs: §6.1, §6.3. [^r152]
- [Loaded GLTF/GLB model always shows dark](https://discourse.threejs.org/t/loaded-gltf-glb-model-always-shows-dark/83404) — three.js forum, 2025. Rank 6. Backs: §6.1, §6.3. [^dark]
- [Issue #26403: Using DRACOLoader with bundlers](https://github.com/mrdoob/three.js/issues/26403) — three.js issue tracker, 2023. Rank 6. Backs: §6.1. [^i26403]
- [Issue #27301: Cache clobbering when loading same file through FileLoader, ImageBitmapLoader, or ImageLoader](https://github.com/mrdoob/three.js/issues/27301) — three.js issue tracker, 2023. Rank 6. Backs: §6.1. [^i27301]
- `probes/probe-01.js` — verify, Node.js 24.22.1 (`node:24.22.1-alpine`), prints `0.214041140` then `0.500006`. [^probe-01]
- `probes/probe-03.js` — verify, Node.js 24.22.1 (`node:24.22.1-alpine`), prints `0x46546C67`. [^probe-03]

## Related
- `threejs/index.md` — the Three.js topic and its other subtopics.
- `threejs/geometry-and-materials/` — materials, lights and environment lighting that make a loaded model look right.
- `threejs/animation-and-interaction/` — playing `gltf.animations` with the animation system.
- `threejs/performance/` — texture memory, disposal and draw calls.
- `threejs/post-processing/` — `OutputPass` and render targets.
- `webgpu/` — the WebGPU API under `WebGPURenderer`.
- `floating-point/binary-formats.md` — half-float (binary16) range and precision.
- `performance/optimization/caching.md` — caches in general.
- `javascript/browser/network-requests-in-depth.md` and `javascript/browser/resource-loading-windows-and-frames.md` — `fetch`, CORS and cross-origin images behind texture loading.
- `javascript/browser/binary-data-blobs-and-files.md` — `ArrayBuffer` and `Blob`, behind GLB and KTX2 loading.
