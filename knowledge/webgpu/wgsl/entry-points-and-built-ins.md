---
schema: knowledge-doc/v1
type: reference
topic: webgpu/wgsl
status: verified
applies-to: ["WGSL W3C Candidate Recommendation Draft, 28 November 2026"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, wgsl, entry-point, shader-stage, built-in-values, built-in-functions, workgroup-size, location, interpolate, uniformity, const-expression]
derived-from: [webgpu/wgsl/wgsl-deep-dive.md]
ranked-sources: true
---

# WGSL entry points, built-in values and built-in functions

## Summary
**TL;DR:** A lookup of the three shader stages of the WebGPU Shading Language (WGSL), the attributes and rules of an entry point, every built-in value with its stage, direction and type, the rules for user-defined inputs and outputs, and the categories of built-in functions with the two rules that decide where a call is legal: const evaluation and uniformity.
**Use this when:** you write the signature of a `@vertex`, `@fragment` or `@compute` function; you need the type of a `@builtin(...)` value or the stage it belongs to; a call to a built-in function is rejected for its stage or its control flow.
**Not this doc:** alignment, size and address spaces → `webgpu/wgsl/types-and-memory-layout.md`; when each error is reported → `webgpu/wgsl/what-the-compiler-rejects.md`; creating pipelines and bind groups from JavaScript → `webgpu/resources-and-pipelines/`; choosing a workgroup size and dispatch count → `webgpu/compute-and-performance/`.

## Scope
Covers entry points, the shader interface and built-in functions as written in the WGSL W3C (World Wide Web Consortium) Candidate Recommendation Draft of 28 November 2026 ✅[^wgsl]. Not covered: the signatures of individual functions (only their categories and a few named ones), the `@invariant` and `@blend_src` attributes beyond naming them, subgroup and quad operations, texture and sampler types, and the rule graph of the uniformity analysis.

Terms the tables use:

- **Shader stage** and **entry point.** A stage is one programmable step of a pipeline that runs on the GPU (graphics processing unit); an entry point is the user-defined function that does the work of one stage, like the `main` of a program that has three kinds of `main`. Example: `@fragment fn frag_main() -> @location(0) vec4f` is a fragment entry point.
- **Invocation.** One run of an entry point; the GPU runs many at once, like many clerks each stamping one form. Example: over a 32 × 32 grid of cells, a compute shader that handles one cell per invocation is invoked 1,024 times.
- **Built-in value.** A value the system supplies to, or expects from, an entry point, like the pre-printed boxes on a form. Example: `@builtin(vertex_index) i: u32`.
- **User-defined IO (input and output).** Values the shader author passes between stages, each tagged with a numbered slot. Example: `@location(0) uv: vec2f`.
- **Const-expression, override-expression, runtime expression.** An expression evaluated when the shader is created, when the pipeline is created, or on the GPU while the shader runs: a price printed on the menu, one set by each restaurant, one worked out per order. Example: `2 * 4`, `2 * tile_size` with `override tile_size: u32`, and `2 * id.x` with `id` a built-in input.
- **Diagnostic.** A message the compiler produces for the author, with a severity (`error`, `warning`, `info` or `off`). Example: the `derivative_uniformity` diagnostic of the Uniformity table.
- **Uniform control flow.** Code that every invocation in a group executes together, like a choir that all sings the same bar. Example: a `textureSample` call at the top level of a fragment function is in uniform control flow; the same call inside `if (pos.x < 0.5)` on the fragment position is not.

## Catalog

### Shader stages and their attributes
| Item | Rule |
|---|---|
| Shader stages | Three: compute, vertex, fragment ✅[^wgsl] |
| Entry point | A user-defined function that performs the work for a particular shader stage ✅[^wgsl] |
| Shader | The part of a program that executes one stage: an entry point plus the transitive closure of all the functions it calls ✅[^wgsl] |
| `@vertex`, `@fragment`, `@compute` | Must only be applied to function declarations; at most one on a given function; they take no parameters ✅[^wgsl] |
| `@vertex` | Declares an entry point for the vertex shader stage of a render pipeline ✅[^wgsl] |
| `@compute` | Declares an entry point for the compute shader stage of a compute pipeline ✅[^wgsl] |
| Attributes an entry point declaration may carry | The shader stage attributes, `@workgroup_size`, `@subgroup_size` ✅[^wgsl] |
| Function name | Maps to the `entryPoint` attribute of the WebGPU `GPUProgrammableStage` object ✅[^wgsl] |

