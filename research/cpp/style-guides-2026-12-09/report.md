# Run report: C++ style guides deep dive (2026-12-09)

**Verdict:** PASS in round 2. Overall 4.75 (citation integrity 5, rank compliance 5, factual grounding 5, Diataxis rigor 4). All 72 checked claims are backed by their page; the checkable share was 100% in both rounds. The doc has 80 checked claims, and every claim in sections 1 to 5 cites a Rank 1 source.

- Doc: `doc.md` in this folder (`status: verified`, `last-verified: 2026-12-09`), promoted to `knowledge/cpp/style-guides/style-guides-deep-dive.md`.
- Verdicts: `verdicts/round-1.json`, `verdicts/round-2.json`. Plan: `plan.md`.

## Rounds

- Round 1 failed at 4.25 (5, 5, 3, 4): 8 of 71 claims stated more than their page did. Five section 5 table cells had dropped a modal verb ("should" written as plain fact) or a condition (LLVM's brace rule), and three section 6 claims were overstated. Only those points were patched, after re-reading each passage.
- Round 2 passed. One warning is left: the section 4 examples are commands and configs from the tools' docs, never run, so they show the documented effect, not real output.
- The quotes check found every quote the judge cited (15 of 15).

## Tokens (the agents' own results; the orchestrator's are not included)

| Agent | Tokens |
|---|---|
| Taxonomy worker | 83,910 |
| Ground-truth worker | 157,692 |
| Practitioner worker | 100,315 |
| Pitfall worker | 87,867 |
| Judge, round 1 | 169,164 |
| Judge, round 2 | 160,964 |
| **Total** | **759,912** |

## Tier B sources, as the judge ranked them (proposals only; V decides)

- Chromium style guide: Rank 1. Possible rule: `chromium.googlesource.com` + `/chromium/src/+/main/styleguide/` at Rank 1.
- Firefox Source Docs: Rank 1. Possible rule: `firefox-source-docs.mozilla.org` + `/` at Rank 1.
- Red Hat Developer article: Rank 4. Possible rule: `developers.redhat.com` + `/articles/` at Rank 4.

## Disagreements and conflicts

- The 18 places where the guides decide differently (naming, exceptions, RTTI, include order and so on) are not disputes over facts: each guide decides for its own project, so they appear as side-by-side cells in section 5.
- One real conflict, settled by rank: whole-codebase reformatting. LLVM (Rank 1) governs; the Red Hat contributor's account (Rank 4) sits in section 6.6 with the case where it holds. No open conflicts.
- Term renamed: the plan's "check group" became "groups of checks (name prefix)", the clang-tidy page's wording.

## Left out for want of a source

- A line where Google says in so many words that its rules are specific to Google.
- LLVM rules on file names, constant and macro naming, and TODO format (the guide has none).
- Clang's own `-Wall` contents (that part of the Clang manual is still a TODO).
- A mapping from each `cppcoreguidelines-` check to its Core Guidelines rule.

Not cited by choice: a pull request on clang-tidy CI pitfalls (Rank 6, body marked AI-written) and a 2005 gcc mailing-list post on `-Wall` (Rank 6). Not covered: MISRA C++, AUTOSAR, Abseil tips, cpplint details, include-what-you-use, Clang's diagnostics reference, and anything that needs running code.
