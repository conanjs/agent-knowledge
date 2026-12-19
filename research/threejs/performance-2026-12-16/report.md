# Report: performance-2026-12-16

Saved by the caller from the orchestrator's step 10 reply (2026-12-16).

- **Verdicts:** round 1 FAIL 4.0 (citation 5, rank 5, grounding 2, structure 4; 71/71 checkable; 63 entail, 7 overstate, 1 contradicted). Criticals: the `Info` page tied to `WebGPURenderer` twice with no saved page saying so; the `LOD` hysteresis formula wrong (the code lowers each level's own distance, not the camera distance). Patch fixed them plus 4 warnings and added a merge / instance / batch decision table (§6.13). Round 2 PASS 4.5 (5/5/4/4; 80/80 checkable; 79 entail, 1 overstates). Doc `status: verified`, `last-verified` 2026-12-16, 80 ✅, no probes.
- **Open after PASS:** soft warning on §6.3 (the dispose guide says leftover internal resources "could be related to" `envMap`, `scene.background`, `scene.environment`; the doc names them as definite examples); §4.3, §4.7, §4.8 describe example code without run output.
- **Tokens:** taxonomy 68,168; ground-truth 107,248; practitioner 88,730; pitfall 93,133; judge round 1 187,125; judge round 2 182,157 (agents 726,561); orchestrator 203,093 (task notification); total 929,654.
- **Sources:** 20 tier B rated Rank 1 (threejs.org docs and manual, repository at r187), discourse.threejs.org Rank 6 (§6 only); WHATWG spec tier A Rank 1. Proposed rules (none added): `threejs.org/docs/`, `threejs.org/manual/` Rank 1; `github.com/mrdoob/three.js/` and `raw.githubusercontent.com/mrdoob/three.js/` Rank 1; no rule for discourse.threejs.org.
- **Terms:** "`Info` of `WebGPURenderer`" became "the shared `Info` renderer module (`src/renderers/common/Info.js`)".
- **Conflicts:** none. Quotes not found: 3 in round 1 (C24, R15 twice), 0 in round 2.
- **Left out for want of a source:** that `WebGPURenderer.info` uses the shared `Info` module; that the 1.33 factor in the texture-memory formula is the mipmaps; a pixel-ratio cap (linked to fundamentals); the `dispose` event and per-class `dispose()` docs; when `compile` builds and caches programs; which WebGL extension `BatchedMesh` needs; whether `WebGPURenderer` has `compile`, `compileAsync`, `setPixelRatio`; the Inspector add-on and Stats; `InstancedMesh.count` above the constructor count.
- **Lab candidates:** `renderer.info.render.calls` for `BatchedMesh` and indexed `InstancedMesh`; info counts with post-processing and `autoReset`; instances culled after `setMatrixAt` without `computeBoundingSphere`; raising `count` past the allocated size; first-frame stall with and without `compileAsync`.
- **Not covered:** compressed textures (KTX2), measured compile times, `LOD` under WebGPU.
- **Run notes:** the ground-truth cap is 6, so `stage1` and `ledger` need `--cap 6`. Approval: started with the caller's `APPROVED: yes` (V's request of 2026-12-16).
