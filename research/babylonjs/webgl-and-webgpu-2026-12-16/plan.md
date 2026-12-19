# Plan: Babylon.js rendering backends, WebGL and WebGPU (Babylon.js 9.x)

Run: `research/babylonjs/webgl-and-webgpu-2026-12-16` · Date: 2026-12-16 · Requested by V (2026-12-16)

## Question

In Babylon.js 9 (9.0.0 published 2026-03-26, latest 9.40.0 on 2026-12-14), how does an app pick, create and fall back between the two rendering backends, `WebGPUEngine` and `Engine` (WebGL2, WebGL1), and what differs between them that an app author must know: creation and options, documented status and breaking changes, shaders (GLSL converted to WGSL, native WGSL, `ShaderStore`, `ShaderLanguage`, the glslang/twgsl conversion and how to avoid it), snapshot rendering (fast and standard modes) and render bundles, compute shaders and storage buffers, non-compatibility mode, the team's WebGPU optimizations, the internals page, feature detection and fallback, and what WebGL1 lacks compared with WebGL2?

## Sub-questions per profile

- **taxonomy:** Name the parts and the terms Babylon.js itself uses: `Engine`, `ThinEngine`/`AbstractEngine`, `WebGPUEngine`, `WebGPUEngineOptions`, `WebGPUEngine.IsSupportedAsync`, `WebGPUEngine.CreateAsync`, `initAsync`, compatibility vs non-compatibility mode, snapshot rendering (`snapshotRendering`, `snapshotRenderingMode`, fast vs standard), render bundles, `ShaderLanguage` (GLSL, WGSL), `ShaderStore`, glslang and twgsl, `ComputeShader`, `StorageBuffer`, `UniformBuffer`; and the documented WebGPU status (which features are supported, partial, missing) and the WebGL2 vs WebGL1 support page. Must find: the official definition of each term and which page owns it.
- **ground-truth:** The exact contracts at tag 9.40.0 and in the official docs: `WebGPUEngine` constructor and `initAsync` signature, every `WebGPUEngineOptions` field with its default (e.g. adapter options, device descriptor, glslang/twgsl options, `enableGPUDebugMarkers`, `setMaximumLongTaskThreshold`-type options as they exist), what `IsSupportedAsync` and `CreateAsync` check and return, the `Engine` constructor options that choose WebGL2/WebGL1 (`disableWebGL2Support`), `engine.webGLVersion`/`isWebGPU`, the documented breaking changes from WebGL to WebGPU with each rule's modal verb, `ShaderStore` stores per language, `ComputeShader` and `StorageBuffer` API and their WebGPU-only status, and snapshot rendering's two modes and their rules. Must find: Rank 1 passages (docs pages, source files at 9.40.0) for each value, default and MUST/SHOULD rule.
- **practitioner:** How the Babylon.js team and experienced users build apps on both backends: the official optimization page (snapshot rendering, render bundles, non-compatibility mode, avoiding the GLSL→WGSL conversion by writing WGSL), the WGSL shader page, a forum thread or team blog post on a WebGPU-first app with WebGL fallback, and how the Playground/Sandbox chooses the engine. Must find: concrete code that creates a `WebGPUEngine` with a fallback to `Engine`, real WGSL `ShaderMaterial`/`ComputeShader` examples, and the measured or stated gains the team gives for each optimization.
- **pitfall:** What goes wrong when moving a scene from WebGL to WebGPU or running both: the breaking-changes page, the internals page (pipeline/bind-group caching, why some things are slower or need care), known snapshot-rendering traps (what invalidates a snapshot, when to call `resetSnapshotRendering`), forgetting `await initAsync()`, sync APIs that do not work on WebGPU (e.g. synchronous pixel reads), conversion cost and size of glslang/twgsl, features missing on WebGL1, and common misconceptions (for example "WebGPU is always faster", "existing GLSL shaders run unchanged", "compute shaders work on WebGL2"). Must find: each misconception with the source that refutes it and the harm the source states.

## Out of scope

- Engine/scene/render-loop basics beyond backend creation and differences (run `engine-and-scene`), meshes and cameras, materials, lights and shadows except what changes per backend, assets and animation, physics and particles, GUI and WebXR (WebGPU in XR belongs to that run), general performance tuning.
- The WebGPU API itself (adapters, devices, pipelines in the raw API): covered by another session in `knowledge/webgpu/` (not created yet); the doc links it by path only. Three.js: `knowledge/threejs/` by path only (not created yet).
- W3C WebGPU and WGSL specs are used only where a Babylon.js behaviour depends on them.

## Existing coverage in `knowledge/`

None: `knowledge/babylonjs/`, `knowledge/webgpu/` and `knowledge/threejs/` do not exist yet. The only WebGPU mentions are Deno's (`knowledge/deno/fundamentals/web-platform-apis.md`, `knowledge/deno/releases-stability-and-support.md`: `navigator.gpu` in Deno), unrelated to Babylon.js. `## Related` will list `knowledge/webgpu/` and `knowledge/threejs/` by path, plus the sibling Babylon.js runs once synthesized.

## Settings

- `topic:` `babylonjs/backends` (folder created at synthesis, per the caller; it does not exist in `knowledge/` today).
- `MODE`: full-verified · `CAP`: 4 sources per profile.
- `applies-to`: Babylon.js 9.x (source cited at tag `9.40.0`; docs Markdown fallback at github.com/BabylonJS/Documentation commit `c64b40b8a26eddf61fdc54bc1aa132557689be04`).
- Seeds:
  - taxonomy: https://doc.babylonjs.com/setup/support/webGPU/webGPUStatus , https://doc.babylonjs.com/setup/support/webGL2
  - ground-truth: https://doc.babylonjs.com/setup/support/webGPU , https://doc.babylonjs.com/setup/support/webGPU/webGPUBreakingChanges , https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/webgpuEngine.ts
  - practitioner: https://doc.babylonjs.com/setup/support/webGPU/webGPUOptimization , https://doc.babylonjs.com/setup/support/webGPU/webGPUWGSL
  - pitfall: https://doc.babylonjs.com/setup/support/webGPU/webGPUInternals , https://doc.babylonjs.com/setup/support/webGPU/webGPUBreakingChanges
- Probes: none (the harness has no GPU and no package install); behaviour points the sources leave open go to the report.

## Token estimate

- 4 workers × about 135k = about 540k.
- Judge: about 80 claims × 2,600 = about 210k per round; up to 3 rounds (1 + 2 patch rounds) = 210k to 630k.
- Orchestrator (reading passages, writing, patching): about 200k.
- Total: about 950k (one judge round) to 1.4M (three rounds). Eight parallel sessions may rate-limit fetches; workers back off rather than retry hard.
