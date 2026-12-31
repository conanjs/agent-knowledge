---
schema: knowledge-doc/v1
type: concept
topic: media-and-rendering
status: verified
applies-to: ["Digital audio pipelines, PCM, audio codecs, and OS audio stacks (Windows WASAPI, macOS Core Audio, Linux ALSA/PipeWire)"]
last-verified: 2026-12-31
last-updated: 2026-12-31
ranked-sources: true
tags: [audio, pcm, sample-rate, nyquist, bit-depth, flac, opus, aac, mp3, wasapi, core-audio, pipewire, dma]
---

# Digital audio: sampling, codecs, and real-time playback

## Summary
**TL;DR:** Computers represent continuous air-pressure waves as **PCM (Pulse-Code Modulation)**—discrete amplitude numbers captured at a fixed **sample rate** (at least 2× the highest frequency, per Nyquist–Shannon) and quantized to a **bit depth** (setting dynamic range and noise floor). **Lossless codecs** (FLAC, ALAC) pack PCM bit-identically via prediction and entropy coding, while **lossy codecs** (Opus, AAC, MP3) discard frequencies masked by human hearing; at playback, the OS streams PCM through a **DMA ring buffer** paced by the audio DAC's hardware clock.
**Use this when:** choosing sample rates, bit depths, or audio codecs for web, streaming, real-time voice, or archiving; diagnosing audio clicks/dropouts (buffer underruns), playback latency, or A/V drift.
**Not this doc:** format-by-format codec and container lookup tables → [media-formats-reference.md](media-formats-reference.md); muxing audio with video and PTS/DTS synchronization → [digital-video.md](digital-video.md); cross-hardware DMA coordination → [hardware-coordination.md](hardware-coordination.md).

## Problem
Audio bugs often stem from confusing **format**, **container**, and **real-time scheduling** constraints: using excessive sample rates (192 kHz) doubles bandwidth without audible playback benefit, picking oversized buffers introduces noticeable voice or game lag while undersized buffers cause crackles (underruns), and transcoding between lossy codecs compounds perceptual artifacts ✅[^4][^6][^7].

## Mental model
**Analogy:** filming a vibrating guitar string with a high-speed strobe camera and writing each snapshot's height on a ruled notepad.
- **Sample rate** is how many snapshots per second the strobe takes (44,100 or 48,000 times/second). Too slow, and fast vibrations masquerade as slow ones (**aliasing**).
- **Bit depth** is how finely the notepad's ruler is marked: a 16-bit ruler has 65,536 tick marks; a 24-bit ruler has 16.7 million, pushing rounding noise far below audible silence.
- The **DMA ring buffer** is a conveyor belt between the CPU (refilling boxes of samples) and the DAC/speaker (emptying boxes at a rock-steady hardware tick). A short belt gives instant response but runs dry if the CPU stalls for even a few milliseconds.

**Artifact:** end-to-end digital audio lifecycle from microphone to speaker.

```mermaid
flowchart LR
  MIC["Analog Sound Wave"] -->|Anti-alias filter + ADC| PCM["Raw PCM Samples<br/>rate × depth × channels"]
  PCM --> ENC{"Codec"}
  ENC -->|Uncompressed| WAV["WAV / AIFF"]
  ENC -->|Lossless prediction| FLAC["FLAC / ALAC"]
  ENC -->|Psychoacoustic MDCT/LPC| LOSSY["Opus / AAC / MP3"]
  WAV & FLAC & LOSSY -->|Decode to PCM| MIX["OS Audio Engine / Mixer<br/>WASAPI · Core Audio · PipeWire"]
  MIX -->|DMA Ring Buffer| DAC["Audio Hardware DAC<br/>Master Sample Clock"] --> SPK["Speakers / Headphones"]
```

## How it works

### 1. PCM, sample rate, bit depth, and channels
Uncompressed digital audio is almost universally stored and processed as **linear PCM**: a sequence of amplitude samples taken at uniform time intervals ✅[^6][^9].

