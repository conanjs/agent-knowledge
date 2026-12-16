---
schema: topic-index/v1
kind: subtopic
topic: webgpu/wgsl
last-updated: 2026-12-16
---

# WGSL

The WebGPU Shading Language: its types, memory layout and alignment rules, entry points, built-in values and functions, and what the compiler rejects. Not covered: the JavaScript API that consumes shader modules (see `webgpu/resources-and-pipelines/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [types-and-memory-layout.md](types-and-memory-layout.md) | reference | Type families and properties, the alignment and size of every host-shareable type, offset and stride formulas, `@align` and `@size`, the `uniform` layout constraints, and which types may live in which address space | verified |
| [entry-points-and-built-ins.md](entry-points-and-built-ins.md) | reference | Shader stages, entry-point attributes and rules, `@workgroup_size`, every built-in value with stage, direction and type, user-defined inputs and outputs, built-in function categories, `@const` and `@must_use` | verified |
| [what-the-compiler-rejects.md](what-the-compiler-rejects.md) | concept | Shader-creation, pipeline-creation and dynamic errors; no implicit conversion of concrete types, recursion, `const`/`override`/`let`/`var`, diagnostics, the uniformity rules (collective operations, scope, derivative functions, `derivative_uniformity` and `subgroup_uniformity`), and what division by zero and out-of-bounds access do at run time | verified |
| [lay-out-a-buffer-for-a-wgsl-struct.md](lay-out-a-buffer-for-a-wgsl-struct.md) | how-to | Compute member offsets and the struct size, apply the `uniform` rules, fill an `ArrayBuffer`, and verify the layout by reading members back in a shader | verified |
| [statements-operators-and-texture-types.md](statements-operators-and-texture-types.md) | reference | Rules of `switch`, `loop`/`continuing`, `break if`, `continue`, `discard` and `++`; operators that need parentheses; every texture and sampler type; texture and `buffer_view` function names | verified |
| [wgsl-deep-dive.md](wgsl-deep-dive.md) | deep-dive | WGSL end to end: types, address spaces, the layout algorithm, conversions, entry points, the three error moments, uniformity, eight worked examples with two code probes, misconceptions and source conflicts; synthesized into the four docs above | verified |

## References
- [WebGPU Shading Language](https://www.w3.org/TR/WGSL/) — W3C, 2026. Backs: subtopic scope.

## Related
- `webgpu/learning-path.md` — where this subtopic sits in the reading order.
