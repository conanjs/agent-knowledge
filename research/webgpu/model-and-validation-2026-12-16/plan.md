# Plan: WebGPU model, validation, timelines and errors (2026-12-16)

## Question

How does the WebGPU API (W3C, Candidate Recommendation Draft of 16 November 2026) model the graphics processor (GPU) for a web page or JavaScript runtime: the adapter, device and queue objects and the limits and features that gate them; how that model maps onto Direct3D 12, Metal and Vulkan; why every call is validated (the security and validation design); the timeline model (content, device and queue timelines); and how errors surface (error scopes, uncaptured errors, device loss)?

## Sub-questions per profile

- **taxonomy** — The terms the spec itself uses, with their definitions: `GPU`, `GPUAdapter` (and adapter "consumed"/"expired" state), `GPUDevice`, `GPUQueue`, `GPUSupportedLimits`, `GPUSupportedFeatures`, feature names vs. limit names, "valid"/"invalid" objects, "internal object", "content timeline", "device timeline", "queue timeline", `GPUError` and its subclasses (`GPUValidationError`, `GPUOutOfMemoryError`, `GPUInternalError`), error scope, `uncapturederror`, `GPUDeviceLostInfo` and its `reason`. Must find: one definition per term from the spec (Rank 1) and the reader-facing name MDN or the explainer uses, so later workers search with the spec's words.
- **ground-truth** — The normative behaviour, with its modal verbs: how `requestAdapter()` and `requestDevice()` work (options, `requiredFeatures`, `requiredLimits`, what happens when a limit or feature is not supported, adapter single use); default vs. adapter limits and limit classes (maximum/alignment); which steps run on which timeline and what is asynchronous; the validation rules and why invalid objects propagate ("contagious invalidity"); the error-scope stack (`pushErrorScope`/`popErrorScope`, filters, which scope catches which error), when `uncapturederror` fires; device loss (`device.lost` promise, `destroy()`, reasons, what calls do after loss); the security considerations (out-of-bounds access, timing, fingerprinting via limits/features, denial of service); and the explainer's account of how the API maps onto Direct3D 12, Metal and Vulkan. Must find: the spec sections (algorithms and notes) with exact quotes, plus the explainer for design intent and the native-API mapping.
- **practitioner** — How people actually request a device and handle errors and loss in shipping code: limit/feature negotiation patterns, error-scope usage (and its cost), logging uncaptured errors, recovering from device loss (recreate the device, restore resources), and Chrome's notes on how its implementation (Dawn) sits on D3D12, Metal and Vulkan. Must find: worked code from toji.dev and developer.chrome.com, with the inputs and the outputs they show.
- **pitfall** — What goes wrong and the false beliefs: e.g. that WebGPU calls throw on a validation error, that `popErrorScope` is synchronous, that a lost device can be reused or an adapter re-used for a second device, that requesting the adapter's maximum limits is harmless, that `requestAdapter()` never returns `null`, that errors are reported at the call that caused them; plus the harm of each (silent black frame, leaked work, lost portability, fingerprinting surface). Must find: each belief stated and refuted by a ranked source (spec notes, explainer, toji.dev, Chrome docs, browser bug trackers).

## Out of scope

- Buffers, textures and pipelines in detail; WGSL; compute and performance; browser support tables; WebGL 2 comparison (other runs of the same plan cover them). This doc names buffers, textures and pipelines only as examples of objects that can be invalid or lost.
- Three.js and Babylon.js (other topics). `knowledge/threejs/` and `knowledge/babylonjs/` do not exist yet in this clone; the doc links them by path only, as asked.

## What `knowledge/` already covers (link, do not repeat)

- `knowledge/webgpu/index.md` — the topic index (empty Docs table); this doc is its first entry. Uses the terms "adapter, device and queue model", "validation and device loss".
- `knowledge/deno/fundamentals/web-platform-apis.md` — `navigator.gpu` present in Deno with no flag.
- `knowledge/deno/releases-stability-and-support.md` — `--unstable-webgpu`, and `requestAdapter()` returning `null` in a container with no GPU (a lab observation the pitfall section can link).
- `knowledge/deno/std-and-jsr/standard-library.md` — `@std/webgpu` helpers.
- `knowledge/floating-point/` — not about this run's scope; linked from the topic index already.
- Term in use: "GPU (graphics processing unit)" (Deno docs); keep that spelling-out.

## Settings

- `topic: webgpu` (existing folder `knowledge/webgpu/`).
- `MODE: full-verified`. `CAP: 4` sources per profile.
- `applies-to`: WebGPU W3C Candidate Recommendation Draft, 16 November 2026 (and whatever versions the practitioner sources state).
- Probes: none planned. The claims are about API behaviour in a browser GPU process; the harness runtimes (`node24`, `python3`, `c`, `tsc`) have no GPU. A `tsc` probe against `@webgpu/types` could at most show type shapes; I will add one only if a claim is about a type signature.

## Seeds per profile

| Profile | Seeds |
|---|---|
| taxonomy | https://www.w3.org/TR/webgpu/ (very large page: search the saved text by term), https://gpuweb.github.io/gpuweb/explainer/, https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API |
| ground-truth | https://www.w3.org/TR/webgpu/, https://gpuweb.github.io/gpuweb/explainer/ |
| practitioner | https://toji.dev/webgpu-best-practices/error-handling, https://toji.dev/webgpu-best-practices/device-loss, https://developer.chrome.com/docs/web-platform/webgpu/overview |
| pitfall | none (the worker searches; it may reuse pages already in `cache/`) |

Other sessions fetch at the same time: workers are told to back off on a rate limit, not retry hard.

## Token estimate

- 4 workers x about 135k = about 540k.
- Judge: at most 80 claims x about 2,600 = about 210k per round; 1 round expected, up to 3 with 2 patch rounds (about 630k).
- Orchestrator (reading passages, writing, scripts): about 150k.
- Total: about 900k expected, about 1.3M worst case.
