# Report: support-and-webgl2-2026-12-16

Saved by the calling session from the orchestrator's reply of 2026-12-16.

- **Verdict:** final PASS in round 3. 80 claims, 25 sources; all 80 checkable in every round.
  - Round 1: FAIL, 3.75 (citations 5, ranks 3, grounding 3, structure 4). `requestDevice()` repeated MDN's narrower "rejects only…" wording, and a 64KB limit sat in the WebGL 2 column.
  - Round 2: FAIL, 4.25 (5/3/5/4). The Chrome guide's "uniform bindings up to 64KB" overrode the spec, which makes 65536 bytes only a default the device can raise.
  - Round 3: PASS, 4.75 (5/5/5/4). All 80 claims entail.
- **Notes from the round 3 judge:** §4.2–§4.6 are code quoted from the sources, not runs (the doc says so). The spec makes `createBuffer()` throw a `RangeError` in one case (`mappedAtCreation` with a size not a multiple of 4) that §3.3 does not name; not counted as a violation. The doc was left unchanged after the PASS.
- **Tokens:** taxonomy 88,670; ground-truth 82,929; practitioner 107,438; pitfall 78,657; judges 199,476 + 212,692 + 199,307; orchestrator 247,123. Total about 1,216k.
- **Tier B ranks the judge gave:** Rank 1: W3C Process Document, gpuweb Implementation-Status wiki, the Chrome 113 and 144 posts, Firefox 141 and 147 release notes, WebKit's Safari 26.0 post, dawn-gpu/node-webgpu, Deno's API reference and unstable-flags page, the Deno 2.0 RC post, the wgpu README at v30.0.2, the three.js manual. Rank 4: Chrome's "From WebGL to WebGPU" guide, Chrome's large-scene-rendering guide, web.dev, the Mozilla graphics blog. Rank 6: webgpufundamentals.org, toji.dev. The Summary and §5.1 depend on the wiki being Rank 1.
- **Proposed `source-ranks.json` rules (none added; V decides):** `webkit.org/blog/` 1; `www.firefox.com/en-US/firefox/` 1.
- **Terms:** "Proposed Recommendation" dropped from the search terms (the 2025 Process lists it as retired); none renamed.
- **Open conflicts (⚖️ in §6):** whether WebGPU is on by default in Safari 26 on macOS Sequoia and Sonoma (the wiki ties it to OS 26; WebKit says it ships in Safari 26.0, which also runs on those); Deno's `--unstable-webgpu` (the 2.0 RC post says the flag is no longer needed; the current flags reference still lists it).
- **Quotes not found:** 1 in round 1 (claim C56, rewritten by that round's patch); none in rounds 2 and 3.
- **Values the run's saved pages did not confirm (left out of the deep dive):** Chrome stable 159, Firefox 162.0.1, Deno 2.9.9, Node.js 26.15.0 LTS, Bun 1.4.5, wgpu 31.0.1, npm `webgpu` 0.6.2; a Chrome 113 ship date; the first Deno version with WebGPU.
- **Not covered for want of a source:** a first-party page on Bun (the evidence is a Rank 6 pull request, kept in §6); WebGL context-loss events; the name "GLSL ES 3.00"; texture-coordinate origin; the date of the last CR Snapshot; a name for WebKit's implementation.
- **Worker issues:** the two Chrome seeds were saved in Persian and Hindi, so `?hl=en` copies were used. Other sessions writing `sources.json` at the same time erased three entries; the practitioner worker re-saved those pages.
- **Note:** toji.dev carries an "AI Notice" aimed at AI summarizers; no agent acted on it.

## Pages added by the calling session after the run (2026-12-16)

Saved with `fetch-source.mjs` so the typed docs can state current versions from a saved official page: the chromiumdash stable release feed (Windows), `product-details.mozilla.org/1.0/firefox_versions.json`, `registry.npmjs.org/webgpu/latest`, the GitHub API's latest wgpu release, the Deno v2.9.9 and Bun v1.4.5 release pages, and nodejs.org "previous releases". Apple's Safari release-notes page saved as 53 characters (it needs JavaScript), so no current Safari version is stated.

Later the same day (TRACKER T-jg4bp0): `developer.apple.com/tutorials/data/documentation/safari-release-notes.json`, the data behind Apple's Safari release-notes index (the HTML page needs JavaScript), saved as `cache/cda3b1bc2c0d.txt`; it gives Safari 27.3 as the newest release. Used in `knowledge/webgpu/support/browser-and-runtime-support.md`.

## Edits after the judge's PASS

Recorded by the synthesis step when it promotes the doc into `knowledge/webgpu/support/`.

Promotion of 2026-12-16 to `knowledge/webgpu/support/support-and-webgl2-deep-dive.md`:

- **Claim edits: none.** This report lists no WARN and no soft warning; the round 3 judge's one note (the `RangeError` case of `createBuffer()` that §3.3 does not name) was "not counted as a violation", so §3.3 was left as judged.
- **Front matter, `topic`.** Before: `topic: webgpu`. After: `topic: webgpu/support`. Passage: none (the doc's folder).
- **Front matter, `synthesized-into`.** Before: `[]`. After: `webgpu/support/browser-and-runtime-support.md`, `webgpu/support/detect-support-and-fall-back.md`, `webgpu/support/webgpu-vs-webgl2.md`, each `on: 2026-12-16`. Passage: none.
- **Left as is, to know:** the Summary's Note ("the latest release numbers … are not in this doc, because no saved page stated them") is still true of the deep dive. The eight pages saved after the run now state those numbers; they are used in `browser-and-runtime-support.md` only.
