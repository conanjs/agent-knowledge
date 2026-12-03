# Synthesis guide: the four typed docs of the event-loop-blocking subtopic (step 4)

Written 2026-12-03 by the coordinator. Read `BRIEF.md` §3, then this file, then the schema
`frameworks/knowledge/schemas/knowledge-doc.schema.md` (sections per type, rules KD-1 to KD-9) and the synthesis steps in
`frameworks/knowledge/schemas/deep-dive.schema.md` §Synthesis. Paths are relative to the worktree root.

## 1. Docs and owners

All in `knowledge/js-runtime/event-loop-blocking/`.

| Doc | Type | Owner | Derived from |
|---|---|---|---|
| `event-loop-lag-metrics.md` | reference | W3 | deep dive A |
| `measure-event-loop-blocking.md` | how-to | W2 | deep dive A |
| `what-runs-on-the-event-loop-thread.md` | concept | W5 | deep dives A and B |
| `downloads-and-the-main-thread.md` | concept | W4 | deep dive B |

Deep dive A: `measuring-event-loop-blocking-deep-dive.md`. Deep dive B: `downloads-and-the-main-thread-deep-dive.md`.

**What each doc is for** (one type per doc, KB-5):
- `event-loop-lag-metrics.md` (reference): the lookup tables. Every meter and API (Node.js `monitorEventLoopDelay`, ELU,
  `gc` entries, `--cpu-prof`, trace events, OpenTelemetry names; Bun and Deno support; the heartbeat; `longtask`, LoAF, Event
  Timing/INP, rAF gaps; clock resolution), with: what one sample is, unit, default and limits, what it misses, which
  runtimes/browsers support it (measured), and the heartbeat floor per platform. No narrative.
- `measure-event-loop-blocking.md` (how-to): one task: "find out whether an operation blocks the event loop, for how long, and
  which function does it". Steps for server runtimes (Node.js first, then what changes in Bun and Deno) and for pages:
  calibrate against a known block, measure, attribute (CPU profile, watchdog, LoAF scripts, trace). `## Verify` gives checks
  with expected results (for example a 100 ms busy-wait must read 100 to 103 ms on the heartbeat).
- `what-runs-on-the-event-loop-thread.md` (concept): the mechanism: which work runs on the thread that runs JavaScript and
  which runs elsewhere, per runtime (Node.js/libuv, Bun, Deno/Tokio) and per browser (Chrome/Edge, Firefox, WebKit): sockets,
  TLS, HTTP parsing, decompression, file I/O, timers, GC, worker threads. Why "async" does not mean "off the JS thread".
- `downloads-and-the-main-thread.md` (concept): the answer to the download hypothesis: the verdict per runtime and browser,
  the five kinds of cost (a) to (e), the worked example, the edge cases (end copies, `text()`/`json()`, Chrome's eager buffer
  and `no-store`, a blocked page stopping its own download, Deno's event interval, workers and structured clone).

## 2. Rules

- **Front-matter:**
  ```yaml
  ---
  schema: knowledge-doc/v1
  type: concept | how-to | reference
  topic: js-runtime/event-loop-blocking
  status: verified
  applies-to: ["<builds, as in the deep dive>", "<lab dates>"]
  last-verified: 2026-12-03
  last-updated: 2026-12-03
  tags: [...]
  derived-from: [js-runtime/event-loop-blocking/<deep dive>.md]
  ranked-sources: true
  ---
  ```
  `status: verified` requires zero `⚠️ unverified` markers (KD-2): an open point goes to Edge cases / Troubleshooting /
  Lookup notes as a plain statement of what was not measured ("not measured: …"), without the ⚠️ marker, or the doc stays
  `draft`. Prefer verified.
- **Sections exactly as the schema's type table**, same names and order (KD-1); then `## Takeaways`, `## Verification status`,
  `## References`, `## Related`. The Verification status line reads exactly
  `- Verified: <n> claims (✅) · Unverified: <n> claims (⚠️) · Last verified: 2026-12-03` (KD-9; singular `claim` for 1).
- **Facts cite the original sources**, not the deep dive (KD-7): reuse the deep dive's References entries (same URL, title,
  rank), with your own short labels. The deep dive appears only as a local artifact entry. Lab claims cite one local lab entry
  (`- Lab: research/javascript/event-loop-blocking/<areas>/ …, Phase 2 pass of 2026-12-03 … [^lab]`), with builds and load as
  in the deep dive.
- **Rank map** for knowledge docs (`_system.md` §4.1): Problem, Mental model, Takeaways, Scope, Goal & prerequisites: Rank 1–5;
  How it works, Steps, Verify, Rollback: Rank 1–4; Worked example: 1–5; Catalog: 1–4; Edge cases, Trade-offs,
  Troubleshooting, Lookup notes: 1–6. Every ✅ in a section with a rank limit carries a footnote.
- **No copied blocks** (KB-8): do not paste any table, code block or paragraph of 5 or more lines from a deep dive or another
  doc. Write the compact form for this doc's job. Code in the how-to: either a short snippet that ran as shown (the lab's
  `*/snippets/*.mjs` files ran once each; you may show a trimmed form only if you run that trimmed form once, as a
  correctness check under `tools/timed.sh`, no timing quoted), or a path to the snippet file.
- **Numbers** are the deep dive's Phase 2 numbers (ranges, runs, load). Do not add new measurements.
- **Plain English** (`BRIEF.md` §3): abbreviations spelled out at first use, an analogy and a concrete artifact in the Mental
  model (KD-5), short sentences.
- **Concept docs ≤ about 400 lines** (KD-6); the reference and how-to as short as their job allows.
- **Takeaways:** short, actionable; tag `[rule-candidate]` on the ones a rules framework could enforce.
- **Related:** the two deep dives, the sibling typed docs, and the existing docs listed in `BRIEF.md` §2 that fit.
- **Do not edit the deep dives or the index**: the coordinator adds `synthesized-into` entries and index rows afterwards.
- Validate: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs knowledge 2>&1 | grep event-loop-blocking`
  from the worktree root (plain `node`). Fix every FAIL in your file; a KD-7 FAIL about the missing `synthesized-into`
  back-link is expected until the coordinator adds it.