- **Sample rate (`Hz`):** by the Nyquist–Shannon sampling theorem, capturing frequencies up to `f_max` requires sampling strictly above `2 × f_max` (preceded by an analog anti-aliasing low-pass filter). Human hearing spans roughly `20 Hz – 20 kHz`, which is why CD audio uses **44.1 kHz** (Nyquist 22.05 kHz, leaving room for filter roll-off) and video/broadcast/communications standardize on **48 kHz** (Opus fullband operates natively at 48 kHz) ✅[^1][^2][^6].
- **Bit depth:** determines quantization precision and theoretical dynamic range (roughly `6.02 dB` per bit plus `1.76 dB` for a full-scale sine wave):
  - **16-bit integer PCM:** 65,536 levels (~96 dB dynamic range) — standard for CD and consumer playback ✅[^2].
  - **24-bit integer PCM:** 16,777,216 levels (~144 dB dynamic range) — standard for studio recording and mastering headroom.
  - **32-bit IEEE 754 float:** standard inside OS mixers, Web Audio API, and DAWs because floating-point headroom avoids intermediate clipping during gain/filter math before final conversion to integer DAC output ✅[^8].
  - **Dithering:** adding tiny shaped noise before reducing bit depth (e.g., 24-bit → 16-bit) decorrelates quantization error from the signal so distortion sounds like benign faint hiss instead of harsh harmonic artifacts.
