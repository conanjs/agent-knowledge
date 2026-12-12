---
schema: knowledge-doc/v1
type: how-to
topic: software-roles/software-engineer
status: verified
applies-to: ["Google eng-practices code review guide (living), \"The Standard of Code Review\" page as saved 2026-12-08", "sources read 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [software-engineer, code-review, reviewer, code-health, nit, style-guide, escalation]
derived-from: [software-roles/software-engineer/software-engineer-deep-dive.md]
ranked-sources: true
---

# Review a change against the code health standard

## Summary
**TL;DR:** Judge a change by one question from Google's code review guide: does it definitely improve the overall code health of the system? If so, reviewers should favor approving it even if it is not perfect ✅[^gcr]. Mark polish as "Nit:", let the style guide settle style, accept the author's choice between equally valid designs, and settle disagreements by consensus first and escalation second ✅[^gcr].
**Use this when:** you are reviewing someone's change, reviews in your team stall on perfection or style arguments, or an author and a reviewer cannot agree.
**Not this doc:** the size, latency and reviewer-count parameters of review → [practices-and-artifacts.md](practices-and-artifacts.md); which problems to look for in the code → [Performance code review](../../performance/code-review/index.md) and [Testing](../../testing/index.md); why review is part of the engineer's job → [role-and-accountabilities.md](role-and-accountabilities.md).

## Goal & prerequisites
**End state:** a decision on the change (approve, approve with optional nits, ask for changes, or deny) that follows the standard, and no change left waiting because author and reviewer disagree.

**What you need:**
- The change. The guide calls it a CL and does not spell the term out; this doc reads it as "the change under review".
- The team's style guide: on matters of style it is the absolute authority ✅[^gcr].
- Who to escalate to if needed: a broader team discussion, a technical lead, a maintainer of the code or an engineering manager are the usual paths ✅[^gcr].

**Source scope:** the steps follow Google's page "The Standard of Code Review" as saved on 2026-12-08, plus Google's own review practice from Software Engineering at Google, chapter 9. Google's pages on review speed, small changes and what to look for were not saved for this doc.

## Steps
1. **Keep the two duties in view.** Developers must be able to make progress, and a reviewer who makes it very difficult for any change to go in discourages future improvements; at the same time, the reviewer's duty is to make sure each CL does not decrease the overall code health of the codebase over time ✅[^gcr].
2. **Ask whether the change definitely improves the overall code health.** If it does, lean towards approving: "In general, reviewers should favor approving a CL once it is in a state where it definitely improves the overall code health of the system being worked on, even if the CL isn't perfect" ✅[^gcr].
3. **Deny an unwanted feature, however well built.** If the CL adds a feature you do not want in your system, you can deny approval even if the code is well designed ✅[^gcr].
4. **Do not approve a change that definitely worsens code health.** Nothing in the guide justifies checking such a CL in; the only exception it names is an emergency ✅[^gcr].
5. **Mark polish as optional.** Do not require the author to polish every tiny piece before approval; seek continuous improvement, not perfection ✅[^gcr]. For a point that could be better but is not very important, prefix the comment with something like "Nit:" so the author knows they could choose to ignore it ✅[^gcr].
6. **Settle style with the style guide.** The style guide is the absolute authority on style, and a purely style point that is not in it is personal preference ✅[^gcr]; comment on it as a preference, not a requirement.
7. **Settle design with facts.** Technical facts and data overrule opinions and personal preferences ✅[^gcr]. If the author can demonstrate, through data or solid engineering principles, that several approaches are equally valid, the reviewer should accept the author's preference ✅[^gcr].
8. **If you disagree, seek consensus first.** In any conflict, the first step should always be for author and reviewer to try to come to consensus ✅[^gcr].
9. **Meet when consensus is especially difficult.** When coming to consensus becomes especially difficult, a face-to-face meeting or a video conference between reviewer and author can help, instead of continuing in review comments ✅[^gcr].
10. **Escalate if that does not resolve it.** The most common way is to escalate: a broader team discussion, a technical lead, a decision from a maintainer of the code, or an engineering manager ✅[^gcr]. Do not let the CL sit around because author and reviewer cannot agree ✅[^gcr].
11. **Send initial feedback promptly.** At Google, most changes are expected to receive initial review feedback within about a day ✅[^sweg-9]; that is Google's expectation, not a universal rule.

## Verify
**Example run:** a 150-line change makes a module easier to read. The reviewer prefers a different blank-line style that the style guide does not mention, and sees a second design that would be just as good; the author shows the two designs are equally valid. Following steps 2, 5, 6 and 7, the change is approved in the same round with one optional "Nit:".

| Check | Expected result |
|---|---|
| A change that definitely improves code health but is not perfect | Approved: reviewers should favor approving it (step 2) |
| Every comment that is not required for approval | Starts with "Nit:" or an equivalent marker (step 5) |
| Every style comment | Points to a rule in the style guide, or is marked as preference (step 6) |
| Every denial | Names either a feature the system should not have (step 3) or a definite loss of code health (step 4) |
| A disagreement | Ends in consensus, or in an escalation to a named person or forum; the change is not left waiting (steps 8–10) |
| Time to first feedback, if the team adopts Google's expectation | Within about a day of the request (step 11) |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Changes wait days or weeks for one more round | The reviewer is holding out for "perfect" code | "there is no such thing as 'perfect' code—there is only better code", and a CL that improves the system shouldn't be delayed for days or weeks because it isn't perfect ✅[^gcr]; return to steps 2 and 5 |
| Author and reviewer trade comments without converging | Consensus has become especially difficult in written review | Meet face to face or by video (step 9), then escalate if still stuck (step 10) ✅[^gcr] |
| Long threads about whitespace or naming style | A preference is being treated as a rule | Check the style guide; a style point not in it is personal preference ✅[^gcr] |
| The team says review slows delivery | Mandatory review does slow the introduction of new code, but most friction and delay comes from the organization's chosen implementation of review, not from review itself ✅[^sweg-9] | Keep changes small and first feedback fast (parameters in [practices-and-artifacts.md](practices-and-artifacts.md)) |
| Every change waits for several approvals | Extra reviewers give diminishing returns ✅[^sweg-9] | Use one primary reviewer; when several are useful, give each a different aspect (rows "Number of reviewers" and "When several reviewers are useful" in [practices-and-artifacts.md](practices-and-artifacts.md)) |
| Review is blamed for a bug that reached production | Review was expected to catch everything | Treat review as one layer of defense, not the only check (row "What review is not" in [practices-and-artifacts.md](practices-and-artifacts.md)) |
| Reviews keep interrupting the reviewer's own coding | Review requests are handled as they arrive | The SPACE article (Rank 6 copy here) suggests batching reviews so they do not interrupt coding time, while not delaying the system's throughput ✅[^space] |

## Takeaways
- Approve once a change definitely improves code health; never approve one that definitely worsens it outside an emergency. [rule-candidate]
- Prefix optional comments with "Nit:" so the author knows what blocks approval.
- Let the style guide decide style and data decide design; accept the author's choice between equally valid options.
- Seek consensus first, meet when it is especially difficult, then escalate; never leave a change waiting on a disagreement.

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [The Standard of Code Review](https://google.github.io/eng-practices/review/reviewer/standard.html) — Google (eng-practices), living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 1–10; Troubleshooting. [^gcr]
- [Software Engineering at Google, chapter 9: Code Review](https://abseil.io/resources/swe-book/html/ch09.html) — Titus Winters, Tom Manshreck, Hyrum Wright (curators), 2020. Rank 3. Backs: Step 11; Troubleshooting. [^sweg-9]
- [The SPACE of Developer Productivity (reader copy)](https://readwise.io/reader/shared/01gnypc0grc53sq537afc7nawa) — Nicole Forsgren, Margaret-Anne Storey, Chandra Maddila, Thomas Zimmermann, Brian Houck, Jenna Butler; ACM Queue vol. 19 issue 1, 2021, read through a third-party reader copy. Rank 6. Backs: Troubleshooting, batching reviews. [^space]
- `knowledge/software-roles/software-engineer/software-engineer-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/software-engineer-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [software-engineer-deep-dive.md](software-engineer-deep-dive.md) — the full investigation.
- [practices-and-artifacts.md](practices-and-artifacts.md) — code review parameters, CI, DORA metrics, version control.
- [role-and-accountabilities.md](role-and-accountabilities.md) — the role the review duty belongs to.
- [Software engineer subtopic](index.md) and [Software delivery roles](../index.md).
- [Performance code review](../../performance/code-review/index.md) — problem classes to look for while reviewing.
- [Testing](../../testing/index.md) — test techniques a reviewer may ask for.
- [QA and QC](../quality-assurance-and-control/index.md) — quality roles beside the reviewer.
