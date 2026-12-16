# Report: post-processing-2026-12-16

Saved by the caller from the orchestrator's step 10 reply (2026-12-16).

- **Verdicts:** round 1 FAIL 3.5 (citation 5, rank 3, grounding 2, structure 4; 73 of 78 entailed; 4 criticals). Round 2 PASS 4.5 (5/5/4/4; 77 of 79 entailed, 2 overstated; 79/79 checkable). Validator and ledger PASS every time; no probes (as planned). Doc `status: verified`, `last-verified` 2026-12-16.
- **Round-1 fixes:** the §1 `OutputPass` sentence cites the how-to manual; docs pages dated "read 2026-12-16" instead of "r187"; "must" on `Lut3DNode` became "can"; the `Pass.js` "last pass is always rendered to screen" comment moved from §5.2 to §6.10; the `options.depthTexture` case added; "makes the scene darker" became "may appear darker".
- **Remaining warnings (doc unchanged after the PASS):** §5.6 "r168: TSL chaining removed" (the guide says "certain chaining features"); the Summary's "must end with `OutputPass`" (no ✅) ignores FXAA after `OutputPass`, which §4.1 and §6.6 state correctly; §6.5 says the composer copies the pixel ratio "once" (`reset()` also re-reads it); §4 shows code walkthroughs, not runs.
- **Tokens:** taxonomy 80,024; ground-truth 121,723; practitioner 80,334; pitfall 98,004; judge round 1 183,175; judge round 2 184,726 (agents 747,986); orchestrator 187,834 (task notification); total 935,820.
- **Sources:** 26 tier B, all Rank 1, judge agreed. Proposed rules (none added): `threejs.org/`, `github.com/mrdoob/three.js/`, `raw.githubusercontent.com/mrdoob/three.js/`; `github.com/pmndrs/postprocessing/` and `pmndrs.github.io/postprocessing/`.
- **Terms:** dropped lowercase `fxaa`, `smaa`, `taau` (no taxonomy fact; `fxaa`, `smaa` later confirmed in the r187 source; `taau` unconfirmed and unused); added `needsSwap`.
- **Conflicts:** none open; the r187 source settled last *enabled* pass vs "last pass", the manual's default depth/stencil texture vs `depthTexture: null`, `composer.setSize(canvas.width, …)` vs logical pixels, `OutputPass` not always last (§6.10, §6.4). Quotes: 8/8 and 3/3 found.
- **Left out for want of a source:** mixing three's and pmndrs passes in one chain; parameters of `UnrealBloomPass`, `SMAAPass`, `TAARenderPass`; an MSAA setup through `samples`; the `renderOutput()` signature; tying pmndrs claims to 6.39.6.
- **Lab candidates:** whether `WebGPURenderer({ antialias: true })` sets `renderer.samples`; a full `WebGLRenderer.setEffects()` setup and whether `antialias` reaches `WebGLOutput`; the composer's render-target size after `setSize(canvas.width, canvas.height)` at pixel ratio 2; the console warning from `new PostProcessing()`.
- **Approval:** started with the caller's `APPROVED: yes` (V's request of 2026-12-16).
