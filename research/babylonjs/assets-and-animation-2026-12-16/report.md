# Report: assets-and-animation-2026-12-16

Saved by the calling session from the research-orchestrator's final reply (2026-12-16). The plan was approved by the calling session under V's request of 2026-12-16 (`research/babylonjs/research-plan.md`).

- **Verdicts** (citations, ranks, grounding, structure; all claims checkable each round): round 1 FAIL 4.0 (5/4/3/4): an import path cited only to a source file where it does not appear; the docs page added as a second citation. Round 2 FAIL 4.0 (5/3/4/4): §5.5 stated the WebGL2 morph-target limit as settled while §6 calls it an open conflict. Round 3 PASS 4.5 (5/5/4/4): 80 of 80 checked, 79 backed, 1 overstated. `status: verified`, `last-verified: 2026-12-16`, no ⚠️.
- **WARN left (no edits after a PASS):** §5.5 "16 → 32 texture reads per vertex per instance per frame": the page gives it only for instances or thin instances with `computeBonesUsingShaders = true` and bone matrices in a texture; the doc states it for all GPU skinning. §4 snippets never ran (no Babylon.js in the harness); labelled illustrative.
- **Tokens:** taxonomy 82,321; ground-truth 108,782; practitioner 93,816; pitfall 95,886; judges 213,263, 197,007, 190,208; total about 981k.
- **Tier B sources (21):** Rank 1: 17 doc.babylonjs.com pages, 4 source files at tag 9.40.0, the Khronos glTF 2.0.1 spec; Rank 6: 2 forum threads (§6 only). Judge agreed.
- **Proposed `source-ranks.json` rules (none added; V decides):** `doc.babylonjs.com/` → 1; `github.com/BabylonJS/` → 1 (issues and PRs stay 6); `registry.khronos.org/glTF/` → 1. No rule for forum.babylonjs.com.
- **Terms (step 2):** "SceneLoader class (legacy)" → "SceneLoader (class, @deprecated in the 9.40.0 source, still available)"; "Asset Containers" → `AssetContainer`; ".glTF File Loader Plugin" → "glTF file loader plugin".
- **Open conflicts (§6):** whether the 16-attributes-per-mesh warning also limits morph targets on WebGL2 or only WebGL1; the Asset Manager guide says 7 task types but documents 8. Dropped: `GLTFFileLoader.IncrementalLoading` (docs: settable; source: `@internal`; glTF 1.0 only, out of scope).
- **Quotes:** none missing in all three rounds.
- **Left out for want of a saved source:** the `GLTF2Export` exporter API and the full list of built-in glTF extensions; configuring the Draco and meshopt decoders; `ContainerAssetTask`; `beginAnimation` parameters beyond `loop`; a source that `.rotation` is ignored once `rotationQuaternion` is set; double or missing dispose in 9.x (only a 2023 5.x forum thread); a combined retargeting + `instantiateModelsToScene` example; a walk/run blend using the group's `weight`.
- **Run problem:** concurrent writes to `sources.json` lost two entries; both pages were re-fetched with the same SHA-256.
