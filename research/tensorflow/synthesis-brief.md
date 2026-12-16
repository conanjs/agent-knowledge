# Synthesis brief: TensorFlow deep dives to typed docs

For an agent that turns one judged deep dive (`research/tensorflow/<run>/doc.md`) into the docs of one subtopic of `knowledge/tensorflow/`. `REPO` is the worktree root.

## Read first
1. `REPO/frameworks/knowledge/schemas/_system.md`, `knowledge-doc.schema.md`, `deep-dive.schema.md` (its Synthesis section), `topic-index.schema.md`.
2. Your run's `doc.md`, `report.md` (the judge's warnings and the open points) and `sources.json`; the saved pages are in the run's `cache/`.
3. `REPO/research/tensorflow/lab-2026-12-16/README.md` and the `out-*.txt` files your subtopic uses.
4. As a model of finished docs: `REPO/knowledge/nestjs/fundamentals/` (index, one concept doc).

## Write (only inside `REPO/knowledge/tensorflow/<subtopic>/`)
1. **Promote the deep dive** to `<subtopic>-deep-dive.md`: copy `doc.md`, set `topic: tensorflow/<subtopic>`, fix relative links for the new location (it sits two folders below `knowledge/`), fill `synthesized-into` with `{ path, on: 2026-12-16 }` entries. Change no claim, number or marker: the judge's PASS covers the text as it is.
2. **Typed docs** (`knowledge-doc/v1`, `ranked-sources: true`, `topic: tensorflow/<subtopic>`, `derived-from: [tensorflow/<subtopic>/<subtopic>-deep-dive.md]`, `status: verified`, `last-verified: 2026-12-16`, `last-updated: 2026-12-16`), the ones your task names. Section names and order exactly as the schema's type table; Verification status line exactly `- Verified: <n> claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16` with `<n>` the real count of ✅ in the doc (singular "claim" for 1).
3. **`index.md`** (`topic-index/v1`, `kind: subtopic`, `topic: tensorflow/<subtopic>`): one row per doc, Type and Status copied from each doc's front matter, the deep dive as Type `deep-dive`.

## Rules
- Every claim carries ✅ and a footnote to the **original** source (copy the URL, title, publisher, year and rank from the deep dive's References). Before you reuse a claim, re-read its passage in the run's `cache/` file; say no more than the passage: keep modal verbs, conditions, versions and numbers. A claim you cannot find in a saved page or a lab output is left out, and listed in your reply.
- Where the judge's report names a warning (an overstated claim), write the typed doc's version with the source's own wording, not the deep dive's.
- Lab evidence: cite the output file as a local artifact, for example ``- `research/tensorflow/lab-2026-12-16/out-core.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run; <what it shows>. [^lab]``. Word a lab claim as an observation with its version ("in the lab run, …"), never as a rule; copy the printed values exactly. A lab footnote may back any section. Local-artifact entries carry no rank and go first in References, as in `knowledge/nestjs/best-practices.md`.
- Rank quarantine (KB-15): Mechanism and Catalog sections cite Rank 1–4 only; Rank 6 only in Edge cases, Trade-offs, Troubleshooting, Lookup notes. References ordered by rank. Every footnote defined is used, and every one used is defined.
- Open conflicts (`⚖️ open conflict`) stay only in a pitfalls section, both sides with their sources.
- KB-6: each technical term gets a plain-English analogy and one concrete artifact at first use; spell out every abbreviation at first use. KB-7: the doc stands alone (no "as discussed", no reference to this brief or to "the run"). KB-8: do not copy a table or paragraph between your docs; link instead. KB-2: no company-specific facts.
- Concept docs at most about 400 lines. A concept doc's Mental model has both an analogy and an artifact (code). Worked example is one end-to-end run with real values (the lab outputs are good for this).
- Link, do not repeat, the theory in `knowledge/machine-learning/`, `knowledge/python/`, `knowledge/floating-point/`, `knowledge/performance/` (paths in Related are relative to `knowledge/`, for example `machine-learning/deep-learning/training-loop-and-debugging.md`; check each path exists). Sibling subtopics of this topic: `tensorflow/core/`, `tensorflow/keras/`, `tensorflow/data/`, `tensorflow/devices-and-performance/`, `tensorflow/deployment/`, `tensorflow/install-and-versions/` (link by folder; their docs are being written at the same time).
- Do not touch anything outside your subtopic folder: not `knowledge/tensorflow/index.md`, not `knowledge/index.md`, not `TRACKER.md`, not other subtopics. Do not commit.

## Check, then reply
Run `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` from `REPO`. Other agents write sibling folders at the same time, so ignore failures about other folders and about `tensorflow/index.md` not listing your subtopic; fix every FAIL and warning that names a file of yours. Reply in at most 20 lines: the files written with their ✅ counts, claims you left out and why, the judge warnings you corrected, anything you could not verify.
