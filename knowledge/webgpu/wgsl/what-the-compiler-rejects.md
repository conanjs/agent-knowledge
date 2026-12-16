---
schema: knowledge-doc/v1
type: concept
topic: webgpu/wgsl
status: verified
applies-to: ["WGSL W3C Candidate Recommendation Draft, 28 November 2026", "Lab observations: npm package webgpu 0.6.2 (Dawn), Node.js 24.22.1, Direct3D 12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, wgsl, shader-creation-error, pipeline-creation-error, dynamic-error, type-conversion, override, diagnostics, uniformity, derivative-uniformity, out-of-bounds]
derived-from: [webgpu/wgsl/wgsl-deep-dive.md]
ranked-sources: true
---

# What the WGSL compiler rejects, and when

## Summary
**TL;DR:** The WebGPU Shading Language (WGSL) checks every requirement at the earliest moment that knows enough: when the shader module is created, when a pipeline is created, or not until the shader runs. Concrete types never convert implicitly, functions must not recurse, and at run time an integer division by zero does not trap but yields a defined value, while an out-of-range index yields an indeterminate value or an out-of-bounds access whose possible outcomes include a trap.
**Use this when:** a shader fails to compile and you need to know which rule it broke; a module compiles but the pipeline fails; you choose between `const`, `override`, `let` and `var`; a `textureSample` call is rejected for "uniform control flow"; a shader runs but gives wrong values.
**Not this doc:** the alignment and layout rules themselves → `webgpu/wgsl/types-and-memory-layout.md`; entry-point signatures and built-in values → `webgpu/wgsl/entry-points-and-built-ins.md`; error scopes, `uncapturederror` and device loss → `webgpu/model/`; a debugging procedure → `webgpu/compute-and-performance/`.

## Problem
A shader that looks correct can fail at three different moments, and each failure shows up in a different place. A type error is reported when the module is created, an `override` value that divides by zero only when a pipeline is created, and a wrong index only as wrong pixels. Reading the compile messages alone therefore misses a whole class of errors, and habits from C mislead: WGSL has very limited implicit conversions, only from abstract types and from buffer pointers passed as call arguments, so mixing an `i32` and an `f32` is an error ✅[^wgsl]. Google's codelab (Rank 4) warns that the compiler is "reasonably strict" in order to enforce strongly typed values and eliminate undefined behavior, and that authors will run into shader compiler errors ✅[^codelab].

## Mental model
**Analogy:** a building project. Creating the shader module is the architect's review of the blueprint: anything wrong on paper is refused there. Creating a pipeline is the permit for one site: the site's measurements are now known, so the rules that depend on them are checked. Running the shader is living in the house: some faults cannot be seen in advance, and the rules only limit what may happen.

**Artifact:** the same division at the three moments.

```wgsl
const a = 1 / 0;            // refused when the module is created
override n: i32 = 0;
override b = 1 / n;         // refused when a pipeline that uses b is created with n = 0 and b not overridden
fn f(x: i32, y: i32) -> i32 {
  return x / y;             // never refused: with y = 0 at run time the result is x
}
```

The three outcomes are the specification's rule for integer division by zero: a shader-creation error if the divisor is a const-expression, a pipeline-creation error if it is an override-expression, otherwise the result is the dividend `e1` ✅[^wgsl].

Terms used below:

- **Shader-creation error, pipeline-creation error, dynamic error.** An error detectable when the module is created, one detectable only when a pipeline is created, and one that occurs while the shader executes.
- **Const-expression, override-expression.** An expression evaluated at shader-creation time, or at pipeline-creation time; like a price printed on the menu against one each restaurant sets. Example: `2 * 4` and `2 * n` in the artifact above.
- **Abstract type.** The type of a numeric literal without a suffix, which has not yet decided what it is; an unpainted part that takes the colour of whatever it is fitted to. Example: in `var x: f32 = 1;` the `1` starts as AbstractInt and becomes an `f32`.
- **Diagnostic.** A message the implementation produces for the author, with a severity. Example: `error 3:7 cannot initialize 'let' of type 'i32' with value of type 'f32'`.
- **Uniform control flow.** Code that all invocations (single runs of an entry point, many of which the GPU executes at once) of a group execute together; needed by operations that compare neighbouring invocations.
- **Indeterminate value.** Some value of the right type, with no promise which one; a blank the implementation may fill with anything.

## How it works

### 1. Three moments, three kinds of error
1. A WGSL program has four key events in its life. Shader module creation happens when `createShaderModule()` is called; pipeline creation when `createComputePipeline()` or `createRenderPipeline()` is invoked; shader execution start when a draw or dispatch command begins executing the pipeline; then shader execution end ✅[^wgsl].
2. A shader-creation error is feasibly detectable at module creation, from the source text and the other information `createShaderModule` has. A pipeline-creation error is detectable at pipeline creation. A dynamic error occurs during shader execution and may or may not be detectable ✅[^wgsl].
3. Each requirement is checked at the earliest opportunity: failing a requirement detectable at shader-creation time gives a shader-creation error; failing one detectable at pipeline-creation time, but not earlier, gives a pipeline-creation error ✅[^wgsl].
4. Pipeline-creation errors are triggered only for code present in the shader of the entry point being compiled for the `GPUProgrammableStage` ✅[^wgsl]. Code that no compiled entry point reaches does not raise them.

### 2. Where the messages go
1. The implementation produces diagnostics. Each has a severity, from greatest to least `error`, `warning`, `info`, `off`; `error` corresponds to a shader-creation or pipeline-creation error, and `off` disables the diagnostic ✅[^wgsl].
2. At shader module creation, the remaining diagnostics populate the `messages` member of the WebGPU `GPUCompilationInfo` object ✅[^wgsl]. `messages` is an array of `GPUCompilationMessage` objects, which can be informational, warnings or errors ✅[^mdn-ci].
3. During pipeline creation, error diagnostics result in a WebGPU validation failure when the `GPUProgrammableStage` is validated ✅[^wgsl].

### 3. What is refused when the module is created
1. **Type mismatches.** A value is accepted where type T is expected if it already has type T or its type is automatically convertible to T ✅[^wgsl]. A conversion is feasible only when its `ConversionRank` is finite, and lower ranks are preferred ✅[^wgsl]:

   | From | To | Rank |
   |---|---|---|
   | AbstractFloat | `f32` | 1 ✅[^wgsl] |
   | AbstractFloat | `f16` | 2 ✅[^wgsl] |
   | AbstractInt | `i32` | 3; a shader-creation error if the value is not in `i32` ✅[^wgsl] |
   | AbstractInt | `u32` | 4; a shader-creation error if the value is not in `u32` ✅[^wgsl] |
   | AbstractInt | AbstractFloat | 5 ✅[^wgsl] |
   | AbstractInt | `f32` | 6 ✅[^wgsl] |
   | AbstractInt | `f16` | 7 ✅[^wgsl] |
   | `vecN<S>`, `matCxR<S>`, `array<S,N>` | `vecN<T>`, `matCxR<T>`, `array<T,N>` | the rank of the component conversion ✅[^wgsl] |
   | any other pair (the specification's table also lists identity and a load from memory at rank 0, and a few built-in result structures and buffer-pointer arguments) | — | infinity: there are no automatic conversions between other types ✅[^wgsl] |

   Converting between two concrete numeric or boolean types therefore requires an explicit conversion, a value constructor or a reinterpretation of bits ✅[^wgsl].
2. **Recursion.** A recursive module-scope declaration is a shader-creation error; a function body is part of its declaration, so functions must not be recursive, directly or indirectly ✅[^wgsl].
3. **Declarations that break their rules.** The four kinds differ in when the value is fixed:

   | Declaration | Value fixed | Rules |
   |---|---|---|
   | `const` | at shader-creation time | Requires an initializer that is a const-expression; module or function scope; the only declaration whose type may be abstract ✅[^wgsl] |
   | `override` | at pipeline-creation time | Module scope only; a concrete scalar type; the initializer is optional and is the default value ✅[^wgsl] |
   | `let` | each time it is executed | Function scope only; must have an initializer; a concrete constructible type or a pointer type, or also a texture or sampler type when the `texture_and_sampler_let` feature is supported ✅[^wgsl] |
   | `var` | — (mutable) | Rules depend on the address space: see `webgpu/wgsl/types-and-memory-layout.md` |

4. **Const-expressions that cannot be evaluated.** An integer division or remainder by a const-expression zero ✅[^wgsl], an index outside [0, N-1] that is a const-expression ✅[^wgsl], and a floating-point const-expression that overflows or evaluates to NaN (not a number) or infinity ✅[^wgsl] are all shader-creation errors. An expression of an abstract numeric type must not overflow or produce an infinite or NaN value ✅[^wgsl].
5. **Layout and extension violations.** Breaking an address-space layout constraint is a shader-creation error ✅[^wgsl]. So is using `f16` without `enable f16;` ✅[^wgsl], an `enable` directive that lists an extension the implementation does not support ✅[^wgsl], and a `requires` directive that names an unsupported language extension ✅[^wgsl].
6. **A `@must_use` result that is thrown away.** A function call statement whose called function has the `must_use` attribute is a shader-creation error ✅[^wgsl].

### 4. What is refused only when a pipeline is created
1. Override-expressions that are not const-expressions are validated and evaluated only during pipeline creation, after any values the API (application programming interface) provides have been substituted. If the API supplies an `override`'s value, its initializer is not evaluated ✅[^wgsl].
2. An `override` with no initializer is a pipeline-creation error if no value is provided at pipeline-creation time ✅[^wgsl].
3. The same arithmetic and index rules apply one stage later: a zero divisor or an out-of-range index that is an override-expression, and a floating-point override-expression that overflows or evaluates to NaN or infinity, are pipeline-creation errors ✅[^wgsl].
4. A `@workgroup_size` parameter that evaluates to a non-positive value (already a shader-creation error if it is a const-expression) or exceeds the WebGPU upper bound, parameters whose product exceeds that bound, and a fragment input whose interpolation does not match the vertex output at the same location, are pipeline-creation errors ✅[^wgsl].

### 5. What happens at run time instead of a trap
1. **Integer arithmetic.** Division by zero evaluates to the dividend `e1`, for signed and unsigned types; the most negative signed value divided by -1 also evaluates to `e1`; a remainder by zero evaluates to 0 ✅[^wgsl]. Overflow on concrete integer types wraps modulo 2^bitwidth ✅[^wgsl].
2. **Floating point.** Implementations may assume that overflow, infinities and NaNs are not present during shader execution. In such an implementation, an intermediate result that overflows or yields an infinity or a NaN makes the final result an indeterminate value ✅[^wgsl].
3. **Indexing.** An out-of-range runtime index into a fixed-size array value may return an indeterminate value; through a memory view (a reference or pointer to a variable's memory), or into a runtime-sized array, the expression evaluates to an invalid memory reference ✅[^wgsl].
4. **Out-of-bounds access.** Accessing an invalid memory reference is an out-of-bounds access. An implementation will not perform it as written, and executing it generates a dynamic error ✅[^wgsl]. The possible outcomes include, but are not limited to: a trap, where the invocation immediately terminates and stage outputs are set to zero values ✅[^wgsl]; a load that returns the value from any memory location of the `GPUBuffer` bound to the originating uniform or storage buffer variable, or the zero value of the store type ✅[^wgsl]; a store that writes to any memory location of the bound storage buffer, or is not executed ✅[^wgsl].

### 6. Uniformity: an analysis that refuses what it cannot prove
1. A collective operation (for example a barrier, which is a synchronization function such as `workgroupBarrier`, a derivative, or a texture operation relying on an implicitly computed derivative) executes correctly and portably when all invocations execute it concurrently, in uniform control flow ✅[^wgsl]. The specification also lists subgroup and quad operations under collective operations ✅[^wgsl]. "All invocations" means those of the uniformity scope: for a compute shader stage, all invocations in the same workgroup; for the other stages, all invocations for that entry point in the same draw command; and, if the `subgroup_uniformity` feature is supported, all invocations in the same subgroup for subgroup and quad built-in functions ✅[^wgsl]. An expression executed in uniform control flow for which all invocations compute the same value is a uniform value ✅[^wgsl]. The specification marks these definitions as informative: the analysis below is what decides whether a program is valid ✅[^wgsl].
2. The implementation runs a static uniformity analysis and triggers a uniformity failure when it cannot prove that a collective operation executes in uniform control flow ✅[^wgsl].
3. For a function that computes a derivative, the failure is a `derivative_uniformity` diagnostic whose severity defaults to error but can be controlled with a diagnostic filter. For a synchronization function it is an error diagnostic, which results in a shader-creation error ✅[^wgsl]. For a subgroup or quad built-in function it is a `subgroup_uniformity` diagnostic, whose severity also defaults to error and can be controlled with a diagnostic filter ✅[^wgsl]. `derivative_uniformity` and `subgroup_uniformity` are the specification's pre-defined diagnostic rule names ✅[^wgsl].
4. A diagnostic filter has an affected range, a new severity and a triggering rule ✅[^wgsl]. A range filter is a `@diagnostic` attribute at the start of the affected range ✅[^wgsl]; a global filter covers the whole module and is a directive, spelled like the attribute without the `@` and with a terminating semicolon: `diagnostic(off,derivative_uniformity);` ✅[^wgsl]. Diagnostic filters must not conflict ✅[^wgsl].
5. The functions that compute a derivative are `textureSample`, `textureSampleBias` and `textureSampleCompare`, which compute derivatives implicitly to help choose the mip levels to sample, and `dpdx`, `dpdxCoarse`, `dpdxFine`, `dpdy`, `dpdyCoarse`, `dpdyFine`, `fwidth`, `fwidthCoarse` and `fwidthFine` ✅[^wgsl]. Because neighbouring invocations collaborate to compute derivatives, these functions should only be invoked in uniform control flow in a fragment shader ✅[^wgsl]; each of them must only be used in a fragment shader stage ✅[^wgsl]. The synchronization functions (`storageBarrier`, `textureBarrier`, `workgroupBarrier`, `workgroupUniformLoad`) must only be used in the compute shader stage and must only be invoked in uniform control flow ✅[^wgsl].

## Worked example
One shader, taken through the three moments.

**Moment 1: module creation.** A lab run (Dawn, a WebGPU implementation, through the npm package `webgpu` 0.6.2, Node.js 24.22.1, Direct3D 12) passed this source to `createShaderModule()`:

```wgsl
fn f() -> f32 {
  let x: f32 = 1;
  let y: i32 = x;
  return x;
}
```

Line 2 is accepted: `1` is an AbstractInt and converts to `f32` at rank 6. Line 3 is not: `x` is a concrete `f32` and nothing converts it to `i32`. The call did not throw; `getCompilationInfo()` returned one message of type `error` at line 3, column 7, "cannot initialize 'let' of type 'i32' with value of type 'f32'", and the surrounding error scope held a `GPUValidationError` ✅[^lab]. The specification's own example of the rule is `let some_f32 : f32 = some_i32;`, a type error ✅[^wgsl]. The fix is an explicit conversion: `let y: i32 = i32(x);`.

**Moment 2: pipeline creation.** Add the specification's override pair, used by an entry point:

```wgsl
override a : i32 = 0;
override b = 1 / a;
```

The module still compiles. Creating a pipeline gives no error if `b` is overridden, no error if `a` is overridden to a non-zero value, and a pipeline-creation error if `a` is 0 and `b` is not overridden ✅[^wgsl]. With `override b = a / 0;` instead, the error is a shader-creation error whatever is overridden, because the zero divisor is a const-expression ✅[^wgsl].

**Moment 3: execution.** With `a` overridden to 4 the pipeline is created. A runtime division `x / y` in the shader with `y` equal to 0 then produces `x`; it is not an error ✅[^wgsl].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `1u + 2.5` | Shader-creation error | `1u` is a `u32`; there is no feasible automatic conversion from a GPU-materialized integer scalar type to a floating point type ✅[^wgsl] |
| `var i32_demotion : i32 = 1.0;` | Invalid | No feasible conversion from floating point to integer ✅[^wgsl] |
| `let i32_too_large_2 = 2147483648;` | Shader-creation error | AbstractInt to `i32` is selected, and the value is out of range ✅[^wgsl] |
| An unsuffixed floating-point literal that must become concrete with no type required of it, as in `let x = 1 + 2.5;` | It becomes `f32`, never `f16` | Conversion to `f32` is always preferred over `f16`, so automatic conversion produces an `f16` only where the `f16` extension is enabled ✅[^wgsl] |
| A conditional value | Use `select(f, t, cond)`: it returns `t` when `cond` is true and `f` otherwise | The false value comes first ✅[^wgsl] |
| A pointer stored in a variable | Not possible | The storable types are the concrete plain types, texture, sampler and buffer types ✅[^wgsl] |
| `textureSample` inside `if (pos.x < 0.5)` on the fragment `position` | `derivative_uniformity` error | The condition depends on a non-uniform value; moving the call out of the `if`, or making the condition a uniform value such as one read from a uniform buffer, makes the program valid ✅[^wgsl] |
| `diagnostic(off, derivative_uniformity);` to silence that error | The module compiles, but a derivative computed in non-uniform control flow is an indeterminate value ✅[^wgsl] | A reply in a gpuweb discussion (Rank 6) suggests the filter and says its author cannot confirm whether it hurts performance ✅[^gh4332]; it removes the message, not the cause |
| The error appears after a browser update | A user reported "'textureSample' must only be called from uniform control flow" after updating Chrome; a participant answered that no new restriction was added: a bug had been fixed that sometimes hid uniformity-analysis violations, as they recalled only in shaders with more module-scope declarations than some constant (Rank 6) ✅[^gh4332] | The shader was already invalid; the asker fixed it by removing two early returns and multiplying the final colour by a 0-or-1 factor ✅[^gh4332] |
| An out-of-bounds access in a shader that also uses a barrier or a derivative | A call to `workgroupBarrier` may hang the shader, and derivatives may yield invalid results | An out-of-bounds access invalidates the assumptions of the uniformity analysis ✅[^wgsl] |
| A vertex `position` output with w equal to 0 | A dynamic error | Stated with the built-in value ✅[^wgsl] |
| Host bytes that do not match the struct layout | A dynamic error per the specification ✅[^wgsl]; a tutorial site (Rank 3) reports that in practice "You won't get an error" and the shader reads bad data ✅[^wgf-layout] | Buffer data are shared without reformatting |
| A compile error with no handler | In Google's codelab (Rank 4), the compiler prints detailed messages to the developer console ✅[^codelab] | — |
| MDN's sample: a missing `)` in a function declaration | `getCompilationInfo()` gives a first message with `lineNum` 9, `message` "expected ')' for function declaration", `type` "error" ✅[^mdn-ci] | — |
| A tutorial snippet with `-> @builtin(position): vec4f` or `;` between struct members | Do not copy it | One tutorial site (Rank 3) uses those forms ✅[^wgf-wgsl]; the specification's examples separate struct members with commas ✅[^wgsl] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `const` | Fixed at shader-creation time, so its errors are shader-creation errors; first in the specification's order of preference (`const`, `override`, `let`, `var`), which "will generally result in the best overall performance of a shader" ✅[^wgsl] | The value cannot differ between pipelines |
| `override` | One module serves several pipelines with different values; may size a `@workgroup_size` | Errors that depend on its value appear only when a pipeline is created ✅[^wgsl] |
| `let` | Any runtime value, immutable | Function scope only ✅[^wgsl] |
| `var` | Mutable data | Last in the specification's order of preference ✅[^wgsl] |
| Restructure code so a derivative call is in uniform control flow | The value is defined | More code: compute the sample first, then select |
| Turn `derivative_uniformity` off or down to `warning` | The module compiles unchanged | The derivative may be an indeterminate value ✅[^wgsl] |
| Guard indices yourself, as Chrome's compute article does with an early return when `global_id` is outside the matrix ✅[^chrome-compute] | Defined behaviour for every invocation | A comparison per invocation |

## Takeaways
- Read both places: `getCompilationInfo()` for shader-creation diagnostics, and the validation error of pipeline creation for override-dependent ones. [rule-candidate]
- Convert concrete types explicitly (`f32(x)`, `i32(x)`); only unsuffixed literals convert by themselves.
- Prefer `const`, then `override`, then `let`, then `var`.
- Do not treat a clean compile as proof of correct output: integer division by zero, out-of-range indices and mismatched buffer layouts give no error message: they produce wrong values, or for an out-of-bounds access possibly a trap. [rule-candidate]
- Fix a uniformity error by moving the call or making the condition uniform; a diagnostic filter only hides it. [rule-candidate]

## Verification status
- Verified: 95 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/webgpu/lab-2026-12-16/` — one run of `lab.mjs` on 2026-12-16: npm package `webgpu` 0.6.2 (Dawn bindings), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on Direct3D 12; probe P3 (a WGSL type error reported through `getCompilationInfo()`). An observation of one implementation on one machine. [^lab]
- `webgpu/wgsl/wgsl-deep-dive.md` — the deep dive this doc was distilled from.
- [WebGPU Shading Language, W3C Candidate Recommendation Draft, 28 November 2026](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: How it works, Worked example, the specification side of Edge cases and Trade-offs. [^wgsl]
- [GPUCompilationInfo](https://developer.mozilla.org/en-US/docs/Web/API/GPUCompilationInfo) — MDN Web Docs, living. Rank 3. Backs: How it works §2, the missing-parenthesis case. [^mdn-ci]
- [WebGPU Memory Layout](https://webgpufundamentals.org/webgpu/lessons/webgpu-memory-layout.html) — WebGPU Fundamentals, living. Rank 3. Backs: Edge cases, the silent layout mismatch. [^wgf-layout]
- [WebGPU WGSL](https://webgpufundamentals.org/webgpu/lessons/webgpu-wgsl.html) — WebGPU Fundamentals, living. Rank 3. Backs: Edge cases, tutorial syntax. [^wgf-wgsl]
- [Your first WebGPU app](https://codelabs.developers.google.com/your-first-webgpu-app) — Google Codelabs, living. Rank 4. Backs: Problem, messages in the developer console. [^codelab]
- [Get started with GPU Compute on the web](https://developer.chrome.com/docs/capabilities/web-apis/gpu-compute) — Chrome for Developers, 2019, updated 2025. Rank 4. Backs: Trade-offs, the index guard. [^chrome-compute]
- [textureSample must only be called from uniform control flow (discussion #4332)](https://github.com/gpuweb/gpuweb/discussions/4332) — gpuweb GitHub discussion, 2023. Rank 6. Backs: Edge cases, the uniformity report and the filter advice. [^gh4332]

## Related
- `webgpu/wgsl/types-and-memory-layout.md` — the layout constraints whose violation is a shader-creation error.
- `webgpu/wgsl/entry-points-and-built-ins.md` — stage rules, `@workgroup_size`, built-in values and the categories of built-in functions.
- `webgpu/wgsl/lay-out-a-buffer-for-a-wgsl-struct.md` — avoiding the silent layout mismatch.
- `webgpu/model/` — error scopes, `uncapturederror` and how a validation error is delivered.
- `webgpu/resources-and-pipelines/` — pipeline creation and the `constants` that set `override` values.
- `webgpu/compute-and-performance/` — a debugging procedure for a WebGPU page.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `floating-point/special-values-and-exceptions.md` — NaN and infinity, which WGSL lets implementations assume absent at run time.
