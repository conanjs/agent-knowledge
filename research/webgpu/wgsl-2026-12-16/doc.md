---
schema: deep-dive/v1
topic: webgpu
status: verified
last-verified: 2026-12-16
applies-to: ["WGSL, W3C Candidate Recommendation Draft of 2026-11-28", "WebGPU, W3C Candidate Recommendation Draft of 2026-11-16"]
last-updated: 2026-12-16
synthesized-into: []
tags: [webgpu, wgsl, shaders, memory-layout, alignment, uniformity, gpu]
ranked-sources: true
---

# WGSL, the WebGPU Shading Language: types, memory layout, entry points and errors

## Summary

**TL;DR:** WGSL is the language of WebGPU shaders; this dive follows the W3C Candidate Recommendation Draft of 28 November 2026 ✅[^wgsl]. Its strict type system converts only abstract (literal) values implicitly, its buffer layout puts a `vec3<f32>` at a 16-byte alignment with a 12-byte size, and it reports errors at three moments: when the shader module is created, when a pipeline is created, and while the shader runs.
**Use this when:** writing or reviewing a WGSL shader, laying out the bytes of a uniform or storage buffer on the host, deciding between `const`, `override`, `let` and `var`, or reading why the compiler rejected a shader.
**Depth:** type families and type properties, address spaces and access modes, the layout algorithm (alignment, size, stride, offsets, `@align`, `@size`) and the extra rules of the `uniform` address space, automatic conversion of abstract types, entry points and built-in values, built-in function categories, the shader-creation / pipeline-creation / dynamic error split, what happens on out-of-bounds access and division by zero, uniformity analysis and its diagnostics, and the common misconceptions. The JavaScript API objects are covered only where compile messages and pipeline constants surface.

## 1. Mental model

### The problem

A GPU runs the same small program on many invocations at once, and the host (JavaScript) hands it raw bytes. Two things must line up: the program must be valid for every GPU that WebGPU targets, and the bytes the host writes must sit exactly where the shader expects them.

A **shader** is the portion of a WGSL program that executes one shader stage in a pipeline: an entry point function plus the transitive closure of all the functions it calls, user-defined and built-in. A WGSL program is a single module: a sequence of optional directives followed by module-scope declarations and assertions ✅[^wgsl].

### The thesis: check early, at the earliest moment that knows enough

The spec names four events in a program's life: shader module creation (the WebGPU `createShaderModule()` method, which receives the source text), pipeline creation (`createComputePipeline()` or `createRenderPipeline()`), shader execution start (a draw or dispatch command begins executing the pipeline), and shader execution end ✅[^wgsl]. Each requirement will be checked at the earliest opportunity: a requirement detectable at shader-creation time gives a shader-creation error; one detectable only at pipeline-creation time gives a pipeline-creation error. A dynamic error is one that occurs during shader execution, and it may or may not be detectable.

The same three moments fix values: a `const` declaration is fixed at shader-creation time, an `override` declaration at pipeline-creation time, and a `let` declaration each time it is executed ✅[^wgsl].

### Analogy

Think of a building project. Shader-module creation is the architect's review of the blueprint: anything wrong on paper is rejected there. Pipeline creation is the permit for one specific site: the site's measurements (the `override` values) are now known, so the rules that depend on them are checked. Execution is living in the house: some faults (a door left open, a data race) cannot be seen in advance, and the spec only bounds what may happen. For memory layout, picture a car park whose bays start only at multiples of a fixed width: a 12-byte `vec3<f32>` still has to start on a 16-byte bay line.

### Scope

In scope: the WGSL language as the 28 November 2026 draft defines it. Out of scope: the WebGPU JavaScript objects (`GPUDevice`, pipelines, bind-group layouts) beyond where WGSL results surface, compute dispatch performance, browser support, and IEEE 754 itself (see Related). The WebGPU API draft used for the API-side names is the Candidate Recommendation Draft of 16 November 2026 ✅[^webgpu].

## 2. Concept architecture

### Types

