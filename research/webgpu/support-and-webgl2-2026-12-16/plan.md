# Plan: WebGPU support and comparison with WebGL 2 (status on 2026-12-16)

## Question

Which browsers and JavaScript runtimes support WebGPU on 2026-12-16, since which version and date and on which platforms; what is the W3C status of the WebGPU and WGSL (WebGPU Shading Language) specifications; how does a page or program detect support and fall back; and how does WebGPU differ from WebGL 2 (state model, pipelines, compute, shading language, coordinate conventions, error handling)?

## Sub-questions per profile

- **taxonomy** — Fix the vocabulary the other workers search with: the names the specs and MDN (Mozilla Developer Network) use for the entry points and objects a support check touches (`navigator.gpu`, `GPU`, `GPUAdapter`, `requestAdapter()`, `requestDevice()`, `GPUCanvasContext`, `getPreferredCanvasFormat()`, secure context, feature, limit, device loss), the names of the implementations (Dawn, wgpu, WebKit's implementation) and which browser or runtime embeds which, and the W3C maturity terms (Working Draft, Candidate Recommendation Snapshot, Candidate Recommendation Draft, Recommendation) with what each means. Seed: MDN WebGPU API.
- **ground-truth** — From first-party pages only (W3C TR pages, the gpuweb Implementation-Status wiki, browser vendor release notes and blogs, runtime docs and repos): for each of Chrome, Edge, Firefox, Safari, the first version that shipped WebGPU enabled by default, its date, and the operating systems and GPU (graphics processing unit) conditions it covers, plus what is still behind a flag; for Node.js (through Dawn's `webgpu` npm package), Deno (built-in, through wgpu) and Bun, whether and how WebGPU is available and from which version; the current status line, date and maturity of the WebGPU and WGSL TR documents; the spec's rules for detection (`navigator.gpu` presence, `requestAdapter()` resolving to `null`, secure-context requirement). Confirm from a saved page, or leave out, each value V pre-read: Chrome stable 159 (2026-12-15); Firefox 162.0.1; Chrome 113 (Windows, macOS, ChromeOS), 121 (Android), 144 (Linux Intel Gen12+), 147 (Linux NVIDIA Wayland); Firefox 141 (Windows), 145 (macOS 26 Apple silicon), 147 (all macOS on Apple silicon); Safari 26; Deno 2.9.9; Node.js 26.15.0 LTS; Bun 1.4.5; wgpu 31.0.1; npm `webgpu` 0.6.2.
- **practitioner** — How WebGPU differs from WebGL 2 as experienced engineers and vendor guides describe it: global state machine versus immutable pipeline objects and bind groups; command encoders and queue submission versus immediate calls; compute shaders and storage buffers (absent in WebGL 2); WGSL versus GLSL ES 3.00; clip-space depth range (0 to 1 versus −1 to 1), framebuffer and texture coordinate origin (Y direction); canvas configuration; error handling (error scopes and `uncapturederror` versus `gl.getError()`, device loss versus context loss); and the recommended detection-and-fallback pattern (try WebGPU, fall back to WebGL 2). Seeds: Chrome's "From WebGL to WebGPU", WebGPU Fundamentals' "WebGPU from WebGL", Mozilla's Firefox 141 post.
- **pitfall** — Misconceptions and failure modes around support and migration: "`navigator.gpu` exists so WebGPU works" (adapter can be `null`, blocklisted GPUs, non-secure contexts); assuming a browser's support covers every OS or GPU (Linux, Android, older macOS); assuming Edge differs from Chrome or that Safari's support covers older OS versions; treating a Candidate Recommendation Draft as a final standard; porting WebGL code and getting flipped or clipped output from the Y and depth conventions; expecting `getError()`-style synchronous errors; ignoring device loss; assuming server runtimes (Node.js, Bun) ship WebGPU built in. For each: the harm, as a source states it, and what to do instead.

## Out of scope

- How the API objects work in detail (adapter, device, queue, buffers, textures, pipelines), WGSL rules, and performance tuning: other runs of the same plan cover them; the doc links their docs once they exist in `knowledge/webgpu/`.
- Three.js and Babylon.js: linked by path only (`knowledge/threejs/`, `knowledge/babylonjs/`; neither folder exists yet).
- Graphics theory.

## Existing coverage in `knowledge/` (link, do not repeat)

- `knowledge/webgpu/index.md` — topic index, no docs yet.
- `knowledge/deno/fundamentals/web-platform-apis.md` — `navigator.gpu` present in Deno with no flag; `OffscreenCanvas` gives a `"webgpu"` context.
- `knowledge/deno/releases-stability-and-support.md` — the `--unstable-webgpu` flag; `requestAdapter()` returned `null` in a GPU-less container.
- `knowledge/deno/std-and-jsr/standard-library.md` — `@std/webgpu`.
- `knowledge/bun/` — Bun runtime (no WebGPU mention; the doc links it only if a source says what Bun offers).
- `knowledge/floating-point/` — related, not repeated.

## Doc settings

- `topic: webgpu` (existing folder `knowledge/webgpu/`); doc to be written at `RUN/doc.md`, schema `deep-dive/v1`.
- `MODE: full-verified`; `CAP: 4` sources per profile.
- Seeds:
  - taxonomy: https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API
  - ground-truth: https://github.com/gpuweb/gpuweb/wiki/Implementation-Status , https://www.w3.org/TR/webgpu/ , https://www.w3.org/TR/WGSL/ , https://developer.chrome.com/blog/new-in-webgpu-113 , https://developer.chrome.com/blog/new-in-webgpu-144 , https://www.firefox.com/en-US/firefox/141.0/releasenotes/ , https://github.com/dawn-gpu/node-webgpu , https://docs.deno.com/api/web/gpu
  - practitioner: https://developer.chrome.com/docs/web-platform/webgpu/from-webgl-to-webgpu , https://webgpufundamentals.org/webgpu/lessons/webgpu-from-webgl.html , https://mozillagfx.wordpress.com/2025/07/15/shipping-webgpu-on-windows-in-firefox-141/
  - pitfall: none
- Note: ground-truth has 8 seeds against a cap of 4 sources; the worker keeps the four that back the most values (W3C TR pages and the Implementation-Status wiki first) and reports the rest as unsaved. If the release-by-release values need more pages, V may raise ground-truth's cap to 8 (about +100k tokens).
- Probes: unlikely; the claims are about browser support and spec text, and no runtime in the harness has a GPU.
- Rate limits: other sessions fetch at the same time; workers back off rather than retry hard.

## Token estimate

- Workers: 4 × about 135k = about 540k.
- Judge: at most 80 claims × about 2,600 = about 210k per round; 1 round expected, up to 3 with 2 patch rounds = about 210k to 630k.
- Orchestrator (reading passages, writing, scripts): about 150k.
- Total: about 0.9M expected, about 1.3M worst case.
