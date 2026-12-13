---
schema: knowledge-doc/v1
type: concept
topic: ai-agents
status: draft
applies-to: ["Claude Opus 5, Opus 5.5, Fable 5, Fable 5.2 (the models the article names)", "anthropics/skills claude-api skill at c82f95b (2026-12-04)", "any agent harness built on Claude Code, the Agent SDK or the Claude API"]
last-verified: 2026-12-13
last-updated: 2026-12-13
tags: [harness, agents, subagents, verification, prompts, audit, effort]
---

# Unhobbling agent harnesses: structure newer models no longer need

## Summary
**TL;DR:** Much of an agent harness is a patch for something an older model could not do: "double-check" rituals, a reviewer after every step, scripted reasoning, fixed step orders, narrow tools, fixed sub-agent roles, small token budgets, emphasis words. With Claude 5-generation models these patches often add cost and no accuracy, or block the model. Remove them, and keep the structure that enforces a boundary: approvals, narrow tools that lock access, hard limits as backstops, and one check of the finished work against clear completion criteria. Measure before and after, because each setting belongs to one model generation.
**Use this when:** designing or reviewing a harness, a multi-agent workflow or a long instruction file; deciding whether to add a reviewer, a rule, a role or a budget; after moving a harness to a newer model.
**Not this doc:** what a harness is, guides and sensors → `harness-engineering-deep-dive.md`; token waste found in session logs → `audit-agent-efficiency.md`; how agents follow wording → `instruction-wording-findings.md`.

## Problem
A harness grows by patches: each time a model got something wrong, someone added a rule, a check, a role or a limit. The patches stay when the model is replaced. On a model that no longer has the gap, a patch costs tokens and time on every run, and some patches make results worse: a budget too small for the new model's thinking makes it give up, a fixed role makes it redo work, a narrow tool caps what it can try. Nobody notices, because each patch once had a good reason and nothing measures it again. ✅[^1]

## Mental model
**Analogy:** training wheels. They help a child who cannot balance. On a rider who can, they slow every turn and catch on the curb. Brakes are different: a good rider still needs them. Unhobbling removes the training wheels and keeps the brakes.

**Artifact:** the two kinds of structure, side by side.

| Training wheels: remove or loosen | Brakes: keep |
|---|---|
| "Double-check your work" after each step | One check of the finished work against completion criteria, with specific failures sent back and a retry limit |
| A reviewer agent after every tool call or stage | Approvals a person must give |
| "Think step by step in `<brainstorm>` tags", a "think" tool | Narrow tools that enforce a boundary (access, permissions) or that testing shows help |
| A fixed order of steps when order does not matter | A fixed order where order or completeness matters |
| Fixed sub-agent roles, mandatory delegation | Delegation where separate context clearly pays |
| A small token budget shown as a countdown | A hard limit as a backstop, with the real time and token limits shown |
| IMPORTANT, MUST, CRITICAL, "be extra careful" | The `effort` parameter |

## How it works
The article groups the patterns in three families and gives the reason each one no longer pays. The costs are from Anthropic's own support-desk benchmark, where the authors planted each pattern on purpose; the article calls the numbers illustrative. ✅[^1]

**1. Patching a gap the model no longer has**
1. **Verification rituals.** Newer models check their own work. An instruction to look up an order again after every refund raised the cost per ticket from 1.59 to 1.95 cents with no accuracy gain. ✅[^1]
2. **Redundant review steps.** Move review from intermediate steps to one completion check of the finished work. Anthropic moved its game-builder evaluator from after each stage to the end when it switched from Opus 4.5 to 4.6. A reviewer on every tool call raised cost from 1.81 to 3.42 cents per ticket with no accuracy gain. ✅[^1]
3. **Reasoning scaffolds.** Interleaved thinking lets the model reason between tool calls; instructions to write out reasoning in tags, or a dedicated think tool, are rarely needed, and on Opus 5.5 such an instruction may make a request be declined. ✅[^1]

**2. Telling the model how to solve the problem**

4. **Fixed process guidance.** Give the goal, the reasons and the completion criteria; prescribe steps only where order or completeness matters. Claude Code removed over 80% of its system prompt for Opus 5 and Fable 5 with no measurable loss on its coding evaluations. One example: a rule against writing comments became "match the surrounding code's comment density, naming and idiom". ✅[^1]
5. **Narrow tools.** A single-purpose tool limits the model to what its author foresaw. General tools with simple interfaces (a shell, SQL, git) let the model build its own structure: in the Fermat's Last Theorem formalization, a shared SQL database replaced a messaging tool, and the agents made their own tables for notes, assignments and finished work. ✅[^1]
6. **Mis-calibrated sub-agents.** Fixed roles that mirror an org chart, and instructions that force delegation, add hand-offs and duplicate work. In several enterprise deployments one agent with skills beat a predefined specialist team; a "must delegate fact-finding" instruction raised cost per ticket from 1.63 to 2.52 cents, because the main agent often looked the order up again anyway. Let the model split work by the context each part needs. ✅[^1]

**3. Hiding or distorting resource signals**