- **Plain types** are scalar types, atomic types and composite types. The scalar types are `bool`, AbstractInt, AbstractFloat, `i32`, `u32`, `f32` and `f16`; the composite types are vector, matrix, array and structure types ✅[^wgsl].
- **Vectors and matrices:** `vecN<T>` has N in {2, 3, 4} components of a scalar type T; `matCxR<T>` has C columns and R rows, both in {2, 3, 4}, with T being `f32`, `f16` or AbstractFloat, and can be viewed as C column vectors of type `vecR<T>` ✅[^wgsl].
- **Arrays:** `array<E,N>` is a fixed-size array whose N is its element count; `array<E>` is a runtime-sized array, which may only appear in specific contexts and whose element count comes from the size of the buffer binding of its storage buffer variable ✅[^wgsl].
- **Atomics:** `atomic<T>` with T `u32` or `i32`, plus `atomic<vec2<u32>>`, a 64-bit unsigned value enabled by the `atomic_vec2u_min_max` extension ✅[^wgsl].
- **Abstract numeric types:** AbstractInt (integers representable in 64-bit two's complement) and AbstractFloat (finite IEEE-754 binary64 values) cannot be spelled in source and are used only by type checking; a numeric literal without a suffix has an abstract type, and a type is concrete if it is not abstract ✅[^wgsl]. Analogy: an abstract literal is an unpainted part that takes the colour of whatever it is fitted to. Example: in `var x: f32 = 1;` the literal `1` starts as AbstractInt and becomes an `f32`.

### Type properties

These properties decide where a type may be used:

| Property | Meaning in the spec |
|---|---|
| constructible | a scalar, vector or matrix; a fixed-size array with creation-fixed footprint and a constructible element; a structure whose members are all constructible. Atomic types, runtime-sized arrays and composites containing them are not constructible |
| creation-fixed footprint / fixed footprint | the size is fully determined at shader creation / at pipeline creation |
| storable | the concrete plain types, plus texture, sampler and buffer types |
| host-shareable | concrete and one of: numeric scalar, numeric vector, matrix, atomic, fixed-size array with creation-fixed footprint and host-shareable element, runtime-sized array of a host-shareable element, structure whose members are all host-shareable, buffer type |

The table follows the spec's definitions ✅[^wgsl].

**Memory views** are typed by reference types `ref<AS,T,AM>` and pointer types `ptr<AS,T,AM>` (address space, store type, access mode); in source text reference types must not appear while pointer types may ✅[^wgsl].

### Address spaces and access modes

| Address space | Sharing among invocations | Default access mode | Notes |
|---|---|---|---|
| `function` | same invocation only | read_write | |
| `private` | same invocation only | read_write | |
| `workgroup` | invocations in the same compute shader workgroup | read_write | the element count of an outermost array may be a pipeline-overridable constant |
| `uniform` | invocations in the same shader stage | read | for uniform buffer variables |
| `storage` | invocations in the same shader stage | read | for storage buffer variables |
| `immediate` | invocations in the same shader stage | read | for immediate data variables; each entry point can statically access at most one |
| `handle` | invocations in the same shader stage | read | for sampler and texture variables |

The rows follow the spec's address-space table; `storage` supports both read and read_write access modes, and each other address space supports only one ✅[^wgsl].

### Entry points and the shader interface

- WGSL has three shader stages: compute, vertex and fragment. An entry point is a user-defined function that does the work of one stage, marked by `@vertex`, `@fragment` or `@compute`. Besides the stage attribute, an entry point may carry `@workgroup_size` and `@subgroup_size` ✅[^wgsl].
- An entry point's formal parameters are the stage's inputs and its return type gives the stage's outputs; `@builtin` marks a built-in value and may only be applied to an entry point parameter, an entry point return type or a structure member ✅[^wgsl].
- **Resources** are uniform buffers, storage buffers, texture resources and sampler resources; every resource variable must be declared with both `@group` and `@binding`, while immediate data variables use neither ✅[^wgsl].

### Extensions: `enable` and `requires`

- An **enable-extension** is available only if the implementation supports it, the shader requests it with an `enable` directive, and the matching WebGPU `GPUFeatureName` was required when the `GPUDevice` was created. The draft's enable-extensions table names seven: `f16`, `clip_distances`, `dual_source_blending`, `subgroups`, `primitive_index`, `subgroup_size_control` and `atomic_vec2u_min_max` (`GPUFeatureName` `"atomic-vec2u-min-max"`; section 6 covers its second listing) ✅[^wgsl].
- A **language extension** is automatically available when the implementation supports it; `wgslLanguageFeatures` on the WebGPU GPU object lists the supported ones, and a `requires` directive documents their use without changing functionality, with a shader-creation error if one is not supported. The names include `uniform_buffer_standard_layout`, `pointer_composite_access`, `unrestricted_pointer_parameters`, `texture_and_sampler_let`, `linear_indexing`, `immediate_address_space`, `buffer_view` and `swizzle_assignment` ✅[^wgsl].

### Diagnostics

A diagnostic's severity is, from greatest to least, `error`, `warning`, `info` or `off`; `error` corresponds to a shader-creation or pipeline-creation error and `off` disables the diagnostic. The two standard filterable triggering rules are `derivative_uniformity` and `subgroup_uniformity`. A diagnostic filter has an affected range, a new severity and a triggering rule; a range filter is a `@diagnostic` attribute at the start of the range, and a global filter is the same text without the `@` and with a semicolon, written as a directive ✅[^wgsl].

## 3. How it works

### 3.1 Memory layout, step by step

1. **Round up and align.** For positive integers, `roundUp(k, n) = ⌈n ÷ k⌉ × k` (so `roundUp(16, 12) = 16`); a type's alignment must evenly divide the byte address where a value of that type starts, and every alignment is a power of two ✅[^wgsl].
2. **Place the members.** A member's size is k if it has `@size(k)`, else the size of its type, and its alignment is k if it has `@align(k)`, else the alignment of its type. The first member is at offset 0; each later member is at `roundUp(AlignOfMember(S, i), OffsetOfMember(S, i-1) + SizeOfMember(S, i-1))`, the lowest offset that satisfies its alignment without overlapping the previous member ✅[^wgsl].
3. **Close the structure and the arrays.** A structure's alignment is the largest member alignment and its size is `roundUp(AlignOf(S), justPastLastMember)`. An array has its element's alignment and an element stride of `roundUp(AlignOf(E), SizeOf(E))`, fixed-size or runtime-sized; a fixed-size array's size is N × stride, and a runtime-sized array has `truncate((EBBS − array_offset) ÷ stride)` elements, where EBBS is the effective buffer binding size and `array_offset` is the array's byte offset within the variable's store type (zero when the store type is the array itself, which gives `floor(B / stride)`) ✅[^wgsl].
4. **Matrices and bytes.** `matCxR` is column-major, with the alignment of `vecR` and the size of `array<vecR, C>`; column i is placed at byte offset `k + i × AlignOf(vecR<T>)`, and numeric values in host-shared buffers are stored in little-endian format ✅[^wgsl].
5. **Check the address space.** All address spaces except `uniform` have the constraints of `storage`; all structure and array types reached from a variable must obey its address space's constraints, every member offset must be a multiple of `RequiredAlignOf(T, C)` and every array stride a positive multiple of it, and a violation is a shader-creation error ✅[^wgsl]. Section 5.2 gives the `uniform` values.

### 3.2 Types and conversions

WGSL has very limited implicit conversions: it only converts implicitly from abstract types and buffer pointers passed as call arguments; converting from one concrete numeric or boolean type to another requires an explicit conversion, a value constructor or a reinterpretation of bits ✅[^wgsl].

The `ConversionRank` function ranks each automatic conversion: lower is preferred, a conversion is feasible only when its rank is finite, and feasible conversions are value-preserving within the limits of floating-point evaluation. The **concretization** of an abstract type is the concrete, non-reference, non-swizzle type with the lowest finite rank; because conversion to `f32` is always preferred over `f16`, automatic conversion only produces `f16` when the `f16` extension is enabled ✅[^wgsl].

### 3.3 Which errors happen when

A const-expression may only use identifiers that resolve to const-declarations, const-functions, type aliases and structure names. Override-expressions that are not const-expressions are validated and evaluated only during pipeline creation, after the API-provided values are substituted; an `override` whose value the API supplies does not have its initializer evaluated ✅[^wgsl].

Pipeline-creation errors are only triggered for code present in the shader of the entry point being compiled for the `GPUProgrammableStage`. Where errors surface: at shader-module creation the diagnostics populate `GPUCompilationInfo.messages`; during pipeline creation, error diagnostics cause a WebGPU validation failure of the `GPUProgrammableStage` ✅[^wgsl].

### 3.4 Out-of-bounds access at run time

Accessing an invalid memory reference is an out-of-bounds access; an implementation will not perform it as written, and executing it generates a dynamic error. Possible outcomes include, but are not limited to: a trap (the shader invocation immediately terminates and its stage outputs are set to zero values); a load that returns, for a uniform or storage buffer, the value from any memory location of the `GPUBuffer` bound to the variable, or the zero value of the store type; a store that, for a storage buffer, writes to any memory location of the bound `GPUBuffer`, or is not executed ✅[^wgsl].

### 3.5 Uniformity analysis

A collective operation (a barrier, a derivative, or a texture operation relying on an implicit derivative) executes correctly and portably only in uniform control flow, so a WGSL implementation runs a static uniformity analysis and triggers a uniformity failure when it cannot prove that a collective operation executes in uniform control flow ✅[^wgsl]. For a derivative builtin, the failure is a `derivative_uniformity` diagnostic whose severity defaults to error but can be changed with a diagnostic filter; for a synchronization builtin, it is an error diagnostic and a shader-creation error. The builtins that compute a derivative are `textureSample`, `textureSampleBias`, `textureSampleCompare` and the `dpdx`, `dpdy` and `fwidth` families (plain, Coarse and Fine) ✅[^wgsl].

## 4. Worked examples

### 4.1 Laying out a storage-buffer structure

The spec's own example, with its offsets: `c: f32` fits into the 4 bytes left after the 12-byte `vec3<f32>` member `b`, while the next `vec3<f32>` (member `f`) starts at offset 64, a multiple of 16 ✅[^wgsl]:

```wgsl
struct A {           // align(8)  size(24)
  u: f32,            // offset(0)  align(4)  size(4)
  v: f32,            // offset(4)  align(4)  size(4)
  w: vec2<f32>,      // offset(8)  align(8)  size(8)
  x: f32             // offset(16) align(4)  size(4), then 4 bytes of struct padding
}
struct B {           // align(16) size(160)
  a: vec2<f32>,      // offset(0)  align(8)  size(8), then 8 bytes of padding
  b: vec3<f32>,      // offset(16) align(16) size(12)
  c: f32,            // offset(28) align(4)  size(4)
  d: f32,            // offset(32) align(4)  size(4), then 4 bytes of padding
  e: A,              // offset(40) align(8)  size(24)
  f: vec3<f32>,      // offset(64) align(16) size(12), then 4 bytes of padding
  g: array<A, 3>,    // element stride 24, offset(80) align(8) size(72)
  h: i32             // offset(152) align(4) size(4), then 4 bytes of struct padding
}
@group(0) @binding(0) var<storage,read_write> storage_buffer: B;
```

The script below applies steps 1 to 3 of section 3.1 to the same types; run by the harness on Node.js 24.22.1 (image `node:24.22.1-alpine`, kernel 6.18.58.1-microsoft-standard-WSL2), it printed the offsets 0, 16, 28, 32, 40, 64, 80, 152, alignment 16 and size 160 for B, and stride 16 and size 128 for `array<vec3f, 8>` ✅[^probe-01].

```js verify id=probe-01 runtime=node24 expect="stdout:B offsets=0,16,28,32,40,64,80,152 align=16 size=160"
// WGSL §14.4: roundUp(k, n) = ceil(n / k) * k; member offset = roundUp(align, prevOffset + prevSize)
const roundUp = (k, n) => Math.ceil(n / k) * k;
const f32 = { align: 4, size: 4 }, i32 = { align: 4, size: 4 };
const vec2f = { align: 8, size: 8 }, vec3f = { align: 16, size: 12 };
const array = (e, n) => ({ align: e.align, size: n * roundUp(e.align, e.size), stride: roundUp(e.align, e.size) });
function struct(members) {
  let off = 0, align = 0; const offsets = [];
  members.forEach((m, i) => {
    if (i > 0) off = roundUp(m.align, off);
    offsets.push(off); off += m.size; align = Math.max(align, m.align);
  });
  return { align, size: roundUp(align, off), offsets };
}
const A = struct([f32, f32, vec2f, f32]);
const B = struct([vec2f, vec3f, f32, f32, A, vec3f, array(A, 3), i32]);
console.log(`A align=${A.align} size=${A.size}`);
console.log(`B offsets=${B.offsets.join(',')} align=${B.align} size=${B.size}`);
const v = array(vec3f, 8);
console.log(`array<vec3f,8> stride=${v.stride} size=${v.size}`);
```

### 4.2 `@size` and `@align` change the layout

With `@size(16)` on its last member `x: f32`, struct A grows from size 24 to size 32. The spec's matching struct B uses that A and adds `@align(16)` to member `e: A`: `e` now sits at offset 48, `g: array<A, 3>` has element stride 32, and B has size 208, declared as a `var<uniform>` ✅[^wgsl].

### 4.3 An array of `vec3<f32>` and its host-side fill

`array<vec3<f32>, 8>` has alignment 16, element stride `roundUp(16, 12) = 16` and size 128 = 16 × 8; a runtime-sized `array<vec3<f32>>` in a storage buffer also has stride 16, so it holds `floor(B / 16)` elements ✅[^wgsl]. On the host, element i therefore starts at `Float32Array` index 4 × i. Run by the harness on Node.js 24.22.1 (image `node:24.22.1-alpine`, kernel 6.18.58.1-microsoft-standard-WSL2), the script below printed `stride=16 bytes=48 floats=1,2,3,0,4,5,6,0,7,8,9,0` for three directions, and showed that a tightly packed 12-byte-stride array read with stride 16 gives `5,6,7` for element 1 instead of `4,5,6` ✅[^probe-02].

```js verify id=probe-02 runtime=node24 expect="stdout:stride=16 bytes=48 floats=1,2,3,0,4,5,6,0,7,8,9,0"
// Fill array<vec3f, 3> on the host: the WGSL element stride is 16 bytes, so element i starts at float index 4*i
const roundUp = (k, n) => Math.ceil(n / k) * k;
const stride = roundUp(16, 12);               // AlignOf(vec3f) = 16, SizeOf(vec3f) = 12
const data = new Float32Array((3 * stride) / 4);
const dirs = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
dirs.forEach((d, i) => data.set(d, i * (stride / 4)));
console.log(`stride=${stride} bytes=${data.byteLength} floats=${Array.from(data).join(',')}`);
const packed = new Float32Array(dirs.flat());  // the 12-byte-stride mistake
console.log(`packed element 1 read with stride 16 = ${Array.from(packed.slice(4, 7)).join(',')}`);
```

### 4.4 Meeting the `uniform` rules without the standard-layout extension

In the spec's examples, with `struct S { x: f32 }`, a uniform structure `{ a: S, b: f32 }` is invalid because the offset between `a` and `b` is 4 bytes but must be at least 16, and `@align(16) b: f32` makes it valid; `array<f32,8>` (stride 4) is invalid in `uniform`, and wrapping the element in a structure with `@size(16) elem: f32` gives stride 16 and a valid declaration ✅[^wgsl]. Where the `uniform_buffer_standard_layout` language extension is available, the Chrome 144 release notes (7 January 2026) show the same `{ a: S, b: f32 }` with `b` at offset 4, feature-detect it with `navigator.gpu.wgslLanguageFeatures.has("uniform_buffer_standard_layout")`, and recommend `requires uniform_buffer_standard_layout;` at the top of the shader to signal the potential for non-portability ✅[^chrome144].

### 4.5 Literals and conversions

From the spec's examples ✅[^wgsl]:

```wgsl
var i32_from_type : i32 = 1;   // AbstractInt to i32, conversion rank 3
var u32_from_type : u32 = 1;   // AbstractInt to u32, conversion rank 4
var f32_promotion : f32 = 1;   // AbstractInt to f32, conversion rank 6
var i32_demotion : i32 = 1.0;  // Invalid: no feasible conversion from floating point to integer
let some_i32 = 1;              // like let some_i32: i32 = 1i;
let some_f32 : f32 = some_i32; // Type error: i32 cannot be assigned to f32
let i32_too_large_2 = 2147483648; // Invalid: AbstractInt to i32 is chosen, value out of range (shader-creation error)
// 1u + 2.5 is a shader-creation error: 1u is u32, 2.5 is AbstractFloat, and there is
// no feasible automatic conversion from a GPU-materialized integer scalar type to a floating point type
```

### 4.6 An `override` error at each stage

`override a : i32 = 0; override b = a / 0;` is a shader-creation error regardless of any override value. With `override b = 1 / a;` used by a fragment entry point, creating a pipeline gives no error if `b` is overridden or `a` is overridden to a non-zero value, and a pipeline-creation error if `a` is 0 and `b` is not overridden ✅[^wgsl]. On the API side, a pipeline stage's `constants` member keys each value by the constant's numeric ID when it has one, otherwise by its identifier name; MDN's example object mixes numeric keys (`0`, `1200`, `1300`) with name keys (`width`, `depth`, `height`) ✅[^mdn-ccp].

### 4.7 Entry points with built-in values and inter-stage variables

Google's "Your first WebGPU app" codelab writes a vertex entry point as `@vertex fn vertexMain() -> @builtin(position) vec4f`; it passes data to the fragment stage through a `VertexOutput` struct with `@builtin(position) pos: vec4f` and `@location(0) cell: vec2f`, and the fragment function `fn fragmentMain(@location(0) cell: vec2f) -> @location(0) vec4f` returns `vec4f(cell, 0, 1)`, receiving the value by the same `@location` (the names do not have to match). Its compute entry point `@compute @workgroup_size(8, 8) fn computeMain(@builtin(global_invocation_id) cell: vec3u)` sees values from (0, 0, 0) to (31, 31, 0) for a 32 × 32 grid, and covering that grid with an 8 × 8 workgroup takes `dispatchWorkgroups` of 4 × 4, because the argument counts workgroups, not invocations ✅[^codelab].

Chrome's GPU compute article multiplies matrices with `struct Matrix { size : vec2f, numbers: array<f32>, }` in storage buffers and `@compute @workgroup_size(8, 8)`, returns early when `global_id` falls outside the result matrix, dispatches `dispatchWorkgroups(2, 4)` for a 16 × 32 result, and logs the result `2, 2, 50, 60, 114, 140` ✅[^chrome-compute].

### 4.8 Reading a compile error

MDN's `GPUCompilationInfo` example leaves a parenthesis out of a function declaration; `shaderModule.getCompilationInfo()` then returns a first message with `lineNum` 9, `message` "expected ')' for function declaration" and `type` "error" ✅[^mdn-ci].