### Entry-point rules
| Subject | Rule |
|---|---|
| Parameters | The formal parameters are the stage's inputs. Each must be a shader stage input, or have a structure type whose every member is a shader stage input ✅[^wgsl] |
| Return type | If present, it must be a shader stage output, or a structure type whose every member is a shader stage output ✅[^wgsl] |
| Vertex stage | Must return the `position` built-in output value ✅[^wgsl] |
| Compute stage | Compute entry points never have a return type (note) ✅[^wgsl] |
| Calls | An entry point must never be the target of a function call ✅[^wgsl] |
| Any function's return type | Must be a constructible type ✅[^wgsl] |
| Recursion | Functions must not be recursive, directly or indirectly (note) ✅[^wgsl] |
| Pointer arguments | Must agree with the formal parameter on address space, store type and access mode ✅[^wgsl] |

### `@workgroup_size` and `@subgroup_size`
| Item | Rule |
|---|---|
| `@workgroup_size` meaning | The x, y and z dimensions of the workgroup grid of a compute shader ✅[^wgsl] |
| Where | Must only be applied to a compute shader entry point function ✅[^wgsl] |
| Parameters | One, two or three; y and z are assumed to be 1 when not given ✅[^wgsl] |
| Parameter type | Each must be a const-expression or an override-expression; all of the same type, `i32` or `u32` ✅[^wgsl] |
| Non-positive const-expression | A shader-creation error ✅[^wgsl] |
| Non-positive value, a value above the WebGPU upper bound, or a product above the bound | A pipeline-creation error ✅[^wgsl] |
| Missing on a `@compute` function | An error in the specification's example: `workgroup_size` must be specified on a compute shader ✅[^wgsl] |
| `@subgroup_size` | The subgroup size of a compute shader invocation; must only be applied to a compute shader entry point function, and only when the `subgroup_size_control` extension is enabled ✅[^wgsl] |

### Built-in values
`@builtin` must only be applied to an entry point function parameter, an entry point return type, or a member of a structure ✅[^wgsl]. "Needs" names the extension the value requires.

| Name | Stage | Direction | Type | Needs |
|---|---|---|---|---|
| `vertex_index` | vertex | input | `u32` | — ✅[^wgsl] |
| `instance_index` | vertex | input | `u32` | — ✅[^wgsl] |
| `clip_distances` | vertex | output | `array<f32, N>` (N ≤ 8) | `clip_distances` ✅[^wgsl] |
| `position` | vertex | output | `vec4<f32>` | — ✅[^wgsl] |
| `position` | fragment | input | `vec4<f32>` | — ✅[^wgsl] |
| `front_facing` | fragment | input | `bool` | — ✅[^wgsl] |
| `frag_depth` | fragment | output | `f32` | — ✅[^wgsl] |
| `primitive_index` | fragment | input | `u32` | `primitive_index` ✅[^wgsl] |
| `sample_index` | fragment | input | `u32` | — ✅[^wgsl] |
| `sample_mask` | fragment | input | `u32` | — ✅[^wgsl] |
| `sample_mask` | fragment | output | `u32` | — ✅[^wgsl] |
| `local_invocation_id` | compute | input | `vec3<u32>` | — ✅[^wgsl] |
| `local_invocation_index` | compute | input | `u32` | — ✅[^wgsl] |
| `global_invocation_id` | compute | input | `vec3<u32>` | — ✅[^wgsl] |
| `global_invocation_index` | compute | input | `u32` | `linear_indexing` ✅[^wgsl] |
| `workgroup_id` | compute | input | `vec3<u32>` | — ✅[^wgsl] |
| `workgroup_index` | compute | input | `u32` | `linear_indexing` ✅[^wgsl] |
| `num_workgroups` | compute | input | `vec3<u32>` | — ✅[^wgsl] |
| `subgroup_invocation_id` | compute, fragment | input | `u32` | `subgroups` ✅[^wgsl] |
| `subgroup_size` | compute, fragment | input | `u32` | `subgroups` ✅[^wgsl] |
| `subgroup_id` | compute | input | `u32` | `subgroups` and `subgroup_id` ✅[^wgsl] |
| `num_subgroups` | compute | input | `u32` | `subgroups` and `subgroup_id` ✅[^wgsl] |

