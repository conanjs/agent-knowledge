---
schema: knowledge-doc/v1
type: concept
topic: webgpu/support
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Chrome's From WebGL to WebGPU guide, last updated 16 September 2025", "Chrome's large-scene rendering guide as read on 2026-12-16", "three.js WebGPURenderer manual as read on 2026-12-16", "lab observation: npm webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, webgl2, porting, pipelines, global-state, compute-shaders, wgsl, glsl, storage-buffers, clip-space, error-model, limits]
derived-from: [webgpu/support/support-and-webgl2-deep-dive.md]
ranked-sources: true
---

# How WebGPU differs from WebGL 2

## Summary
**TL;DR:** Both APIs run small programs called shaders on the GPU (graphics processing unit), but they are organized differently. WebGL 2 keeps global state that calls change one setting at a time; WebGPU keeps none and puts the rendering state in immutable pipeline objects ✅[^chrome-webgl]. WebGPU adds compute shaders and storage buffers, uses its own shading language (WGSL), reports errors asynchronously instead of through a synchronous `gl.getError()`, and gives a device a lowest-common-denominator set of limits unless more is requested ✅[^chrome-webgl]. Its depth range and its Y direction in pixel coordinates also differ ✅[^spec][^chrome-webgl].
**Use this when:** porting a WebGL 2 renderer to WebGPU; writing a WebGL 2 fallback next to a WebGPU renderer; deciding whether a feature needs WebGPU at all; a ported scene is upside down, clipped, or silently draws nothing.
**Not this doc:** which browsers ship WebGPU → `webgpu/support/browser-and-runtime-support.md`; the detection and fallback code → `webgpu/support/detect-support-and-fall-back.md`; the WebGPU objects in depth → `webgpu/model/` and `webgpu/resources-and-pipelines/`; WGSL itself → `webgpu/wgsl/`.

## Problem
A WebGL 2 renderer does not port call by call. Its habits, such as setting a blend mode before a draw, resizing a buffer in place, looking a uniform up by name, calling `gl.getError()` after a suspicious call, fail in WebGPU in ways that are easy to miss: creation calls appear to succeed even when the object is an error ✅[^chrome-webgl], a scene can come out flipped or clipped because the coordinate conventions differ, and a size that worked on the development machine can exceed a default limit.

