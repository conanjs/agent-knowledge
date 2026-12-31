---
schema: knowledge-doc/v1
type: concept
topic: media-and-rendering
status: verified
applies-to: ["Digital imaging, web media, GPU textures, and SDR/HDR display pipelines"]
last-verified: 2026-12-31
last-updated: 2026-12-31
ranked-sources: true
tags: [pixels, color-spaces, srgb, display-p3, rec2020, ycbcr, chroma-subsampling, raster, vector, image-compression, hdr]
---

# Pixels, color models, and digital image representations

## Summary
**TL;DR:** A digital image is either a **raster grid of pixels** (numerical samples of color and opacity), a **vector description** (mathematical paths rasterized at display resolution), or **camera RAW** sensor data waiting to be demosaiced. Pixel numbers are meaningless without a **color space** (primaries + white point + transfer function) and a **pixel layout** (RGB, straight vs. premultiplied alpha, or YCbCr with chroma subsampling); image formats and GPU texture formats trade fidelity, memory bandwidth, and decode cost by exploiting human visual sensitivity.
**Use this when:** choosing between raster, vector, HDR, or GPU-compressed image representations; debugging washed-out colors, banding, dark fringes around transparent edges, or chroma bleed; estimating framebuffer or decoded-image memory.
**Not this doc:** format-by-format capability tables → [media-formats-reference.md](media-formats-reference.md); video temporal compression → [digital-video.md](digital-video.md); Three.js texture loaders and tone mapping → `threejs/textures-color-and-assets/index.md`.

## Problem
Treating images as opaque "RGB byte arrays" causes recurring visual and performance bugs: blending non-linear sRGB values produces dark halos, dropping color-space metadata shifts wide-gamut Display P3 assets into dull sRGB, 8-bit gradients band visibly on HDR screens, and shipping lossless 24-bit PNGs for photographs inflates payloads by an order of magnitude compared with lossy or chroma-subsampled formats ✅[^7].

## Mental model
**Analogy:** a mosaic mural made from colored glass tiles, viewed under a specific gallery lamp.
- Each **pixel** is one mosaic tile; on a physical monitor, each tile is built from three tiny glowing **subpixels** (red, green, blue) whose relative brightness mixes in the eye.
- **Bit depth** is how many shades of each glass color the workshop stocks (256 shades per channel at 8-bit; 1,024 at 10-bit).
- A **color space** is the catalog that defines what "100% red" and "white" physically mean, while the **transfer function** (gamma / PQ / HLG) distributes the workshop's finite glass shades where human eyes notice differences most—densely in dark tones, sparsely in bright tones.
- A **vector image** (SVG) is the architect's blueprint instead of the finished tiles: you can re-tile it at billboard size with crisp edges.

**Artifact:** how one pixel's stored numbers become light, contrasted across the three main image representations.

```mermaid
flowchart LR
  subgraph SRC["Image Representations"]
    V["Vector (SVG)<br/>Paths & math"] -->|Rasterize at target DPR| R["Raster Pixel Grid<br/>W × H samples"]
    RAW["Camera RAW (DNG)<br/>1 value/photosite (Bayer)"] -->|Demosaic + White Balance| R
  end

  R --> CM["Pixel Layout & Color Space<br/>RGB / RGBA / YCbCr 4:2:0<br/>Primaries + Transfer Function"]
  CM -->|Inverse transfer (EOTF)| LIN["Linear Light Intensity<br/>Blending, filtering, shading"]
  LIN -->|Display mapping| SUB["Physical Subpixels<br/>R · G · B emitters"]
```

## How it works

### 1. Pixels, subpixels, resolution, and density
A **pixel** (picture element) is the smallest addressable sample in a 2D raster grid of width `W` and height `H`. Three distinct spatial measures are frequently conflated:

- **Pixel dimensions (resolution):** the total grid size (for example, `3840 × 2160` = 8,294,400 pixels for 4K UHD).
- **Physical density (PPI / DPI):** pixels per physical inch on a panel or dots per inch on a printer. High-density displays decouple logical layout coordinates (CSS pixels) from physical device pixels via a **device pixel ratio (DPR)**—for example, a 2× DPR panel renders 4 physical pixels for every 1 logical CSS pixel.
- **Subpixels:** LCD and OLED monitors synthesize each pixel's color from discrete red, green, and blue emitters arranged in stripes (standard RGB stripe) or shared matrices (such as diamond PenTile, where green subpixels outnumber red and blue because human spatial acuity peaks in luminance/green).

