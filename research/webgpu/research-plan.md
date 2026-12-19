# Research plan: WebGPU and WGSL in the knowledge base

Status: **done 2026-12-16** (outcome in section 9) · Written 2026-12-16 · V asked on 2026-12-16 for this topic to be researched end to end (one of nine technology topics run in parallel sessions), which this plan takes as approval of each run's `plan.md` when it stays inside sections 1 to 5.

## 1. Goal

A new topic `knowledge/webgpu/`: WebGPU (the W3C API a web page uses to drive the graphics processor) and WGSL (the WebGPU Shading Language, the language its shaders are written in), at their status on 2026-12-16. Five research runs, each producing a judged deep dive; each deep dive synthesized into small typed docs; then a topic index, a learning path and numbered best practices.

| In scope | Out of scope |
|---|---|
| The object model: adapter, device, queue, limits, features; how it maps onto Direct3D 12, Metal and Vulkan; why every call is validated; device loss | Graphics theory (rasterization, lighting, linear algebra) |
| Buffers, textures, samplers, bind groups and layouts, render and compute pipelines, render passes, command encoding and submission, the content, device and queue timelines, error scopes | Three.js and Babylon.js: their own topics, `knowledge/threejs/` and `knowledge/babylonjs/`, linked by path only |
| WGSL: types, memory layout and alignment, entry points, built-ins, what the compiler rejects | Native-only use of Dawn or wgpu from C++ or Rust beyond what explains browser behaviour |
| Compute shaders and general-purpose GPU use; canvas configuration and presentation; performance; debugging tools | Machine-learning runtimes built on WebGPU (ONNX Runtime Web, TensorFlow.js backends) beyond a mention |
| Browser and runtime support with dates and versions; differences from WebGL 2 | WebGL tutorials |

Already in the knowledge base, to link rather than repeat: `floating-point/` (IEEE 754 formats, which WGSL's `f32` and `f16` use), `performance/` (benchmarking and profiling method), `javascript/` (typed arrays and `ArrayBuffer`, in its browser-platform subtopics), `deno/fundamentals/web-platform-apis.md` (Deno's web APIs).

## 2. Versions and status, read from the official pages on 2026-12-16

| Thing | Value | Read from |
|---|---|---|
| WebGPU specification | W3C Candidate Recommendation Draft, 16 November 2026 | `https://www.w3.org/TR/webgpu/` |
| WGSL specification | W3C Candidate Recommendation Draft, 28 November 2026 | `https://www.w3.org/TR/WGSL/` |
| Chrome stable | 159.0.8154 (released 2026-12-15, Windows); WebGPU since 113 (Windows, macOS, ChromeOS), 121 (Android), 144 (Linux, Intel Gen12+), 147 (Linux, NVIDIA on Wayland) | chromiumdash release feed; gpuweb wiki "Implementation Status" |
| Edge | Follows Chromium (browser-compat-data marks it a mirror of Chrome) | `mdn/browser-compat-data` 8.1.13, `api/GPU.json` |
| Firefox release | 162.0.1 (last release date 2026-12-08); WebGPU since 141 (Windows), 145 (macOS 26 on Apple silicon), 147 (all macOS on Apple silicon); not on Linux, Intel Macs or Android in release | product-details.mozilla.org; gpuweb wiki; browser-compat-data |
| Safari | WebGPU since Safari 26 (macOS, iOS, iPadOS, visionOS 26); current Safari version to be read by the support run | gpuweb wiki; browser-compat-data |
| Deno | 2.9.9 (2026-12-09); browser-compat-data lists WebGPU from 1.39 behind `--unstable-webgpu`; current flag state to be read by the support run | GitHub releases; browser-compat-data |
| Node.js | 26.15.0 LTS (2026-12-07); no built-in WebGPU known, the `webgpu` npm package 0.6.2 (Dawn bindings, `dawn-gpu/node-webgpu`) supplies it; to be confirmed by the support run | nodejs.org `dist/index.json`; npm registry |
| Bun | 1.4.5 (2026-11-19); WebGPU state to be read by the support run | GitHub releases |
| wgpu (Rust, used by Firefox and Deno) | 31.0.1 (2026-12-05) | GitHub releases |
| `@webgpu/types` | 0.1.74 | npm registry |

The runs' workers confirm each value again from the page they save; a value a run cannot confirm is left out of its doc.

## 3. Target layout

