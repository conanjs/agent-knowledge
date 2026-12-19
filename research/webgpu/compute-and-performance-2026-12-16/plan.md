# Research plan: WebGPU compute, performance and debugging (2026-12-16)

## Question

How does a web application use WebGPU (W3C Candidate Recommendation Draft, 16 November 2026) and WGSL for general-purpose GPU (graphics processing unit) compute? How does it keep the CPU (central processing unit) and GPU work cheap? And how does it find and fix what goes wrong? The run covers:

- **Compute:** compute pipelines, workgroups and `@workgroup_size`, `dispatchWorkgroups` and indirect dispatch, the compute built-ins (`global_invocation_id`, `local_invocation_id`, `workgroup_id`, `num_workgroups`), `var<workgroup>` memory and `workgroupBarrier`, storage buffers, and reading results back (copy to a `MAP_READ` buffer, then `mapAsync`).
- **Performance:** what pipeline creation costs, and `createComputePipelineAsync` / `createRenderPipelineAsync`; reusing bind groups; the upload paths (`writeBuffer`, `mappedAtCreation`, `mapAsync` with staging buffers); batching command buffers and submits; render bundles; timestamp queries (`timestamp-query`, `timestampWrites`, `resolveQuerySet`, quantization).
- **Debugging:** `label`s; debug groups and markers; error scopes and `uncapturederror` used as a tool; `getCompilationInfo`; browser developer tools and WebGPU inspectors; `chrome://gpu`; troubleshooting steps.

## Sub-questions per profile

- **taxonomy:** what is each term of the request called in the WebGPU and WGSL specs? (compute pass, compute pipeline, workgroup, invocation, dispatch, workgroup memory, storage buffer, buffer mapping and its states, staging buffer, queue timeline / content timeline / device timeline, command buffer, render bundle, query set, timestamp query, error scope, debug group, label.) Which terms do practitioners use for the same things ("staging buffer", "readback", "shader module compilation")? Which names have changed in recent drafts?
- **ground-truth:** what do the W3C WebGPU spec and, for the compute-only parts, the WGSL spec define as exact behaviour and limits? Find: the compute pipeline and pass algorithms; dispatch validation and the compute limits (workgroup size per dimension, invocations per workgroup, workgroups per dimension, workgroup storage size, storage buffer binding size and alignment, with their default values); `mapAsync` states, `MAP_READ`/`MAP_WRITE` usage rules, `getMappedRange`, `unmap`, `mappedAtCreation`; `writeBuffer` semantics and alignment; the async pipeline creation methods and how their errors surface; render bundle rules; the `timestamp-query` feature, `timestampWrites`, `resolveQuerySet` and timestamp quantization; `label`, `pushDebugGroup`/`popDebugGroup`/`insertDebugMarker`, `pushErrorScope`/`popErrorScope`, error filters, `uncapturederror`, `getCompilationInfo`; the WGSL `@compute`, `@workgroup_size`, compute built-ins, `var<workgroup>` and `workgroupBarrier`/`storageBarrier`.
- **practitioner:** how do browser vendors and established WebGPU authors write compute code and tune it? Find: a complete compute example with readback; recommended upload paths and when each wins; pipeline caching and async creation at load time; bind group reuse and layout choices; batching and render bundles; measuring GPU time with timestamp queries; debugging workflow (labels, debug groups, error scopes, `chrome://gpu`, Chrome flags, WebGPU inspector extensions, native capture tools if the sources name them).
- **pitfall:** what do developers believe or do wrong with WebGPU compute, performance and debugging, and what does it cost them? Find misconceptions and failure stories, for example: mapping a buffer that the GPU still uses or that has `STORAGE` usage; expecting `mapAsync` or `writeBuffer` to act at once; reading back every frame and stalling; creating pipelines or bind groups per frame; picking a workgroup size without regard to limits or hardware; trusting timestamp values as exact or as wall-clock time; error scopes that miss async errors or are popped in the wrong order; missing labels making error messages useless. Each with what breaks, for whom, and the fix the source gives.

## Out of scope

Covered by other runs of the same plan (link, do not repeat): the adapter/device model and the validation design (device loss, the general error model beyond its use as a debugging tool); the definitions of resource and pipeline objects (buffer, texture, sampler, bind group layout, pipeline layout as types); WGSL language rules (types, memory layout, address spaces beyond the compute uses listed above); browser and runtime support tables; the WebGL 2 comparison. Three.js and Babylon.js: other topics, linked by path only (`knowledge/threejs/`, `knowledge/babylonjs/`, neither exists yet). Also out: graphics rendering technique, GPU hardware architecture beyond what a source states to explain a WebGPU rule, and native WebGPU implementations (Dawn, wgpu) beyond what the browser docs say.

## Already in the knowledge base (link, do not repeat)

- `knowledge/performance/measurement/benchmarking-methodology.md`: warm-up, repeats, distributions, controlling noise.
- `knowledge/performance/measurement/profiling-and-flame-graphs.md`: CPU profiling method.
- `knowledge/performance/accelerator-data-and-cost.md`: separate input, transfer, compute and output when timing GPU work.
- `knowledge/deno/fundamentals/web-platform-apis.md` and `knowledge/deno/releases-stability-and-support.md`: `navigator.gpu` in Deno and the `--unstable-webgpu` flag.
- `knowledge/webgpu/index.md`: the topic index; no WebGPU doc exists in it yet.

## Settings

- `topic:` `webgpu` (the doc will live in `knowledge/webgpu/` once V commits it).
- `MODE:` `full-verified`. `CAP:` 4 sources per profile.
- Seeds:
  - taxonomy: https://www.w3.org/TR/webgpu/ (a very large page: the worker searches the saved text by term).
  - ground-truth: https://www.w3.org/TR/webgpu/ ; the worker may add https://www.w3.org/TR/WGSL/ for the compute-only WGSL parts.
  - practitioner: https://developer.chrome.com/docs/capabilities/web-apis/gpu-compute , https://toji.dev/webgpu-best-practices/buffer-uploads , https://webgpufundamentals.org/webgpu/lessons/webgpu-optimization.html , https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips (these four fill the cap; a WebGPU inspector or timestamp-query source, if needed, must come from the pitfall worker or replace a seed).
  - pitfall: none.
- Rate limits: other sessions fetch at the same time; workers back off rather than retry hard.
- Probes: none expected. The harness runtimes (`node24`, `python3`, `c`, `tsc`) have no GPU and no `navigator.gpu`, so code claims rest on the sources. Code samples in `## 4.` are quoted from sources, not run.
- Doc size: at most 80 ✅ claims.

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers (taxonomy, ground-truth, practitioner, pitfall) at about 135k each | about 540k |
| Judge, round 1, about 80 claims at about 2,600 each | about 210k |
| Orchestrator (reading passages, writing, checks) | about 200k |
| **Expected total (one judge round)** | **about 950k** |
| Worst case (2 patch rounds, so 3 judge rounds) | about 1.4M |