| Rule | Detail |
|---|---|
| Duplicates | An entry point must not have two built-in inputs with the same name, nor two built-in outputs with the same name ✅[^wgsl] |
| On a parameter | The named built-in must be an input of the entry point's stage ✅[^wgsl] |
| On a return type | The named built-in must be an output of the entry point's stage ✅[^wgsl] |
| Vertex `position` | An output (x, y, z, w) maps to (x/w, y/w, z/w) in normalized device coordinates (the coordinate space after the division by w); a dynamic error occurs if w is zero ✅[^wgsl] |

### User-defined inputs and outputs
| Item | Rule |
|---|---|
| IO attributes | `builtin`, `location`, `blend_src`, `interpolate`, `invariant` ✅[^wgsl] |
| Type | Each user-defined input or output must be of numeric scalar or numeric vector type ✅[^wgsl] |
| Location | Each must have an explicitly specified IO location; one location stores a value of up to 16 bytes ✅[^wgsl] |
| `@location(n)` | Must only be applied to an entry point parameter, an entry point return type or a structure member; n must be a const-expression that resolves to `i32` or `u32` and is non-negative ✅[^wgsl] |
| Compute stage | A compute shader must not have user-defined inputs or outputs ✅[^wgsl] |
| Uniqueness | The inputs of an entry point must not contain two entries with the same location; the members of any one structure type that have `location` attributes must not either, unless they use dual source blending ✅[^wgsl] |
| Inputs against outputs | Location numbers of inputs do not conflict with those of outputs (note) ✅[^wgsl] |
| Number of locations | Defined by the WebGPU API (application programming interface) (note) ✅[^wgsl] |
| `@interpolate` | Must only be applied to a declaration that has a `location` attribute; significant only on user-defined vertex outputs and fragment inputs ✅[^wgsl] |
| Interpolation type names | `perspective`, `linear`, `flat` ✅[^wgsl] |
| Interpolation sampling names | `center`, `centroid`, `sample`, `first`, `either` ✅[^wgsl] |
| No `@interpolate` given, on user-defined IO of scalar or vector floating-point type | `@interpolate(perspective, center)` is assumed ✅[^wgsl] |
| Integer vertex outputs and fragment inputs | Scalar or vector integer types must always be specified with interpolation type `flat` ✅[^wgsl] |
| Vertex output against fragment input | A fragment input whose interpolation properties do not match the vertex output at the same location gives a pipeline-creation error ✅[^wgsl] |
| `@blend_src` | A part of the fragment output when the `dual_source_blending` feature is enabled ✅[^wgsl] |

### Resources and pipeline constants
| Item | Rule |
|---|---|
| Resource | An object that gives access to data external to a shader stage; four kinds: uniform buffers, storage buffers, texture resources, sampler resources ✅[^wgsl] |
| `@group`, `@binding` | Each resource variable must be declared with both; each must only be applied to a resource variable ✅[^wgsl] |
| Immediate data variables | Use neither `@group` nor `@binding` ✅[^wgsl] |
| `@id(n)` | A numeric identifier as an alternate name for a pipeline-overridable constant; must only be applied to an `override` declaration of scalar type ✅[^wgsl] |
| Pipeline constant ID | Must be a unique integer between 0 and 65535 inclusive ✅[^wgsl] |

### Kinds of expression
| Kind | Evaluated | Rule |
|---|---|---|
| const-expression | at shader-creation time | All its identifiers resolve to const-declarations, const-functions, type aliases or structure names ✅[^wgsl] |
| override-expression | at pipeline-creation time | Every const-expression is also an override-expression (note) ✅[^wgsl] |
| runtime expression | on the GPU during shader execution | An expression that is neither of the two above ✅[^wgsl] |

### Built-in function categories
A built-in function is predeclared and always available; each is a family of functions with one name, told apart by the number, order and types of their parameters ✅[^wgsl].

