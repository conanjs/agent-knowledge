---
schema: knowledge-doc/v1
type: how-to
topic: webgpu/wgsl
status: verified
applies-to: ["WGSL W3C Candidate Recommendation Draft, 28 November 2026", "WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, wgsl, memory-layout, arraybuffer, typed-arrays, struct, padding, uniform-buffer, storage-buffer]
derived-from: [webgpu/wgsl/wgsl-deep-dive.md]
ranked-sources: true
---

# Lay out a buffer for a WGSL struct

## Summary
**TL;DR:** Compute each member's byte offset with `roundUp(alignment, previous offset + previous size)`, round the struct's size up to its largest member alignment, allocate an `ArrayBuffer` of that size and write each value at its offset. For `struct S { a: f32, b: vec3f, c: f32 }` the offsets are 0, 16 and 28 and the size is 32, not 20.
**Use this when:** you write JavaScript that fills a uniform or storage buffer read by a struct of the WebGPU Shading Language (WGSL); a shader reads shifted or zero values with no error; bind group creation says a buffer is smaller than the minimum binding size.
**Not this doc:** the full alignment and size tables → `webgpu/wgsl/types-and-memory-layout.md`; creating buffers, usage flags and `writeBuffer` rules → `webgpu/resources-and-pipelines/`; upload and readback paths → `webgpu/compute-and-performance/`.

## Goal & prerequisites
**End state:** a typed array whose bytes sit exactly where the shader's struct expects them, and a GPU (graphics processing unit) buffer at least as large as the struct.

You need:

- The WGSL source of the struct, and whether its variable is `var<uniform>` or `var<storage>`.
- The alignment and size of each member type, from `webgpu/wgsl/types-and-memory-layout.md`. **Alignment** is the number a value's starting byte offset has to be a multiple of, and **size** the bytes reserved for it, like a car park whose bays start only at fixed lines: a 12-byte `vec3<f32>` (written `vec3f` for short) still starts on a 16-byte line. The unused bytes in between are **padding**.
- `roundUp(k, n) = ⌈n ÷ k⌉ × k` for positive integers k and n, the smallest multiple of k that is not below n; for example `roundUp(16, 12) = 16` ✅[^wgsl].
- For the Verify section: a WebGPU implementation. The observations below come from one lab run on Dawn, a WebGPU implementation, through the npm package `webgpu` 0.6.2, Node.js 24.22.1, Direct3D 12.

The steps use this struct throughout:

```wgsl
struct S { a: f32, b: vec3f, c: f32 }
@group(0) @binding(0) var<storage, read> src: S;
```

## Steps
1. **List each member's alignment and size.** `f32` has alignment 4 and size 4; `vec3<f32>` has alignment 16 and size 12 ✅[^wgsl]. A member with `@align(k)` or `@size(k)` uses k instead of its type's value ✅[^wgsl].

   | Member | Type | Align | Size |
   |---|---|---|---|
   | `a` | `f32` | 4 | 4 |
   | `b` | `vec3<f32>` | 16 | 12 |
   | `c` | `f32` | 4 | 4 |

2. **Compute the offsets, top to bottom.** The first member is at offset 0; each later member is at `roundUp(AlignOfMember, previous offset + previous size)` ✅[^wgsl].
   - `a`: 0.
   - `b`: `roundUp(16, 0 + 4) = 16`. Bytes 4 to 15 are padding.
   - `c`: `roundUp(4, 16 + 12) = 28`. A 4-byte scalar fits in the 4 bytes left after a `vec3<f32>`, as `c: f32` at offset 28 does in the specification's own example ✅[^wgsl].

3. **Compute the struct's alignment and size.** The alignment is the largest member alignment, and the size is `roundUp(AlignOf(S), offset of the last member + its size)` ✅[^wgsl]. Here: alignment 16, size `roundUp(16, 28 + 4) = 32`.

4. **For an array member, use the stride.** The stride (the distance from one element's start to the next) is `roundUp(AlignOf(E), SizeOf(E))`; a fixed-size array's size is N times the stride, and element i sits at i × stride from the array's start ✅[^wgsl]. For `array<vec3<f32>, 8>` that is stride 16 and size 128 ✅[^wgsl], so element i starts at float index 4 × i. In one run on Node.js 24.22.1, filling three such elements this way gave the floats `1,2,3,0,4,5,6,0,7,8,9,0` in 48 bytes ✅[^probe-02].

5. **If the variable is `var<uniform>`, check the three extra rules.** Where the `uniform_buffer_standard_layout` language extension is not supported, an array's stride must be a multiple of 16, and from the start of a member of structure type T to the start of any following member there must be at least `roundUp(16, SizeOf(T))` bytes; breaking either is a shader-creation error ✅[^wgsl]. In the same case, a member whose type is an array or a structure must start at a multiple of `roundUp(16, AlignOf(T))`, the alignment the specification's table requires for those types in the `uniform` address space ✅[^wgsl]. Fix the WGSL, then recompute from step 1:
   - a member right after a nested struct: add `@align(16)`, as in `@align(16) b: f32` ✅[^wgsl];
   - an array of a small type: wrap the element, as in `struct wrapped_f32 { @size(16) elem: f32 }` and `array<wrapped_f32,8>`, which has stride 16 ✅[^wgsl].

   Struct `S` has neither a nested struct nor an array, so it needs no change.

6. **Allocate the bytes and write each value at its offset.** Numeric values in host-shared buffers are little-endian (lowest byte first), and the components of a vector follow each other at steps of the component size ✅[^wgsl]. With only `f32` members, one `Float32Array` over the buffer is enough: byte offset ÷ 4 is the float index.

   ```js
   const data = new ArrayBuffer(32);        // SizeOf(S) from step 3
   const f32 = new Float32Array(data);
   f32[0] = 1.5;                            // a      at byte 0
   f32.set([0.1, 0.2, 0.3], 16 / 4);        // b.xyz  at byte 16
   f32[28 / 4] = 2.5;                       // c      at byte 28
   ```

   Chrome's compute article fills a struct the same way: for `struct Matrix { size : vec2f, numbers: array<f32>, }` it writes `new Float32Array([2, 4, 1, 2, 3, 4, 5, 6, 7, 8])`, the two `size` components first and the `numbers` after them ✅[^chrome-compute].

7. **Create a buffer at least as large as the struct and upload.** The minimum buffer binding size of a variable is computed from its store type (the type of the value the variable holds), and a binding must satisfy it ✅[^webgpu]. For `S` that is 32 bytes: `device.createBuffer({ size: 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST })`, then `device.queue.writeBuffer(buffer, 0, f32)`. If the store type ends in a runtime-sized array `array<E>`, the minimum counts it as `array<E, 1>` ✅[^webgpu], and the shader sees `truncate((binding size − array offset) ÷ stride)` elements ✅[^wgsl].

## Verify
1. **Recompute with a second method.** A calculator that applies steps 2 to 4 to the specification's example struct `B` printed `B offsets=0,16,28,32,40,64,80,152 align=16 size=160` on Node.js 24.22.1 ✅[^probe-01], the same offsets, alignment and size as the comments in the specification's example ✅[^wgsl]. Run your own struct through the same arithmetic and compare with your hand-computed offsets.
2. **Read the members back in a shader.** Write a distinct value into every 4-byte slot and let a compute shader copy each member out. In the lab run, the floats 0 to 7 were written at 4-byte steps into a 32-byte storage buffer bound to `src`, and a shader copied `src.a`, `src.b.x`, `src.b.y`, `src.b.z` and `src.c` to an output array. Expected output, as observed: `0,4,5,6,7`, which puts `b` at byte 16 and `c` at byte 28; the values 1, 2 and 3 fell in the padding ✅[^lab].
3. **Check the size.** Bind a buffer one slot too small and expect a validation error. In the lab run a 20-byte buffer for `src` failed at bind group creation with "Binding size (20) of [Buffer (unlabeled)] is smaller than the minimum binding size (32)." ✅[^lab]

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| The shader runs, no error is reported, but members hold shifted or wrong values | The host wrote the values without the padding the layout requires. A tutorial site (Rank 3) describes it: "You won't get an error, but your shader will likely do the wrong thing because it's looking at bad data." ✅[^wgf-layout] The specification classes a layout disagreement as a dynamic error, a kind that may or may not be detectable ✅[^wgsl] | Recompute offsets with steps 1 to 3 and run Verify 2 |
| Element 1 of an `array<vec3f, N>` reads as the 5th to 7th floats you wrote | The array was packed at 12 bytes per element; the stride is 16. In one run, a packed array `1..9` read with stride 16 gave `5,6,7` for element 1 instead of `4,5,6` ✅[^probe-02] | Write element i at float index 4 × i (step 4) |
| "Binding size … is smaller than the minimum binding size" at bind group creation | The buffer was sized as the sum of the member sizes (20 for `S`) instead of the struct size (32) ✅[^lab] | Size the buffer from step 3 |
| The module fails to compile only when the struct is used in `var<uniform>` | An array stride that is not a multiple of 16, a member too close after a nested struct, or an array or structure member whose offset is not a multiple of 16, where `uniform_buffer_standard_layout` is not supported ✅[^wgsl] | Step 5; or, where the extension is available, detect it with `navigator.gpu.wgslLanguageFeatures` and write `requires uniform_buffer_standard_layout;` at the top of the shader, as the Chrome 144 release notes recommend ✅[^chrome144] |
| Offsets were right until a member was added in the middle | Some later offsets moved. The same tutorial site (Rank 3) calls computing sizes and offsets probably the largest pain point of WebGPU: after such a change "you need to go back to your JavaScript and update all the offsets" ✅[^wgf-layout] | Recompute from step 1; or generate the views from the WGSL source with a library, as that site does with `makeShaderDataDefinitions` and `makeStructuredView` from webgpu-utils ✅[^wgf-layout] |
| A `u32` member holds 0 or a number with its fraction dropped | A typed array was built from another by value. The tutorial's example: `new Uint32Array(new Float32Array([0.8, 0.9, 1.0, 1.1, 1.2]))` produces `0, 0, 1, 1, 1` ✅[^wgf-layout] | Create a second view on the same `ArrayBuffer` and write the integer through it, for example `new Uint32Array(data, 8, 1)` for a `u32` at byte 8, the form the tutorial uses ✅[^wgf-layout] |
| A `bool` member is rejected in a buffer struct | `bool` is not host-shareable ✅[^wgsl] | Declare the member as `u32` |

## Takeaways
- Offsets come from alignment, not from adding sizes: `vec3<f32>` starts on a multiple of 16 and takes 12 bytes.
- The buffer size is the struct size after the final round-up; for `S` it is 32, and 20 is rejected. [rule-candidate]
- An array of `vec3<f32>` uses 4 floats per element.
- A layout mistake on the host is silent; test with distinct values per slot before trusting the output. [rule-candidate]
- For a `var<uniform>` struct, apply the 16-byte rules or detect `uniform_buffer_standard_layout` first.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/` — one run of `lab.mjs` on 2026-12-16: npm package `webgpu` 0.6.2 (Dawn bindings), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on Direct3D 12; probes P4 (member offsets of `struct S`) and P5 (a 20-byte buffer for it). Observations of one implementation on one machine. [^lab]
- `research/webgpu/wgsl-2026-12-16/probes/probe-01.js` — the `probe-01` block of `webgpu/wgsl/wgsl-deep-dive.md`: one run on Node.js 24.22.1 (image `node:24.22.1-alpine`), a layout calculator applied to the specification's example structs. [^probe-01]
- `research/webgpu/wgsl-2026-12-16/probes/probe-02.js` — the `probe-02` block of `webgpu/wgsl/wgsl-deep-dive.md`: one run on Node.js 24.22.1 (image `node:24.22.1-alpine`), the host-side fill of `array<vec3f, 3>` and the misread of a packed array. [^probe-02]
- `webgpu/wgsl/wgsl-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU Shading Language, W3C Candidate Recommendation Draft, 28 November 2026](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: Steps 1–7, Verify 1, the specification rows of Troubleshooting. [^wgsl]
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: Step 7, the minimum buffer binding size. [^webgpu]
- [WebGPU Memory Layout](https://webgpufundamentals.org/webgpu/lessons/webgpu-memory-layout.html) — WebGPU Fundamentals, living. Rank 3. Backs: Troubleshooting, the silent failure, typed-array views, webgpu-utils. [^wgf-layout]
- [Get started with GPU Compute on the web](https://developer.chrome.com/docs/capabilities/web-apis/gpu-compute) — Chrome for Developers, 2019, updated 2025. Rank 4. Backs: Step 6, a struct filled through one `Float32Array`. [^chrome-compute]
- [What's New in WebGPU (Chrome 144)](https://developer.chrome.com/blog/new-in-webgpu-144) — Chrome for Developers, 2026. Rank 4. Backs: Troubleshooting, detecting `uniform_buffer_standard_layout`. [^chrome144]

## Related
- `webgpu/wgsl/types-and-memory-layout.md` — the alignment and size of every type, and the `uniform` constraints in full.
- `webgpu/wgsl/what-the-compiler-rejects.md` — which layout mistakes the compiler reports and which it cannot.
- `webgpu/wgsl/entry-points-and-built-ins.md` — the `@group` and `@binding` attributes of the variable.
- `webgpu/resources-and-pipelines/` — creating the buffer, `minBindingSize`, and the multiple-of-4 rule of `writeBuffer`.
- `webgpu/compute-and-performance/` — upload paths and reading results back.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `floating-point/binary-formats.md` — the bytes of an `f32`.
- `rust/unsafe/memory-layout-and-repr.md` — the same alignment and padding ideas for a host written in Rust or C.
