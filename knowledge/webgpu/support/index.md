---
schema: topic-index/v1
kind: subtopic
topic: webgpu/support
last-updated: 2026-12-16
---

# WebGPU support and WebGL 2

Which browsers and JavaScript runtimes ship WebGPU, since which version and on which platforms, the status of the specifications at the World Wide Web Consortium (W3C), detecting support, and how WebGPU differs from WebGL 2. Not covered: how the API works (see `webgpu/model/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [browser-and-runtime-support.md](browser-and-runtime-support.md) | reference | First version with WebGPU on by default per browser and platform, what is still behind a flag, Node.js, Deno and Bun, the engines, the current releases on 2026-12-16, the W3C status of both specifications, and the page to re-read for each value | verified |
| [detect-support-and-fall-back.md](detect-support-and-fall-back.md) | how-to | Start-up steps from secure context and `navigator.gpu` to adapter, device and canvas context, with a WebGL 2 or message fallback at every failure point, checks, and a symptom table | verified |
| [webgpu-vs-webgl2.md](webgpu-vs-webgl2.md) | concept | How WebGPU differs from WebGL 2: state and pipelines, compute, shading language, binding, buffers, coordinate conventions, errors, limits and the canvas, with a port walked through | verified |
| [support-and-webgl2-deep-dive.md](support-and-webgl2-deep-dive.md) | deep-dive | Support per browser and runtime, W3C status, detection and fallback, and the WebGL 2 differences end to end, with source conflicts; synthesized into the three docs above | verified |

## References
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C, 2026. Backs: subtopic scope.

## Related
- `webgpu/learning-path.md` — where this subtopic sits in the reading order.
