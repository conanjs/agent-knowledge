---
schema: topic-index/v1
kind: subtopic
topic: webgpu/compute-and-performance
last-updated: 2026-12-16
---

# WebGPU compute and performance

Compute shaders and general-purpose work on the graphics processor, what makes WebGPU code fast or slow (pipeline creation, bind group reuse, upload and readback paths, batching), and the tools for debugging it. Not covered: how to benchmark in general (see `performance/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [compute-shaders.md](compute-shaders.md) | concept | Compute pipelines, workgroups, dispatch counts, built-in values, storage buffers and the default compute limits | verified |
| [buffer-upload-and-readback-paths.md](buffer-upload-and-readback-paths.md) | reference | `writeBuffer`, `mappedAtCreation`, `mapAsync` with staging buffers and readback: the rules of each call and the costs each source states | verified |
| [performance.md](performance.md) | concept | Pipeline creation cost and async creation, reuse of buffers and bind groups, batching and render bundles, timestamp queries and how to read them | verified |
| [debug-a-webgpu-page.md](debug-a-webgpu-page.md) | how-to | Labels, error scopes, `uncapturederror`, `getCompilationInfo()`, debug groups, `chrome://gpu` and WebGPU Inspector, with a troubleshooting table | verified |
| [compute-performance-and-debugging-deep-dive.md](compute-performance-and-debugging-deep-dive.md) | deep-dive | The compute model, upload and readback, performance levers, timing and debugging end to end, with the conflicts between sources; synthesized into the four docs above | verified |

## References
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C, 2026. Backs: subtopic scope.

## Related
- `webgpu/learning-path.md` — where this subtopic sits in the reading order.