| Section | Category | Rule worth knowing |
|---|---|---|
| 17.1 | Constructor | — ✅[^wgsl] |
| 17.2 | Bit reinterpretation | — ✅[^wgsl] |
| 17.3 | Logical | `select(f, t, cond)` returns `t` when `cond` is true and `f` otherwise ✅[^wgsl] |
| 17.4 | Array | `arrayLength(p)` returns the element count of a runtime-sized array ✅[^wgsl] |
| 17.5 | Numeric | For example `@const @must_use fn abs(e: T) -> T` ✅[^wgsl] |
| 17.6 | Derivative | Calls must only be used in a fragment shader stage, and trigger a `derivative_uniformity` diagnostic if the analysis cannot prove uniform control flow ✅[^wgsl] |
| 17.7 | Texture | `textureSample` must only be used in a fragment shader stage, with the same diagnostic ✅[^wgsl] |
| 17.8 | Atomic | — ✅[^wgsl] |
| 17.9 | Data packing | — ✅[^wgsl] |
| 17.10 | Data unpacking | — ✅[^wgsl] |
| 17.11 | Synchronization | Must only be used in the compute shader stage and must only be invoked in uniform control flow ✅[^wgsl] |
| 17.12 | Subgroup | — ✅[^wgsl] |
| 17.13 | Quad operations | — ✅[^wgsl] |
| 17.14 | Buffer view | — ✅[^wgsl] |

### Function attributes: `@const` and `@must_use`
| Attribute | Rule |
|---|---|
| `@const` | Marks a function that can be evaluated at shader-creation time (a const-function); calls to it can be part of const-expressions ✅[^wgsl] |
| `@const` on your own function | Must not be applied to a user-defined function; it is a notational convention that describes which built-in functions can be used in const-expressions ✅[^wgsl] |
| `@must_use` | A call to the function must be used as an expression: it must not be the whole of a function call statement, which is a shader-creation error ✅[^wgsl] |
| `@must_use` scope | Must only be applied to a function with a return type; user-defined functions can also have it ✅[^wgsl] |

### Uniformity
| Item | Rule |
|---|---|
| Collective operation | A barrier (a synchronization function such as `workgroupBarrier`), a derivative, or a texture operation relying on an implicitly computed derivative; it executes correctly and portably when all invocations execute it concurrently, that is in uniform control flow ✅[^wgsl] |
| Uniformity analysis | A static analysis that tries to prove each collective operation executes in uniform control flow; a uniformity failure is triggered when it cannot ✅[^wgsl] |
| Uniformity scope | For a compute stage, all invocations in the same workgroup; for other stages, all invocations for that entry point in the same draw command ✅[^wgsl] |
| Uniform value | The value of an expression executed in uniform control flow for which all invocations compute the same value ✅[^wgsl] |
| Functions that compute a derivative | `textureSample`, `textureSampleBias`, `textureSampleCompare`; `dpdx`, `dpdxCoarse`, `dpdxFine`; `dpdy`, `dpdyCoarse`, `dpdyFine`; `fwidth`, `fwidthCoarse`, `fwidthFine` ✅[^wgsl] |
| Failure on a derivative function | A `derivative_uniformity` diagnostic whose severity defaults to error and can be controlled with a diagnostic filter ✅[^wgsl] |
| Derivative in non-uniform control flow | The result is an indeterminate value ✅[^wgsl] |
| Failure on a synchronization function | An error diagnostic, which results in a shader-creation error ✅[^wgsl] |
| Pre-defined diagnostic rule names | `derivative_uniformity`, `subgroup_uniformity` ✅[^wgsl] |

