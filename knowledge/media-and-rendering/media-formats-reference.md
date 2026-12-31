---
schema: knowledge-doc/v1
type: reference
topic: media-and-rendering
status: verified
applies-to: ["Web, desktop, broadcast, cinema, and GPU media formats (2026)"]
last-verified: 2026-12-31
last-updated: 2026-12-31
ranked-sources: true
tags: [image-formats, audio-codecs, video-codecs, containers, hdmi, displayport, reference]
---

# Media formats and display interfaces reference

## Summary
**TL;DR:** Compact lookup tables covering image formats (raster, vector, RAW, HDR, GPU textures), audio codecs and containers, video codecs and containers, and physical display link standards.
**Use this when:** comparing format capabilities (compression mode, bit depth, alpha, HDR, royalty status, container pairings) before picking an asset pipeline or delivery target.
**Not this doc:** how color spaces, chroma subsampling, psychoacoustics, GOPs, or display scanout work → [pixels-color-and-images.md](pixels-color-and-images.md), [digital-audio.md](digital-audio.md), [digital-video.md](digital-video.md), [rendering-pipeline-and-display.md](rendering-pipeline-and-display.md).

## Scope
Covers mainstream image file and GPU texture formats, digital audio codecs and wrappers, digital video codecs and containers, and HDMI / DisplayPort interface families as specified in W3C, IETF RFC, ITU, AOMedia, Khronos, OpenEXR, HDMI Forum, and MDN specifications as of December 2026.

## Catalog

### 1. Image formats

| Format | Category | Compression | Bit depth / channel | Alpha | HDR / WCG | Animation | Spec / standard | Best fit |
|---|---|---|---|---|---|---|---|---|
| **PNG** (`.png`) | Raster | Lossless (`DEFLATE`) ✅[^1] | 1, 2, 4, 8, 16-bit ✅[^1] | Yes (full) ✅[^1] | Yes (`cICP`, `iCCP`, `mDCV`, `cLLI` in PNG 3) ✅[^1] | Yes (APNG in PNG 3) ✅[^1] | W3C PNG 3rd Ed. (2025) ✅[^1] | Screenshots, sharp UI graphics, lossless archival |
| **JPEG** (`.jpg`) | Raster | Lossy (8×8 DCT) ✅[^2][^15] | 8-bit baseline (12-bit ext.) ✅[^2] | No ✅[^15] | Limited (ICC/gain maps) | No ✅[^15] | ITU-T T.81 / ISO 10918-1 ✅[^2] | Universal photographic fallback |
| **WebP** (`.webp`) | Raster | Lossy (VP8) & Lossless (VP8L) ✅[^3] | 8-bit ✅[^3] | Yes ✅[^3] | ICC profile | Yes ✅[^3] | IETF RFC 9649 (2024) ✅[^3] | Broad-support modern web replacement for JPEG/PNG/GIF ✅[^15] |
| **AVIF** (`.avif`) | Raster | Lossy & Lossless (AV1 intra) ✅[^4] | 8, 10, 12-bit ✅[^4] | Yes ✅[^4] | Yes (`CICP`, PQ/HLG, P3/Rec.2020) ✅[^4] | Yes ✅[^4] | AOMedia AVIF (ISOBMFF/HEIF) ✅[^4] | Highest-efficiency modern web photos and HDR stills ✅[^15] |
| **JPEG XL** (`.jxl`) | Raster | Lossy, Lossless, & lossless JPEG transcode ✅[^5] | Up to 32-bit float ✅[^5] | Yes ✅[^5] | Yes ✅[^5] | Yes ✅[^5] | ISO/IEC 18181 ✅[^5] | Archival, progressive web/HDR photography, lossless JPEG recompression ✅[^5] |
| **GIF** (`.gif`) | Raster | Lossless (LZW, 256-color palette) ✅[^15] | 8-bit indexed palette ✅[^15] | Binary (1-bit) ✅[^15] | No | Yes ✅[^15] | CompuServe GIF89a | Legacy compatibility only; prefer WebP/AVIF/video ✅[^15] |
| **SVG** (`.svg`) | Vector | XML (optionally gzipped `.svgz`) ✅[^6] | Continuous / CSS Color 4 | Yes | CSS Color 4 | Yes (CSS/SMIL/JS) | W3C SVG 2 ✅[^6] | Icons, logos, charts, resolution-independent UI ✅[^15] |
| **OpenEXR** (`.exr`) | Raster (linear) | Uncompressed, lossless (PIZ/ZIP), or lossy (DWAA/B44) ✅[^7] | 16-bit half-float, 32-bit float, 32-bit uint ✅[^7] | Multi-channel arbitrary ✅[^7] | Native scene-referred linear HDR ✅[^7] | Image sequences | ASWF OpenEXR ✅[^7] | VFX, 3D rendering passes, HDRI environment maps ✅[^7] |
| **DNG / Camera RAW** (`.dng`) | Sensor RAW | Uncompressed or lossless/lossy TIFF-EP ✅[^8] | Typically 12–16-bit linear sensor data | No | Sensor full dynamic range | No | Adobe DNG Specification ✅[^8] | Photographic capture and non-destructive grading ✅[^8] |
| **BC7 / ASTC** (`.ktx2` / `.dds`) | GPU texture | Fixed-rate lossy 2D block compression ✅[^9] | 8-bit (BC7); 8-bit & HDR float (ASTC) ✅[^9] | Yes ✅[^9] | Yes (BC6H / ASTC HDR) ✅[^9] | Mipmaps / arrays | Khronos Data Format v1.3 ✅[^9] | Real-time 3D GPU textures sampled directly from VRAM ✅[^9] |