7. **Undersized token budgets.** A budget sized for one model can be too small for the next one, which may think more by default. Keep hard limits as backstops only. ✅[^1]
8. **No sense of time.** Without the real elapsed time against a timeout, a model starts work it cannot finish or stops early. Opus 5.5 responds to elapsed time when the harness shows it. ✅[^1]
9. **Boosters.** Models now follow the system prompt closely, so emphasis words act as an extra, uncalibrated effort signal. "Be extra careful on every ticket" added an unneeded refund-history check and about 11% cost. Use the `effort` parameter instead, and try higher effort before adding instructions. ✅[^1]

**Finding them: the audits.** The `claude-api` skill in `anthropics/skills` holds two audit procedures: `shared/prompt-audit.md` (prompt text, tool descriptions, skills and instruction files) and `shared/harness-audit.md` (the harness code: loop limits, tools, context management, sub-agents and review stages, injected text, request settings, session-start code). The harness audit writes a report with `file:line`, the pattern and a confidence for each finding, and proposes a diff it does not apply without consent. ✅[^2] Its stated rule: a harness setting belongs to one model generation, every removal is a hypothesis to measure, and effort, `max_tokens`, caps, timeouts and budgets are values a measurement sets, not guards to remove. ✅[^2] The article runs them as `/claude-api prompt-audit` and `/claude-api harness-audit`, and names `/doctor prompt-audit` in Claude Code for `CLAUDE.md` and skills. ✅[^1] Whether `/doctor prompt-audit` exists in a given Claude Code version was not checked here ⚠️ unverified.

## Worked example
The article's combined run: eight anti-patterns (five in the prompt, three in the harness) planted one at a time in the support-desk benchmark, then each audited and removed. Averaged over the eight, the cost per ticket fell from 2.23 to 1.72 cents (about 23% less) and accuracy rose from 99.1% to 99.9%. ✅[^1]

The largest single effect was a budget, not a prompt: with a 6,000-token budget for a 12-ticket shift, shown as a countdown, the agent wrote hand-off notes that nothing picked up and resolved 37 of 90 late-shift tickets (41%). With a 40,000-token budget it resolved 90 of 90. ✅[^1]

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A narrow tool that locks access (a write guard, a deny list, a read-only role) | Keep it | It enforces a boundary, not a method ✅[^1] |
| An approval step a person must give | Keep it, and when telling the model not to stop early, say approvals are the exception | The article keeps required approvals ✅[^1] |
| Steps whose order matters (test before code, approve before build) | Keep the order | The guidance removes fixed steps only where order and completeness do not matter ✅[^1] |
| A rule you still need | Keep it, and say when it applies and why | Unexplained rules are the ones that go stale ✅[^1] |
| An unattended run | Give the model a way to report a problem with its task or environment (a missing file, a failing credential) | The harness audit suggests such a tool when it is missing ✅[^1] |
| Your harness is not a support desk | Measure before and after; the benchmark numbers do not transfer | The authors planted the patterns themselves and call the numbers illustrative ✅[^1] |
| A newer model arrives | Audit again | Each setting is tuned for one model generation ✅[^2] |
| The audit finds nothing | Change nothing | A harness that already fits its model is a valid result ✅[^2] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Remove a patch without measuring | Faster, cheaper runs if the gap is gone | A silent quality loss if the gap is still there |
| Remove with a before/after eval | Evidence for each removal | An eval set and the cost of two runs |
| Keep fixed roles and per-step review | Predictable flow, easy to explain | Hand-offs, duplicated lookups, cost per step |
| One agent with skills and a final check | Less duplication, model chooses the split | Less isolation between writer and checker unless a boundary enforces it |

## Takeaways
- Before adding a rule, a reviewer, a role or a budget, say which model gap it patches; when the model changes, test whether the gap is still there. [rule-candidate]
- Check finished work once, against written completion criteria, and send the specific failures back with a retry limit; avoid reviewers on intermediate steps. [rule-candidate]
- Keep structure that enforces a boundary (approvals, access-locking tools, hard limits); remove structure that only prescribes a method. [rule-candidate]
- Replace emphasis words with the effort setting; give goals and reasons instead of steps, except where order matters. [rule-candidate]
- Show the model the real time and token limits; size budgets by measurement, not by habit. [rule-candidate]

## Verification status
- Verified: 24 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-13

## References
- [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/) — Lance Martin, Anthropic, 2026-12-08. Backs: Problem, the nine patterns, Worked example, Edge cases 1-6. [^1]
- [claude-api skill: `shared/harness-audit.md` and `shared/prompt-audit.md`](https://github.com/anthropics/skills/tree/main/skills/claude-api) — Anthropic, commit c82f95b, 2026-12-04. Backs: the audits' scope, report and rules; Edge cases 7-8. [^2]

[^1]: Read in full on 2026-12-13.
[^2]: Read the two files with `gh api repos/anthropics/skills/contents/skills/claude-api/shared/<file>` on 2026-12-13.

## Related
- `harness-engineering-deep-dive.md` — what a harness is; guides and sensors.
- `efficient-coding-agents-deep-dive.md` — evidence on instruction count, personas and multi-agent scaling.
- `subagent-execution-boundaries.md` — what a sub-agent inherits and when it pays.
- `instruction-wording-findings.md` — tested wordings and what agents follow.
