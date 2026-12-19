# Synthesis brief: one judged Babylon.js run → one subtopic

The brief every synthesis agent of `research-plan.md` gets, with its own `RUN`, `SUB` and planned docs. Written 2026-12-16.

`REPO` is the worktree root. You write only inside `knowledge/babylonjs/<SUB>/` (and the run's `report.md` is read-only). Never edit `knowledge/index.md`, `knowledge/babylonjs/index.md` or another subtopic folder: other agents write those at the same time.

## Read first
- `frameworks/knowledge/schemas/_system.md` (§3 claim marking, §4 rules, §4.1 ranks and the section map), `knowledge-doc.schema.md`, `deep-dive.schema.md` (§Synthesis), `topic-index.schema.md`.
- A finished model: `knowledge/nestjs/data/` (its deep dive, `caching-with-cache-manager.md`, `index.md`).
- `RUN/doc.md` (the judged deep dive, `status: verified`), `RUN/report.md`, `RUN/sources.json` (URL → cache file), `RUN/ledger/*.json`.

## Steps
1. **Promote the deep dive** to `knowledge/babylonjs/<SUB>/<slug>-deep-dive.md`. Change no claim, marker, footnote or reference: a change the judge never saw makes the verdict stale. Only the front matter changes: `synthesized-into` lists each typed doc you write, `on: 2026-12-16`; keep `last-updated: 2026-12-16`.
2. **Classify** every claim of the deep dive by what it answers: mechanism → `concept`, values/options/rules tables → `reference`, steps → `how-to`. Use the planned docs below as the default split; merge or split when the content asks for it, one type per doc (KB-5).
3. **Write each typed doc** to `knowledge-doc/v1` in full:
   - front matter: `type`, `topic: babylonjs/<SUB>`, `status`, `applies-to` (copy the deep dive's), `last-verified: 2026-12-16` when verified, `last-updated: 2026-12-16`, `derived-from: [babylonjs/<SUB>/<slug>-deep-dive.md]`, `tags`, `ranked-sources: true`;
   - sections exactly as the type table orders them; the Summary has **TL;DR**, **Use this when**, and **Not this doc** pointing to sibling docs;
   - every factual claim ✅ with a footnote to the **original** source (the same URL, rank and footnote label the deep dive used), never to the deep dive. Before writing a claim, read its passage in the cache file (`sources.json` gives the file; read about 20 lines around the line the ledger records). A claim says no more than its passage: keep the modal verb, conditions, numbers and versions. Do not carry over a judge `WARN` or `SOFT_WARN` wording that `report.md` names: write the claim to match its passage;
   - the deep dive is listed under References as a local artifact with no footnote: `` - `babylonjs/<SUB>/<slug>-deep-dive.md` — the deep dive this doc was synthesized from. ``;
   - the rank a section may cite (§4.1 section map): Summary, Problem, Mental model, Takeaways, Scope: 1–5; How it works, Steps, Verify: 1–4; Worked example: 1–5; Catalog: 1–4; Edge cases, Trade-offs, Troubleshooting, Lookup notes: 1–6. A Rank 6 source (forum, personal blog, issue, PR) appears only in those last sections;
   - concept docs: the Mental model has a plain-English analogy and one concrete artifact (code or a diagram); spell out every abbreviation at first use;
   - KB-8: do not copy a code block, table or paragraph of 5+ lines from the deep dive or a sibling doc; write a smaller example or link;
   - `## Takeaways` (tag `[rule-candidate]` where a takeaway could become a rule), then `## Verification status` with exactly `- Verified: <n> claims (✅) · Unverified: <n> claims (⚠️) · Last verified: 2026-12-16` (singular for 1), then `## References` ordered by rank (1 first), then `## Related` (sibling docs, then `knowledge/` docs outside the topic named by path, such as `webgpu/`, `threejs/`, `performance/`);
   - a `verified` doc holds no `⚠️`. A claim you cannot back from a saved passage is left out and listed in your reply.
4. **Subtopic index** `knowledge/babylonjs/<SUB>/index.md` (`topic-index/v1`, `kind: subtopic`, `topic: babylonjs/<SUB>`): one paragraph of what it covers and what not (name the "not covered" items of `report.md`), a Docs row for the deep dive (Type `deep-dive`) and each typed doc, References, Related.
5. **Check:** from `REPO`, `pnpm run -s validate-docs`. Fix every FAIL and every warning in your files. Ignore findings in other folders. Then read each of your files in full against the review list in `plugin/skills/review-knowledge-doc/SKILL.md` step 3 (a–j) and fix what you find. Do not commit.

## Reply (at most 15 lines)
The files written with type and claim count; claims of the deep dive that found no home and why; what the review step found and fixed; any validator warning left; the two sentences a topic index row needs for this subtopic.