### 2. Audio codecs and containers

| Format / Codec | Role | Compression | Typical bitrates / depth | Latency profile | License | Common containers | Best fit |
|---|---|---|---|---|---|---|---|
| **Linear PCM** | Codec (raw) | Uncompressed ✅[^18] | 16/24-bit int, 32-bit float; ~1.41 Mbps CD stereo ✅[^10] | Zero codec delay | Open | WAV, AIFF ✅[^18] | Editing, DAWs, OS mixer/DMA buffers |
| **FLAC** | Codec + container | Lossless (linear prediction + Rice) ✅[^10] | 4–32-bit, 1–1,048,575 Hz (~50–70% of PCM) ✅[^10] | Low | Royalty-free (RFC 9639) ✅[^10] | `.flac`, Ogg, MKV ✅[^16] | Lossless music distribution & archival ✅[^10] |
| **Opus** | Codec | Lossy hybrid (SILK + CELT) ✅[^11] | 6–510 kbps, 8–48 kHz ✅[^11] | Ultra-low (5–26.5 ms) ✅[^11] | Royalty-free (RFC 6716) ✅[^11] | WebM, Ogg, MP4, RTP/WebRTC ✅[^16] | WebRTC voice, live streaming, modern web audio ✅[^16] |
| **AAC** | Codec | Lossy (MDCT psychoacoustic) ✅[^16] | 64–320 kbps typical ✅[^16] | Moderate (~20–60 ms+) | Patented | MP4/M4A, MPEG-TS, ADTS ✅[^16] | Universal mobile, broadcast, and MP4 audio ✅[^16] |
| **MP3** | Codec | Lossy (subband/MDCT) ✅[^16] | 128–320 kbps typical ✅[^16] | High (encoder delay) | Patents expired | `.mp3`, MP4, MKV ✅[^16] | Legacy maximum-compatibility audio ✅[^16] |
| **Vorbis** | Codec | Lossy (MDCT) ✅[^16] | 64–256 kbps typical ✅[^16] | Moderate | Royalty-free | Ogg, WebM, MKV ✅[^16] | Legacy open-source games/web (superseded by Opus) ✅[^16] |

### 3. Video codecs and containers