## Lookup notes
- **`position` appears twice on purpose.** The specification notes that the `position` built-in is both an output of a vertex shader and an input to the fragment shader ✅[^wgsl]. A tutorial site (Rank 6) puts it as two built-ins that share a name ✅[^wgf-wgsl].
- **Return-type syntax in tutorials.** That same site (Rank 6) writes `-> @builtin(position): vec4f`, with a colon ✅[^wgf-wgsl]. Google's codelab (Rank 4) writes `@vertex fn vertexMain() -> @builtin(position) vec4f`, without one ✅[^codelab]; use that form.
- **Locations match by number, not by name.** The codelab passes data from the vertex to the fragment stage in an output struct with a `@location` of the author's choice, and receives it in the fragment function through an argument with the same `@location`; the names do not have to match ✅[^codelab].
- **The dispatch count is in workgroups.** The codelab stresses that the number passed to `dispatchWorkgroups()` is the number of workgroups, not of invocations: a 32 × 32 grid with `@workgroup_size(8, 8)` needs 4 × 4 workgroups ✅[^codelab]. Chrome's compute article does the same sum for a 16 × 32 result: `dispatchWorkgroups(2, 4)` ✅[^chrome-compute].
- **Can the workgroup size change after the module is created?** The codelab (Rank 4) says changing it "has to be done at shader module creation time, and has relatively high overhead" ✅[^codelab]. The specification (Rank 1) governs: each `@workgroup_size` parameter may be an override-expression, so the size can be set per pipeline through an `override` constant; the codelab's statement holds for a size written as a const-expression ✅[^wgsl].
- **Override values from JavaScript.** MDN (Rank 3) documents the `constants` member of the `compute` stage object given to `createComputePipeline()`: each key is the numeric ID of the constant if one is specified, otherwise the constant's identifier name ✅[^mdn-ccp].
- **Leaving `entryPoint` out.** MDN says `entryPoint` can be omitted when the shader code contains a single function with the `@compute` attribute; if the browser cannot determine a default entry point, a `GPUValidationError` is generated and the pipeline is invalid ✅[^mdn-ccp].
- **Workgroup limits surface at pipeline creation.** MDN lists, among the conditions `createComputePipeline()` checks, the device limits `maxComputeInvocationsPerWorkgroup` and `maxComputeWorkgroupSizeX`, `Y` and `Z` ✅[^mdn-ccp]; these are the "upper bound specified by the WebGPU API" of the `@workgroup_size` rows.
- **`select` puts the false value first.** In `select(f, t, cond)` the first argument is the one returned when `cond` is false ✅[^wgsl].
- **Turning the derivative diagnostic off does not make the value right.** A user in a gpuweb discussion (Rank 6) met "'textureSample' must only be called from uniform control flow" after a Chrome update, and one reply suggests the global filter `diagnostic(off, derivative_uniformity);` ✅[^gh4332]. Per the specification, a derivative computed in non-uniform control flow is still an indeterminate value ✅[^wgsl]. See `webgpu/wgsl/what-the-compiler-rejects.md`.

## Takeaways
- A vertex entry point returns `@builtin(position)`; a compute entry point returns nothing and carries `@workgroup_size`.
- Check a built-in value's stage and direction before using it: on a parameter it must be an input of that stage, on a return type an output.
- Give every user-defined input and output a `@location`; integer values crossing from vertex to fragment need `@interpolate(flat)`. [rule-candidate]
- Call derivative functions and `textureSample` only in fragment shaders and in uniform control flow; call synchronization functions only in compute shaders. [rule-candidate]
- Use `override` in `@workgroup_size` when the size must differ per pipeline.

## Verification status
- Verified: 118 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `webgpu/wgsl/wgsl-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU Shading Language, W3C Candidate Recommendation Draft, 28 November 2026](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: every Catalog table, the specification side of Lookup notes. [^wgsl]
- [GPUDevice: createComputePipeline() method](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/createComputePipeline) — MDN Web Docs, living. Rank 3. Backs: Lookup notes, `constants`, `entryPoint` and the workgroup limits. [^mdn-ccp]
- [Your first WebGPU app](https://codelabs.developers.google.com/your-first-webgpu-app) — Google Codelabs, living. Rank 4. Backs: Lookup notes, return-type syntax, locations, dispatch count, the workgroup-size conflict. [^codelab]
- [Get started with GPU Compute on the web](https://developer.chrome.com/docs/capabilities/web-apis/gpu-compute) — Chrome for Developers, 2019, updated 2025. Rank 4. Backs: Lookup notes, the 16 × 32 dispatch. [^chrome-compute]
- [WebGPU WGSL](https://webgpufundamentals.org/webgpu/lessons/webgpu-wgsl.html) — WebGPU Fundamentals, living. Rank 6. Backs: Lookup notes, the two `position` built-ins and the colon syntax. [^wgf-wgsl]
- [textureSample must only be called from uniform control flow (discussion #4332)](https://github.com/gpuweb/gpuweb/discussions/4332) — gpuweb GitHub discussion, 2023. Rank 6. Backs: Lookup notes, the uniformity report. [^gh4332]

## Related
- `webgpu/wgsl/types-and-memory-layout.md` — the types these signatures use, and address spaces.
- `webgpu/wgsl/what-the-compiler-rejects.md` — shader-creation against pipeline-creation errors, and uniformity failures in practice.
- `webgpu/wgsl/lay-out-a-buffer-for-a-wgsl-struct.md` — filling the buffers a `@group`/`@binding` variable reads.
- `webgpu/resources-and-pipelines/` — pipelines, vertex buffers and bind groups on the JavaScript side.
- `webgpu/compute-and-performance/` — compute shaders, workgroup sizes and dispatch in practice.
- `webgpu/model/` — the device limits and features that entry-point rules refer to.
- `webgpu/best-practices.md` — the topic's rules of thumb.
