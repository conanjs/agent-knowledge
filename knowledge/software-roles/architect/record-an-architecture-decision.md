---
schema: knowledge-doc/v1
type: how-to
topic: software-roles/architect
status: verified
applies-to: ["sources read 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [software-architect, adr, architecture-decision-record, nygard, decision-log, review, supersede]
derived-from: [software-roles/architect/architect-deep-dive.md]
ranked-sources: true
---

# Record an architecture decision (ADR)

## Summary
**TL;DR:** An architecture decision record (ADR) is a short text file that records one decision and the forces it answers ✅[^nygard]. Write it in Nygard's five parts (title, context, decision, status, consequences), keep it in the repository with a number that is never reused, and take it through a team review that starts with time to read it; once accepted it is not edited, only superseded ✅[^nygard] ✅[^aws-adr].
**Use this when:** you are about to make, or have just made, a decision that affects a system's structure, qualities, dependencies, interfaces or construction techniques, and you want its reasons to survive the people who made it.
**Not this doc:** what makes the architect accountable for such decisions → [role-and-accountabilities.md](role-and-accountabilities.md); ADR rules next to C4, arc42 and ATAM → [practices-and-artifacts.md](practices-and-artifacts.md); Nygard's fields against MADR (Markdown Architectural Decision Records) → [spec-driven development deep dive](../../ai-agents/spec-driven-development-deep-dive.md) §5.6.

## Goal & prerequisites
**End state:** one file, `doc/arch/adr-NNN.md`, in the project repository, with a fresh number, the five parts filled in, and a status of Accepted (with a timestamp, version and stakeholder list) or Rejected (with a reason).

**Prerequisites:**
- A decision that is "architecturally significant": it affects the structure, non-functional characteristics, dependencies, interfaces or construction techniques ✅[^nygard].
- Write access to the project repository, where Nygard keeps ADRs ✅[^nygard], and a shell with `ls`, `grep` and `sort` for the Verify checks.
- A slot in a team meeting for the review (steps 9 to 11).

**Two conventions, named per step:** Nygard's 2011 post, itself written as an ADR, gives the format; it writes its own rules as "we will", "should" and "may" ✅[^nygard]. AWS Prescriptive Guidance gives the review and lifecycle ✅[^aws-adr]. The steps keep each source's modal verb.

## Steps
1. **Check that the decision qualifies.** Nygard keeps records for "architecturally significant" decisions: those that affect the structure, non-functional characteristics, dependencies, interfaces or construction techniques ✅[^nygard]. Keep one decision per record: each record describes a set of forces and a single decision in response to them ✅[^nygard].
2. **Take the next number.** Nygard's rule: ADRs "will be numbered sequentially and monotonically", and numbers will not be reused ✅[^nygard].
   ```sh
   ls doc/arch/
   # adr-001.md ... adr-006.md  → the new record is adr-007.md
   ```
3. **Create the file in the repository**, under `doc/arch/adr-NNN.md` ✅[^nygard]. Nygard: "We should use a lightweight text formatting language like Markdown or Textile." ✅[^nygard]
4. **Title.** A short noun phrase, such as Nygard's examples "ADR 1: Deployment on Ruby on Rails 3.0.10" and "ADR 9: LDAP for Multitenant Integration" ✅[^nygard].
5. **Context.** Describe the forces at play (technological, political, social and project local) in value-neutral language that simply describes facts ✅[^nygard].
6. **Decision.** State the response to those forces "in full sentences, with active voice", starting "We will …" ✅[^nygard].
7. **Status.** Nygard: a decision "may be 'proposed'" while the project stakeholders have not agreed with it yet, or "accepted" once it is agreed ✅[^nygard]. Write `Proposed`; in the AWS process the record's owner provides the ADR in the Proposed state ✅[^aws-adr].
8. **Consequences.** Describe the resulting context after the decision is applied. Nygard: "All consequences should be listed here, not just the 'positive' ones." ✅[^nygard] Keep the whole record to the length Nygard says it "should be", one or two pages, written "as if it is a conversation with a future developer" ✅[^nygard].

   The file after steps 3 to 8 (an illustrative decision, invented to show the shape; it is not from a source):
   ```markdown
   # ADR 7: Asynchronous queue between ordering and invoicing

   ## Context
   The ordering service calls the invoicing service synchronously on every order.
   Invoicing is unavailable during its nightly batch window of about 40 minutes,
   and orders placed in that window fail. Invoices may be issued up to one hour
   after an order under the current terms. The team already runs a managed queue
   for email notifications.

   ## Decision
   We will publish an "order placed" message to the existing managed queue, and
   the invoicing service will consume it, instead of being called synchronously.

   ## Status
   Proposed

   ## Consequences
   Orders no longer fail while invoicing is down. Invoices can arrive up to the
   queue's backlog delay after an order, which stays inside the one-hour terms.
   The team must monitor queue depth and handle duplicate messages in invoicing.
   Debugging an order now spans two services and a queue.
   ```
9. **Review it with the team.** AWS: "The review meeting should start with a dedicated time slot to read the ADR." On average, 10 to 15 minutes "should be enough" ✅[^aws-adr].
10. **Let the team decide.** The team accepts the ADR, asks for rework, or rejects it ✅[^aws-adr].
11. **Record the outcome in the file.** On rejection, the owner adds a reason "to prevent future discussions on the same topic" and sets the state to Rejected ✅[^aws-adr]. On approval, the owner adds a timestamp, version and list of stakeholders and sets the state to Accepted ✅[^aws-adr]. From then on the ADR is immutable ✅[^aws-adr].
12. **Use it in code review.** A reviewer who finds a change that violates the ADR asks the author to update the code and shares a link to the ADR ✅[^aws-adr].

## Verify
Run from the repository root; `adr-007.md` stands for the new record.

| Check | Command | Expected result |
|---|---|---|
| No number is used twice | `ls doc/arch/adr-*.md \| sed 's/.*adr-\([0-9]*\).*/\1/' \| sort \| uniq -d` | No output |
| The new number is the highest | `ls doc/arch/adr-*.md \| sort \| tail -n 1` | `doc/arch/adr-007.md` |
| All four body parts are present, in Nygard's order | `grep -E '^## (Context\|Decision\|Status\|Consequences)$' doc/arch/adr-007.md` | Four lines: `## Context`, `## Decision`, `## Status`, `## Consequences` |
| The review outcome is recorded | `grep -A3 '^## Status' doc/arch/adr-007.md` | `Accepted` followed by the timestamp, version and stakeholders, or `Rejected` followed by a reason |
| After a later reversal, the old record points to its replacement | `grep -A1 '^## Status' doc/arch/adr-007.md` | `Superseded by ADR <n>` (see Rollback) |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Newcomers either refuse to touch an old decision or quietly undo it | Its rationale was never written down, so they can only accept it blindly or change it blindly ✅[^nygard] | Write an ADR for the decision now, with its context and consequences |
| A rejected option keeps coming back in meetings | The rejection was not recorded with its reason | Add the reason to the ADR and set it to Rejected, as AWS does "to prevent future discussions on the same topic" ✅[^aws-adr] |
| Someone edited the decision in an accepted ADR | Accepted ADRs are immutable in the AWS process ✅[^aws-adr] | Revert the edit and follow Rollback: a new ADR that supersedes the old one |
| The record lists only benefits | Nygard's consequences rule was skipped ✅[^nygard] | List the negative and neutral consequences too |
| Two branches both created `adr-007.md` | Numbers were taken in parallel; Nygard's numbers will not be reused ✅[^nygard] | Renumber the record merged second to the next free number before merging |
| Reviewers react to the ADR without having read it | The meeting skipped the reading slot | Start the review with 10 to 15 minutes of reading ✅[^aws-adr] |
| Code drifts away from an accepted decision | The ADR is not used in code review | Reviewers link the ADR and ask for the code to be updated ✅[^aws-adr] |

## Rollback
Reversing a decision means adding a record, never deleting or rewriting one:
1. Keep the old ADR in place. Nygard: if a decision is reversed, "we will keep the old one around, but mark it as superseded" ✅[^nygard].
2. Write a new ADR with the next number and take it through steps 1 to 11; when the team accepts it, it supersedes the previous ADR ✅[^aws-adr].
3. Change the old record's status: Nygard's ADR "may be marked as 'deprecated' or 'superseded' with a reference to its replacement" ✅[^nygard], for example `Superseded by ADR 12`.

## Takeaways
- One decision per ADR, with a number that is never reused. [rule-candidate]
- List every consequence, not only the positive ones. [rule-candidate]
- Never rewrite an accepted ADR's decision: supersede it with a new ADR. [rule-candidate]
- Open every ADR review with a reading slot, and record a reason for every rejection.

## Verification status
- Verified: 35 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Architectural decision record process](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html) — AWS Prescriptive Guidance, living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 7, 9–12; Troubleshooting; Rollback 2. [^aws-adr]
- [Documenting Architecture Decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions) — Michael Nygard (Cognitect), 2011. Rank 4. Backs: Summary; Goal & prerequisites; Steps 1–8; Troubleshooting; Rollback 1, 3. [^nygard]
- `knowledge/software-roles/architect/architect-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/architect-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [architect-deep-dive.md](architect-deep-dive.md) — the full investigation, including how the two ADR conventions differ.
- [practices-and-artifacts.md](practices-and-artifacts.md) — ADR rules next to 42010, C4, arc42, ATAM and fitness functions.
- [role-and-accountabilities.md](role-and-accountabilities.md) — why architecturally significant decisions are the architect's to record.
- [skills-by-level.md](skills-by-level.md) — the DDaT "making architectural decisions" skill by level.
- [Spec-driven development deep dive](../../ai-agents/spec-driven-development-deep-dive.md) — MADR 4.0.0 and ADRs as a layer for coding agents.
- [Architect subtopic](index.md) and [Software delivery roles](../index.md).
- [Software engineer](../software-engineer/index.md) — code review, where ADRs are checked.