### 2. Bit depth, transfer functions, and HDR
Each color channel stores a discrete integer or floating-point code value:

- **8-bit per channel (24-bit RGB, 32-bit RGBA):** 256 levels per channel (≈16.7 million RGB combinations). Adequate for standard dynamic range (SDR) delivery when paired with a non-linear transfer function, but prone to banding after heavy color grading or on HDR displays.
- **10-bit and 12-bit per channel:** 1,024 or 4,096 levels per channel, required by UHDTV and HDR standards (`ITU-R BT.2020` and `ITU-R BT.2100`) to prevent visible contour banding across wider gamuts and luminance ranges ✅[^5][^6].
- **16-bit half-float and 32-bit float:** floating-point channels (used by OpenEXR and GPU HDR render targets) preserve scene-referred linear values above `1.0` without clipping specular highlights ✅[^4].

Human vision perceives brightness roughly logarithmically rather than linearly. Storing linear light directly in 8-bit integers wastes most code values on bright tones while starving shadows. **Transfer functions** solve this:
- **sRGB (SDR):** piecewise curve with a linear toe near black and an approximate 2.2–2.4 power segment, specified in CSS Color 4 and the Khronos Data Format Specification ✅[^2][^3].
- **PQ (Perceptual Quantizer, ITU-R BT.2100):** absolute luminance EOTF mapping 10-bit or 12-bit code values up to 10,000 cd/m² according to human contrast sensitivity ✅[^6].
- **HLG (Hybrid Log-Gamma, ITU-R BT.2100):** relative-luminance curve combining a gamma lower half with a logarithmic upper half for backward compatibility with SDR broadcasts ✅[^6].

### 3. Color models, color spaces, and chroma subsampling
A **color model** defines axes (RGB, YCbCr, CMYK, HSL/Oklab), whereas a **color space** binds those axes to physical CIE XYZ chromaticity primaries, a white point (typically D65), and a transfer function ✅[^2]:

- **sRGB / Rec. 709:** baseline web and HDTV gamut (`ITU-R BT.709`), sharing D65 white point and identical primaries ✅[^2][^5].
- **Display P3:** wider gamut using DCI-P3 primaries with the D65 white point and sRGB transfer function, defined as a first-class color space in CSS Color Module Level 4 ✅[^2].
- **Rec. 2020 (`ITU-R BT.2020` / `BT.2100`):** ultra-wide UHDTV and HDR gamut spanning monochromatic primaries ✅[^2][^5][^6].
- **PNG Third Edition (2025):** adds compact `cICP` (Coding-Independent Code Points), `mDCV`, and `cLLI` chunks so PNG files signal Display P3, Rec. 2020, PQ, and HLG directly without bulky ICC profiles ✅[^1].
- **Alpha (transparency):** an extra `A` channel (`0` = transparent, `1` = opaque). In **straight (unassociated) alpha**, RGB channels hold unscaled colors; in **premultiplied (associated) alpha**, RGB values are already multiplied by `A`, which simplifies compositing math and avoids dark edge halos during bilinear texture filtering.
- **YCbCr and chroma subsampling:** separates **luma (`Y'`)** from blue-difference (`Cb`) and red-difference (`Cr`) chroma channels using standard matrix weights (for example, `BT.709` weights `0.2126 R' + 0.7152 G' + 0.0722 B'`, whereas `BT.2020` uses `0.2627 R' + 0.6780 G' + 0.0593 B'`) ✅[^3][^6]. Because human vision is far less sensitive to color detail than brightness detail, encoders subsample chroma:
  - `4:4:4`: full chroma resolution (3 samples per pixel).
  - `4:2:2`: horizontal chroma halved (2 samples per pixel equivalent).
  - `4:2:0`: chroma halved both horizontally and vertically (1.5 samples per pixel equivalent — 50% raw data reduction before any entropy coding) ✅[^5][^6].

### 4. Raster, vector, RAW, and compression mechanics
- **Raster images** store sampled pixels compressed either **losslessly** (exact bit-for-bit reconstruction via spatial filtering + entropy coding, as in PNG `DEFLATE` or WebP `VP8L`) or **lossily** (converting to YCbCr, applying block transforms such as 8×8 DCT in JPEG or modern intra-prediction/transforms in WebP/AVIF/JPEG XL, quantizing high-frequency coefficients that the eye barely perceives, then entropy coding) ✅[^1][^7][^8][^9][^10].
- **Vector images (SVG 2)** describe shapes, Bézier curves, text, and gradients declaratively in XML so the renderer rasterizes them cleanly at any zoom level or DPR ✅[^7][^11].
- **Camera RAW (for example, Adobe DNG)** stores minimally processed linear photosite readings—typically one red, green, or blue reading per photosite behind a Bayer color filter array—preserving full sensor dynamic range for later demosaicing and white-balance adjustments ✅[^12].
- **GPU block-compressed textures (BC1–BC7, ETC2, ASTC):** unlike PNG or JPEG (which must be fully decompressed to RGBA in memory before sampling), GPU texture formats compress fixed 2D pixel blocks (such as 4×4 blocks in BC7 or variable footprints in ASTC) at a constant bitrate so GPU texture units decode individual texels on the fly directly from VRAM ✅[^3].