| Name | Role | Compression / structure | Key strengths | Key constraints | Common pairings |
|---|---|---|---|---|---|
| **H.264 / AVC** | Video codec | Hybrid spatial + temporal (16×16 macroblocks) ✅[^12] | Universal hardware decode/encode across browsers & devices ✅[^17] | Lower 4K/HDR efficiency than HEVC/AV1; patented ✅[^17] | MP4 + AAC, MPEG-TS ✅[^17] |
| **H.265 / HEVC** | Video codec | Hybrid spatial + temporal (CTUs up to 64×64) ✅[^13] | ~35–50% smaller than H.264; strong 4K 10-bit HDR support ✅[^17] | Complex patent licensing limits universal web reach ✅[^17] | MP4 / MOV / MKV + AAC ✅[^17] |
| **VP9** | Video codec | Hybrid spatial + temporal (royalty-free) ✅[^14] | Much smaller than H.264; strong desktop/Android browser support ✅[^17] | Weaker legacy Apple hardware support than H.264/HEVC ✅[^17] | WebM + Opus/Vorbis ✅[^14][^17] |
| **AV1** | Video codec | Hybrid spatial + temporal (superblocks up to 128×128) ✅[^19] | Top compression efficiency; royalty-free; 8/10/12-bit HDR ✅[^17][^19] | Heavy software encode; older GPUs lack hardware decode ✅[^17] | MP4 / WebM / MKV + Opus/AAC ✅[^17] |
| **MP4 (ISOBMFF)** | Container | Box/atom tree (`ftyp`, `moov`, `mdat`) ✅[^18] | Universal web, mobile, and HLS/DASH fragmented delivery ✅[^18] | Needs `moov` at start for progressive playback ✅[^18] | H.264/HEVC/AV1 + AAC/Opus ✅[^18] |
| **WebM** | Container | Restricted web profile of Matroska/EBML ✅[^14] | Open, royalty-free web container ✅[^14][^18] | Strictly scoped to VP8/VP9/AV1 + Vorbis/Opus ✅[^14][^18] | VP9/AV1 + Opus ✅[^14][^18] |
| **Matroska (MKV)** | Container | Extensible Binary Meta Language (EBML) ✅[^20] | Accepts virtually any codec, multi-audio, chapters, subtitles ✅[^18][^20] | Not universally supported for direct HTML `<video>` playback ✅[^18] | Any video + audio + subtitle tracks ✅[^20] |

### 4. Physical display interfaces (scanout links)

| Interface | Signaling / link rate highlights | Typical uncompressed / DSC capability | Notes |
|---|---|---|---|
| **HDMI 2.1 / 2.2** | HDMI 2.1 FRL up to 48 Gbps (4 lanes × 12 Gbps); HDMI 2.2 extends up to 96 Gbps ✅[^21] | 4K@120 Hz / 8K@60 Hz (with DSC for higher modes on 2.1); supports VRR and eARC ✅[^21] | Dominant on TVs, consoles, and consumer monitors ✅[^21] |
| **DisplayPort (VESA)** | Packetized micro-packet transport (`HBR2`, `HBR3` 32.4 Gbps in DP 1.4; `UHBR` up to 80 Gbps in DP 2.1) ✅[^22] | High-refresh desktop monitors, daisy-chaining (MST), Adaptive-Sync VRR, and VESA DSC ✅[^22] | Dominant on PC monitors; also rides over USB-C Alt Mode and internal laptop eDP ✅[^22] |

## Lookup notes
- **Container ≠ codec support:** a browser or player that supports `video/mp4` may still reject an HEVC or AV1 track inside `.mp4`; always test explicit `codecs=` MIME parameters (e.g., `video/mp4; codecs="av01.0.05M.08"`) ✅[^17][^18].
- **TIFF and BMP:** uncompressed BMP (`image/bmp`) and multi-page/archival TIFF remain common in print, medical, and desktop pipelines, but neither is recommended for web delivery due to large payloads and limited browser support ✅[^15].
- **Display link bandwidth vs. effective pixel throughput:** physical wire rates (for example, 48 Gbps on HDMI 2.1 FRL) include channel coding overhead (such as 16b/18b on FRL or 8b/10b on DP 1.4) and blanking intervals, so maximum uncompressed pixel throughput is lower than raw wire rate unless VESA Display Stream Compression (DSC, visually lossless ~3:1) is active ✅[^21][^22].

## Takeaways
- Pick **SVG** for vector UI, **AVIF/WebP** (with JPEG/PNG fallback) for web raster, **OpenEXR/DNG** for linear/mastering work, and **BCn/ASTC** for GPU textures. [rule-candidate]
- Pair **Opus** (real-time/streaming) or **AAC** (universal MP4) for lossy audio and **FLAC** for lossless archival. [rule-candidate]
- Pair **AV1/VP9** (bandwidth efficiency) with **H.264/MP4** (universal compatibility) for video delivery, checking codec profile strings rather than file extensions alone. [rule-candidate]

