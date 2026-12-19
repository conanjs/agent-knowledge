# Report: model-and-validation-2026-12-16

Saved by the calling session from the orchestrator's reply of 2026-12-16.

- **Verdict:** final PASS in round 2. 80 ✅ claims, no probes, no ⚠️.
  - Round 1: FAIL, overall 4.25 (citation integrity 5, rank compliance 5, factual grounding 3, Diátaxis rigor 4); 73 entailed, 6 overstated, 1 unsupported. Critical fail: §1 said Direct3D 12 and Metal leave invalid usage undefined, but the spec's only example is Vulkan. 7 patches made.
  - Round 2: PASS, overall 4.25 (5, 4, 4, 4); 77 entailed, 3 overstated. 80 of 80 claims checkable in both rounds. Stage 1 passed in both rounds. Quotes check: 8 of 8, then 4 of 4 found.
- **WARNs left after the PASS:**
  - §3.8 says timestamps are coarsened "because" the process is shared; the spec gives security and privacy as the reason.
  - §6.1 states as fact a Rank 6 page's claim that an `uncapturederror` listener hides the console message; the spec says the message still shows unless `preventDefault()` is called, and §6.2 does not record this as a conflict.
  - §6.1 drops the page's "probably".
  - §6.2 calls Skia's busy-wait path native; it is the Emscripten (web) build.
  - §4 shows no output from a real run.
- **Tokens:** taxonomy 113,368; ground-truth 132,841; practitioner 101,129; pitfall 81,404; judge round 1 189,944; judge round 2 201,451. Total for these 6 agents 820,137; the orchestrator's own use was not reported.
- **Tier B sources and the judge's rank:** Rank 1 within their own project: the gpuweb explainer, the gpuweb design note `ErrorHandling.md` at commit 2492935, the Chrome WebGPU overview, the Chrome 140 release notes, the Dawn overview at commit a506814, Skia's `DawnErrorChecker.cpp`. Rank 4: Chrome's data-parallel computation guide. Rank 6: both toji.dev pages (the saved pages show no author or role).
- **Proposed `source-ranks.json` rules (none added; V decides):** `gpuweb.github.io/gpuweb/` 1, `dawn.googlesource.com/dawn/` 1.
- **Terms:** none dropped. The spec's "expired" kept over the explainer's "stale"; "logical device" kept as MDN's reader-facing term; the explainer's alias "Contagious Internal Nullability" not used.
- **Open conflicts (⚖️), spec against the gpuweb design note, both Rank 1:** what `popErrorScope()` does in edge cases (which error it returns, a lost device, an empty stack); what calls do after a device loss. Spec-against-explainer conflicts were settled for the spec (the explainer says it is not on the W3C Standards Track).
- **Left out for want of a source:** a table mapping each WebGPU concept to Direct3D 12, Metal and Vulkan (§3.7 rests on Dawn's architecture and Chrome's platform list); a measured cost of error scopes; how a queue works inside.
- **Sourced but cut to stay within 80 claims:** the fallback adapter's definition, resource zero-initialization, probing free memory through failed allocations, buffer mapping as an ownership transfer.
- **Saved but not used:** Chrome's troubleshooting-tips page (causes of a `null` adapter); gpuweb issue #4352.
- **Notes:** the explainer was saved at exactly 65,536 characters, so it may be cut off at the end. The saved toji.dev device-loss page ends with a notice addressed to AI summarizers; it was treated as page content and not acted on.

## Edits after the judge's PASS

Recorded by the synthesis step when it promotes the doc into `knowledge/webgpu/model/`.

Promoted on 2026-12-16 to `knowledge/webgpu/model/model-and-validation-deep-dive.md` with `topic: webgpu/model` and four `synthesized-into` entries. The ✅ count stays 80.

| Section | Before | After | Passage |
|---|---|---|---|
| §3.8, "Timing and denial of service" | "Timestamp query values are aligned to a lower precision because the device timeline typically runs in a process shared by several origins" | "... aligned to a lower precision to mitigate security and privacy concerns; the spec notes that the device timeline typically runs in a process shared by several origins, so cross-origin isolation (COOP/COEP ...) does not isolate these timers" | `cache/5f71975aec06.txt` lines 759–765 |
| §6.1, "`uncapturederror` catches every error I do not scope" | "Listening to it also stops the message from reaching the console, so repeat it yourself if you still want it there ✅[^toji-errors]." (a Rank 6 claim stated as fact) | Sentence removed from §6.1, which now points to §6.2 | `cache/51c21a29bf5a.txt` line 270 against `cache/5f71975aec06.txt` lines 17874–17877 |
| §6.2, new entry "Does an `uncapturederror` listener hide the console message?" | (none) | The guide's claim (Rank 6) kept as the losing side, with its ✅; the spec (Rank 1) governs: user agents should surface uncaptured errors unless `defaultPrevented` is true, so a listener alone does not silence the console and `preventDefault()` does | same two passages |
| §6.1, "The error is reported at the call that caused it" | "for many apps it is enough" | "for a lot of apps that is probably enough" (the page's hedge restored) | `cache/51c21a29bf5a.txt` line 99 |
| §6.2, "Waiting on `popErrorScope()`" | "Skia's native Dawn backend ... waits on each, by busy-waiting or with a `WaitAny` ...  Both hold: the web API is promise-based, and a native caller may choose to block." | "Skia's Dawn backend ... busy-waits on each pop in its Emscripten (web) build and, in native builds, waits with a `WaitAny` whose timeout is the largest `uint64_t`. Both hold: the API is asynchronous, and a caller, in a native build or in an Emscripten build, may still choose to block on each pop." | `cache/24d57fb29a23.txt` lines 102–178 (`#if defined(__EMSCRIPTEN__)`, `busyWait()`), 178–280 (`#else`, `WaitAny`) |

Not edited: the WARN "§4 shows no output from a real run". It names no claim to correct; the typed docs' Worked example sections carry real output from the lab run (`research/webgpu/lab-2026-12-16/`, probes P1, P2, P11, P12).
- **Related, after TRACKER T-22q3w6 (2026-12-16).** Before: "libraries built on WebGPU (planned topics)". After: "libraries built on WebGPU, each a topic of its own". Reason: both topics now exist, on the branches `claude/kb-threejs-478d7a` and `claude/kb-babylonjs-ded36f`. Passage: none.
