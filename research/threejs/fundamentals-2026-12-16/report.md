# Report: fundamentals-2026-12-16

Saved by the caller from the orchestrator's step 10 reply (2026-12-16).

- **Verdict:** PASS in round 1, no patch round. Doc `status: verified`, `last-verified: 2026-12-16`, no ⚠️ claims. Scores (of 5): citation integrity 5, rank compliance 5, factual grounding 4, structure 4, overall 4.5. The judge checked all 78 ✅ claims (100%): 71 fully backed, 7 say a little more than their source. No probes. Stage 1 passes with no warnings; 4 ledgers with 0 errors; the `quotes` check found all 9 judge quotes.
- **Tokens:** taxonomy 71,498; ground-truth 115,881; practitioner 80,830; pitfall 99,432; judge 188,774. Agents total 556,415; the orchestrator itself 187,500; run total 743,915.
- **Sources:** 21, all tier B, all rated Rank 1 by the judge. Proposed rules (not added, V decides): `threejs.org/` Rank 1 (the forum is on `discourse.threejs.org`); `github.com/mrdoob/three.js/` Rank 1 with `/issues/`, `/pull/`, `/discussions/` staying Rank 6.
- **Terms dropped in step 2:** `traverse`, `DEFAULT_MATRIX_WORLD_AUTO_UPDATE` (later used, from the ground-truth ledger), `focus`, `getEffectiveFOV`, `setFocalLength`. None renamed.
- **Open conflicts (⚖️):** §6.6 `OrthographicCamera.near` ("greater than 0" vs "0 is a valid value"); §6.7 the manual against `setPixelRatio(devicePixelRatio)` vs the r187 example doing it.
- **Judge WARNs left unchanged after PASS:** §3.4 drops "by default"; §3.6 omits that `Clock.getDelta()` returns 0 when stopped; §6.4 generalizes "same issues" to every depth option; §6.3/6.5/6.6 call threejs.org pages "the r187 docs"; §4.4 has no input/output; §6 has no decision table.
- **Left out for want of a source:** right-handed coordinates; what one unit means; frame-rate-dependent animation; layers and lights/shadows, where `Raycaster` checks layers; what `updateProjectionMatrix` computes; `WebGLAnimation` wrapping `requestAnimationFrame`; a pixel-ratio cap such as `Math.min(devicePixelRatio, 2)`; render on demand with `setAnimationLoop`; GPU support for depth options.
- **Lab candidates:** `OrthographicCamera` with `near = 0`; `child.updateMatrixWorld()` after moving the parent; reading `matrixWorld` between renders; `Clock`/`Timer` deltas after a hidden tab; `capabilities.reversedDepthBuffer` per browser; `getSize()` vs `getDrawingBufferSize()`.
- **Not covered:** geometry, materials, lights, animation, `WebGPURenderer` and TSL, post-processing, performance (other runs).
