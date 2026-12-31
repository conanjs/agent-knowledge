---
schema: knowledge-doc/v1
type: concept
topic: media-and-rendering
status: verified
applies-to: ["Digital video pipelines, H.264/HEVC/VP9/AV1 codecs, MP4/WebM/MKV containers, and hardware media engines"]
last-verified: 2026-12-31
last-updated: 2026-12-31
ranked-sources: true
tags: [video, codecs, containers, h264, hevc, vp9, av1, gop, i-frame, b-frame, pts, dts, nvdec, videotoolbox]
---

# Digital video: frames, temporal compression, containers, and decoding

## Summary
**TL;DR:** Uncompressed 4K 60 fps video demands **several gigabits per second**—far beyond typical networks and storage—so video codecs combine **spatial compression** (YCbCr `4:2:0`, block transforms, quantization) with **temporal compression** across **Groups of Pictures (GOPs)** of `I`, `P`, and `B` frames using motion compensation. A **container** (`MP4`, `WebM`, `Matroska`) muxes compressed video, audio, and timestamps (`DTS`/`PTS`), while dedicated **hardware media engines** (NVDEC/NVENC, Quick Sync, VideoToolbox) decode bitstreams directly into GPU memory without saturating the CPU.
**Use this when:** designing video upload, transcoding, streaming, or playback pipelines; diagnosing seeking lag, out-of-order frame decoding, CPU spikes during 4K playback, or audio/video desynchronization.
**Not this doc:** exact codec and container compatibility matrices → [media-formats-reference.md](media-formats-reference.md); color spaces, bit depth, and chroma subsampling mechanics → [pixels-color-and-images.md](pixels-color-and-images.md); zero-copy hardware handoff from decoder to monitor → [hardware-coordination.md](hardware-coordination.md).

## Problem
Treating video files as simple sequences of independent images leads to broken engineering assumptions: developers confuse containers (`.mp4`, `.mkv`) with codecs (`H.264`, `AV1`), wonder why seeking to an arbitrary second takes hundreds of milliseconds (GOP keyframe intervals), encounter frame-reordering bugs when timestamps are mishandled (`DTS` vs. `PTS`), or melt laptop batteries when an unsupported codec falls back from hardware decoding to CPU software decoding ✅[^9][^10].

## Mental model
**Analogy:** a flipbook animator who realizes that between page 1 and page 2, 95% of the living-room background did not move—only the cat shifted 6 pixels right.
- Instead of redrawing every page in full, the animator draws one complete painting (**`I`-frame / keyframe**), then writes compact sticky notes on subsequent pages ("copy background from page 1, slide the cat block 6 px right, touch up its tail" — **`P`-frame** and **`B`-frame**).
- The **container** (`MP4`, `WebM`, `MKV`) is the shipping box holding the video flipbook, the audio soundtrack, and subtitle sheets, with a shipping manifest telling the player which page plays at which millisecond.

**Artifact:** GOP frame dependencies and the difference between decode order (`DTS`) and presentation order (`PTS`).

```mermaid
flowchart LR
  subgraph GOP["Presentation Order (PTS): I0 → B1 → B2 → P3 → I4"]
    I0["I0 (PTS 0)<br/>Self-contained keyframe"]
    B1["B1 (PTS 1)<br/>Bidirectional ref"]
    B2["B2 (PTS 2)<br/>Bidirectional ref"]
    P3["P3 (PTS 3)<br/>Forward ref from I0"]
    I4["I4 (PTS 4)<br/>Next keyframe"]
    I0 --> P3
    I0 -.-> B1
    P3 -.-> B1
    I0 -.-> B2
    P3 -.-> B2
  end
```

```text
Decode order (DTS):        I0(0)  →  P3(1)  →  B1(2)  →  B2(3)  →  I4(4)
Presentation order (PTS):  I0(0)  →  B1(1)  →  B2(2)  →  P3(3)  →  I4(4)
```

## How it works

