# Report: resources-and-pipelines-2026-12-16

Saved by the calling session from the orchestrator's reply of 2026-12-16.

- **Verdict:** final PASS in round 1, no patch round. Overall 4.25 (citation integrity 5, rank compliance 4, factual grounding 4, Diátaxis rigor 4). 80 claims, all checkable: 74 entail, 5 overstate, 1 unsupported. Stage 1: validator PASS, ledger PASS. No probes (the harness runtimes have no GPU).
- **Tokens:** taxonomy 98,135; ground-truth 147,802; practitioner 129,545; pitfall 75,335; judge 186,208; orchestrator 238,662. Total 875,687.
- **Tier B sources and the judge's rank:** gpuweb.github.io explainer 1; webgpufundamentals.org (5 pages) 3; Google codelab 4; developer.chrome.com guide 4; toji.dev 6; a lists.w3.org post 6 (the doc wrote Rank 4; cited only in §6).
- **Proposed `source-ranks.json` rules (none added; V decides):** `webgpufundamentals.org/` 3, `codelabs.developers.google.com/` 4, `developer.chrome.com/docs/` 4, `gpuweb.github.io/gpuweb/` 1, `toji.dev/` 6.
- **WARNs left after the PASS (a qualifier the doc dropped):** §2 Buffer ("subject to alignment restrictions"); §3.5 item 3 ("in the steady state" of a visible canvas); §3.5 item 4 (the descriptor is recomputed only if the canvas is configured); §4.4 (the pink result is "on my machine", and the page calls such colors undefined); §5.3 WGSL row ("in a resource interface").
- **Soft warnings:** §6.3 "re-creating a bind group is unnecessary" is the writer's inference; §6.2 states the tutorial's claim about `texture_2d<f32>` and filterable textures without the spec's condition (only when the shader uses it with a sampler).
- **Terms:** none dropped or renamed; the spec's "default pipeline layout" is used, MDN's "implicit bind group layout" only in §6.15.
- **Conflicts:** one open (§6.13): `writeBuffer` "most efficient" (MDN) against "an extra copy that mapped transfer buffers avoid" (webgpufundamentals), both Rank 3. Settled by Rank 1 (§6.15): MDN's "implicit" naming; the codelab's "a view must be a GPUTextureView"; the spec example's `dynamicOffset` against the IDL's `hasDynamicOffset`.
- **Quotes check:** 8 found, 0 missing.
- **Left out for want of a source:** the "queue.submit waits for the GPU" misconception; what the `TEXTURE_ATTACHMENT` typo does at run time; dynamic offsets in practice; a textured quad; high-DPI resizing; MDN listing `writeTimestamp()`.
- **Read but cut to stay within 80 claims (in `ledger/ground-truth.json`):** primitive, multisample, depth-stencil, vertex-layout and texture-view defaults; sampler validation; `getMappedRange` rules; the canvas sRGB note; render bundles beyond a definition; compute pipeline descriptors.

## Edits after the judge's PASS

Recorded by the synthesis step when it promotes the doc into `knowledge/webgpu/resources-and-pipelines/`.

Promoted on 2026-12-16 to `knowledge/webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md`. Passages are in `cache/5f71975aec06.txt` (WebGPU spec) unless another file is named.

| # | Section | Before | After | Passage |
|---|---|---|---|---|
| 1 | §2 Buffer | "each byte addressable by its offset from the start; some buffers…" | "…from the start, subject to alignment restrictions depending on the operation; some buffers…" | lines 3728–3733 |
| 2 | §3.5 item 3 | "For a visible canvas, changes made through the current texture are presented…" | "In the steady state of a visible canvas, changes…" | lines 17067–17071 |
| 3 | §3.5 item 4 | "…replaces the drawing buffer, losing its contents, and recomputes the texture descriptor" | "…and, if the context is configured, recomputes the texture descriptor" | lines 17563–17575 |
| 4 | §4.4 Run | "clearing to `1, 0, 0, 0.01` over a gray checkerboard shows two bright shades of pink instead of a nearly invisible red, because it is an illegal color … Premultiplied, the value is `0.01, 0, 0, 0.01` and looks correct" | "clearing to `1, 0, 0, 0.01` over a gray checkerboard gave two bright shades of pink on the author's machine instead of a nearly imperceptible red; the page says what colors appear is undefined, because it is an illegal color … Premultiplied, the value is `0.01, 0, 0, 0.01` and looks correct" | `cache/214073553912.txt` lines 174–191 |
| 5 | §5.3 WGSL row | "a WGSL resource variable bound to an incompatible WebGPU binding member or binding type…" | "a WGSL variable in a resource interface that is bound to an incompatible…" | `cache/95be865bb5de.txt` lines 14654–14656 |
| 6 | §6.3 Harm (soft) | "…changes what the shader reads, and re-creating a bind group to "refresh" its data is unnecessary. When recording…" | "…changes what the shader reads. When recording…" (the writer's inference, removed) | `cache/23c0653616ca.txt` lines 240–244 |
| 7 | §6.2 second bullet (soft) | the tutorial's claim stated as a rule: "A `texture_2d<f32>` binding gets a layout that requires a filterable texture…" | attributed to the lesson ("under `layout: 'auto'`"), plus the spec's condition: `sampleType` is `"float"` only when the stage statically uses the texture in a texture builtin call that also uses a sampler, `"unfilterable-float"` otherwise | lines 8322–8334; `cache/c3e1824aaacb.txt` lines 137–142 |
| 8 | References, public-gpu post | "Rank 4" | "Rank 6" (the judge's rank), entry moved after the other Rank 6 entry; the spec entry's "Backs:" gained §6.2 | — |

Not claim edits: `topic` set to `webgpu/resources-and-pipelines`; the relative links under Related adjusted for the folder the doc now lives in; `synthesized-into` filled.
