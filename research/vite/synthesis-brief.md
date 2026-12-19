# Synthesis brief for the Vite topic (2026-12-16)

One agent per research run. You turn one judged deep dive (`research/vite/<run>/doc.md`, `status: verified`) into the knowledge base: the deep dive itself, plus small typed `knowledge-doc/v1` docs. Write in English.

## Read first (once)

- `AGENTS.md`, `frameworks/knowledge/schemas/_system.md` (§3 claim marking, §4 rules, §4.1 ranks and the section map), `frameworks/knowledge/schemas/knowledge-doc.schema.md` (type bodies, common tail, KD rules), `frameworks/knowledge/schemas/deep-dive.schema.md` (§Synthesis).
- Models of finished docs: `knowledge/nestjs/fundamentals/injection-scopes.md` (concept), `knowledge/nestjs/data/orm-integrations-side-by-side.md` (reference), `knowledge/nestjs/project-structure/starting-a-new-project.md` (how-to), `knowledge/nestjs/data/index.md` (subtopic index).
- `~/.agent-config/patterns/explaining-mechanisms.pattern.md` before writing a concept's How it works with several actors.

## What to write

1. **Promote the deep dive.** Copy `research/vite/<run>/doc.md` to `knowledge/<topic>/<subject>-deep-dive.md` (the name the caller gives). Change nothing in its claims (a judge passed them). Only: fill `synthesized-into` with `{ path, on: 2026-12-16 }` for each typed doc you write; fix `## Related` links so they resolve from the new location; keep `last-updated` 2026-12-16.
2. **Typed docs** (the caller lists the targets; you may merge or split when the content says so, and say why). Each:
   - front-matter: `schema: knowledge-doc/v1`, `type`, `topic`, `status: verified`, `applies-to` (copy the deep dive's), `last-verified: 2026-12-16`, `last-updated: 2026-12-16`, `tags`, `derived-from: [<topic>/<subject>-deep-dive.md]`, `ranked-sources: true`;
   - the fixed sections of its type, in order, each doing its job (KD-8). Concept: Problem, Mental model (analogy + one concrete artifact), How it works, Worked example (one end-to-end run with real values), Edge cases (table), optional Trade-offs. Reference: Scope, Catalog (tables only), optional Lookup notes. How-to: Goal & prerequisites, Steps, Verify (a command and its expected output), Troubleshooting (table), optional Rollback. Then Takeaways, Verification status, References, Related;
   - every claim carries ✅ and a footnote to the **original source** (the same URL and label the deep dive uses), never to the deep dive. The deep dive appears in References only as a local artifact line without a footnote, e.g. `` - `vite/build/build-deep-dive.md` — the judged deep dive this doc was synthesized from. ``;
   - write each claim from the deep dive's ✅ claim, saying no more than it: keep modal verbs, conditions, numbers and versions. Do not add facts the deep dive does not hold. You may re-read the run's saved pages (`research/vite/<run>/cache/`, via `sources.json`) to reword, never to add new claims; a sentence that is your own reasoning gets no ✅ and is phrased as such ("so …");
   - a claim that sits in the deep dive's `## 6.` (pitfalls) may go only in Edge cases, Trade-offs, Troubleshooting or Lookup notes if its source is Rank 6; Rank 1–4 sources may go anywhere their section allows (§4.1 map);
   - `⚖️ open conflict` items go only in Edge cases / Trade-offs / Troubleshooting / Lookup notes, each side with its own ✅ and footnote;
   - References: one line per footnote used, ordered by rank (1 first), format `- [Title](url) — Publisher, year. Rank n. Backs: <sections>. [^label]`; no unused footnote entries (KB-16);
   - Verification status line exactly `- Verified: <n> claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16` (singular `claim` for 1). Count the ✅ marks in the doc body;
   - every abbreviation spelled out at first use; a technical term gets a plain-English analogy where the type asks for one (KB-6);
   - no copied 5+-line blocks between docs (KB-8): a typed doc may restate a deep-dive fact in its own shape, but link the sibling typed doc instead of repeating its table.
3. **Subtopic index** `knowledge/<topic>/index.md`: one Docs row per v1 doc (deep dive Type `deep-dive`), Type and Status copied from front-matter; rewrite the intro paragraph to say what the subtopic covers, the versions, and what it does not cover.
4. **Do not** touch anything outside `knowledge/<topic>/` and the run folder. Do not write `knowledge/vite/index.md`, root docs, best practices or other subtopics: the caller does. Do not commit.
5. **Check:** `pnpm run validate-docs` from the repo root must PASS with no new warning for your files (fix any). Report: the files written, each doc's type and ✅ count, every deep-dive claim you did not place in a typed doc and why, any wording you were unsure kept the source's meaning, and claims you think a small lab run could confirm (behaviour of vite@8.4.4 that a project of a few files could show).
