# Report: wgsl-2026-12-16

Saved by the calling session from the orchestrator's reply of 2026-12-16.

- **Verdict:** final PASS in round 2.
  - Round 1: FAIL, 4.00 (citations 5, ranks 4, grounding 3, structure 4); 79 of 79 claims checkable. Critical fail: the doc said the draft names "six" enable-extensions; its table has seven (`atomic_vec2u_min_max` is the seventh). Warnings: the runtime-sized array count lacked the `array_offset` term; the run-time NaN/overflow rule dropped its "in such an implementation" condition. Soft: a host-side layout mismatch is a dynamic error per the spec; §6 had no decision table. All five patched.
  - Round 2: PASS, 4.75 (5/5/4/5); 80 of 80 checkable. Both probes passed (the struct layout and the `vec3f` host-side fill; Node.js 24.22.1, kernel 6.18.58.1-microsoft-standard-WSL2). The probes timed out at 10 s once while Docker was busy and passed on a rerun; no `expect` was changed.
- **Warnings left after the PASS:** WARN §4.6: "a pipeline stage's `constants`" is broader than its MDN source, which covers only the compute stage. Soft, §6 table: the `override` row says its errors appear only at pipeline creation; the spec's `override b = a / 0;` example is a shader-creation error, so it should read "errors that depend on its value".
- **Tokens:** taxonomy 114,890; ground-truth 167,320; practitioner 104,198; pitfall 120,588; judge round 1 200,607; judge round 2 205,070. Total for these agents 912,673; the orchestrator's own use was not reported.
- **Tier B sources and the judge's rank:** Google codelab "Your first WebGPU app" 4; Chrome "GPU compute" article 4; Chrome 144 "What's New in WebGPU" 4; the two webgpufundamentals.org pages 6.
- **Possible `source-ranks.json` rules (none added; V decides):** `webgpufundamentals.org/` 6; `codelabs.developers.google.com/` 4.
- **Terms:** none dropped. "language feature" renamed to the spec's "language extension" (the API's set is still `wgslLanguageFeatures`); "runtime-expression" to "runtime expression". Added: the `immediate` address space, `buffer`/`buffer<N>` types, `@subgroup_size`, `@blend_src`.
- **Conflicts:** none open. Settled by a Rank 1 source: workgroup size (the codelab says it can only change at module creation; the spec allows `override` values); tutorial syntax (`: vec4f` and `;`); turning off `derivative_uniformity` hides the error but the result is still an indeterminate value; the WGSL draft lists `atomic_vec2u_min_max` in two tables, and the WebGPU draft settles it as an enable-extension.
- **Quotes check:** round 1 all found. Round 2: one quote not found (C79), the spec's two-line code comment "override b = a / 0; // shader-creation error, // regardless of attempting to override c"; it looks like a line-joining mismatch, not an invented quote.
- **Left out for want of a source:** that WGSL has no `?:` operator (the doc documents only `select`); field reports of `bool`/atomic/`f16` misuse, implicit-conversion errors, recursion, or a pipeline-against-shader error mix-up (only the spec backs those); which built-in functions are `@const` (only the convention and `abs`).
- **Not covered:** uniformity-graph details, `@invariant`, `@must_use`, texture and sampler types, subgroup and quad function details, the buffer_view and swizzle extensions beyond naming them, a byte-level `mat3x3f` host fill.

## Edits after the judge's PASS

Recorded by the synthesis step when it promotes the doc into `knowledge/webgpu/wgsl/`.

Promoted to `knowledge/webgpu/wgsl/wgsl-deep-dive.md` on 2026-12-16 (`topic: webgpu/wgsl`; status stays `verified`).

1. **§4.6 (WARN: broader than its source).**
   - Before: "On the API side, a pipeline stage's `constants` member keys each value by the constant's numeric ID …"
   - After: "On the API side, the `constants` member of the `compute` stage object passed to `createComputePipeline()` keys each value by the constant's numeric ID …"
   - Passage: `cache/36166e08deae.txt` lines 305–315 (MDN `createComputePipeline()`, Parameters → `descriptor` → `compute` → `constants`): "Depending on which constant you want to override, the id may take the form of the numeric ID of the constant, if one is specified, or otherwise the constant's identifier name."