## 5. Reference & invariants

### 5.1 Alignment and size (`AlignOf`, `SizeOf`)

| Type | Align | Size |
|---|---|---|
| `i32`, `u32`, `f32` | 4 | 4 |
| `f16` | 2 | 2 |
| `atomic<T>` | 4 | 4 |
| `vec2` of `bool`/`i32`/`u32`/`f32` | 8 | 8 |
| `vec2<f16>` | 4 | 4 |
| `vec3` of `bool`/`i32`/`u32`/`f32` | 16 | 12 |
| `vec3<f16>` | 8 | 6 |
| `vec4` of `bool`/`i32`/`u32`/`f32` | 16 | 16 |
| `vec4<f16>` | 8 | 8 |
| `matCxR` (column-major) | `AlignOf(vecR)` | `SizeOf(array<vecR, C>)` |
| `mat2x2<f32>` | 8 | 16 |
| `mat3x2<f32>` | 8 | 24 |
| `mat2x3<f32>` | 16 | 32 |
| `mat3x3<f32>` | 16 | 48 |
| `mat3x3<f16>` | 8 | 24 |
| `mat4x4<f32>` | 16 | 64 |
| `mat4x4<f16>` | 8 | 32 |
| `struct S` | largest member alignment | `roundUp(AlignOf(S), justPastLastMember)` |
| `array<E, N>` | `AlignOf(E)` | `N × roundUp(AlignOf(E), SizeOf(E))` |