## Worked example
Compare the uncompressed memory footprint of a single 4K UHD (`3840 × 2160` = 8,294,400 pixels) frame across four pixel layouts:

1. **8-bit sRGB RGBA framebuffer (`4 bytes/pixel`):**
   - `8,294,400 × 4 bytes = 33,177,600 bytes ≈ 31.64 MiB`.
   - Uploading a 300 KB compressed JPEG (`3840 × 2160`) to the GPU as an uncompressed RGBA8 texture still consumes **31.64 MiB** of VRAM because the GPU cannot sample JPEG directly.
2. **16-bit half-float RGBA HDR render target (`8 bytes/pixel`, as in OpenEXR `HALF` ✅[^4]):**
   - `8,294,400 × 8 bytes = 66,355,200 bytes ≈ 63.28 MiB` per buffer.
3. **10-bit YCbCr `4:2:0` decoded video surface (unpacked 16-bit containers per plane, e.g. `P010`, or tightly packed `15 bits/pixel`):**
   - Packed signal payload: `10 bits` luma + `2 × (10 / 4) bits` chroma = `15 bits/pixel` → `8,294,400 × 15 / 8 = 15,552,000 bytes ≈ 14.83 MiB` (less than half of 10-bit `4:4:4` at `30 bits/pixel` = `29.66 MiB`).
4. **BC7 GPU-compressed texture (`1 byte/pixel` = 128 bits per 4×4 block ✅[^3]):**
   - `8,294,400 × 1 byte = 8,294,400 bytes ≈ 7.91 MiB` in VRAM—4× smaller than RGBA8 while staying directly sampleable by GPU texture units without CPU/GPU full-image decompression.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Alpha-blending or downscaling directly in gamma-encoded sRGB | Dark, muddy seams appear between bright complementary colors (such as red next to green) | Averaging `0.5` in sRGB (~21% linear light) is much darker than half linear luminance; physically accurate filtering requires converting to linear light first ✅[^2][^3] |
| Bilinear filtering a straight-alpha texture next to transparent black `(0,0,0,0)` | Dark halos bleed around sprite and icon edges | RGB interpolates toward `0` while alpha is still nonzero; premultiplied alpha prevents transparent pixels from contributing dark color |
| Rendering sharp 1 px red/blue UI text through `4:2:0` chroma subsampling | Colored edges look blurry or washed out compared with white-on-black text | `4:2:0` quarters chroma spatial resolution while keeping full luma resolution ✅[^5][^6] |
| Serving an untagged Display P3 image to a color-managed browser | Colors look dull or oversaturated depending on display assumptions | Untagged web images default to sRGB; preserving an ICC profile or `cICP` metadata tells the renderer which primaries and transfer curve apply ✅[^1][^2] |
| Editing and re-saving a JPEG repeatedly | Blockiness and mosquito noise compound with each generation | Every lossy encode re-applies DCT quantization to already-quantized blocks ✅[^7] |
| Using SVG for complex photorealistic artwork | Huge XML files and slow CPU/GPU path rasterization | Vector formats scale cleanly for geometric graphics, not millions of irregular photographic color transitions ✅[^7][^11] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **Lossless raster (PNG / lossless WebP / JPEG XL)** | Bit-exact preservation of sharp edges, text, screenshots, and alpha ✅[^1][^7][^8] | Much larger file sizes for continuous-tone photographs ✅[^7] |
| **Lossy raster (JPEG / WebP / AVIF / JPEG XL)** | 5×–20× smaller photographs; AVIF and JPEG XL add 10/12-bit HDR and wide gamut ✅[^7][^9][^10] | Generation loss on re-encoding; AVIF encoding is more CPU-intensive than JPEG ✅[^7] |
| **Vector (SVG)** | Resolution-independent sharpness, tiny icons/diagrams, CSS/DOM scriptable ✅[^7][^11] | Unsuitable for photographs; complex path counts increase rasterization time ✅[^7] |
| **GPU block compression (BCn / ASTC)** | 4×–8× lower VRAM footprint and texture bandwidth, hardware-decoded per texel ✅[^3] | Lossy fixed-rate compression; format support differs across desktop (BCn) and mobile (ASTC/ETC2) GPUs |

