# Writing guide: Phase 3 of the event-loop-blocking run (shared by every agent)

Written 2026-12-03 by the coordinator. Read it together with `BRIEF.md` (§2 doc map, §3 knowledge-base rules). Paths are
relative to the worktree root `$W`; the lab folder is `$LAB` = `research/javascript/event-loop-blocking/`.

## 1. Steps and owners

| Step | Who | Output |
|---|---|---|
| 1. Part files | every area agent, in parallel | `$LAB/<area>/dd-part.md` |
| 2. Deep dive A | W1 (`node`) assembles `node` + `bun-deno` + `browser` parts | `knowledge/js-runtime/event-loop-blocking/measuring-event-loop-blocking-deep-dive.md` |
| 3. Deep dive B | W4 (`download-server`) assembles `download-server` + `download-browser` parts | `knowledge/js-runtime/event-loop-blocking/downloads-and-the-main-thread-deep-dive.md` |
| 4. Typed docs | assigned later by the coordinator | the four `knowledge-doc/v1` docs of `BRIEF.md` §2 |
| 5. Index, review, validator | coordinator | `index.md`, review notes |

## 2. Numbers: which run to quote

- **Quote the Phase 2 pass** (`$LAB/<area>/out/`, run 2026-12-03 from 00:44 by `tools/run-pass.sh`, one run at a time, with
  `uptime` before and after each run in `<case>.load`; the `.load` file's first line says whether the load gate (one-minute load
  average below 3.0, waited for up to 45 s) was reached). Give each timing as the range over its repetitions, with the number of
  runs, and say the load range of those runs (from their `.load` files) once per table or paragraph.
- A Phase 1 number may appear only where Phase 2 has no run of that case, labelled "preliminary (Phase 1, one run, one-minute
  load N)". Never mix the two silently. If a Phase 2 value contradicts a Phase 1 conclusion in your findings, the Phase 2 value
  governs: fix the conclusion, and say what changed.
- An order or a count that every run agrees on is stated as such ("in 3 of 3 runs"); do not invent a "matched" without saying
  what it means.
- Exit codes: a run whose `.rc` is not `0` (or whose `.load` says `NOT RUN`) is not evidence; say which cases did not run.

## 3. The part file (`$LAB/<area>/dd-part.md`)

English. It holds only your area's material, under exactly these six headings, in this order, each with your `###`
subsections (an empty heading is allowed when you have nothing for it):

```
## 1. Mental model
## 2. Concept architecture
## 3. How it works
## 4. Worked examples
## 5. Reference & invariants
## 6. Trade-offs, pitfalls & misconceptions
## References (part)
## Notes for the assembler
```

- `###` titles start with your runtime or browser where it helps the reader of the merged doc ("### Node.js: one histogram
  sample", "### Chrome: the data pipe and the main thread").
- **Rank map** (`frameworks/knowledge/schemas/_system.md` §4.1): `## 3.` and `## 5.` cite Rank 1 to 4 only; `## 1.`, `## 2.`
  and `## 4.` Rank 1 to 5; `## 6.` Rank 1 to 6. Every ✅ in a section carries a footnote. A Rank 6 source (an issue, a pull
  request, a third-party blog) goes only in `## 6.`.
- **Claim markers:** `✅[^label]` for a claim backed by a source or your lab; `⚠️ unverified` for an inference you could not
  check (say why). No bare claims.
- **Footnote labels** start with your area prefix so the merged doc has no clashes: `n-` (node), `bd-` (bun-deno), `br-`
  (browser), `ds-` (download-server), `db-` (download-browser). One lab label per area: `[^n-lab]`, `[^bd-lab]`, `[^br-lab]`,
  `[^ds-lab]`, `[^db-lab]`; add `[^<p>-prelim]` only if you quote Phase 1.
- **`## References (part)`** lists every footnote you used, in the final format (`_system.md` §2, ranked):
  `- [Title](URL) — Publisher, year. Rank N. Backs: §3 …. [^n-perfhooks]`
  and for the lab, a local entry without a URL:
  ``- Lab: `research/javascript/event-loop-blocking/node/` (scripts, `pass.sh`, outputs in `out/`), Phase 2 pass of 2026-12-03, <builds>, one run at a time, one-minute load <range>. Backs: every ✅[^n-lab]. [^n-lab]``
  The assembler merges and sorts them; you do not need to sort.
- **`## Notes for the assembler`:** a short list: terms you define that others may also define (so the merged doc defines
  each once), cross-area facts the assembler should line up (for example "the 3 ms container floor: also W2 l6"), and
  anything that must go into the merged Summary.
- **Plain English** (`BRIEF.md` §3): every abbreviation spelled out at its first use in your part; each technical term gets a
  one-line analogy and a concrete artifact (an output line, a snippet). Short sentences. Tables for comparisons.
- **Runnable code** (V asked for runnable examples): give the minimal working snippet for each measurement method of your
  area, in `## 4.` or `## 5.`, at most about 25 lines each, and point to the full lab script by path for the rest. Code must
  have run in the lab exactly as shown (or be a trimmed copy of a lab script whose trimmed form you ran once).
- **Do not copy** what existing knowledge-base docs already hold (`BRIEF.md` §2 list): link them with a relative path from
  `knowledge/js-runtime/event-loop-blocking/` (for example `../../javascript/best-practices/nodejs-event-loop-and-threads.md`).
- **Quotes** at most 2 sentences, always cited. Source-code lines may be quoted as short code spans.
- **Length:** about 250 to 450 lines per part. Cut repetition, not evidence.
- Do not write into `knowledge/` in step 1.

## 4. Assembling a deep dive (steps 2 and 3)

- Front-matter (`deep-dive/v1`, `ranked-sources: true`):
  ```yaml
  ---
  schema: deep-dive/v1
  topic: js-runtime/event-loop-blocking
  status: verified          # every claim is ✅ with a footnote, or marked ⚠️ unverified with its reason
  applies-to: ["<builds, one string each>", "<lab dates and conditions>"]
  last-updated: 2026-12-03
  last-verified: 2026-12-03
  synthesized-into: []
  tags: [...]
  ranked-sources: true
  ---
  ```
- `# Title` (a noun phrase), then `## Summary` with `**TL;DR:**`, `**Use this when:**` and `**Depth:**`, then the six
  numbered headings, then `## Verification status` (what was measured when, on which builds, under which load; what was read;
  what was not run and why), `## References` (all entries merged, duplicates merged into one entry with one label, **sorted by
  rank, 1 first**), `## Related` (links to the other deep dive, the existing docs of `BRIEF.md` §2, and the subtopic index).
- Merge, do not concatenate blindly: one definition per term, one table where two parts compare the same thing across runtimes
  (for example one support matrix for Node.js, Bun and Deno), cross-references between parts where a fact connects them.
  Keep every claim and its evidence (knowledge-base rule KB-13 applies to your own merge: nothing correct may be dropped
  without a reason).
- Write your own short `###` openings where the merged doc needs them (deep dive A: "Four questions, four detectors" across
  server and browser; deep dive B: the verdict on the hypothesis, per runtime and browser, at the top of `## 1.` and in the
  Summary).
- Run the validator on the subtopic only: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs knowledge 2>&1 | grep event-loop-blocking`
  from `$W` (plain `node`, no `pnpm`). Fix every FAIL in your file; report WARNs you leave.
