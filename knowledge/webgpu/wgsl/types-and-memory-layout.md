---
schema: knowledge-doc/v1
type: reference
topic: webgpu/wgsl
status: verified
applies-to: ["WGSL W3C Candidate Recommendation Draft, 28 November 2026", "WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "Chrome 144 (uniform_buffer_standard_layout)", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, wgsl, types, memory-layout, alignment, stride, uniform-buffer, storage-buffer, address-space, atomics]
derived-from: [webgpu/wgsl/wgsl-deep-dive.md]
ranked-sources: true
---

# WGSL types and memory layout

## Summary
**TL;DR:** A lookup of the type families of the WebGPU Shading Language (WGSL), the alignment and size of every host-shareable type, the formulas for member offsets and array strides, the `@align` and `@size` attributes, the extra rules of the `uniform` address space, and which types may live in which address space. The value to remember: `vec3<f32>` has alignment 16 and size 12.
**Use this when:** you need the byte offset of a struct member, the stride of an array, or the size of a buffer; the compiler rejects a type in a `var<uniform>` or `var<storage>` declaration; you must decide whether a type can go in a buffer at all.
**Not this doc:** the steps for filling an `ArrayBuffer` → `webgpu/wgsl/lay-out-a-buffer-for-a-wgsl-struct.md`; why the compiler rejects a shader and when → `webgpu/wgsl/what-the-compiler-rejects.md`; stages and built-in values → `webgpu/wgsl/entry-points-and-built-ins.md`; buffer usage flags and bind groups → `webgpu/resources-and-pipelines/`.

## Scope
Covers the types and layout rules of WGSL as written in the W3C (World Wide Web Consortium) Candidate Recommendation Draft of 28 November 2026 ✅[^wgsl], plus the one rule of the WebGPU draft of 16 November 2026 that turns a store type into a minimum buffer size ✅[^webgpu]. Not covered: texture and sampler types, pointer and reference rules beyond naming them, the `buffer_view` functions, and the bit patterns of floating-point numbers (see `floating-point/binary-formats.md`).

Terms the tables use:

- **Host** and **host-shareable.** The host is the program that drives the GPU (graphics processing unit), here JavaScript. A host-shareable type is one whose bytes can cross between host and GPU without translation, like a form both offices fill in the same boxes. Example: `f32` and `vec3<f32>` are host-shareable, `bool` is not.
- **Alignment, size, padding.** The alignment of a type is the number its starting byte address has to be a multiple of; the size is the bytes reserved for it; padding is the unused bytes in between. Picture a car park whose bays start only at fixed lines: a 12-byte `vec3<f32>` still has to start on a 16-byte line. Example: after a `vec2<f32>` at offset 0 (8 bytes), a `vec3<f32>` starts at offset 16, leaving 8 bytes of padding.
- **Stride.** The distance in bytes from the start of one array element to the start of the next, like the spacing of fence posts, which is wider than a post. Example: `array<vec3<f32>, 8>` has stride 16.
- **Address space, store type, access mode.** An address space is the kind of memory a variable lives in, like the department a file is kept in; the store type is the type of the value kept there; the access mode says whether it may be read, written or both. Example: `var<storage, read_write> particles: array<vec4<f32>>;` is in the `storage` address space, has the store type `array<vec4<f32>>` and the access mode `read_write`.
- **Const-expression, override-expression.** An expression evaluated when the shader module is created, or when a pipeline is created from it: a price printed on the menu against one each restaurant sets. Example: `2 * 4`, and `2 * n` with `override n: u32;`.
- **Language extension, enable-extension.** Optional parts of the language. A language extension is available whenever the implementation supports it; an enable-extension must also be requested with an `enable` directive at the top of the shader. Example: `uniform_buffer_standard_layout` is a language extension, `f16` an enable-extension.
- **Shader-creation error, pipeline-creation error.** An error reported when the shader module is created, or only when a pipeline is created from it; see `webgpu/wgsl/what-the-compiler-rejects.md`.

## Catalog

### Type families
| Family | Members | Rule |
|---|---|---|
| Plain types | scalar, atomic and composite types | — ✅[^wgsl] |
| Scalar | `bool`, AbstractInt, AbstractFloat, `i32`, `u32`, `f32`, `f16` | `i32` and `u32` are 32-bit signed and unsigned integers ✅[^wgsl] |
| Floating point | `f32`, `f16` | `f32` is the IEEE-754 (the Institute of Electrical and Electronics Engineers floating-point standard) binary32 format and `f16` the binary16 format; using `f16` without the `enable f16;` directive is a shader-creation error ✅[^wgsl] |
| Abstract numeric | AbstractInt, AbstractFloat | Cannot be spelled in source; used only by type checking. AbstractInt holds the integers of 64-bit two's complement, AbstractFloat the finite binary64 values. A type is concrete if it is not abstract ✅[^wgsl] |
| Vector | `vecN<T>` | N must be in {2, 3, 4}; T must be a scalar type ✅[^wgsl] |
| Matrix | `matCxR<T>` | C columns and R rows, both in {2, 3, 4}; T must be `f32`, `f16` or AbstractFloat ✅[^wgsl] |
| Atomic | `atomic<T>`, `atomic<vec2<u32>>` | T must be `u32` or `i32`; `atomic<vec2<u32>>` denotes an unsigned 64-bit integer and is enabled by the `atomic_vec2u_min_max` extension ✅[^wgsl] |
| Fixed-size array | `array<E,N>` | N is the element count ✅[^wgsl] |
| Runtime-sized array | `array<E>` | May only appear in specific contexts; its element count is determined by the size of the buffer binding of its storage buffer variable ✅[^wgsl] |
| Array element type | — | Must be a scalar, vector, matrix or atomic type, or an array or structure type with a creation-fixed footprint ✅[^wgsl] |
| Structure | `struct` | A named grouping of named member values. Every implementation supports at least 1023 members in a structure and a composite nesting depth of 15; a shader beyond these limits may be rejected ✅[^wgsl] |
| Composite | vector, matrix, array, structure | — ✅[^wgsl] |
| Buffer | `buffer<N>`, `buffer` | A fixed-size buffer of N bytes (N must be an override-expression) and a runtime-sized buffer; both require the `buffer_view` language feature ✅[^wgsl] |
| Memory views (references and pointers to a variable's memory) | `ref<…>`, `ptr<…>` | Reference types must not appear in source text; pointer types may ✅[^wgsl] |

### Type properties
| Property | A type has it when |
|---|---|
| constructible | It is a scalar, vector or matrix; a fixed-size array with a creation-fixed footprint and a constructible element; or a structure whose members are all constructible ✅[^wgsl] |
| not constructible | Atomic types, runtime-sized arrays, and composite types that contain them (note) ✅[^wgsl] |
| creation-fixed footprint | The size of its concretization is fully determined at shader creation time ✅[^wgsl] |
| fixed footprint | Its size is fully determined at pipeline creation time ✅[^wgsl] |
| storable | It is a concrete plain type, a texture type, a sampler type or a buffer type (note) ✅[^wgsl] |
| host-shareable | It is concrete and one of: numeric scalar, numeric vector, matrix, atomic, fixed-size array with a creation-fixed footprint and a host-shareable element, runtime-sized array of a host-shareable element, structure whose members are all host-shareable, buffer type ✅[^wgsl] |

### Alignment and size of scalars, vectors and atomics
All values are bytes. "Array stride" is `roundUp(align, size)` worked out from the two columns before it, the stride the type has as an array element.

| Type | Align | Size | Array stride |
|---|---|---|---|
| `i32`, `u32`, `f32` | 4 | 4 | 4 ✅[^wgsl] |
| `f16` | 2 | 2 | 2 ✅[^wgsl] |
| `bool` (not host-shareable) | 4 | 4 | — ✅[^wgsl] |
| `atomic<T>` | 4 | 4 | 4 ✅[^wgsl] |
| `vec2<T>`, T is `bool`, `i32`, `u32` or `f32` | 8 | 8 | 8 ✅[^wgsl] |
| `vec2<f16>` | 4 | 4 | 4 ✅[^wgsl] |
| `vec3<T>`, T is `bool`, `i32`, `u32` or `f32` | 16 | 12 | 16 ✅[^wgsl] |
| `vec3<f16>` | 8 | 6 | 8 ✅[^wgsl] |
| `vec4<T>`, T is `bool`, `i32`, `u32` or `f32` | 16 | 16 | 16 ✅[^wgsl] |
| `vec4<f16>` | 8 | 8 | 8 ✅[^wgsl] |

### Alignment and size of matrices
General form: a `matCxR` has the alignment of `vecR` and the size of `array<vecR, C>` ✅[^wgsl].

| Matrix | `f32`: align | `f32`: size | `f16`: align | `f16`: size |
|---|---|---|---|---|
| `mat2x2` | 8 | 16 | 4 | 8 ✅[^wgsl] |
| `mat3x2` | 8 | 24 | 4 | 12 ✅[^wgsl] |
| `mat4x2` | 8 | 32 | 4 | 16 ✅[^wgsl] |
| `mat2x3` | 16 | 32 | 8 | 16 ✅[^wgsl] |
| `mat3x3` | 16 | 48 | 8 | 24 ✅[^wgsl] |
| `mat4x3` | 16 | 64 | 8 | 32 ✅[^wgsl] |
| `mat2x4` | 16 | 32 | 8 | 16 ✅[^wgsl] |
| `mat3x4` | 16 | 48 | 8 | 24 ✅[^wgsl] |
| `mat4x4` | 16 | 64 | 8 | 32 ✅[^wgsl] |

### Layout formulas
| Quantity | Formula | Example |
|---|---|---|
| `roundUp(k, n)` | `⌈n ÷ k⌉ × k`, for positive integers k and n | `roundUp(16, 12) = 16` ✅[^wgsl] |
| Alignment of a type | Must evenly divide the byte address where a value of the type starts; always a power of two (note) | A `vec4<f32>` starts at 0, 16, 32, … ✅[^wgsl] |
| Size of a type or member | The contiguous bytes reserved for it in host-shareable memory; may include padding at the end | A struct whose last member ends at byte 20, with alignment 8, has size 24: 4 bytes of padding at the end ✅[^wgsl] |
| `SizeOfMember(S, i)` | k if the member has `@size(k)`, else the size of its type | `@size(16) x: f32` has size 16 ✅[^wgsl] |
| `AlignOfMember(S, i)` | k if the member has `@align(k)`, else the alignment of its type | `@align(16) b: f32` has alignment 16 ✅[^wgsl] |
| Offset of the first member | 0 | — ✅[^wgsl] |
| Offset of member i > 1 | `roundUp(AlignOfMember(S, i), OffsetOfMember(S, i-1) + SizeOfMember(S, i-1))` | After `a: vec2<f32>` (offset 0, size 8), `b: vec3<f32>` is at `roundUp(16, 8) = 16` ✅[^wgsl] |
| `AlignOf(struct S)` | The largest member alignment | A struct of `f32` and `vec3<f32>` members has alignment 16 ✅[^wgsl] |
| `SizeOf(struct S)` | `roundUp(AlignOf(S), justPastLastMember)`, with `justPastLastMember` the last member's offset plus its size | Members ending at byte 156 in a struct of alignment 16 give size 160 ✅[^wgsl] |
| `StrideOf(array<E, N>)`, `StrideOf(array<E>)` | `roundUp(AlignOf(E), SizeOf(E))` | `array<vec3<f32>, 8>`: stride 16 ✅[^wgsl] |
| `AlignOf(array<E, N>)`, `SizeOf(array<E, N>)` | `AlignOf(E)`; `N × roundUp(AlignOf(E), SizeOf(E))` | `array<vec3<f32>, 8>`: alignment 16, size 128 ✅[^wgsl] |
| Element count of a runtime-sized array | `truncate((EBBS − array_offset) ÷ array_stride)`: EBBS is the effective buffer binding size, `array_offset` the array's byte offset in the store type (0 when the store type is the array itself) | `var<storage> directions: array<vec3<f32>>;` bound to B bytes holds `floor(B / 16)` elements ✅[^wgsl] |
| Vector component | `x` at offset k, `y` at k + `SizeOf(T)`, `z` (if N ≥ 3) at k + 2 × `SizeOf(T)`, `w` (if N ≥ 4) at k + 3 × `SizeOf(T)` | A `vec3<f32>` at 16 has `z` at 24 ✅[^wgsl] |
| Matrix column | Column vector i at offset k + i × `AlignOf(vecR<T>)` (column-major: stored column after column) | Column 1 of a `mat3x3<f32>` at 0 starts at 16 ✅[^wgsl] |
| Array element | Element i at offset k + i × `StrideOf(A)` | Element 2 of `array<vec3<f32>, 8>` at 0 starts at 32 ✅[^wgsl] |
| Byte order | Numeric values in host-shared buffers are stored in little-endian format: lowest byte first (note) | The `u32` 1 is the bytes `01 00 00 00` ✅[^wgsl] |
| Same in every address space | The data appear identically regardless of the address space | — ✅[^wgsl] |

### Layout attributes
| Attribute | Applies to | Parameter | Further rule |
|---|---|---|---|
| `@align(n)` | Must only be applied to a member of a structure type | A const-expression that resolves to `i32` or `u32`; positive; a power of 2 | When the structure can be the store type of a variable in an address space AS that is not `uniform`, n must be a multiple of `RequiredAlignOf(T, AS)` ✅[^wgsl] |
| `@size(n)` | Must only be applied to a member of a structure type; the member's type must have a creation-fixed footprint | A const-expression that resolves to `i32` or `u32`; positive | `SizeOf(T) ≤ n`: at least the byte-size of the member's type ✅[^wgsl] |

### Layout constraints by address space
`RequiredAlignOf(S, C)` is the offset alignment a value of type S needs in address space C. All address spaces except `uniform` have the constraints of `storage` ✅[^wgsl].

| Type S | `uniform_buffer_standard_layout` supported, or C is not `uniform` | Not supported and C is `uniform` |
|---|---|---|
| `bool`, `i32`, `u32`, `f32`, `f16`, `atomic<T>`, `vecN<T>`, `matCxR<T>` | `AlignOf(S)` | `AlignOf(S)` ✅[^wgsl] |
| `array<T, N>` | `AlignOf(S)` | `roundUp(16, AlignOf(S))` ✅[^wgsl] |
| `array<T>` | `AlignOf(S)`; disallowed if C is `uniform` except as the result of a `buffer_view` built-in function | `roundUp(16, AlignOf(S))`; disallowed except as the result of a `buffer_view` built-in function ✅[^wgsl] |
| `struct S` | `AlignOf(S)` | `roundUp(16, AlignOf(S))` ✅[^wgsl] |

| Constraint | Applies | Rule |
|---|---|---|
| Member offset | every address space | A member of type T must have an offset that is a multiple of `RequiredAlignOf(T, C)` ✅[^wgsl] |
| Array stride | every address space | Must be a positive multiple of `RequiredAlignOf(T, C)` of the element type ✅[^wgsl] |
| Array stride in `uniform` | when `uniform_buffer_standard_layout` is not supported | `StrideOf(array<T,N>)` must be a multiple of 16 ✅[^wgsl] |
| Space after a struct-typed member in `uniform` | when `uniform_buffer_standard_layout` is not supported | From the start of a member of structure type S to the start of any following member: at least `roundUp(16, SizeOf(S))` bytes ✅[^wgsl] |
| Reach | every address space | All structure and array types a variable references, directly or indirectly, must obey its address space's constraints ✅[^wgsl] |
| Violation | every address space | A shader-creation error ✅[^wgsl] |
| `uniform_buffer_standard_layout` | language extension | Lets buffers in `uniform` use the same layout constraints as the other address spaces ✅[^wgsl] |

### Address spaces
| Address space | Shared among | Default access mode | Store type must be | Declared in |
|---|---|---|---|---|
| `function` | the same invocation only | `read_write` | concrete constructible | function scope ✅[^wgsl] |
| `private` | the same invocation only | `read_write` | concrete constructible | module scope ✅[^wgsl] |
| `workgroup` | invocations in the same compute shader workgroup | `read_write` | a concrete plain type with a fixed footprint, or a fixed-size buffer | module scope ✅[^wgsl] |
| `uniform` | invocations in the same shader stage | `read` | a host-shareable constructible type or a fixed-size buffer type | module scope ✅[^wgsl] |
| `storage` | invocations in the same shader stage | `read` | a host-shareable type | module scope ✅[^wgsl] |
| `immediate` | invocations in the same shader stage | `read` | a host-shareable constructible type, excluding arrays and structures that contain array members | module scope ✅[^wgsl] |
| `handle` | invocations in the same shader stage | `read` | a texture or a sampler | module scope ✅[^wgsl] |

| Rule | Detail |
|---|---|
| Access modes | `read`, `write` and `read_write`. `storage` supports `read` and `read_write`; each other address space supports only one ✅[^wgsl] |
| Writing the access mode | Optional for `storage`, where it defaults to `read`; must not be written for other address spaces ✅[^wgsl] |
| Writing the address space | Must be specified for all except `handle` and `function`; `handle` must not be specified ✅[^wgsl] |
| Initializer | Optional for `private` and `function` variables only; a `private` initializer must be a const-expression or an override-expression ✅[^wgsl] |
| `uniform` and `storage` variables | Must also satisfy the address space layout constraints above ✅[^wgsl] |
| `immediate` variables | Each entry point must statically access at most one; the address space is enabled by the `immediate_address_space` language extension ✅[^wgsl] |

### Where a type may live
| Type or variable | Rule |
|---|---|
| `bool` | Not host-shareable, so it cannot be the store type, or a member of the store type, of a uniform or storage buffer variable, whose store type must be host-shareable ✅[^wgsl] |
| `atomic<T>` | May only be instantiated by `workgroup` variables or by storage buffer variables with `read_write` access ✅[^wgsl] |
| `atomic<vec2<u32>>` | A store type that is or contains it must be in the `storage` address space ✅[^wgsl] |
| Runtime-sized array inside a larger type | May only be the last member of a structure, which itself cannot be part of an enclosing array or structure ✅[^wgsl] |
| Runtime-sized array as a value | An expression must not evaluate to a runtime-sized array type ✅[^wgsl] |
| Array sized by an overridable constant | Only valid as a memory view in the `workgroup` address space, which includes the store type of a `workgroup` variable (note) ✅[^wgsl] |
| Element count N of `array<E,N>` | Must be an override-expression that evaluates to a concrete integer scalar; N not greater than zero is a shader-creation error if N is a const-expression, otherwise a pipeline-creation error ✅[^wgsl] |
| Storage buffer with an access mode other than `read` | Cannot be statically accessed in a vertex shader stage ✅[^wgsl] |
| `workgroup` variable | Can only be statically accessed in a compute shader stage ✅[^wgsl] |

### From store type to buffer size
| Item | Rule |
|---|---|
| Minimum buffer binding size of a variable | Computed from its store type T, except when T is a runtime-sized buffer; a runtime-sized array `array<E>` in T is replaced by `array<E, 1>` ✅[^webgpu] |
| `minBindingSize` in a bind group layout | Defaults to 0. Bindings are always validated against it in `createBindGroup()`. If it is not 0, pipeline creation checks it is ≥ the variable's minimum buffer binding size; if it is 0, draw and dispatch commands validate each binding against that size ✅[^webgpu] |

## Lookup notes
- **`vec3<f32>` is the row that surprises.** Its size is 12 but its alignment is 16, so an array of them has stride 16 and `array<vec3<f32>, 8>` takes 128 bytes ✅[^wgsl]. A tutorial site (Rank 3) describes the effect as each `vec3<f32>`, in a matrix or an array, ending up with an extra space ✅[^wgf-layout]. A 4-byte scalar can use that space when it follows a `vec3<f32>` as a struct member: in the specification's example `c: f32` sits at offset 28, right after `b: vec3<f32>` at offset 16 ✅[^wgsl].
- **One observed run.** In a lab run (Dawn, a WebGPU implementation, through the npm package `webgpu` 0.6.2, Node.js 24.22.1, Direct3D 12), a storage buffer for `struct S { a: f32, b: vec3f, c: f32 }` was filled with the floats 0 to 7 at 4-byte steps, and the shader read `a` = 0, `b` = (4, 5, 6) and `c` = 7: `b` at byte 16, `c` at byte 28. Binding a 20-byte buffer to the same variable failed at bind group creation with a message naming a minimum binding size of 32 ✅[^lab]. The procedure is in `webgpu/wgsl/lay-out-a-buffer-for-a-wgsl-struct.md`.
- **A wrong host-side offset is not a compile error.** Buffer data are shared without reformatting, so the specification makes it a dynamic error (one that happens while the shader runs) when producers and consumers of a buffer disagree on the layout ✅[^wgsl]. The same tutorial site (Rank 3) reports what that looks like: "You won't get an error, but your shader will likely do the wrong thing because it's looking at bad data." ✅[^wgf-layout]
- **`uniform` equals `storage` only with the extension.** The Chrome 144 release notes (7 January 2026) describe `uniform_buffer_standard_layout` as removing the 16-byte alignment on array elements and the padding of nested structure offsets to a multiple of 16, say it can be feature-detected through `navigator.gpu.wgslLanguageFeatures`, and recommend a `requires uniform_buffer_standard_layout;` directive to signal the potential for non-portability ✅[^chrome144]. Without it, the specification's own examples apply: `struct { a: S, b: f32 }` with `struct S { x: f32 }` is invalid in `uniform` until `b` carries `@align(16)`, and `array<f32,8>` (stride 4) is invalid until the element is wrapped in a struct with `@size(16) elem: f32` ✅[^wgsl]. The specification notes that these two techniques can mechanically transform a GLSL (OpenGL Shading Language) buffer with `std140` layout (a GLSL buffer layout) to WGSL ✅[^wgsl].
- **`@size` and `@align` change every later offset.** In the specification's example, `@size(16)` on the last `f32` of a struct grows it from size 24 to 32, and `@align(16)` on a member of that struct type moves it from offset 40 to 48 ✅[^wgsl].
- **`bool` has a size but no layout.** The table gives `bool` 4 bytes, yet the specification does not specify its internal layout and it is not host-shareable ✅[^wgsl]. Store a flag as `u32` in a buffer.
- **`atomic_vec2u_min_max` is listed twice.** The WGSL draft names it both in the enable-extensions table, with the feature name `"atomic-vec2u-min-max"`, and among the language extensions ✅[^wgsl]. The WebGPU draft lists `atomic_vec2u_min_max` as a new WGSL extension of the `"atomic-vec2u-min-max"` feature ✅[^webgpu].
- **`arrayLength` gives the runtime count.** A shader can read the element count of a runtime-sized array with the `arrayLength` built-in function ✅[^wgsl].

## Takeaways
- Read alignment and size as two separate numbers; `vec3<f32>` is 16 and 12, and an array of it has stride 16.
- Compute every member offset with `roundUp(align, previous offset + previous size)` and the struct size with `roundUp(struct align, end of last member)`. [rule-candidate]
- In a `uniform` buffer, give arrays a stride that is a multiple of 16 and start the member after a nested struct at least `roundUp(16, SizeOf(S))` bytes later, unless `uniform_buffer_standard_layout` is detected. [rule-candidate]
- Keep `bool` out of buffers and atomics in `workgroup` variables or `read_write` storage buffers.
- A layout the compiler rejects is a shader-creation error; a host-side offset mistake is silent.

## Verification status
- Verified: 111 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/` — one run of `lab.mjs` on 2026-12-16: npm package `webgpu` 0.6.2 (Dawn bindings), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on Direct3D 12; probes P4 (member offsets of a struct with a `vec3f`) and P5 (a 20-byte buffer for it). Observations of one implementation on one machine. [^lab]
- `webgpu/wgsl/wgsl-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU Shading Language, W3C Candidate Recommendation Draft, 28 November 2026](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: every Catalog table except the last, Lookup notes. [^wgsl]
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: From store type to buffer size, the `atomic_vec2u_min_max` note. [^webgpu]
- [WebGPU Memory Layout](https://webgpufundamentals.org/webgpu/lessons/webgpu-memory-layout.html) — WebGPU Fundamentals, living. Rank 3. Backs: Lookup notes, the `vec3<f32>` extra space and the silent failure. [^wgf-layout]
- [What's New in WebGPU (Chrome 144)](https://developer.chrome.com/blog/new-in-webgpu-144) — Chrome for Developers, 2026. Rank 4. Backs: Lookup notes, `uniform_buffer_standard_layout` in Chrome. [^chrome144]

## Related
- `webgpu/wgsl/lay-out-a-buffer-for-a-wgsl-struct.md` — the steps for computing offsets and filling an `ArrayBuffer`.
- `webgpu/wgsl/what-the-compiler-rejects.md` — when a layout or type error is reported, and what happens at run time.
- `webgpu/wgsl/entry-points-and-built-ins.md` — stages, built-in values and built-in functions.
- `webgpu/resources-and-pipelines/` — buffers, usage flags, bind group layouts and `minBindingSize`.
- `webgpu/compute-and-performance/` — writing and reading buffers from JavaScript.
- `webgpu/model/` — features and limits that gate extensions such as `f16`.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `floating-point/binary-formats.md` — the binary32 and binary16 formats behind `f32` and `f16`.
- `rust/unsafe/memory-layout-and-repr.md` — size, alignment and padding on the host side (`repr(C)`), for matching these structs from Rust or C.