The rows are those of the spec's alignment and size table. `bool` is given a size and alignment of 4 bytes, but it is not host-shareable and its internal layout is not specified ✅[^wgsl].

### 5.2 `RequiredAlignOf` and the `uniform` rules

When `uniform_buffer_standard_layout` is supported, or the address space is not `uniform`, `RequiredAlignOf` equals `AlignOf` for every type. When it is not supported and the address space is `uniform`: scalars, atomics, vectors and matrices keep `AlignOf`, while a fixed-size array and a structure need `roundUp(16, AlignOf(S))`. In that case the `uniform` address space also requires array strides that are multiples of 16, and a member of structure type S must be followed by at least `roundUp(16, SizeOf(S))` bytes before the next member ✅[^wgsl]. A runtime-sized array is disallowed in `uniform` except as the result of a `buffer_view` built-in function. The `uniform_buffer_standard_layout` language extension lets `uniform` buffers use the same layout constraints as the other address spaces ✅[^wgsl].

### 5.3 What may live where

- **Buffers and atomics.** A `uniform` buffer variable's store type must be a host-shareable constructible type or a fixed-size buffer type; a `storage` buffer variable's store type must be host-shareable, and the variable may be declared `read` or `read_write`, the default being `read`; both must satisfy the address space layout constraints. Atomic types may only be instantiated by `workgroup` variables or `storage` buffer variables with `read_write` access, and a store type that is or contains `atomic<vec2<u32>>` must be in `storage`. A runtime-sized array inside a larger type may only be the last member of a structure that is not itself part of an enclosing array or structure ✅[^wgsl].
- **Declaring variables.** Only `private` and `function` variables may have an initializer, and a `private` initializer must be a const- or override-expression; `private`, `storage`, `uniform`, `workgroup` and `handle` variables are module-scope only, `function` variables function-scope only. The access mode may be written only for `storage` (default `read`); for the other address spaces it must not be written ✅[^wgsl].
- **Stages and extensions.** Storage buffers with an access mode other than `read` cannot be statically accessed in a vertex shader stage, `workgroup` variables can only be statically accessed in a compute shader stage, and using the `f16` type without the `enable f16;` directive is a shader-creation error ✅[^wgsl].

