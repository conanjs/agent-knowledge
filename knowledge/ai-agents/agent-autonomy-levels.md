---
schema: knowledge-doc/v1
type: concept
topic: ai-agents
status: verified
applies-to: ["Claude Code, OpenAI Codex, VS Code with GitHub Copilot and the Copilot cloud agent: official docs read 2026-12-08", "Parasuraman, Sheridan and Wickens 2000; Human Rights Watch 2012; Feng, McDonald and Zhang 2025"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [autonomy, human-in-the-loop, human-on-the-loop, human-out-of-the-loop, escalation, approvals, permission-modes, sandbox, vibe-coding]
ranked-sources: true
---

# Agent autonomy levels: in, on and out of the loop

## Summary
**TL;DR:** Autonomy is not on or off: automation research has described it since 2000 as a scale from fully manual to fully automatic, set separately for each kind of function ✅[^psw]. The trio human-in-the-loop (HITL, a human command is needed for each action), human-on-the-loop (HOTL, a human supervises and can override) and human-out-of-the-loop (no human input) comes from the 2012 debate on autonomous weapons ✅[^hrw]. Coding-agent harnesses implement the scale with permission modes, rules, sandboxes and hooks, and escalate to a human when an action falls outside what was pre-approved ✅[^cc-modes] ✅[^codex] ✅[^vscode].
**Use this when:** choosing how much an agent may do without asking; designing when a headless worker must stop and hand a decision to a person; reading "HITL" or "vibe coding" in a design document and needing the exact meaning.
**Not this doc:** how a harness is built in general (guides, sensors, the improvement loop) → `ai-agents/harness-engineering-deep-dive.md`; graph runtimes that pause for a human with `interrupt()` → `ai-agents/langgraph-js-reference.md`; what a subagent may do inside its parent's permissions → `ai-agents/subagent-execution-boundaries.md`.

## Problem
"Keep a human in the loop" is said about very different setups: a human who approves every shell command, a human who reads a pull request at the end, and a human who only watches a log. The three give very different safety and very different speed. Automation research warned in 2000 that high automation can leave operators "out-of-the-loop": less aware of the situation, too trusting, and losing the skill to take over when the automation fails ✅[^psw]. Coding agents bring the same trade-off: every approval prompt costs a person's attention, and every skipped prompt is an action nobody checked. Without shared words, a team cannot say which actions need a person, and an agent cannot know when to stop and ask.

## Mental model
**Analogy:** a learner driver with an instructor. In the loop: the learner may turn only when the instructor says "turn now". On the loop: the learner drives, and the instructor watches with a foot over a second brake pedal. Out of the loop: the learner drives alone. Escalation is the learner pulling over to ask, because the road ahead is not one they were taught.

**Artifact:** the same agent at three levels, as settings a harness actually reads (values from the official docs, read 2026-12-08):

| Level | Claude Code ✅[^cc-modes] | OpenAI Codex ✅[^codex] | VS Code with Copilot ✅[^vscode] |
|---|---|---|---|
| Human in the loop: asks before acting | `--permission-mode default` (also called `manual`): only reads and actions that need no approval run without asking | `--sandbox read-only --ask-for-approval on-request` | Manual permissions (the default) |
| Human on the loop: acts, a check decides what reaches the human | `auto`: everything runs, "with background safety checks"; or `acceptEdits` for edits only | `--sandbox workspace-write --ask-for-approval on-request` (the Auto preset): edits and commands inside the workspace run; network access and edits outside it ask | Assisted permissions: a model decides which actions need review |
| Human out of the loop: no prompt | `bypassPermissions`: everything runs | `--ask-for-approval never`, or `--sandbox danger-full-access` for no sandbox either | Allow all: ordinary tool confirmations are skipped |

## How it works

### Where the terms come from
1. **Levels of automation.** Parasuraman, Sheridan and Wickens (2000) define automation as the full or partial replacement of a function a human operator used to do, so it varies "across a continuum of levels, from the lowest level of fully manual performance to the highest level of full automation" ✅[^psw]. Their 10-point scale for decisions builds on an earlier scale by Sheridan: at level 4 the computer suggests one alternative and the human decides; at level 6 the system gives the human "only a limited time for a veto" before it acts ✅[^psw].
2. **Four kinds of function.** The same paper applies the scale separately to "1) information acquisition; 2) information analysis; 3) decision and action selection; and 4) action implementation", so one system can be highly automated in one and manual in another ✅[^psw]. For a coding agent: it may search and read code on its own (acquisition, analysis) while a person still approves the push (action).
3. **In, on and out of the loop.** Human Rights Watch's 2012 report on autonomous weapons sorts robots by human involvement into human-in-the-loop (targets and force "only with a human command"), human-on-the-loop ("under the oversight of a human operator who can override the robots' actions") and human-out-of-the-loop ("without any human input or interaction") ✅[^hrw]. The report already warns that a supervisor may lack the time to override, so some on-the-loop systems "could prove as dangerous to civilians as out-of-the-loop ones" ✅[^hrw].
4. **Levels for AI agents.** Feng, McDonald and Zhang (2025) define five levels by the user's role: operator (L1, the user is in charge and the agent helps on demand), collaborator (L2), consultant (L3), approver (L4, the user is needed only "when the agent encounters a blocker it cannot resolve on its own") and observer (L5, a fully autonomous agent whose only user control is "an emergency off-switch") ✅[^levels]. L4 is escalation as the main human job; L5 is out of the loop.

### How a harness decides one tool call
Five actors take part when a coding agent wants to run a command (Claude Code shown):
- **Model** — its job: propose the next action, via a tool call such as `Bash("git push")`.
- **Hook** — its job: run the team's own check before the call, via a `PreToolUse` script.
- **Permission layer** — its job: allow, ask or deny the call, via the mode plus allow/ask/deny rules in settings.
- **Sandbox** — its job: limit what a running command can touch, via operating-system isolation.
- **Human** — their job: decide the calls that reach them, via the approval prompt.

```text
model ── tool call ──▶ PreToolUse hook ──────────────▶ rules + mode ─────────────────────▶ outcome
                         deny / force a prompt /         deny rule: blocks in every mode     run in sandbox
                         skip the prompt / no output     ask rule: always prompts            or ask the human
                                                         mode: decides the rest              or refuse, reason to model
```

1. **Model:** proposes the call. Nothing has run yet.
2. **Hook:** a `PreToolUse` hook runs "before a tool call executes" and "can block it"; exit code 2 blocks the action ✅[^cc-hooks]. Its output can deny the call, force a prompt or skip the prompt ✅[^cc-perms]. A hook can deny, but "staying silent doesn't approve it": with no output the call goes on through the normal permission flow ✅[^cc-hooks].
3. **Permission layer:** hook decisions "don't bypass permission rules": deny and ask rules are evaluated whatever the hook returned ✅[^cc-perms]. Deny rules "block in every mode, including `bypassPermissions`", and allow rules have no effect in `bypassPermissions` ✅[^cc-modes]. The mode then sets the baseline for everything no rule covers ✅[^cc-modes].
4. **Human (escalation):** if the result is "ask", the person approves or rejects. In Claude Code's `auto` mode a classifier stands in for most prompts; if it blocks an action 3 times in a row or 20 times in total, auto mode pauses and Claude Code goes back to prompting ✅[^cc-modes]. A non-interactive `-p` run without a `--permission-prompt-tool` has no prompt to fall back to ✅[^cc-modes].
5. **Sandbox:** the command runs inside whatever the sandbox allows. Codex keeps two separate controls: the sandbox mode says what the agent can technically do, and the approval policy says when it must ask; `--ask-for-approval never` "works with all `--sandbox` modes" ✅[^codex]. Codex's default `workspace-write` mode keeps network access off unless configured ✅[^codex].

### Escalation outside one tool call
- **In the agent loop.** Anthropic describes agents that "pause for human feedback at checkpoints or when encountering blockers", with "stopping conditions (such as a maximum number of iterations) to maintain control" ✅[^bea].
- **At the end of the work.** The Copilot cloud agent works on one branch and opens one pull request per task; its session logs "do not replace your own review and testing" ✅[^gh-agent]. The human is on the loop for each step and in the loop for the merge.
- **Keep-going modes are not approvals.** VS Code says Autopilot "is a mode, not a fourth permission level": it tells the agent to keep working, not which actions are approved ✅[^vscode].

### Vibe coding: the out-of-the-loop end for code review
Andrej Karpathy named "vibe coding" on 2 February 2025: "fully give in to the vibes, embrace exponentials, and forget that the code even exists" ✅[^karpathy]. His post describes the human leaving the review loop: "I "Accept All" always, I don't read the diffs anymore", and he limits it to "throwaway weekend projects" ✅[^karpathy]. So vibe coding is not "any coding with an AI": it is building software without reading what the AI wrote. The distinction between it and reviewed AI-assisted programming is in Edge cases.

## Worked example
A headless implementer worker in a build pipeline, on Codex, must make a failing test pass in `src/cart/`.

1. **Configuration:** `codex exec --sandbox workspace-write --ask-for-approval never "make tests/cart.test.ts pass"`. Inside the workspace the worker edits and runs tests with no prompt; the sandbox keeps the network off ✅[^codex].
2. **Run:** the worker edits `src/cart/total.ts`, runs the tests, and they pass. No human was asked: out of the loop for these steps, bounded by the sandbox.
3. **Blocker:** a test needs a package that is not installed. Installing needs the network, which the sandbox refuses, and with `never` there is no one to ask, so the command fails and the worker carries on with what it has ✅[^codex].
4. **Escalation by design:** the pipeline's script sees a non-zero exit code and a missing-dependency message, stops the card, and puts the question in front of the architect: "add dependency `decimal.js`?". The script's rule ("anything that changes dependencies goes to a person") is a design choice of the pipeline, not a Codex feature.
5. **Back in the loop:** the person approves; the script adds the dependency and starts the worker again. The merge itself waits for a human review, as with the Copilot cloud agent's pull request ✅[^gh-agent].

Level by function, after Parasuraman et al.: reading and editing code are automated; the dependency decision and the merge are manual ✅[^psw].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Vibe coding versus AI-assisted programming | Simon Willison: code an LLM wrote that you "reviewed it, tested it thoroughly and made sure you could explain how it works to someone else" is "not vibe coding, it's software development" ✅[^willison] | The difference is whether a human reads and understands the code, not whether an AI wrote it ✅[^willison] |
| The date vibe coding was coined | Willison's post says the term was coined "on February 6th" ✅[^willison]; the post itself is timestamped 2 February 2025, 23:17 UTC ✅[^karpathy] | Cite the post's own timestamp, the primary record; 23:17 UTC on 2 February is already 3 February in Asia, and neither date is 6 February |
| On the loop with no time to react | The supervisor exists on paper but cannot override in time; Human Rights Watch says such systems may be as dangerous as out-of-the-loop ones ✅[^hrw] | Oversight needs time and attention, not only an override button ✅[^hrw] |
| `bypassPermissions` with a deny rule | The deny rule still blocks ✅[^cc-modes] | Deny rules hold in every mode; allow rules are ignored in that mode ✅[^cc-modes] |
| A hook returns "allow" for a command a deny rule matches | The call is blocked ✅[^cc-perms] | Hook decisions do not bypass deny and ask rules ✅[^cc-perms] |
| A hook prints nothing | The call goes through the normal permission flow, it is not approved ✅[^cc-hooks] | Hooks can only tighten, not silently loosen ✅[^cc-hooks] |
| Codex config still has `approval_policy = "untrusted"` | Codex and ChatGPT Work "no longer support" it, and the setting can stop the client from starting ✅[^codex] | Retired setting; use `read-only` plus `on-request` for interactive read-only use ✅[^codex] |
| Classifier keeps blocking in Claude Code `auto` mode | After 3 blocks in a row or 20 in total, auto mode pauses and prompting resumes ✅[^cc-modes] | The harness escalates to the human instead of looping on refusals ✅[^cc-modes] |
| Same model, different harness | In VS Code, a Copilot session that uses a Claude model "still follows Copilot approval rules" ✅[^vscode] | Approvals belong to the harness, not the model ✅[^vscode] |
| High automation for a long time | Reduced situation awareness, over-trust and skill loss: the "out-of-the-loop" problem ✅[^psw] | The person who must take over no longer knows the state ✅[^psw] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Human in the loop for every action | Nothing runs unchecked | A person must answer every prompt, so long tasks stall while nobody is watching |
| On the loop with a model reviewer (Claude `auto`, Copilot Assisted) | Few prompts; a reviewer still looks at each action ✅[^cc-modes] ✅[^vscode] | "The reviewer can make mistakes" ✅[^vscode]; repeated blocks fall back to prompts ✅[^cc-modes] |
| Out of the loop inside a sandbox, human at the pull request | Fast headless runs; one review at the end ✅[^codex] ✅[^gh-agent] | A blocker the sandbox refuses ends as a failed command unless the pipeline escalates it |
| Out of the loop with no sandbox (`bypassPermissions`, `danger-full-access`) | No friction | VS Code warns that an agent mistake or prompt injection can cause unintended file changes, command execution or external actions ✅[^vscode] |
| Vibe coding | Speed for "throwaway weekend projects" ✅[^karpathy] | Code "beyond my usual comprehension" ✅[^karpathy]; not suitable where someone must answer for the code ✅[^willison] |

## Takeaways
- Name the level per kind of action (read, edit, run, network, dependency, merge), not one level for the whole agent. [rule-candidate]
- Put hard limits in deny rules, hooks or the sandbox, which hold in every mode; use modes only for convenience. [rule-candidate]
- A headless worker with no approval prompt needs an explicit escalation path in the pipeline: a blocker must stop the card and reach a person, not end as a silent failure. [rule-candidate]
- Use "vibe coding" only for code nobody reviewed; reviewed AI-written code is ordinary software development.

## Verification status
- Verified: 64 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-08

## References
- [Choose a permission mode](https://code.claude.com/docs/en/permission-modes) — Anthropic, Claude Code docs, living, read 2026-12-08. Rank 1. Backs: Artifact, How it works steps 3 and 4, Edge cases, Trade-offs. [^cc-modes]
- [Configure permissions](https://code.claude.com/docs/en/permissions) — Anthropic, Claude Code docs, living, read 2026-12-08. Rank 1. Backs: How it works steps 2–3, Edge cases. [^cc-perms]
- [Hooks reference](https://code.claude.com/docs/en/hooks) — Anthropic, Claude Code docs, living, read 2026-12-08. Rank 1. Backs: How it works step 2, Edge cases. [^cc-hooks]
- [Agent approvals & security](https://developers.openai.com/codex/agent-approvals-security) — OpenAI, Codex docs (redirects to learn.chatgpt.com), living, read 2026-12-08. Rank 1. Backs: Artifact, How it works step 5, Worked example, Edge cases, Trade-offs. [^codex]
- [Manage approvals and permissions](https://code.visualstudio.com/docs/agents/run/approvals) — Microsoft, VS Code docs, living, read 2026-12-08. Rank 1. Backs: Artifact, escalation, Edge cases, Trade-offs. [^vscode]
- [GitHub Copilot on GitHub.com and GitHub Mobile](https://docs.github.com/en/copilot/concepts/copilot-surfaces/copilot-on-github) — GitHub, living, read 2026-12-08. Rank 1. Backs: escalation, Worked example, Trade-offs. [^gh-agent]
- [Post introducing "vibe coding"](https://x.com/karpathy/status/1886192184808149383) — Andrej Karpathy, 2025-02-02, read 2026-12-08 through a post mirror. Rank 1. Backs (as the originator of the term): vibe coding, Edge cases, Trade-offs. [^karpathy]
- [A model for types and levels of human interaction with automation](https://doi.org/10.1109/3468.844354) — Raja Parasuraman, Thomas B. Sheridan, Christopher D. Wickens, IEEE Transactions on Systems, Man, and Cybernetics, Part A, 30(3), 2000. Rank 2. Backs: Summary, Problem, How it works steps 1–2, Worked example, Edge cases. [^psw]
- [Levels of Autonomy for AI Agents](https://arxiv.org/abs/2506.12469) — K. J. Kevin Feng, David W. McDonald, Amy X. Zhang, arXiv 2506.12469v2, 2025. Rank 2. Backs: How it works step 4. [^levels]
- [Losing Humanity: The Case against Killer Robots](https://www.hrw.org/report/2012/11/19/losing-humanity/case-against-killer-robots) — Human Rights Watch and Harvard Law School International Human Rights Clinic, 2012-11-19. Rank 4. Backs: Summary, How it works step 3, Edge cases. [^hrw]
- [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) — Anthropic, 2024-12-19. Rank 4. Backs: escalation in the agent loop. [^bea]
- [Not all AI-assisted programming is vibe coding (but vibe coding rocks)](https://simonwillison.net/2025/Mar/19/vibe-coding/) — Simon Willison, 2025-03-19. Rank 6. Backs: Edge cases, Trade-offs. [^willison]

## Related
- `ai-agents/harness-engineering-deep-dive.md` — guides and sensors; where approvals sit in a harness.
- `ai-agents/subagent-execution-boundaries.md` — what a subagent inherits from its parent's permissions.
- `ai-agents/langgraph-js-reference.md` — `interrupt()` gates that pause a graph for a human.
- `ai-agents/evals-and-llm-as-a-judge.md` — model reviewers and their biases, when a model stands in for the human.