### 1. Frames, scanning, color pipeline, and raw scale
Digital video is a timed sequence of raster frames displayed at a **frame rate** (commonly 23.976/24 fps cinema, 25/30 fps broadcast/web, 60/120 fps sports and UI/gaming). Modern digital pipelines use **progressive scan** (each frame carries all horizontal lines) rather than legacy broadcast **interlaced scan** (alternating odd and even half-height fields). Almost all delivery video encodes frames in **YCbCr `4:2:0`** under `ITU-R BT.709` (8-bit SDR) or `ITU-R BT.2020`/`BT.2100` (10-bit HDR with PQ or HLG transfer functions) ✅[^3][^4][^9].

### 2. Spatial (intra) and temporal (inter) compression
Modern block-based hybrid codecs (`H.264/AVC`, `H.265/HEVC`, `VP9`, `AV1`) shrink raw video by 100×–500× through two layers of redundancy removal ✅[^1][^2][^5][^6][^9]:

1. **Spatial (intra-frame) coding:** divides each frame into blocks (16×16 macroblocks in H.264; Coding Tree Units up to 64×64 in HEVC and superblocks up to 128×128 in AV1), predicts each block from already-decoded neighboring pixels inside the same frame, transforms the residual error (DCT/DST variants), quantizes high frequencies, and applies entropy coding (such as CABAC or symbol arithmetic coding) ✅[^1][^5][^6].
2. **Temporal (inter-frame) coding:** predicts blocks in the current frame from previously decoded reference frames using **motion vectors** (**motion estimation** at encode time, **motion compensation** at decode time), encoding only the small motion vectors plus residual differences ✅[^1][^9]:
   - **`I`-frames (Intra / keyframes):** self-contained; can be decoded without any other frame. They anchor random-access seeking and error recovery.
   - **`P`-frames (Predicted):** reference earlier decoded frames (forward prediction).
   - **`B`-frames (Bidirectional):** reference both earlier and later frames in presentation order, yielding the highest compression at the cost of reordering delay and extra reference-frame memory ✅[^9].
   - **GOP (Group of Pictures):** the span between keyframes (commonly 1–10 seconds; shorter GOPs improve seek speed and live-streaming join time, while longer GOPs improve compression ratio).
3. **Rate control:** encoders govern quality vs. file size via **CBR** (Constant Bitrate — fixed bandwidth for live links), **VBR** (Variable Bitrate — allocates more bits to complex motion scenes within a budget), or **CRF / CQP** (Constant Rate Factor — targets consistent visual quality while letting bitrate vary).

### 3. Codecs vs. containers and streaming delivery
- **Video codecs:**
  - **H.264 / AVC (`ITU-T H.264`):** universal hardware decode/encode across virtually all browsers, phones, and TVs; patented ✅[^5][^9].
  - **H.265 / HEVC (`ITU-T H.265`):** roughly 35–50% lower bitrate than H.264 for equivalent quality and strong 4K/HDR adoption, but complex patent licensing limits universal web reach ✅[^6][^9].
  - **VP9:** royalty-free codec widely supported in desktop/Android browsers and smart TVs inside WebM ✅[^7][^9].
  - **AV1 (Alliance for Open Media):** royalty-free successor outperforming H.264 and VP9 in compression efficiency, with growing hardware decode support across modern GPUs/SoCs and browser playback, though software encoding remains computationally heavy ✅[^1][^9].
  - **Intra-only mezzanine codecs (for example, Apple ProRes):** encode every frame independently (`I`-frame only) at high bitrates so video editors can scrub frame-accurately without decoding GOP chains.
- **Containers:** wrap video, audio, subtitles, and index tables (`MP4 / ISOBMFF` for universal web and mobile playback, `WebM` as a web-focused subset of `Matroska` for VP9/AV1 + Opus, `Matroska / MKV` standardized in RFC 9559 for archival flexibility, and `MPEG-TS` or fragmented MP4 for HLS/DASH adaptive bitrate streaming) ✅[^2][^7][^10][^11].

### 4. Demuxing, decoding, A/V sync, and hardware acceleration
Playback runs as a four-stage pipeline:
1. **Demuxer:** parses container headers (`MP4` `moov` atom or `MKV` clusters) and splits the file into compressed video packets and audio packets, each tagged with **DTS (Decoding Timestamp)** and **PTS (Presentation Timestamp)** ✅[^10][^11].
2. **Decoder:** consumes compressed packets in **DTS order** (decoding `P3` before `B1` and `B2` when `B`-frames exist) and outputs raw YCbCr frames reordered into **PTS order**.
   - **Hardware media engines:** modern GPUs and SoCs include dedicated fixed-function ASICs separate from programmable shader cores—such as NVIDIA **NVDEC/NVENC**, Apple **VideoToolbox** media engines, Intel Quick Sync, and AMD VCN—that decode H.264/HEVC/AV1 streams faster than real time at a fraction of CPU power ✅[^8][^12].
   - **Software decoding:** falls back to CPU SIMD threads (e.g., `dav1d` for AV1 or FFmpeg `libavcodec`) when hardware lacks support for a codec, profile, or 10-bit format.