### 5.4 Layout attributes

`@align(n)` must only be applied to a structure member; n must be a const-expression of `i32` or `u32`, positive and a power of 2, and when the structure can be the store type of a variable in an address space AS that is not `uniform`, n must be a multiple of `RequiredAlignOf(T, AS)`. `@size(n)` must only be applied to a structure member whose type has a creation-fixed footprint; n must be a positive `i32` or `u32` const-expression with `SizeOf(T) ≤ n` ✅[^wgsl].

### 5.5 Declarations

| Declaration | Rules |
|---|---|
| `const` | requires a const-expression initializer; module or function scope; the only declaration whose type may be abstract |
| `override` | module scope; concrete scalar type; optional override-expression default; with no initializer, a pipeline-creation error if no value is provided at pipeline creation; an `@id` must be a unique integer from 0 to 65535 |
| `let` | function scope only; must have an initializer; a concrete constructible type or a pointer type |
| `var` | variable declarations are the only mutable data in a module; the spec advises preferring `const`, then `override`, then `let`, then `var`, for the best overall performance |

The rows follow the spec's sections on value and variable declarations. A recursive module-scope declaration is a shader-creation error, so functions must not be recursive, directly or indirectly ✅[^wgsl].

### 5.6 Errors from arithmetic and indexing