```
knowledge/webgpu/
├── index.md                         topic index
├── learning-path.md                 reference: reading stages, and a map of the spec's chapters to these docs
├── best-practices.md                reference: numbered practices (WG-n), each with its evidence
├── model/                           adapter, device, queue; limits and features; validation, errors, device loss, timelines
├── resources-and-pipelines/         buffers, textures, samplers, bind groups, pipelines, passes, encoding, canvas
├── wgsl/                            types, memory layout, entry points, built-ins, compiler errors
├── compute-and-performance/         compute shaders, upload paths, performance, debugging
└── support/                         browsers and runtimes with versions; WebGPU against WebGL 2
```

Each subtopic holds `index.md`, one `<name>-deep-dive.md` (`deep-dive/v1`, `ranked-sources: true`) and the typed docs synthesized from it. Pitfalls and misconceptions go in each doc's pitfalls section, as the schema's section map requires.

## 4. Runs

Each run uses the `research-orchestrator` agent (`frameworks/knowledge/agents/research-orchestrator/body.md`) with `REPO` = this worktree, `MODE: full-verified`, `CAP` 4. The five runs are independent and run in parallel.

| Run folder (`research/webgpu/…`) | `topic:` | Question | Typed docs planned |
|---|---|---|---|
| `model-and-validation-2026-12-16` | `webgpu/model` | How does WebGPU's object model work (adapter, device, queue, limits, features), how does it map onto Direct3D 12, Metal and Vulkan, and why is every call validated: timelines, error scopes, device loss | concept: adapter, device and queue; reference: limits and features; concept: validation, error scopes and device loss |
| `resources-and-pipelines-2026-12-16` | `webgpu/resources-and-pipelines` | How do buffers, textures, samplers, bind groups and layouts, render and compute pipelines, render passes, command encoding and submission, and canvas configuration and presentation work | concept: buffers and textures; concept: bind groups and pipelines; concept: command encoding and render passes; how-to: configure a canvas and present |
| `wgsl-2026-12-16` | `webgpu/wgsl` | What are WGSL's types, memory layout and alignment rules, entry points and built-ins, and what does the compiler reject | reference: types and memory layout; reference: entry points and built-in values; concept: what the compiler rejects and why |
| `compute-and-performance-2026-12-16` | `webgpu/compute-and-performance` | How do compute shaders and general-purpose GPU work in WebGPU, what makes WebGPU code fast or slow (pipeline creation, bind group reuse, buffer mapping and upload paths, batching), and which tools debug it | concept: compute shaders; reference: buffer upload and readback paths; concept: performance; how-to: debug a WebGPU page |
| `support-and-webgl2-2026-12-16` | `webgpu/support` | Which browsers and runtimes support WebGPU, since which version and date, on which platforms, and how does WebGPU differ from WebGL 2 | reference: browser and runtime support; concept: WebGPU against WebGL 2 |

Sub-questions follow the four worker profiles:

| Profile | Must find |
|---|---|
| `taxonomy` | The spec's own names for each object and stage, and what each is not |
| `ground-truth` | The spec's definitions, algorithms, exact values (limits, defaults, alignments, enum values) and its MUST/SHOULD rules |
| `practitioner` | Worked examples with real inputs and outputs from the browser vendors' guides and implementers' articles |
| `pitfall` | Misconceptions and failure modes, each with its harm and what to do instead |

### Seeds (candidates; the workers confirm each URL and rank)

| Run | Rank 1 seeds | Rank 3–4 seeds |
|---|---|---|
| All | `https://www.w3.org/TR/webgpu/`, `https://www.w3.org/TR/WGSL/`, `https://gpuweb.github.io/gpuweb/explainer/` | `https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API` |
| Model and validation | The spec's chapters on timelines, errors and device loss; the Dawn and wgpu repositories' docs | `https://toji.dev/webgpu-best-practices/error-handling`, `https://toji.dev/webgpu-best-practices/device-loss`, `https://developer.chrome.com/docs/web-platform/webgpu/overview` |
| Resources and pipelines | The spec's chapters on buffers, textures, bind groups, pipelines, command encoding, canvas | `https://webgpufundamentals.org/`, `https://toji.dev/webgpu-best-practices/bind-groups`, MDN pages for `GPUCanvasContext` and `GPUDevice` |
| WGSL | The WGSL spec's chapters on types, memory layout, entry points, built-in values and functions, and its error rules | `https://webgpufundamentals.org/webgpu/lessons/webgpu-memory-layout.html`, `https://google.github.io/tour-of-wgsl/` |
| Compute and performance | The spec's chapters on compute passes, buffer mapping and the queue | `https://developer.chrome.com/docs/capabilities/web-apis/gpu-compute`, `https://toji.dev/webgpu-best-practices/buffer-uploads`, `https://webgpufundamentals.org/webgpu/lessons/webgpu-optimization.html`, `https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips` |
| Support and WebGL 2 | `https://github.com/gpuweb/gpuweb/wiki/Implementation-Status`, the browsers' release notes, `https://docs.deno.com/`, `https://github.com/dawn-gpu/node-webgpu`, the WebGL 2 specification | `https://developer.chrome.com/docs/web-platform/webgpu/from-webgl-to-webgpu`, `https://webgpufundamentals.org/webgpu/lessons/webgpu-from-webgl.html`, MDN browser-compat-data |