The reason to port anyway: WebKit, the engine project behind Safari, writes that WebGPU maps better to Metal (Apple's graphics API) and the underlying hardware, while WebGL required significant translation overhead because it derives from OpenGL, which was designed prior to modern GPUs; it calls WebGPU preferred for new sites and web apps on Apple's platforms ✅[^safari-26]. Chrome's guide calls WebGPU the successor to WebGL ✅[^chrome-webgl].

## Mental model
**Analogy:** WebGL 2 is a mixing desk: every knob stays where the last person left it, and each sound depends on all the knobs at that moment. WebGPU is a set of printed order forms: every form states all its settings, a form cannot be edited once printed, and a different setting means printing another form. Forgetting to reset a knob is the typical WebGL bug; the guide calls global state a major source of errors ✅[^chrome-webgl]. Needing many forms is the typical WebGPU chore.

**Artifact:** the same blended draw in both styles. API = application programming interface; a pipeline is the "order form" object.
```js
// WebGL 2: settings live on the context and stay until changed
gl.enable(gl.BLEND);
gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
gl.drawArrays(gl.TRIANGLES, 0, 3);          // drawn with whatever is set right now

// WebGPU: the blend setting is baked into one immutable pipeline
const blended = device.createRenderPipeline({
  layout, vertex: { module },
  fragment: { module, targets: [{ format, blend }] },
});
pass.setPipeline(blended);
pass.draw(3);                               // a second blend mode needs a second pipeline
```

## How it works
1. **What is shared.** Both APIs let a page run shaders on the GPU, and the guide says the underlying concepts of the two shading languages are mostly the same ✅[^chrome-webgl].
2. **State model.** WebGL has a lot of global state, such as which textures and buffers are bound; it is set by API calls and remains in effect until changed ✅[^chrome-webgl]. WebGPU does not maintain a global state: a pipeline encapsulates the rendering state that was global in WebGL, such as which blending, topology and attributes to use ✅[^chrome-webgl].
3. **Pipelines.** A pipeline is immutable; to change some settings, the application creates another pipeline ✅[^chrome-webgl].
4. **Commands.** WebGPU batches commands in command encoders, which execute them in the order they were recorded ✅[^chrome-webgl]. The encoder's result is a `GPUCommandBuffer`, and an array of command buffers is added to the device's queue with `GPUQueue.submit()` ✅[^mdn-webgpu]. Picture writing the whole shopping list first and handing it over once, instead of calling out one item at a time.
5. **Compute.** WebGL supports vertex and fragment shaders; WebGPU also supports compute shaders, programs that run on the GPU to perform general-purpose computations, available only in WebGPU ✅[^chrome-webgl]. Example from Chrome's scene guide: a compute shader tests every object for visibility and writes the count that `drawIndexedIndirect()` reads, where WebGL 2, with no compute shaders or indirect draws, leaves the CPU (central processing unit) to decide what to draw ✅[^chrome-scenes].
6. **Shading language.** WebGL uses GLSL (OpenGL Shading Language); WebGPU uses WGSL (WebGPU Shading Language) ✅[^chrome-webgl]. Every shader is rewritten.
7. **Connecting shader and JavaScript.** In WebGL many things are connected by name, for example `gl.getUniformLocation(program, 'myUniform')`. In WebGPU everything is connected by byte offset or index (often called location), and keeping the WGSL and JavaScript sides in sync is the application's responsibility ✅[^chrome-webgl].
8. **Shader data.** Uniform buffers exist in both APIs; storage buffers exist only in WebGPU ✅[^chrome-webgl]. A storage buffer is writable, supports some atomic operations, and its bindings support runtime-sized arrays, while uniform buffers are read-only and their array sizes have to be given in the shader ✅[^chrome-webgl]. Sizes come from limits: the default `maxUniformBufferBindingSize` is 65536 bytes (16384 in compatibility mode) and the default `maxStorageBufferBindingSize` is 134217728 bytes (128 MiB); both are "maximum"-class limits, which may only be set to values at or above the default ✅[^spec].
9. **Resources do not change shape.** In WebGL a buffer or texture can change size at any time with `gl.bufferData()` and `gl.texImage2D()`; in WebGPU their size, usage and format cannot change after creation, only their contents ✅[^chrome-webgl]. WebGL builds the remaining mip levels (the smaller copies of a texture) with `gl.generateMipmap()`; WebGPU has no built-in function, so the application or a library such as webgpu-utils generates them ✅[^chrome-webgl].
10. **Coordinate conventions.** In WebGPU's normalized device coordinates, x and y run from −1.0 to 1.0 with the bottom-left corner at (−1.0, −1.0), and z runs from 0.0 to 1.0 ✅[^spec]. Framebuffer coordinates, which address pixels, have their origin at the top-left corner with y increasing down, and fragment coordinates match viewport coordinates, which are built on them ✅[^spec]. In WebGL the Z clip space range is from −1 to 1 and the Y axis is up; Chrome's guide adds that in clip space WebGPU's Y axis is still up, as in WebGL ✅[^chrome-webgl].
11. **Errors.** In WebGL, `gl.getError()` requires a synchronous IPC (inter-process communication) round trip from the JavaScript process to the GPU process and back ✅[^chrome-webgl]. WebGPU's error model is asynchronous ✅[^chrome-webgl]: calls are validated in the GPU process, an object built from an invalid one is marked invalid too, so errors are called "contagious", and `popErrorScope()` returns a promise for an error captured in the scope, or `null`; MDN says the first error captured ✅[^mdn-webgpu], while the specification says any one of the errors the scope observed ✅[^spec]. Details: `webgpu/model/`.
12. **Limits.** By default `requestDevice()` returns a device that may not match the hardware's capabilities but a reasonable lowest common denominator of all GPUs; higher limits have to be requested ✅[^chrome-webgl]. A device supports the exact set of limits determined at creation, and calls are validated against those limits, not the adapter's ✅[^spec].
13. **Canvas.** WebGL manages the canvas from context attributes such as `alpha`, `antialias` and `depth`; WebGPU leaves it to the application, which for antialiasing renders to a multisample texture and resolves it ✅[^chrome-webgl]. In return, one `GPUDevice` can output to as many canvases as wanted, where WebGL can create only one context per canvas ✅[^chrome-webgl].
14. **Messages.** WebGPU provides a call stack for every message returned from the API and lets the application give each object a label that the browser uses in error messages and developer tools ✅[^chrome-webgl].

## Worked example
Porting one feature of a WebGL 2 scene: 2,000 instances of a mesh, each with its own 4×4 matrix of 32-bit floats, so 64 bytes per instance and 2,000 × 64 = 128,000 bytes of instance data, moved by a simulation every frame and drawn with two blend modes.

| Step | WebGL 2 version | WebGPU version | Why |
|---|---|---|---|
| 1. Shaders | GLSL vertex and fragment shaders | The same two rewritten in WGSL, plus one compute shader for the simulation | Languages differ; compute exists only in WebGPU ✅[^chrome-webgl] |
| 2. Blend modes | `gl.blendFunc()` before each group of draws | Two pipelines, one per blend mode, created once | A pipeline is immutable ✅[^chrome-webgl] |
| 3. Finding the matrices in the shader | `gl.getUniformLocation(program, name)` | A binding index written in both WGSL and JavaScript | Connection by index, kept in sync by hand ✅[^chrome-webgl] |
| 4. Where 128,000 bytes go | A uniform buffer | A storage buffer: 128,000 is above the default uniform binding size of 65,536 bytes and far below the default storage binding size of 134,217,728 bytes | Default limits ✅[^spec] |
| 5. Moving the instances | Transform feedback, copies between textures, or JavaScript plus an upload every frame | The compute shader updates the storage buffer and the instanced draw reads it directly | ✅[^chrome-scenes] |
| 6. Growing to 4,000 instances | `gl.bufferData()` with the new size | A new 256,000-byte buffer; the old buffer cannot grow | Size is fixed at creation ✅[^chrome-webgl] |
| 7. Projection matrix | Maps depth to −1…1 | Must map depth to 0…1 | Z clip space range in WebGL ✅[^chrome-webgl]; z of WebGPU's normalized device coordinates ✅[^spec] |
| 8. Checking for mistakes | `gl.getError()` after the call | Error scopes around creation and around each submit | Asynchronous error model ✅[^chrome-webgl] |

What step 8 looks like in practice, from one lab run of Dawn (the Chromium engine) through the package `webgpu` 0.6.2 from npm (the Node.js package registry) under Node.js 24.22.1 on Direct3D 12: `createBuffer()` with the invalid usage `MAP_READ | MAP_WRITE` did not throw and returned a `GPUBuffer`, and `popErrorScope()` resolved with a `GPUValidationError`; `writeBuffer()` with 6 bytes was the exception and threw an `OperationError` synchronously ✅[^lab].

When the page has to fall back to WebGL 2, the instanced draw itself costs nothing extra: many copies of one mesh are one call in both APIs ✅[^chrome-scenes]. For step 5 the guide's fallback is to update the instance data in JavaScript and upload it with `gl.bufferSubData()` every frame, or to compute it on the GPU with transform feedback ✅[^chrome-scenes].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A viewport or scissor of `0, 0, 1, 1` | It addresses the lower-left pixel in WebGL and the upper-left pixel in WebGPU, although returning (−1, −1) from a vertex shader means the lower-left corner in both ✅[^webgpufund] | Pixel coordinates start at the top-left in WebGPU ✅[^spec]; clip space did not flip |
| Code that read `gl_FragCoord` | Its WGSL counterpart, `@builtin(position)`, has 0,0 at the top left instead of the bottom left ✅[^webgpufund] | Fragment coordinates follow framebuffer coordinates ✅[^spec] |
| "z = 0 is the near plane" | Chrome's guide says objects with z = 0 are closest to the camera ✅[^chrome-webgl]; the specification says whether z = 0 or z = 1 is treated as the near plane is application specific, set by the projection matrices, `depthClearValue` and `depthCompare` ✅[^spec] | The specification (Rank 1) governs: only the 0…1 range is fixed |
| "WebGPU is stateless" | A tutorial puts it as "almost no global state": render passes do hold some state, local to the pass ✅[^webgpufund]; Chrome's guide says stateless ✅[^chrome-webgl] | The two wordings differ only on state that is local to a render pass |
| "Uniform buffer bindings can be up to 64KB" | Chrome's guide words it as a ceiling ✅[^chrome-webgl]; in the specification 65536 bytes is the default of a limit a device may be created with at a higher value ✅[^spec] | The specification (Rank 1) governs; 64 KB is what code may assume without asking |
| Updating a uniform between two draws of one frame | Not possible inside one command encoder: the draws are only recorded, so several objects need several buffers or several sets of values in one buffer ✅[^webgpufund] | Uniform values are uploaded through `device.queue.writeBuffer()` and the recorded draws are sent with `device.queue.submit()` ✅[^webgpufund] |
| Per-object uniforms | The tutorial says object-specific uniforms need uniform buffers, and possibly a unique bind group per object ✅[^webgpufund] | There is no per-draw `gl.uniform*` call |
| Type names in shaders | `vec4` becomes `vec4f`, `mat4` becomes `mat4x4f`, `int` becomes `i32`; types go on the right in WGSL; one WGSL source can hold several shaders, each chosen by naming its function, where a WebGL shader's entry point was always `main` ✅[^webgpufund] | WGSL is a different language, not a dialect of GLSL |
| A drawing buffer too large for memory | The tutorial says the application has to check for out of memory itself, asynchronously, with an `'out-of-memory'` error scope around `context.configure()` ✅[^webgpufund] | The canvas is managed by the application |
| Old sample code calls `navigator.gpu.getPreferredFormat(adapter)` | The tutorial still shows that call ✅[^webgpufund]; the specification's method is `getPreferredCanvasFormat()` with no argument ✅[^spec] | The specification governs |
| Many WebGL canvases on one page | At the time the guide was written, Chrome and Safari could use up to 16 WebGL canvases at once and Firefox up to 200; it says WebGPU canvases have no such limit ✅[^chrome-webgl] | One device serves all canvases |
| Many copies of one static mesh | WebGPU is not faster: an instanced draw is one call in both APIs and the GPU does the same work ✅[^chrome-scenes] | The gain comes from features WebGL 2 lacks, not from the API itself |
| A three.js app with `ShaderMaterial` | Custom materials based on `ShaderMaterial`, `RawShaderMaterial` and `onBeforeCompile()` changes are not supported in `WebGPURenderer` ✅[^threejs] | That renderer generates WGSL or GLSL from its own shading language, TSL (three.js shading language) ✅[^threejs] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| WebGPU only | Compute shaders, storage buffers, indirect draws; render bundles that record and validate draws once and replay them with one call per frame ✅[^chrome-scenes] | No picture where WebGPU is missing: MDN (Mozilla Developer Network) Web Docs labels the API "Limited availability" ✅[^mdn-webgpu] |
| WebGL 2 only | Reaches devices that only support WebGL 2 ✅[^threejs] | CPU-side culling, a draw call per object issued by JavaScript on every frame, workarounds for GPU-updated instances ✅[^chrome-scenes] |
| WebGPU with a hand-written WebGL 2 fallback | Each path uses its API fully | Two renderers to maintain; what the fallback loses depends on the scene ✅[^chrome-scenes] |
| An engine that picks the backend | three.js `WebGPURenderer` falls back automatically to a WebGL 2 backend, and shader code in TSL is transpiled to WGSL or GLSL ✅[^threejs]; Chrome's guide also names Babylon.js, PixiJS and PlayCanvas ✅[^chrome-scenes] | Custom GLSL materials must be ported; the manual calls the renderer still experimental and says some scenes perform better with `WebGLRenderer` ✅[^threejs] |

## Takeaways
- Port by concept, not by call: state becomes pipelines, names become indices, `gl.getError()` becomes error scopes. [rule-candidate]
- Re-derive the projection matrix for a 0…1 depth range and re-check every viewport, scissor and fragment-coordinate computation for the top-left origin. [rule-candidate]
- Put per-instance or large data in storage buffers; assume no more than the default limits unless the code requests more. [rule-candidate]
- Never plan on resizing a buffer or texture: create a new one at the new size.
- Choose WebGPU for what WebGL 2 cannot do (compute, indirect draws, render bundles), not for instanced draws of one mesh.

## Verification status
- Verified: 75 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `webgpu/support/support-and-webgl2-deep-dive.md` — the deep dive this doc was distilled from.
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend. Probes P1 (an invalid descriptor inside an error scope) and P6 (a 6-byte `writeBuffer()`). [^lab]
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: coordinate systems, the two buffer-binding limits and their class, device limits, `getPreferredCanvasFormat()`. [^spec]
- [WebKit Features in Safari 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) — WebKit, 2025. Rank 1. Backs: why WebGPU over WebGL on Apple's platforms. [^safari-26]
- [WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) — three.js, living. Rank 1. Backs: the WebGL 2 backend, TSL, unsupported custom materials, the renderer's experimental state. [^threejs]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, living. Rank 3. Backs: command buffers and `submit()`, contagious errors, error scopes, the availability label. [^mdn-webgpu]
- [WebGPU from WebGL](https://webgpufundamentals.org/webgpu/lessons/webgpu-from-webgl.html) — WebGPU Fundamentals, living. Rank 3. Backs: viewport and fragment origin, pass-local state, updates between draws, type names, the old method name. [^webgpufund]
- [From WebGL to WebGPU](https://developer.chrome.com/docs/web-platform/webgpu/from-webgl-to-webgpu?hl=en) — Chrome for Developers, 2025. Rank 4. Backs: state, pipelines, compute, languages, binding, buffers, conventions, errors, limits, canvas. [^chrome-webgl]
- [Render large scenes](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/large-scene-rendering) — Chrome for Developers, living. Rank 4. Backs: what WebGL 2 lacks, when WebGPU is not faster, engines with a fallback. [^chrome-scenes]

## Related
- `webgpu/support/detect-support-and-fall-back.md` — choosing between the two renderers at start-up.
- `webgpu/support/browser-and-runtime-support.md` — where the WebGPU path exists.
- `webgpu/model/` — the device, limits and the error model named in steps 11 and 12.
- `webgpu/resources-and-pipelines/` — buffers, textures, bind groups, pipelines and the canvas.
- `webgpu/wgsl/` — the shading language that replaces GLSL.
- `webgpu/compute-and-performance/` — compute shaders, and when WebGPU is faster.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `floating-point/` — 32-bit floats, as used in the matrices of the worked example.
- `performance/` — measuring before choosing an API for speed.
- `threejs/`, `babylonjs/` — engines that hide most of these differences.
