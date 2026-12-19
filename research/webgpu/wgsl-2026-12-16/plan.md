# Plan: WGSL, the WebGPU Shading Language (status on 2026-12-16)

## Question

What is WGSL as the W3C WGSL Candidate Recommendation Draft of 28 November 2026 defines it, and what must a shader author know to write shaders the compiler accepts and buffers whose bytes match the shader's view? That covers its types, memory layout rules, entry points, built-in values and functions, and what the compiler rejects and at which stage.

## Sub-questions per profile

- **taxonomy**: the WGSL spec's own terms and categories, so later workers search for the right words:
  - type families: scalar (`bool`, `i32`, `u32`, `f32`, `f16`), vector, matrix, array (fixed and runtime-sized), structure, atomic, pointer and reference; the abstract numeric types (AbstractInt, AbstractFloat); type properties such as constructible, storable, host-shareable, fixed-footprint and concrete;
  - address spaces (`function`, `private`, `workgroup`, `uniform`, `storage`, `handle`) and access modes;
  - shader stages, entry points and their attributes (`@vertex`, `@fragment`, `@compute`, `@workgroup_size`, `@builtin`, `@location`, `@interpolate`, `@group`, `@binding`, `@id`);
  - error and evaluation categories: shader-creation error, pipeline-creation error, dynamic error; const-expression, override-expression and runtime-expression; diagnostics (severities, filters, triggering rules) and uniformity analysis;
  - language extensions (`enable`) and language features (`requires`) that exist in the 28 November 2026 draft.
  Seeds: the WGSL spec, the MDN WebGPU API page (overview terms only). The terms must match the spec's wording; the knowledge base has no prior WGSL terms to align with (`knowledge/webgpu/` holds only an empty index).

- **ground-truth** (the WGSL spec only, by section): the exact rules and values:
  - the alignment and size table for every host-shareable type, the `roundUp` formula, array stride, structure member offset, `@align` and `@size` attributes;
  - the extra constraints of the `uniform` address space versus `storage` (for example the 16-byte alignment rules for arrays and nested structures, and any language feature that relaxes them in this draft);
  - which types may appear in which address space (atomics, runtime-sized arrays, `bool`, `f16` and `enable f16`);
  - automatic conversion of abstract types (conversion rank, feasible conversions), and that concrete types never convert implicitly;
  - the rules on recursion, `const` vs `override` vs `let` vs `var`, which errors are shader-creation and which are pipeline-creation (for example overflow or division by zero in a const or override expression), and what happens at run time on out-of-bounds access;
  - the list of built-in values with their stage, direction and type; the categories of built-in functions, which are usable in const expressions, and the uniformity requirement of derivative and texture-sampling functions;
  - entry-point rules: what each stage must return, `@workgroup_size` limits, interface matching via `@location`.

- **practitioner**: how experienced users explain and apply these rules, with worked examples that have real inputs and outputs:
  - computing offsets and padding for real structures (a `vec3f` followed by an `f32`, arrays of `vec3f`, matrices), and filling the matching JavaScript `ArrayBuffer` views;
  - writing entry points with `@builtin(position)`, `@location` inter-stage variables, `@builtin(global_invocation_id)`, and `override` constants set from the pipeline;
  - reading the compiler's error messages.
  Seeds: webgpufundamentals.org "WebGPU Memory Layout" and "WGSL", Google's Tour of WGSL.

- **pitfall**: the misconceptions and failures, each with what breaks and the source:
  - "a `vec3f` takes 12 bytes, so an array of them has a 12-byte stride", host structs laid out with C or `std430`-style rules that do not match WGSL;
  - uniform-buffer alignment violations, `bool` or `atomic` in places the spec forbids, `f16` without `enable f16`;
  - expecting implicit `i32`↔`f32` or `u32`↔`i32` conversion, a `?:` operator, recursion or pointers where they are not allowed;
  - derivative or `textureSample` calls in non-uniform control flow and the `derivative_uniformity` diagnostic;
  - assuming integer division by zero or out-of-bounds indexing traps at run time;
  - confusing shader-creation errors with pipeline-creation errors (`override` values checked only when the pipeline is created).

## Out of scope

- The JavaScript API objects (`GPUDevice`, `GPUShaderModule`, pipelines, bind-group layouts), beyond naming where compile messages surface; compute dispatch and performance; browser and runtime support; WebGL 2 / GLSL comparison beyond one mention. Other runs of the same plan cover them.
- IEEE 754 itself (formats, rounding, special values): link, do not repeat.
- Each built-in function's full signature: the doc gives the categories and the rules that matter, and points to the spec section.

## Existing docs to link (not repeat)

- `knowledge/floating-point/ieee-754-deep-dive.md` and `knowledge/floating-point/binary-formats.md`: the binary32 and binary16 formats behind `f32` and `f16`.
- `knowledge/floating-point/special-values-and-exceptions.md`: NaN, infinity and subnormals, for WGSL's floating-point accuracy and special-value rules.
- `knowledge/rust/unsafe/memory-layout-and-repr.md`: size, alignment and padding on the host side (`repr(C)`), for readers matching WGSL structs from Rust or C.
- `knowledge/webgpu/index.md`: the topic index (no docs yet).

## Settings

- Doc: `RUN/doc.md`, `schema: deep-dive/v1`, `topic: webgpu`; proposed final home `knowledge/webgpu/wgsl-deep-dive.md` (V commits it).
- `MODE: full-verified`, `CAP: 4` sources per profile.
- Seeds:
  - taxonomy: https://www.w3.org/TR/WGSL/ , https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API
  - ground-truth: https://www.w3.org/TR/WGSL/ (Candidate Recommendation Draft, 28 November 2026; very large: search the saved text by term)
  - practitioner: https://webgpufundamentals.org/webgpu/lessons/webgpu-memory-layout.html , https://webgpufundamentals.org/webgpu/lessons/webgpu-wgsl.html , https://google.github.io/tour-of-wgsl/
  - pitfall: none (the worker searches).
- Probes: the harness has no WGSL compiler (`node24`, `python3`, `c`, `tsc` only), so claims about what the compiler rejects rest on the spec. A `node24` probe can recompute the worked layout examples (offsets, sizes, strides) with the spec's `roundUp` formula, worded as an observation of that script.
- Workers are told to back off if a site rate-limits: other sessions are fetching at the same time.

## Token estimate

- 4 workers at about 135k each: about 540k.
- This orchestrator (planning, reading passages, writing, Stage 1, patches): about 250k.
- Judge: at most 80 claims at about 2,600 tokens each, about 210k per round; 1 round 210k, up to 3 rounds about 630k.
- Total: about 1.0M with one judge round, up to about 1.4M with two patch rounds.