| Case | const-expression | override-expression | at run time |
|---|---|---|---|
| integer `e1 / 0` (signed or unsigned) | shader-creation error | pipeline-creation error | the result is `e1` |
| signed most-negative `/ -1` | shader-creation error | pipeline-creation error | the result is `e1` |
| integer `e1 % 0` | shader-creation error | pipeline-creation error | the result is 0 |
| fixed-size array value, index outside [0, N-1] | shader-creation error | pipeline-creation error | an indeterminate value may be returned |
| fixed-size array through a memory view, index outside [0, N-1] | shader-creation error | pipeline-creation error | an invalid memory reference (section 3.4) |
| runtime-sized array, negative index / index outside [0, N-1] | negative: shader-creation error | negative: pipeline-creation error | an invalid memory reference |

The table follows the spec's division, remainder and array-access rules ✅[^wgsl]. Concrete integer overflow wraps modulo 2^bitwidth. A floating-point const-expression that overflows or evaluates to NaN or infinity is a shader-creation error, an override-expression doing so a pipeline-creation error; at run time implementations may assume that overflow, infinities and NaNs are not present, and in such an implementation an intermediate result that overflows or yields an infinity or a NaN makes the final result an indeterminate value ✅[^wgsl].

### 5.7 Built-in values

| Name | Stage | Direction | Type | Needs |
|---|---|---|---|---|
| `vertex_index`, `instance_index` | vertex | input | `u32` | |
| `clip_distances` | vertex | output | `array<f32, N>` (N ≤ 8) | `clip_distances` |
| `position` | vertex / fragment | output / input | `vec4<f32>` | |
| `front_facing` | fragment | input | `bool` | |
| `frag_depth` | fragment | output | `f32` | |
| `primitive_index` | fragment | input | `u32` | `primitive_index` |
| `sample_index` | fragment | input | `u32` | |
| `sample_mask` | fragment | input and output | `u32` | |
| `local_invocation_id` / `local_invocation_index` | compute | input | `vec3<u32>` / `u32` | |
| `global_invocation_id` / `global_invocation_index` | compute | input | `vec3<u32>` / `u32` | index: `linear_indexing` |
| `workgroup_id` / `workgroup_index` | compute | input | `vec3<u32>` / `u32` | index: `linear_indexing` |
| `num_workgroups` | compute | input | `vec3<u32>` | |
| `subgroup_invocation_id`, `subgroup_size` | compute, fragment | input | `u32` | `subgroups` |
| `subgroup_id`, `num_subgroups` | compute | input | `u32` | `subgroups` and `subgroup_id` |

The rows follow the spec's built-in value table. An entry point must not have two built-in inputs with the same name; a `@builtin` on a parameter must name an input of that stage, and on the return type an output of that stage ✅[^wgsl].

### 5.8 Entry-point rules

- A vertex shader must return the `position` built-in output; an entry point must never be the target of a function call; a function's return type must be constructible; compute entry points never have a return type ✅[^wgsl].
- `@workgroup_size` must only be applied to a compute entry point; it takes 1 to 3 parameters (y and z default to 1), each a const- or override-expression, all of one type, `i32` or `u32`; a non-positive const value is a shader-creation error, and a non-positive value, a value over the WebGPU limit, or a product over the limit is a pipeline-creation error. The spec marks a `@compute` function without `@workgroup_size` as an error ✅[^wgsl].
- User-defined inputs and outputs must be of numeric scalar or numeric vector type and must each have an explicit IO location; a compute shader must not have user-defined inputs or outputs; each location stores up to 16 bytes; an entry point's inputs must not share a location; input and output location numbers do not conflict; the number of available locations is defined by the WebGPU API. Floating-point user-defined IO without an `@interpolate` attribute is `@interpolate(perspective, center)`; integer vertex outputs and fragment inputs must always be `flat`; a fragment input whose interpolation does not match the vertex output at the same location is a pipeline-creation error ✅[^wgsl].

### 5.9 Built-in functions

The spec groups built-in functions into constructor, bit reinterpretation, logical, array, numeric, derivative, texture, atomic, data packing, data unpacking, synchronization, subgroup, quad and buffer view functions. An overload marked `@const` (for example `@const @must_use fn abs(e: T) -> T`) can be used in const-expressions, and `@const` must not be applied to a user-defined function. Derivative built-ins and `textureSample` must only be used in a fragment shader stage, and synchronization functions must only be used in the compute stage and must only be invoked in uniform control flow ✅[^wgsl].

## 6. Trade-offs, pitfalls & misconceptions

### Misconception: "a `vec3<f32>` is 12 bytes, so an array of them has a 12-byte stride"

Wrong: a `vec3<f32>` has size 12 but alignment 16, so `array<vec3<f32>, 8>` has stride `roundUp(16, 12) = 16` and size 128 ✅[^wgsl]. (A 12-byte stride would give 96 bytes.) WebGPU Fundamentals states the harm: with a wrong offset or size you get no error, the shader reads bad data, and "Your model won't draw or your computation will produce bad results"; the same author calls computing sizes and offsets probably the largest pain point of WebGPU, notes that adding a member in the middle of a struct means updating all the offsets in JavaScript, and points to a library, webgpu-utils, that takes the WGSL code and builds the views ✅[^wgf-layout]. Do instead: compute offsets with the rules of section 3.1 (section 4.3 shows the host-side fill), and pad each element to 16 bytes.

### Misconception: "a `uniform` buffer uses the same layout as a `storage` buffer"