## Takeaways
- Never treat pixel numbers as color-space-neutral: always track primaries (sRGB, Display P3, Rec. 2020), transfer function (linear, sRGB, PQ, HLG), and alpha association (straight vs. premultiplied). [rule-candidate]
- Perform blending, lighting, and mipmap downscaling in linear light, and convert back to the display transfer function only on output. [rule-candidate]
- Match representation to content: SVG for crisp UI/icons, AVIF/WebP (with JPEG/PNG fallback) for web raster delivery, OpenEXR/RAW for linear mastering, and BCn/ASTC for GPU runtime textures. [rule-candidate]
- Remember that file size on disk does not equal VRAM cost: decoding a small JPEG/PNG still expands to `W × H × bytes_per_pixel` unless transcoded into a GPU block-compressed format. [rule-candidate]

## Verification status
- Verified: 31 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- [Portable Network Graphics (PNG) Specification (Third Edition)](https://www.w3.org/TR/png-3/) — W3C Recommendation, 2025. Rank 1. Backs: How it works §3, §4; Edge cases; Trade-offs. [^1]
- [CSS Color Module Level 4](https://www.w3.org/TR/css-color-4/) — W3C Candidate Recommendation Draft, 2026. Rank 1. Backs: How it works §2, §3; Edge cases. [^2]
- [Khronos Data Format Specification v1.3.1](https://registry.khronos.org/DataFormat/specs/1.3/dataformat.1.3.html) — Khronos Group, living. Rank 1. Backs: How it works §2, §3, §4; Worked example; Edge cases; Trade-offs. [^3]
- [Technical Introduction to OpenEXR](https://openexr.com/en/latest/TechnicalIntroduction.html) — Academy Software Foundation (OpenEXR), living. Rank 1. Backs: How it works §2; Worked example. [^4]
- [Recommendation ITU-R BT.2020: Parameter values for ultra-high definition television systems](https://www.itu.int/rec/R-REC-BT.2020) — ITU-R, living. Rank 1. Backs: How it works §2, §3; Edge cases. [^5]
- [Recommendation ITU-R BT.2100: Image parameter values for high dynamic range television](https://www.itu.int/rec/R-REC-BT.2100) — ITU-R, living. Rank 1. Backs: How it works §2, §3; Edge cases. [^6]
- [RFC 9649: WebP Image Format](https://www.rfc-editor.org/rfc/rfc9649) — J. Zern, P. Massimino, J. Alakuijala (IETF), 2024. Rank 1. Backs: How it works §4; Trade-offs. [^8]
- [AV1 Image File Format (AVIF)](https://aomediacodec.github.io/av1-avif/) — Alliance for Open Media, living. Rank 1. Backs: How it works §4; Trade-offs. [^9]
- [JPEG XL (ISO/IEC 18181)](https://jpeg.org/jpegxl/) — Joint Photographic Experts Group, living. Rank 1. Backs: How it works §4; Trade-offs. [^10]
- [Scalable Vector Graphics (SVG) 2](https://www.w3.org/TR/SVG2/) — W3C, living. Rank 1. Backs: How it works §4; Edge cases; Trade-offs. [^11]
- [Digital Negative (DNG)](https://helpx.adobe.com/camera-raw/digital-negative.html) — Adobe, living. Rank 1. Backs: How it works §4. [^12]
- [Image file type and format guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types) — MDN Web Docs, living. Rank 3. Backs: Problem; How it works §4; Edge cases; Trade-offs. [^7]

## Related
- [Media formats and display interfaces reference](media-formats-reference.md) — exact format-by-format lookup tables for images, audio, video, and display links.
- [Digital video, codecs, and containers](digital-video.md) — how YCbCr `4:2:0`, HDR transfer functions, and temporal compression extend still-image coding to motion.
- [Rendering pipeline and display output](rendering-pipeline-and-display.md) — how rasterized pixels move from framebuffers to physical LCD/OLED subpixels.
- `threejs/textures-color-and-assets/index.md` — Three.js color management, KTX2/Basis textures, and tone mapping.
- `floating-point/binary-formats.md` — IEEE 754 `binary16` (half-float) and `binary32` layouts used in HDR render targets and OpenEXR.