## 5. Labs

Where the spec does not settle a behaviour claim, it is run once in a small lab and the versions are recorded in the doc (one real run per claim; no repeated runs). Two runtimes are available: the `webgpu` npm package (Dawn in Node.js) and a Chromium-based browser on this Windows 11 machine. The lab's scripts and outputs stay under `research/webgpu/lab-2026-12-16/`; installed packages and other leftovers are removed after the run.

## 6. Cost estimate

From the orchestrator's measured figures (a worker about 135k tokens at CAP 4; a judge round about 2,600 tokens per claim, at most 80 claims) and the measured totals of the `software-roles` runs (636k to 1,057k tokens per run, syntheses about 230k each):

| Part | Arithmetic | Tokens |
|---|---|---|
| One run | 4 workers × 135k + judge 80 × 2,600 + writing and one patch round ~250k | ~1.0M |
| Five runs | 5 × 1.0M | ~5.0M |
| Synthesis, index, learning path, best practices, review | 5 × ~0.2M + ~0.3M | ~1.3M |
| **Total** | | **~6.3M** |

## 7. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| The two specs are very large single pages (4.5 MB and 3.1 MB of HTML) | A worker reads only parts of them | Seeds name the chapters; workers search the saved text by term |
| Both specs are Candidate Recommendation Drafts and still change | Docs go stale | `applies-to` gives the draft's date; a later draft marks the doc `stale` |
| Support data moves with every browser release | The support doc ages fastest | It gives each value's source and date, and names the page to re-read |
| Eight other sessions fetch sources at the same time | Rate limits | The fetch tool waits on HTTP 429 and 503; a run that still fails backs off and is reported, not retried hard |
| Practitioner sources for performance are Rank 4–6 | Rank 6 may back only pitfalls | Prefer the spec, Chrome's and Mozilla's own pages, and lab runs |

## 8. Done means

- Each subtopic has a deep dive with judge verdict PASS (`status: verified`), or `draft` with a **Known issues:** line.
- Every typed doc cites the original sources, not the deep dive.
- `best-practices.md` numbers each practice and gives its evidence (a spec passage, an official page, or a lab run with versions).
- `pnpm run verify-before-commit` passes, and the `review-knowledge-doc` skill ran before the commit.
- Work left undone is in `TRACKER.md`, one item per piece.

## 9. Outcome (2026-12-16)

All five runs finished `full-verified` with a final PASS; each deep dive is `status: verified` under `knowledge/webgpu/`, synthesized into 20 typed docs (all `verified`), plus `learning-path.md` and `best-practices.md` (21 practices). Each run's `report.md` holds its verdicts, tokens, proposed source-rank rules and the edits made after the judge's PASS.

| Run | Judge rounds | Final score | Agent tokens (run, incl. orchestrator) | Typed docs |
|---|---|---|---|---|
| resources-and-pipelines | PASS | 4.25 | 875,687 | 5 |
| model-and-validation | FAIL, PASS | 4.25 | 1,048,889 | 4 |
| compute-and-performance | FAIL, PASS | 4.5 | 1,101,126 | 4 |
| wgsl | FAIL, PASS | 4.75 | 1,136,532 | 4 |
| support-and-webgl2 | FAIL, FAIL, PASS | 4.75 | 1,216,292 | 3 |

Tokens: research runs 5,378,526; the five run plans 213,892; syntheses 1,343,952; three independent reviews before the commit 722,475; about 7.7M in all, without the calling session's own use (the estimate was ~6.3M; the reviews were not in it).

Lab: `lab-2026-12-16/`, 12 probes run once with the npm package `webgpu` 0.6.2 (Dawn) on Node.js 24.22.1, Windows 11 x64, Direct3D 12. `node_modules/` was removed after the run.

Review before the commit (the `review-knowledge-doc` skill, three reviewers): about 500 claims of the typed docs re-read against the saved pages; 5 corrected (4 in `wgsl/`, 1 in `model/limits-and-features.md`), 1 completed, 2 reworded to give the specification's wording next to MDN's. The deep dives' claims were not re-read after their judge's PASS.

Carried to the tracker: the proposed `source-ranks.json` rules; behaviours that need a real browser; the specification chapters the learning path marks "not yet"; the unsampled claims of the `wgsl/` docs; links to `threejs/` and `babylonjs/` once those topics exist.
