# Report: renderers-and-tsl-2026-12-16

Saved by the caller from the orchestrator's step 10 reply (2026-12-16).

- **Verdicts:** 80 ✅ claims, all checked in both rounds (100% checkable). Round 1 FAIL 4.25 (citation 5, rank 5, grounding 3, structure 4): 76 entails, 3 overstated, 1 unsupported (critical: the Summary said `llms.txt` carries no release number; it pins `three@0.187.0`). Patched 4 claims (version note, `.pow()` in the emissive term, three-bmfont, the wiki's `computerAsync()` typo). Round 2 PASS 4.5 (5, 5, 4, 4): 79 entails, 1 WARN left after PASS (§1 "Materials are node materials", while the r187 particles example also uses `MeshBasicMaterial` with `WebGPURenderer`); §6 has no decision table, §4 no observed output.
- **Tokens:** taxonomy 91,230; ground-truth 105,725; practitioner 81,604; pitfall 110,251; judges 198,043 and 186,101. Agents 772,954; the orchestrator itself 197,025; run total 969,979.
- **Sources (18 tier B):** 16 threejs.org and github.com/mrdoob/three.js pages Rank 1; 2 discourse.threejs.org threads Rank 6. Proposed rules (none added): `threejs.org/` Rank 1; `github.com/mrdoob/three.js/` Rank 1; no rule for discourse.threejs.org.
- **Terms:** none dropped or renamed.
- **Conflicts:** none open; seven settled in §6 for the r187 source or API reference: `colorNode` vec3 (reference) vs vec4 (wiki), older `instancedArray()`/`storage()` parameter names in the wiki; `computeAsync()` deprecated in the r181 migration guide but unmarked in r187 source; `hasFeature()` doc comment says false before init, the code throws; when the WebGL 2 fallback happens; whether `await renderer.init()` is always needed; the old `./tsl` export target; an example's "500k Particles" text vs 200000 in code.
- **Quotes not found:** round 1 one ("release number", the failed claim); round 2 none.
- **Left out for want of a source:** what `a + b` on nodes does; what `ShaderMaterial` does at runtime on r187 `WebGPURenderer`; detecting the active backend (`backend.isWebGPUBackend`); a bundler alias against two copies of `three`; which classic material each `*NodeMaterial` mirrors beyond Basic and Standard.
- **Lab candidates:** `ShaderMaterial` and `onBeforeCompile` on r187 `WebGPURenderer`; whether `computeAsync()` waits for the GPU; `hasFeature()` before init; `+` on nodes inside `Fn`; reading the active backend after the fallback.
- **Not covered:** the r187 release-note items on the animation loop and the `ProxyNodeMaterial` → `NodeMaterialInstance` rename; `geometryNode` in depth; node post-processing (sibling subtopic).
- **Version caveat:** threejs.org pages show no release number and the Migration Guide already has a `187 → 188` section, so those pages may describe the r188 development line; values that matter are also cited from files at tag r187.