2. **§6 Trade-offs table, `override` row (soft warning).**
   - Before: "fixed at pipeline-creation time, so its errors appear only when a pipeline is created"
   - After: "fixed at pipeline-creation time, so errors that depend on its value appear only when a pipeline is created"
   - Passage: `cache/95be865bb5de.txt` lines 8248–8252 (override-expressions other than const-expressions are validated only during pipeline creation) and 8305–8307 (`override b = a / 0;` is a shader-creation error).
3. **Not claims:** the Related links were re-pointed for the new folder (`../index.md`, `../../floating-point/…`, `../../rust/unsafe/…`), and `synthesized-into` lists the four typed docs. The two tagged probe blocks and their References entries (`probes/probe-01.js`, `probes/probe-02.js`) are unchanged; `validate-docs` accepts them as written.

## Re-read of the typed docs, 2026-12-16 (TRACKER T-cc861t)

The first review re-read a sample of 87 of the 346 ✅ claims in `knowledge/webgpu/wgsl/`. This pass re-read all of them, one subagent per doc, each claim against the saved page its footnote cites (`cache/95be865bb5de.txt` for the WGSL draft, `cache/5f71975aec06.txt` for the WebGPU draft, the other saved pages and the lab files for the rest). Most errors were of the kind the first review found: a condition the source states was dropped, or a list of examples read as a complete list.

| Doc | ✅ claims re-read | Corrected | Other changes |
|---|---|---|---|
| `types-and-memory-layout.md` | 111 | 7: the extension that enables `atomic<vec2<u32>>`; struct alignment 16 only for `f32` and `vec3<f32>` members; `z`/`w` component offsets only for N ≥ 3 / N ≥ 4; whose type needs a creation-fixed footprint; the `immediate` address space is declared at module scope; a runtime-sized buffer's binding size; `std140` described only as a GLSL buffer layout | — |
| `lay-out-a-buffer-for-a-wgsl-struct.md` | 32 | 3: `roundUp` defined for positive integers; "some later offsets moved" with the source's "probably"; integer copies drop the fraction (the float-view cause removed, as no saved page backs it) | Every offset recomputed, none wrong. Added the third `uniform` rule from the spec's RequiredAlignOf table (array and structure members at a multiple of `roundUp(16, AlignOf(T))`): 33 claims |
| `entry-points-and-built-ins.md` | 118 | 1: a resource excludes override-declarations, immediate data and stage inputs and outputs | Uniformity: the table moved to `what-the-compiler-rejects.md` §6 and replaced by a pointer; the duplicate lookup note and its Rank 6 reference removed; the 17.6, 17.7 and 17.11 rows keep their stage rule; the takeaway now keeps the spec's "must"/"should"; the gpuweb discussion's title corrected; the Related list gained the three.js and Babylon.js links (T-22q3w6): 107 claims |
| `what-the-compiler-rejects.md` | 85 | 7: integer division "by zero"; the abstract-conversion table is not complete; `let` may hold textures and samplers with `texture_and_sampler_let`; `@workgroup_size` products; collective operations given as examples; when an unsuffixed float literal becomes concrete; what the gpuweb reply said was fixed. 4 unmarked sentences corrected (TL;DR, a code comment, a takeaway, a Related entry) | §6 is now the one home of the uniformity rules: subgroup and quad operations as collective operations, all three uniformity scopes, uniform value, informative definitions, `subgroup_uniformity`, the derivative functions with the "should" and "must" rules, the synchronization functions: 95 claims |

Validator: `pnpm run validate-docs` PASS, no warning in `knowledge/webgpu/`. The deep dive `knowledge/webgpu/wgsl/wgsl-deep-dive.md` was not re-read: the judge checked it.
