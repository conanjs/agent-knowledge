# Run report: PMI's view of project management and the project manager (T-212)

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks and edits follow.

## Orchestrator's report (2026-12-09)

1. **Verdicts (citations / ranks / grounding / structure):** R1 FAIL, 4.0 (5/4/3/4): the §4.4 "Share" example cell held the Waterloo page's definition, not its example; §2.4 called "Project Professional" "PMI's wider term", which no saved page says. R2 PASS, 4.5 (5/5/4/4). 80 claims, 100% checkable each round; every judge quote found.
2. **Tokens of the agents it started:** taxonomy 73,934; ground-truth 65,912; practitioner 91,676; pitfall 79,031; judges 161,527 and 166,465; 638,545 in all.
3. **Tier B ranks the judge gave:** the 10 pmi.org pages Rank 1 for claims about PMI's own works; agilealliance.org's Agile Practice Guide pages Rank 1 for claims about the guide (the initiative page's claim about PMI's classes of standards rated 5 in R1, 4 in R2); University of Maryland, University of Waterloo Rank 4; University of Sydney, APM blog, PMI Germany Chapter Rank 4 (the doc labels them Rank 6, stricter, and cites them only in §6); MPUG Rank 6; APM reader comments Rank 6 by rule. Proposed rules (none added): `www.pmi.org/standards/`, `/certifications/`, `/about/` Rank 1; not the whole host (`/learning/library/` has many authors).
4. **Terms:** the Talent Triangle's former names were dropped from the taxonomy (Rank 5 only) and appear only in §6 from the PMI Germany Chapter; both "adaptive" and "agile" kept, §6.11 says which page uses which.
5. **Open conflicts:** none.
6. **Left out for want of a source:** the six principles' titled names (only PMI's verb phrases); the list of focus areas; the PMP domain weights (search snippets only); the PMP training options (saved page ends); renewal PDU count and cycle; PMI's names for risk responses; what happens on a Code breach; what "M.O.R.E." stands for. The PMBOK Eighth Edition project definition the existing docs take from Wikipedia is on no saved PMI page.
7. **Not covered:** the full texts of the PMBOK Guide, the Agile Practice Guide, the risk practice guide and the PMP Exam Content Outline.
8. **PMI pages worth saving next:** the PMP new-exam page and Exam Content Outline, the rest of the PMP page, the Talent Triangle update FAQs, `standards/pmbok/about`, the Code of Ethics PDF.

## Caller's checks and edits (2026-12-09)

- **How PMI was read:** pmi.org refuses `fetch-source.mjs`. With V's go-ahead in chat ("I can still access pmi.org"), the caller read 10 pmi.org pages in the desktop app's built-in browser and saved the text of each page's `<main>` element to `cache/` and `sources.json`, leaving out store and course listings; each file's FETCHED line and its `via` field in `sources.json` say so. Workers then used them as saved pages. A site search and a guessed Eighth Edition blog URL (404) found no page with the principles' titled names.
- Verdicts: FAIL, PASS. Tokens: orchestrator's own 204,367 (as the task notice gave it); with its agents about 843k.
- **Edits after the PASS** (judged version kept as `doc.round2-pass.md`), fixing the two warnings left: the Summary's Depth line now says "eleven misconceptions" (§6 has 11); §6.9 no longer calls the harm "small", which the PMI Germany Chapter page never says. Each makes the doc say less or count right. No judge has seen them.
- The proposed pmi.org rules were not added; they wait for V.

## Extension for T-214 (2026-12-09)

V approved in chat: "I agree to add the proposed pmi.org rank rules and all the pages you found".

- **Rules:** `pmi.org` `/standards/`, `/certifications/`, `/about/` at Rank 1 added to `source-ranks.json`; `/learning/library/` stays unranked. Every pmi.org page in this run is now tier A.
- **Pages added, through the built-in browser:**
  - the PMP page, extended from line 72 (lines 1 to 71 unchanged): training options, exam day with domain weights, renewal;
  - `certifications/project-management-pmp/new-exam`: the July 2026 update, with its FAQ answers expanded;
  - `certifications/certification-resources/maintain/talent-triangle`, where the update-FAQs URL redirects, with its FAQ answers expanded.
- **Pages not saved:**
  - `standards/pmbok/about` redirects to the PMBOK page already saved;
  - the Exam Content Outline and the Code of Ethics are PDFs, and fetch-source v1 saves no PDFs.
- **Judge:** the orchestrator patched the doc (`doc.round2-final.md` is the copy from before the patch). Round 3 FAILED, 4.0 (5/3/4/4): §4.1 tied the live-training rule to the application date rather than the training's completion date. Round 4 PASSED, 5.0 (5/5/5/5). Judge tokens: 150,552 and 148,342. Orchestrator's own: 243,233, as the task notice gave it.
- **Ledgers:** only the tier, rule, rank-basis and fetched fields of the pmi.org sources were updated to match the new rules; no facts changed.
- **Warnings left:**
  - The new-exam FAQ says "no changes to training requirements until the end of 2026", against PMI's dated 1 December 2026 notice. The doc follows the notice.
  - The judge rates the Sydney and APM blog pages Rank 4, where the doc labels them Rank 6. They appear only in §6.
- **Promotion:** copied to `knowledge/` with its `synthesized-into` links kept.