- **Channels:** mono (1), stereo (2: L/R), surround (`5.1` = 6 channels, `7.1` = 8 channels), or object-based spatial audio (individual sound streams plus 3D coordinates rendered to the listener's speaker or headphone layout).

### 2. Uncompressed, lossless, and lossy codecs
- **Uncompressed containers (WAV / AIFF):** wrap raw PCM bytes in a header (WAVE uses Microsoft/IBM's RIFF chunk wrapper) with near-zero CPU decode cost but large bitrates ✅[^6][^9].
- **Lossless codecs (FLAC, ALAC):** reconstruct the exact original PCM samples bit-for-bit, typically shrinking files to 50–70% of raw size ✅[^2]. RFC 9639 specifies FLAC across sample rates from 1 to 1,048,575 Hz and bit depths from 4 to 32 bits, combining linear prediction (predicting each sample from recent neighbors) with Rice entropy coding of the small residual errors, plus frame CRCs and an MD5 hash of the unencoded stream ✅[^2].
- **Lossy codecs (Opus, AAC, MP3, Vorbis):** apply **psychoacoustic modeling** to discard audio components humans cannot hear—chiefly **frequency masking** (a loud tone hides quieter nearby frequencies) and **temporal masking** (quiet sounds right before or after a loud transient are masked)—after transforming time-domain samples into frequency bands (typically via Modified Discrete Cosine Transform, MDCT) ✅[^1][^6].
  - **Opus (RFC 6716):** royalty-free hybrid codec combining **SILK** (linear prediction optimized for speech) and **CELT** (MDCT optimized for music), scaling from 6 kbps to 510 kbps, narrowband (8 kHz) to fullband (48 kHz), with frame sizes from 2.5 ms to 60 ms and algorithmic delay as low as 5 ms (default 26.5 ms at 20 ms frames)—making it the standard for WebRTC and modern web streaming ✅[^1][^6].
  - **AAC (Advanced Audio Coding):** successor to MP3 with better efficiency at low-to-medium bitrates and universal support inside MP4 (`m4a`) containers ✅[^6][^7].
  - **MP3:** legacy perceptual codec; universal compatibility, but lower efficiency per bit and higher encoder delay than AAC or Opus ✅[^6].

### 3. Containers vs. codecs
A **container** (`WAV`, `MP4/M4A`, `WebM`, `Ogg`, `Matroska`) packages one or more encoded streams with timestamps, seeking indexes, and metadata, whereas the **codec** defines how the audio waveform inside a track is encoded ✅[^7]. For example, Opus audio can live inside `.webm`, `.ogg`, or `.mp4` containers without re-encoding the audio bitstream ✅[^6][^7].

### 4. OS audio stack, DMA ring buffers, and hardware clocking
To play sound without CPU busy-waiting, the OS audio subsystem writes decoded PCM into a cyclic **ring buffer** in RAM; the audio controller uses **DMA (Direct Memory Access)** to pull samples steadily to the **DAC (Digital-to-Analog Converter)** driven by a local crystal oscillator ✅[^3][^4][^5].

- **Windows (WASAPI):** runs in **shared mode** (the Windows audio engine mixes streams from all apps; `IAudioClient3` exposes lower engine periods, typically around 1–10 ms depending on driver) or **exclusive mode** (bypasses the OS mixer for one app's direct endpoint access and minimal latency) ✅[^3][^4].
- **macOS (Core Audio):** low-latency hardware abstraction layer (`AudioUnit` / HAL) built around real-time render callbacks paced by the audio device clock ✅[^10].
- **Linux (ALSA + PipeWire):** ALSA provides the kernel driver and hardware DMA interface ✅[^5], while **PipeWire** runs in userspace as a unified, low-latency graph router for both audio and video (replacing PulseAudio and JACK for desktop and pro-audio workloads) ✅[^11].
- **Master clock role:** because human ears detect even tiny pitch glitches or micro-dropouts far more sensitively than an occasional repeated video frame, multimedia players treat the **audio hardware sample clock as the master clock** and adjust video presentation timing to match it.

## Worked example
Calculate bitrate, storage, and DMA buffer latency for a studio-grade **48 kHz, 24-bit stereo** stream versus consumer formats:

1. **Uncompressed PCM bitrate (`sample_rate × bit_depth × channels`):**
   - CD audio (44,100 Hz × 16 bit × 2 ch) = **1,411,200 bps (1,411.2 kbps)** ≈ `10.09 MiB/minute` ✅[^2].
   - 48 kHz / 24-bit stereo (48,000 × 24 × 2) = **2,304,000 bps (2,304 kbps)** ≈ `16.48 MiB/minute`.
2. **Compressed comparison for a 4-minute stereo track (48 kHz / 24-bit = 65.9 MiB raw):**
   - **FLAC (lossless, ~60% of raw):** ~39.5 MiB, bit-for-bit identical PCM on decode ✅[^2].
   - **Opus at 128 kbps (transparent for most music ✅[^1]):** `128,000 bps × 240 s / 8 = 3,840,000 bytes ≈ 3.66 MiB` (~18× smaller than 24-bit raw PCM, ~11× smaller than CD PCM).
3. **DMA buffer latency at 48 kHz:**
   - Period size = `256 samples` → `256 / 48,000 s = 5.33 ms` per buffer period.
   - With double-buffered playback (one period playing via DMA while the CPU fills the next), hardware buffering contributes **~10.67 ms** of render latency before adding codec lookahead (for example, Opus's 2.5 ms minimum lookahead at 2.5 ms frames ✅[^1]) and OS mixer overhead ✅[^4].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Buffer period set too small for CPU scheduling jitter | Audible clicks, pops, or brief silence (**buffer underrun / xrun**) | The audio callback misses its real-time deadline before DMA finishes draining the active buffer ✅[^4] |
| Mixing 44.1 kHz media into a 48 kHz OS mixer | Subtle CPU overhead and slight latency increase | The OS audio engine must run sample-rate conversion (SRC) in real time before mixing ✅[^3] |
| Re-encoding MP3 → AAC → Opus (generational transcoding) | Metallic "pre-echo" and swishing high-frequency artifacts | Each lossy codec applies its own psychoacoustic model to an already-degraded spectrum ✅[^6] |
| Driving WASAPI in exclusive mode from a browser or background app | Every other application loses audio on that endpoint | Exclusive mode locks the hardware endpoint away from the shared Windows audio engine ✅[^3] |
| Recording above `0 dBFS` in 16-bit/24-bit integer PCM vs. 32-bit float | Integer PCM hard-clips peaks irreversibly; 32-bit float preserves values > `1.0` | Integer formats saturate at max value, whereas IEEE 754 float scales the exponent until final DAC conversion ✅[^8] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **Uncompressed PCM (WAV)** | Zero decode CPU, universal editing/DAW support, sample-accurate seeking ✅[^9] | 1.4–2.3+ Mbps stereo bitrates; huge storage and network transfer cost |
| **Lossless (FLAC / ALAC)** | Bit-exact archival quality at 30–50% smaller size than WAV, built-in integrity checks ✅[^2] | Still 5×–10× larger than transparent lossy codecs for streaming |
| **Opus (lossy)** | Best-in-class speech and music efficiency, ultra-low latency (down to 5 ms), royalty-free ✅[^1][^6] | Older legacy devices/software outside modern browsers and VoIP stacks may still expect AAC or MP3 ✅[^6] |
| **Small vs. large audio DMA buffer** | Small buffers (64–256 samples) give low interactive latency for games/DAWs/VoIP ✅[^4] | Higher CPU wakeup rate and higher risk of audible underruns under system load ✅[^4] |

## Takeaways
- Standardize on **48 kHz** for video, web, and real-time communications (matching Opus and broadcast pipelines) and **32-bit float** internally for mixing/DSP before converting to 16-bit or 24-bit integer output. [rule-candidate]
- Archive and master in lossless **FLAC** or raw **PCM/WAV**, and deliver to end users with **Opus** (preferred for WebRTC/WebM/streaming) or **AAC** (universal MP4 compatibility)—never transcode lossy-to-lossy when a lossless master exists. [rule-candidate]
- Size audio buffers explicitly for the workload: short periods (≤10 ms) for interactive audio/VoIP, larger buffers (50–200 ms) for passive media playback to save battery and prevent underruns. [rule-candidate]

## Verification status
- Verified: 35 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-31

## References
- [RFC 6716: Definition of the Opus Audio Codec](https://www.rfc-editor.org/rfc/rfc6716) — JM. Valin, K. Vos, T. Terriberry (IETF), 2012. Rank 1. Backs: How it works §1, §2; Worked example; Trade-offs. [^1]
- [RFC 9639: Free Lossless Audio Codec (FLAC)](https://www.rfc-editor.org/rfc/rfc9639) — M.Q.C. van Beurden, A. Weaver (IETF), 2024. Rank 1. Backs: How it works §1, §2; Worked example; Trade-offs. [^2]
- [About WASAPI](https://learn.microsoft.com/en-us/windows/win32/coreaudio/wasapi) — Microsoft Learn, living. Rank 1. Backs: How it works §4; Edge cases. [^3]
- [Low Latency Audio](https://learn.microsoft.com/en-us/windows-hardware/drivers/audio/low-latency-audio) — Microsoft Learn, living. Rank 1. Backs: Problem; How it works §4; Worked example; Edge cases; Trade-offs. [^4]
- [Linux Kernel Sound Subsystem: Designs and Implementations](https://docs.kernel.org/sound/designs/index.html) — Linux Kernel documentation, living. Rank 1. Backs: How it works §4. [^5]
- [Core Audio](https://developer.apple.com/documentation/coreaudio) — Apple Developer Documentation, living. Rank 1. Backs: How it works §4. [^10]
- [PipeWire Documentation](https://docs.pipewire.org/) — PipeWire project, living. Rank 1. Backs: How it works §4. [^11]
- [Web audio codec guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Audio_codecs) — MDN Web Docs, living. Rank 3. Backs: Problem; How it works §1, §2, §3; Edge cases; Trade-offs. [^6]
- [Media container formats (file types)](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Containers) — MDN Web Docs, living. Rank 3. Backs: Problem; How it works §3. [^7]
- [Basic concepts behind Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Basic_concepts_behind_Web_Audio_API) — MDN Web Docs, living. Rank 3. Backs: How it works §1; Edge cases. [^8]
- [WAVE Audio File Format (fdd000001)](https://www.loc.gov/preservation/digital/formats/fdd/fdd000001.shtml) — Library of Congress, 2024. Rank 3. Backs: How it works §1, §2; Trade-offs. [^9]

## Related
- [Media formats and display interfaces reference](media-formats-reference.md) — lookup catalog of audio codecs and containers.
- [Digital video, codecs, and containers](digital-video.md) — how audio tracks mux with video and drive A/V sync clocks.
- [Hardware coordination across CPU, RAM, GPU, and I/O](hardware-coordination.md) — DMA ring buffers and real-time audio hardware alongside GPU video decode.
- `floating-point/binary-formats.md` — IEEE 754 `binary32` used in 32-bit float audio mixing pipelines.