Holds only where the `uniform_buffer_standard_layout` language extension is supported. Without it, arrays in `uniform` need strides that are multiples of 16 and a struct-typed member needs `roundUp(16, SizeOf(S))` bytes before the next member (section 5.2), and a layout that breaks an address-space constraint is a shader-creation error ✅[^wgsl]. Chrome's "What's New in WebGPU (Chrome 144)" post describes the extension: uniform buffers are no longer required to have 16-byte alignment on array elements, or to pad nested structure offsets to a multiple of 16 bytes ✅[^chrome144]. Do instead: add `@align(16)` or `@size(16)` as in section 4.4, which the spec presents as a way to mechanically transform a GLSL buffer with `std140` layout to WGSL ✅[^wgsl]; or feature-detect the extension and write `requires uniform_buffer_standard_layout;` (section 4.4).

A WGSL layout mistake and a host-side offset mistake fail differently. The first is a shader-creation error the compiler reports. The second is, per the spec (Rank 1), a dynamic error: buffer data are shared without reformatting, so "it is a dynamic error if buffer producers and consumers do not agree on the memory layout" ✅[^wgsl]; dynamic errors may or may not be detectable (section 1), and in practice nothing reports it, as WebGPU Fundamentals (Rank 6) observes in the previous entry.

### Misconception: "`bool` and atomics can go anywhere"

`bool` is not host-shareable, and the store type of a `uniform` or `storage` buffer must be host-shareable, so a `bool` cannot be a buffer member. Atomics may only live in `workgroup` variables or `read_write` storage buffers (section 5.3). Statements of what a program must do generally produce a shader-creation error when violated ✅[^wgsl]. Do instead: store a flag as `u32` in buffers.

### Misconception: "`f16` works once the GPU supports it"

Using `f16` without `enable f16;` is a shader-creation error, and an enable-extension also needs its `GPUFeatureName` (`"shader-f16"` for `f16`) among the required features when the device is created ✅[^wgsl].

### Misconception: "`i32` and `f32` mix implicitly, as in C"

Wrong: only abstract values convert implicitly. `let some_f32 : f32 = some_i32;` is a type error and `1u + 2.5` is a shader-creation error (section 4.5). Do instead: convert explicitly with a value constructor such as `f32(x)` or `u32(x)` (section 3.2). For a conditional value, the built-in `select(f, t, cond)` returns `t` when `cond` is true and `f` otherwise; note that the false value comes first ✅[^wgsl].

### Misconception: "recursion and pointers work as in C"

Recursion is disallowed because no cycles are permitted among declarations, and a recursive module-scope declaration is a shader-creation error (section 5.5). The storable types are the concrete plain types plus texture, sampler and buffer types, so pointer types are not among them; and a pointer argument must agree with the formal parameter on address space, store type and access mode ✅[^wgsl].

### Misconception: "sampling a texture inside an `if` on a varying is fine"

A user reported in gpuweb discussion #4332 that after a Chrome update a shader failed with "'textureSample' must only be called from uniform control flow"; the compiler's notes traced the cause to an `if` on a value derived from the fragment input `FragPos`, and the user wrote that it was "a varying" ✅[^gh4332]. Wrong: derivative functions should only be invoked in uniform control flow in a fragment shader, and if one is called in non-uniform control flow, the result is an indeterminate value. The spec's example of an invalid `textureSample` is a call inside an `if` whose condition depends on the non-uniform built-in value `position`; moving the call out of the `if`, or making the condition a uniform value such as one read from a uniform buffer, makes the program valid ✅[^wgsl].

In the same discussion, a participant answered that no new restriction had been added: a bug that sometimes hid uniformity violations had been fixed, and the asker fixed the shader by removing two early returns and multiplying the final colour by a 0-or-1 factor. The answer marked accepted suggests the global filter `diagnostic(off, derivative_uniformity);` and says its author cannot confirm whether it hurts performance ✅[^gh4332]. That only silences the message (Rank 6); per the spec (Rank 1), the derivative computed in non-uniform control flow is still an indeterminate value, so turning the diagnostic off is not a fix for wrong output.

### Misconception: "integer division by zero or an out-of-bounds index traps"

Wrong at run time: an integer division by zero evaluates to `e1` and a remainder by zero to 0 (section 5.6). An out-of-bounds access is a dynamic error with many possible outcomes, of which a trap is only one; a load from a uniform or storage buffer may return the value from any memory location of the bound `GPUBuffer`, or the zero value. The spec names the wider harm: an out-of-bounds access invalidates the assumptions of uniformity analysis, so a call to `workgroupBarrier` may hang the shader and derivatives may yield invalid results ✅[^wgsl]. Do instead: guard indices yourself, as the matrix example of section 4.7 does with an early return.

### Misconception: "if `createShaderModule` reports no error, the pipeline will build"

Override-dependent checks run only at pipeline creation, and pipeline-creation errors are triggered only for code in the shader of the entry point being compiled (section 3.3): an `override` with no initializer and no API value, or `1 / a` with `a` set to 0, passes module creation and fails the pipeline. Pipeline-creation error diagnostics surface as a WebGPU validation failure of the `GPUProgrammableStage`, not in `GPUCompilationInfo.messages` ✅[^wgsl]. Do instead: check both the compilation messages and the pipeline's validation errors.

### Conflict: can the workgroup size change after module creation?

The codelab (Rank 4) says changing the workgroup size "has to be done at shader module creation time, and has relatively high overhead" ✅[^codelab]. The spec (Rank 1) governs: each `@workgroup_size` parameter may be an override-expression, and non-positive or over-limit values are then pipeline-creation errors (section 5.8), so the size can be set per pipeline through an `override` constant. The codelab's statement holds when the size is a const-expression, which is fixed at shader creation (section 1).

### Conflict: entry-point and struct syntax in tutorial snippets

