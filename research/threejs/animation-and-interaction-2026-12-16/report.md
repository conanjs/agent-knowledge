# Report: animation-and-interaction-2026-12-16

Saved by the caller from the orchestrator's step 10 reply (2026-12-16).

- **Verdicts:** round 1 FAIL 4.25 (5/5/3/4): §3.4 said the blend mode is "fixed" at action creation, but `blendMode` is a public property read on every update. Round 2 FAIL 4.25 (5/5/3/4): the §5.1 ping-pong note cited the API docs instead of the r187 source. Round 3 PASS 4.5 (5/5/4/4). Claims checkable in all rounds (75, 77, 79). Doc `status: verified`, `last-verified` 2026-12-16, 79 ✅, no ⚠️.
- **Warnings after the PASS:** "with no error" in the §6.4 and §6.6 Harm bullets is not in the cited sources; of §4, only §4.3 is a recorded run (§4.1, §4.2, §4.4 walk through example code).
- **Tokens:** taxonomy 76,748; ground-truth 89,361; practitioner 86,102; pitfall 82,842; judges 191,731, 214,092, 205,579 (agents 946,455); orchestrator 207,708 (task notification); total 1,154,163.
- **Sources:** 23 threejs.org and github.com/mrdoob/three.js pages Rank 1; two discourse.threejs.org threads Rank 6. Proposed rules (none added): `threejs.org/`, `github.com/mrdoob/three.js/` Rank 1 (issues and pull requests stay Rank 6 under the existing GitHub rules); none for discourse.
- **Terms:** none dropped; added `InterpolateBezier` (2303) and the hit's `barycoord`, both in the r187 source.
- **Open conflict (§6.10):** the picking manual's GPU picker seems to apply the device pixel ratio twice; probe-02 shows the arithmetic at ratio 2.
- **Settled conflicts:** the manual says raycasting does not work on skinned meshes, the r187 `Mesh.js` overrules it; the docs give `zeroSlope*` defaults with no condition, the r187 source ignores them under ping-pong. Quotes: none made up.
- **Left out for want of a source:** what a stale camera matrix does to `setFromCamera`; hits missed because of layers; whether `Timer.connect(document)` absorbs hidden-tab time; `SkinnedMesh.js` raycast code (not saved).
- **Not covered:** the controls other than `OrbitControls`; `AdditiveAnimationBlendMode` examples; picking `instanceId`; Pointer Events in the manual.
- **Lab candidates:** raycast against an animated skinned pose without recomputing the bounding sphere; crossfading into an action with weight 0; the GPU picker at pixel ratio 2; instances moved with `setMatrixAt` missed by raycasts; a raycast right after moving the camera, before any render.
- **Approval:** started with the caller's `APPROVED: yes` (V's request of 2026-12-16).