## Verification status
- Verified: 117 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- [Portable Network Graphics (PNG) Specification (Third Edition)](https://www.w3.org/TR/png-3/) — W3C Recommendation, 2025. Rank 1. Backs: Catalog §1. [^1]
- [Recommendation ITU-T T.81: Digital compression and coding of continuous-tone still images (JPEG)](https://www.itu.int/rec/T-REC-T.81) — ITU-T, living. Rank 1. Backs: Catalog §1. [^2]
- [RFC 9649: WebP Image Format](https://www.rfc-editor.org/rfc/rfc9649) — J. Zern, P. Massimino, J. Alakuijala (IETF), 2024. Rank 1. Backs: Catalog §1. [^3]
- [AV1 Image File Format (AVIF)](https://aomediacodec.github.io/av1-avif/) — Alliance for Open Media, living. Rank 1. Backs: Catalog §1. [^4]
- [JPEG XL (ISO/IEC 18181)](https://jpeg.org/jpegxl/) — Joint Photographic Experts Group, living. Rank 1. Backs: Catalog §1. [^5]
- [Scalable Vector Graphics (SVG) 2](https://www.w3.org/TR/SVG2/) — W3C, living. Rank 1. Backs: Catalog §1. [^6]
- [Technical Introduction to OpenEXR](https://openexr.com/en/latest/TechnicalIntroduction.html) — Academy Software Foundation (OpenEXR), living. Rank 1. Backs: Catalog §1. [^7]
- [Digital Negative (DNG)](https://helpx.adobe.com/camera-raw/digital-negative.html) — Adobe, living. Rank 1. Backs: Catalog §1. [^8]
- [Khronos Data Format Specification v1.3.1](https://registry.khronos.org/DataFormat/specs/1.3/dataformat.1.3.html) — Khronos Group, living. Rank 1. Backs: Catalog §1. [^9]
- [RFC 9639: Free Lossless Audio Codec (FLAC)](https://www.rfc-editor.org/rfc/rfc9639) — M.Q.C. van Beurden, A. Weaver (IETF), 2024. Rank 1. Backs: Catalog §2. [^10]
- [RFC 6716: Definition of the Opus Audio Codec](https://www.rfc-editor.org/rfc/rfc6716) — JM. Valin, K. Vos, T. Terriberry (IETF), 2012. Rank 1. Backs: Catalog §2. [^11]
- [Recommendation ITU-T H.264: Advanced video coding](https://www.itu.int/rec/T-REC-H.264) — ITU-T, living. Rank 1. Backs: Catalog §3. [^12]
- [Recommendation ITU-T H.265: High efficiency video coding](https://www.itu.int/rec/T-REC-H.265) — ITU-T, living. Rank 1. Backs: Catalog §3. [^13]
- [About WebM](https://www.webmproject.org/about/) — The WebM Project, living. Rank 1. Backs: Catalog §3. [^14]
- [AV1 Bitstream & Decoding Process Specification](https://aomediacodec.github.io/av1-spec/) — Alliance for Open Media, living. Rank 1. Backs: Catalog §3. [^19]
- [RFC 9559: Matroska Media Container Format Specification](https://www.rfc-editor.org/rfc/rfc9559) — S. Lhomme, M. Bunkus, D. Rice (IETF), 2024. Rank 1. Backs: Catalog §3. [^20]
- [HDMI 2.2 Specification Overview](https://www.hdmi.org/spec/hdmi2_1) — HDMI Forum, living. Rank 1. Backs: Catalog §4; Lookup notes. [^21]
- [VESA Standards](https://www.vesa.org/vesa-standards/) — Video Electronics Standards Association (VESA), living. Rank 1. Backs: Catalog §4; Lookup notes. [^22]
- [Image file type and format guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types) — MDN Web Docs, living. Rank 3. Backs: Catalog §1; Lookup notes. [^15]
- [Web audio codec guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Audio_codecs) — MDN Web Docs, living. Rank 3. Backs: Catalog §2. [^16]
- [Web video codec guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Video_codecs) — MDN Web Docs, living. Rank 3. Backs: Catalog §3; Lookup notes. [^17]
- [Media container formats (file types)](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Containers) — MDN Web Docs, living. Rank 3. Backs: Catalog §2, §3; Lookup notes. [^18]

## Related
- [Pixels, color models, and digital image representations](pixels-color-and-images.md)
- [Digital audio: sampling, codecs, and real-time playback](digital-audio.md)
- [Digital video, codecs, and containers](digital-video.md)
- [Rendering pipeline and display output](rendering-pipeline-and-display.md)