WebGPU Fundamentals' WGSL lesson (Rank 6) writes `-> @builtin(position): vec4f` with a colon before the return type, and separates struct members with `;` ✅[^wgf-wgsl]. The codelab (Rank 4) writes `-> @builtin(position) vec4f` without a colon (section 4.7), and the spec's own examples separate struct members with commas (section 4.1); follow those forms.

### Spec inconsistency: `atomic_vec2u_min_max`

The 28 November 2026 draft lists `atomic_vec2u_min_max` both in its enable-extensions table (with the `GPUFeatureName` `"atomic-vec2u-min-max"`) and in its language-extensions table ✅[^wgsl]. The WebGPU API draft settles it as an enable-extension: its `"atomic-vec2u-min-max"` feature lists `atomic_vec2u_min_max` as a new WGSL extension tied to that API feature ✅[^webgpu].

### Trade-offs: which choice when

| Situation | Choice | What it costs |
|---|---|---|
| A value known when the shader is written | `const` | fixed at shader-creation time; the spec's first preference for performance |
| A value tuned per pipeline (a workgroup size, the element count of a `workgroup` array) | `override` | fixed at pipeline-creation time, so its errors appear only when a pipeline is created |
| A value computed per invocation | `let` | fixed each time the statement is executed; immutable |
| Data that must change | `var` | the only mutable data; using a variable requires extra operations to read or write its memory locations |
| A `uniform` struct that breaks the 16-byte rules, on any implementation | `@align(16)` / `@size(16)` on members | the member after a struct moves from offset 4 to 16, and an `array<f32,8>` needs a wrapper struct for stride 16 (section 4.4) |
| Finding errors | `GPUCompilationInfo.messages` and the pipeline's validation | the first holds shader-creation diagnostics only; pipeline-creation errors surface as a validation failure of the `GPUProgrammableStage` |

The rows follow the spec's rules on declarations, layout and error reporting ✅[^wgsl]. Where `uniform_buffer_standard_layout` is available, writing `requires uniform_buffer_standard_layout;` removes the 16-byte rules instead, at the cost of feature-detecting it through `navigator.gpu.wgslLanguageFeatures` and signalling the potential for non-portability ✅[^chrome144].

## References

- [WebGPU Shading Language (W3C Candidate Recommendation Draft, 28 November 2026)](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: §1 to §6, every rule and value. [^wgsl]
- [WebGPU (W3C Candidate Recommendation Draft, 16 November 2026)](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: §1 scope, §6 `atomic_vec2u_min_max`. [^webgpu]
- [GPUCompilationInfo](https://developer.mozilla.org/en-US/docs/Web/API/GPUCompilationInfo) — MDN Web Docs, living. Rank 3. Backs: §4.8. [^mdn-ci]
- [GPUDevice: createComputePipeline() method](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/createComputePipeline) — MDN Web Docs, living. Rank 3. Backs: §4.6 pipeline `constants`. [^mdn-ccp]
- [Your first WebGPU app](https://codelabs.developers.google.com/your-first-webgpu-app) — Google Codelabs, living. Rank 4. Backs: §4.7, §6 workgroup-size conflict. [^codelab]
- [Get started with GPU Compute on the web](https://developer.chrome.com/docs/capabilities/web-apis/gpu-compute) — Chrome for Developers, 2019, updated 2025. Rank 4. Backs: §4.7 matrix example. [^chrome-compute]
- [What's New in WebGPU (Chrome 144)](https://developer.chrome.com/blog/new-in-webgpu-144) — Chrome for Developers, 2026. Rank 4. Backs: §4.4, §6 uniform layout. [^chrome144]
- [WebGPU Memory Layout](https://webgpufundamentals.org/webgpu/lessons/webgpu-memory-layout.html) — WebGPU Fundamentals, living. Rank 6. Backs: §6 vec3 stride misconception and its harm. [^wgf-layout]
- [WebGPU WGSL](https://webgpufundamentals.org/webgpu/lessons/webgpu-wgsl.html) — WebGPU Fundamentals, living. Rank 6. Backs: §6 syntax conflict. [^wgf-wgsl]
- [textureSample must only be called from uniform control flow (discussion #4332)](https://github.com/gpuweb/gpuweb/discussions/4332) — gpuweb GitHub discussion, 2023. Rank 6. Backs: §6 uniformity misconception. [^gh4332]
- `probes/probe-01.js` — verify, node24 (`node:24.22.1-alpine`, Node.js 24.22.1), kernel 6.18.58.1-microsoft-standard-WSL2, prints the offsets, alignment and size of the spec's struct B and the stride and size of `array<vec3f, 8>`. [^probe-01]
- `probes/probe-02.js` — verify, node24 (`node:24.22.1-alpine`, Node.js 24.22.1), kernel 6.18.58.1-microsoft-standard-WSL2, prints the host-side fill of `array<vec3f, 3>` with a 16-byte stride and the misread of a 12-byte-stride array. [^probe-02]

## Related

- [`knowledge/webgpu/index.md`](../webgpu/index.md): the WebGPU topic index.
- [`knowledge/floating-point/ieee-754-deep-dive.md`](../floating-point/ieee-754-deep-dive.md) and [`knowledge/floating-point/binary-formats.md`](../floating-point/binary-formats.md): the binary32 and binary16 formats behind `f32` and `f16`.
- [`knowledge/floating-point/special-values-and-exceptions.md`](../floating-point/special-values-and-exceptions.md): NaN, infinity and subnormals, for WGSL's floating-point rules.
- [`knowledge/rust/unsafe/memory-layout-and-repr.md`](../rust/unsafe/memory-layout-and-repr.md): size, alignment and padding on the host side (`repr(C)`), for matching WGSL structs from Rust or C.