3. **A/V synchronization:** the player compares each decoded video frame's `PTS` against the **audio hardware clock** (the master clock), dropping a late video frame or repeating an early one to stay locked within half a display refresh interval.
4. **Color conversion & presentation:** the GPU or display controller converts decoded YCbCr `4:2:0` surfaces to display RGB (applying HDR tone mapping if needed) and composites them to the screen.

## Worked example
Trace both **bitrate compression** and **GOP decode vs. presentation order** for a 4K (`3840 × 2160`) **60 fps, 10-bit YCbCr `4:2:0`** HDR stream:

1. **Raw uncompressed video bitrate:**
   - Pixels per frame: `3840 × 2160 = 8,294,400`.
   - Packed bits per pixel (`10-bit` luma + two quarter-resolution `10-bit` chroma planes): `10 + 2.5 + 2.5 = 15 bits/pixel`.
   - Raw frame size: `8,294,400 × 15 bits = 124,416,000 bits` (`15.552 MB`).
   - At 60 frames/second: `124,416,000 × 60 = 7,464,960,000 bps ≈ 7.46 Gbps` (over 933 MB/s).
2. **Compressed delivery bitrate (HEVC or AV1 at ~20 Mbps):**
   - Compression ratio: `7,464.96 Mbps / 20 Mbps ≈ 373:1` (a 10-second clip shrinks from `9.33 GB` raw to `25 MB` compressed).
3. **Seeking inside a 2-second GOP (120 frames at 60 fps):**
   - Suppose keyframes (`I`-frames) sit at `t = 0.0 s` (frame 0) and `t = 2.0 s` (frame 120).
   - If the user seeks to `t = 1.9 s` (frame 114), the decoder cannot jump straight to frame 114; it must jump back to keyframe `0` and decode frames `0 → 114` in DTS order before presenting frame 114.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| MP4 `moov` metadata atom placed at the end of the file | Web playback stalls until the entire file downloads (or requires an extra HTTP Range request) | The demuxer needs the `moov` sample table to locate frames and timestamps; moving `moov` to the front ("fast start") enables immediate progressive streaming ✅[^10] |
| Using B-frames in real-time video conferencing (WebRTC) | Adds 2+ frames of unacceptable interactive glass-to-glass latency | Decoding a B-frame waits until a future reference frame arrives; low-latency live pipes disable B-frames (`I` + `P` only) ✅[^9] |
| Long GOP (e.g., 10 s keyframe interval) in adaptive streaming (HLS/DASH) | Slow seeking and delayed quality switching | Adaptive players can switch bitrate renditions only cleanly at closed-GOP keyframes ✅[^11] |
| Hardware decoder unavailable for 10-bit AV1 or 4:2:2 HEVC | Playback drops frames and CPU usage spikes toward 100% | Fixed-function media engines only accelerate specific codecs, profiles, and chroma formats; unsupported streams fall back to CPU software decode ✅[^8] |
| Variable Frame Rate (VFR) mobile recording edited in a Constant Frame Rate (CFR) timeline | Audio gradually drifts out of sync with lips | Ignoring per-frame `PTS` durations and assuming uniform `1/fps` spacing breaks A/V timing alignment |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **H.264 in MP4** | Near-universal browser, mobile, and hardware decode/encode support ✅[^9][^10] | Larger files at 4K/HDR than HEVC/VP9/AV1; patented ✅[^9] |
| **AV1 in WebM / MP4** | Top compression efficiency and royalty-free licensing ✅[^1][^9] | Heavy software encoding cost; older devices lack hardware decode ✅[^9] |
| **Short GOP (1–2 s)** | Fast scrubbing/seeking, clean HLS/DASH rendition switching, quick packet-loss recovery ✅[^11] | More frequent large `I`-frames increase bitrate by ~10–25% for the same quality |
| **Hardware encode (NVENC/Quick Sync/VideoToolbox) vs. software encode** | Real-time/faster-than-real-time speed at low power and near-zero CPU load ✅[^8][^12] | Slightly lower compression efficiency per bit than slow multi-pass CPU software presets |

