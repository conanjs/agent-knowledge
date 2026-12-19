# Synthesis brief (shared by the five WebGPU runs)

You promote one judged deep dive into the knowledge base and synthesize it into typed docs. Everything is written in English. `REPO` is `D:\Company\agent-knowledge\.claude\worktrees\kb-webgpu-353018`. Your prompt gives `RUN` (the run folder under `REPO/research/webgpu/`), `SUB` (the subtopic folder under `REPO/knowledge/webgpu/`), the deep dive's file name and the typed docs to write.

## Read first

- `REPO/frameworks/knowledge/schemas/_system.md`, `knowledge-doc.schema.md`, `deep-dive.schema.md` (§Synthesis), `topic-index.schema.md`.
- `RUN/doc.md` (the deep dive), `RUN/report.md` (the judge's remaining warnings), `RUN/sources.json` and the ledgers in `RUN/ledger/`.
- One finished model: `REPO/knowledge/nestjs/fundamentals/index.md` and one typed doc next to it.
- `REPO/research/webgpu/lab-2026-12-16/README.md`: a lab run of 12 probes on 2026-12-16 (Dawn through the npm package `webgpu` 0.6.2, Node.js 24.22.1, Direct3D 12, Intel UHD). You may cite a probe as a local artifact where it shows a behaviour your doc states, worded as an observation with those versions, never as a rule.

## Steps

1. **Promote the deep dive.** Copy `RUN/doc.md` to `knowledge/webgpu/SUB/<deep dive name>`. Set `topic: webgpu/SUB`. Fix only what `RUN/report.md` lists as a WARN or soft warning: re-read the passage in `RUN/cache/` and restore the source's qualifier or condition, or correct the rank label; a claim you cannot support from the passage is removed. Change no other claim. Append each such edit (section, before, after, passage) to `RUN/report.md` under "Edits after the judge's PASS". If the doc is `draft` with Known issues, keep it `draft`.
2. **Synthesize** the typed docs named in your prompt, each a `knowledge-doc/v1` doc with `ranked-sources: true`, `derived-from: [webgpu/SUB/<deep dive name>]`, `topic: webgpu/SUB`, the fixed sections of its type, in order. You may split or merge the planned docs if the material calls for it; one type per doc.
   - Every claim is re-checked against the original page saved in `RUN/cache/` (find the passage through the ledgers' `loc.lines`) and cites that page, never the deep dive. Keep the modal verb, conditions, numbers and versions exactly. Material the ledgers hold but the deep dive cut (the report lists it) may be used the same way.
   - A claim with no saved passage is left out. A `verified` doc holds no `⚠️`. Set `status: verified`, `last-verified: 2026-12-16` only when every ✅ was re-read; otherwise `draft`.
   - Section rank rules (KB-15): Mechanism and Catalog sections cite Rank 1–4 only; pitfalls (Edge cases, Trade-offs, Troubleshooting, Lookup notes) may cite any rank. References are ordered by rank, each `- [<page title>](<url>) — <publisher>, <year>. Rank <n>. Backs: <what>. [^label]`.
   - Every technical term gets a plain-English analogy and one concrete example at first use; every abbreviation is spelled out at first use (GPU = graphics processing unit). The doc stands alone (no reference to a chat, a run or "the judge"). Own words; quotes at most 2 sentences. Do not copy tables or paragraphs between docs: link.
   - A concept doc stays under about 400 lines. The Verification status line reads exactly `- Verified: <n> claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16`, with `<n>` the real count of ✅ in the body ("1 claim" when singular).
   - `applies-to` gives the spec draft date ("WebGPU W3C Candidate Recommendation Draft, 16 November 2026" or "WGSL W3C Candidate Recommendation Draft, 28 November 2026") and any product versions the sources state.
   - Related: link sibling subtopics by path (`webgpu/model/`, `webgpu/resources-and-pipelines/`, `webgpu/wgsl/`, `webgpu/compute-and-performance/`, `webgpu/support/`), `webgpu/best-practices.md`, and where they apply `floating-point/`, `performance/`, `threejs/`, `babylonjs/` (the last two are other topics being written elsewhere: name them by path only, write nothing there).
3. **Link back and index.** Add `{ path, on: 2026-12-16 }` entries to the deep dive's `synthesized-into`. Fill the Docs table of `knowledge/webgpu/SUB/index.md` (one row per doc, deep dive with Type `deep-dive`, Type and Status copied from front matter). Touch no other file under `knowledge/`: not `knowledge/webgpu/index.md`, not `knowledge/index.md`, not other subtopics.
4. **Validate.** From `REPO`: `pnpm run validate-docs`. Fix every FAIL and every warning that names your files. Do not run git commands that change state; do not commit.

## Report (at most 25 lines)

The files written, each doc's type, status and ✅ count; the post-PASS edits; claims dropped and why; 8 to 12 candidate best practices from your material, each as: situation, practice, evidence (the doc and the source or lab probe behind it); what you could not cover.