## Takeaways
- Keep **container** (`MP4`, `WebM`, `MKV`) and **codec** (`H.264`, `HEVC`, `VP9`, `AV1`) conceptually separate: container support does not guarantee codec support. [rule-candidate]
- For universal web delivery, pair **AV1/VP9** primary sources with an **H.264 + AAC in fast-start MP4** fallback via `<source>` or adaptive HLS/DASH manifests. [rule-candidate]
- Match GOP and frame types to the use case: disable B-frames for sub-100 ms interactive video, align closed-GOP keyframes to segment boundaries (2–4 s) for adaptive streaming, and use intra-only codecs for editing. [rule-candidate]
- Verify target client hardware decode profiles (codec + bit depth + chroma format) before shipping 10-bit or AV1 streams to battery-constrained devices. [rule-candidate]

## Verification status
- Verified: 23 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- [AV1 Bitstream & Decoding Process Specification](https://aomediacodec.github.io/av1-spec/) — Alliance for Open Media, living. Rank 1. Backs: How it works §2, §3; Trade-offs. [^1]
- [RFC 9559: Matroska Media Container Format Specification](https://www.rfc-editor.org/rfc/rfc9559) — S. Lhomme, M. Bunkus, D. Rice (IETF), 2024. Rank 1. Backs: How it works §2, §3. [^2]
- [Recommendation ITU-R BT.709: Parameter values for the HDTV standards](https://www.itu.int/rec/R-REC-BT.709) — ITU-R, living. Rank 1. Backs: How it works §1. [^3]
- [Recommendation ITU-R BT.2100: Image parameter values for high dynamic range television](https://www.itu.int/rec/R-REC-BT.2100) — ITU-R, living. Rank 1. Backs: How it works §1. [^4]
- [Recommendation ITU-T H.264: Advanced video coding for generic audiovisual services](https://www.itu.int/rec/T-REC-H.264) — ITU-T, living. Rank 1. Backs: How it works §2, §3. [^5]
- [Recommendation ITU-T H.265: High efficiency video coding](https://www.itu.int/rec/T-REC-H.265) — ITU-T, living. Rank 1. Backs: How it works §2, §3. [^6]
- [About WebM](https://www.webmproject.org/about/) — The WebM Project, living. Rank 1. Backs: How it works §3. [^7]
- [NVIDIA Video Codec SDK](https://developer.nvidia.com/video-codec-sdk) — NVIDIA Developer, living. Rank 1. Backs: How it works §4; Edge cases; Trade-offs. [^8]
- [Video Toolbox](https://developer.apple.com/documentation/videotoolbox) — Apple Developer Documentation, living. Rank 1. Backs: How it works §4; Trade-offs. [^12]
- [Web video codec guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Video_codecs) — MDN Web Docs, living. Rank 3. Backs: Problem; How it works §1, §2, §3; Edge cases; Trade-offs. [^9]
- [Media container formats (file types)](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Containers) — MDN Web Docs, living. Rank 3. Backs: Problem; How it works §3, §4; Edge cases; Trade-offs. [^10]
- [Audio and video delivery](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Audio_and_video_delivery) — MDN Web Docs, living. Rank 3. Backs: How it works §3, §4; Edge cases; Trade-offs. [^11]

## Related
- [Pixels, color models, and digital image representations](pixels-color-and-images.md) — YCbCr, chroma subsampling, bit depth, and HDR transfer functions.
- [Digital audio: sampling, codecs, and real-time playback](digital-audio.md) — audio tracks, Opus/AAC, and why the audio hardware clock anchors A/V sync.
- [Media formats and display interfaces reference](media-formats-reference.md) — quick-lookup codec and container tables.
- [Hardware coordination across CPU, RAM, GPU, and I/O](hardware-coordination.md) — how NVDEC/Quick Sync/VideoToolbox hand decoded YUV surfaces directly to the GPU and display engine.
