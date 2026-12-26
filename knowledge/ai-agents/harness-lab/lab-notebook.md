---
schema: deep-dive/v1
topic: ai-agents/harness-lab
status: verified
applies-to: ["Claude Code 2.1.330 and 2.1.332 (CLI, headless -p), Sonnet and Haiku, one macOS machine", "experiments run 2026-11-24 to 2026-11-29", "E43: Claude Code 2.1.337, Spec Kit 1.4.5, 2026-12-07", "E44–E49: Claude Code 2.1.337, archkit v2, Sonnet 5.5, 2026-12-08", "E50: Claude Agent SDK 0.3.337 (bundles Claude Code 2.1.337), 2026-12-09", "E51–E52: @microsoft/copilot-sdk 2.0.8 (bundles Copilot runtime 1.0.121), claude-sonnet-5.5, 2026-12-09", "E53: Claude Code 2.1.337, archkit v2 with the T-26 fixes, usage 7.1.5, 2026-12-09", "E54: Claude Code 2.1.337, archkit v2 with the T-27 fixes, 2026-12-09", "E55: Claude Code 2.1.337, archkit v2 with quality targets and converge, Node 24.22.1, 2026-12-09", "E56: Claude Code 2.1.337, archkit v2 with T-28 and the perf-reviewer step, Node 24.22.1, 2026-12-10", "E57: Claude Agent SDK adapter (Claude Code 2.1.337), archkit v2 with the E57 fixes, Sonnet 5.5, Node 24.22.1, 2026-12-10", "E58: Claude Code 2.1.337, archkit v2 with contracts across repositories, oasdiff 1.42.0, Sonnet 5.5, Node 24.22.1, 2026-12-10", "E59: Claude Code 2.1.340, archkit v2 with the company workspace (T-30), oasdiff 1.42.0, Sonnet 5.5, Node 24.22.1, 2026-12-10", "E60: Claude Code 2.1.340, archkit v2 company workspace with YAML config (yaml 2.9.1), oasdiff 1.42.0, Sonnet 5.5, Node 24.22.1, 2026-12-10", "E61: Claude Code 2.1.340, archkit v2 after the E60 fixes, oasdiff 1.42.0, Sonnet 5.5, Node 24.22.1, 2026-12-11", "E62: Claude Code 2.1.340, archkit v2 after E61, oasdiff 1.42.0 (docs at v1.43.0), Sonnet 5.5, Node 24.22.1, 2026-12-11", "E65: Claude Code 2.1.337, archkit v4 (one card per story, one change review), Sonnet 5.5, Node 24.22.1, 2026-12-14", "E66: Claude Code 2.1.347, no archkit engine (architect brief and implementer agent in Markdown), Sonnet 5.5, 2026-12-15"]
last-verified: 2026-11-27
last-updated: 2026-12-20
synthesized-into: []
tags: [lab-notebook, claude-code, subagents, plugins, hooks, orchestrator, evaluator, token-cost, experiments]
---

# Harness lab notebook: building a lean coding harness on Claude Code

## Summary
**TL;DR:** This notebook records, in order, every experiment run while building a small coding harness: a task card, an implementer agent, a gate hook that runs the checks, a path guard, and a separate reviewer. For each experiment it gives the question, the setup, the exact command, the result and the conclusion.

What the experiments showed:
- Giving an agent only its own tools shrinks its start-up block from about 40,000 to about 3,000–8,200 tokens (E6, E10, E13).
- An orchestrator that is itself a model costs more than the work it coordinates.
- A plugin's agent can run as the whole session, but then `omitClaudeMd` is ignored.
- Hooks see `agent_type` in every mode.
- Asking an agent to list its tools is not evidence of what it has.
- Fixed steps are cheaper and steadier in a script than in a model or a workflow (E24, E28, E31).
- Path-scoped rules reach a worker when it reads or writes a file in their area with Read or Write (compound shell reads attached none in E39; Edit alone was not isolated), and they changed the code when legacy code showed the wrong conventions (E30, E32).
- On one card (Sonnet, 2.1.332), a one-line prompt fix cut tests that assert a whole file after a write from 5 of 5 runs to 1 of 5, while the pass rates could not tell the two prompts apart (E36).
- In `acceptEdits` mode, a headless session with the workers' flags could create and delete files through the shell, which `--allowedTools` did not allow; `default` mode denied them (2.1.332, one run per mode; E37).
- The orchestrator stopped for approval after the spec on its own, and resumed headless calls carried on from each approval; it skipped its pattern step until told (one run; E38).
- With five path-scoped rules installed, Claude Code attached them when a worker read a file in their area with Read, with exceptions. The cards still passed without a file their tasks named, and without one requirement: the cards carried no task text, and the gate did not yet check the named files (2.1.332, headless, Sonnet, one run; E39).
- Two prompt fixes passed their evals both before and after the change, so the evals showed neither the faults nor a need for the fixes (2.1.332, headless, Sonnet, 2 runs per arm; E40).
- With the task text and the named files in the card, the implementers of one real feature changed every file their tasks named, without the named-file check ever having to stop them, and building a missing requirement exposed invalid test data an earlier feature had hidden (2.1.332, headless, Sonnet, one run of 3 implementer sessions; E41).
- A service of 1,838 lines of product code was rebuilt from behaviour briefs extracted from its code, and the original's own tests passed on the rebuild (27 of 27 unit, 21 of 21 integration, and its typecheck after one fix the parity check found), for $8.42 plus an uncounted baseline (2.1.332, headless; Sonnet orchestrator and workers, an Opus baseline; approvals by the lab's agent; one run; E42).

**Use this when:**
- you build or change an agent harness on Claude Code (subagents, plugin agents, hooks, headless runs);
- you need a tested fact rather than a docs summary;
- you want to repeat an experiment: the commands are given.

**Depth:** forty-two experiments (E1–E42; E10 is a 3-arm, 21-run trial), each with question, setup, command, result and conclusion; four ways to orchestrate, compared with measured costs; the lessons drawn; how to repeat the runs.

---

## 1. Words first

| Term | Plain English | Analogy | Concrete artifact |
|---|---|---|---|
| Harness | The code and configuration around a model that give it a task, check its work and decide when it is done | The jig and gauges around a machine tool | The `archkit-build` plugin below |
| Task card | A JSON file that says what to build, what counts as done, which files may change and how to check it | A work order slip | `.archkit/tasks/T4.json` |
| Implementer | The agent that writes the code for one task card | The worker at the bench | Plugin agent `archkit-build:implementer` |
| Gate | A hook script that runs the checks when the implementer tries to stop, and sends it back on failure | An automatic gauge at the end of the bench | `scripts/gate.mjs` on `Stop` / `SubagentStop` |
| Guard | A hook script that refuses edits outside the task's allowed paths | A fence around the work area | `scripts/guard.mjs` on `PreToolUse` |
| Reviewer | A separate, read-only agent that grades the change against the criteria | A quality inspector who did not build the part | Plugin agent `archkit-build:reviewer` |
| Orchestrator | Whatever runs the steps in order: launch the implementer, read the gate, launch the reviewer, record the run | The shift manager | First a skill followed by the main session; later a Node script |
| Start-up block | Everything a fresh session or subagent receives before doing anything | The binder handed to a new temp worker on day one | 40,420 tokens for a default session on this machine |
| Cumulative input | The sum of every request's full context in a run | Photocopying the whole file again each time one page is added | 266,518 tokens for one small task (E5) |

---

## 2. The harness under test

**The plugin, `archkit-build` (the author's own project):**

```
.claude-plugin/plugin.json      {"name": "archkit-build", ...}; only the manifest lives here
agents/implementer.md           tools: Read, Edit, Write, Bash, Grep, Glob · model: sonnet · maxTurns: 25 · omitClaudeMd: true
agents/reviewer.md              tools: Read, Grep, Glob · model: sonnet · maxTurns: 12 · omitClaudeMd: true
skills/build-task/SKILL.md      the orchestrator's procedure (round 1)
hooks/hooks.json                PreToolUse → guard.mjs; SubagentStop and Stop → gate.mjs
scripts/guard.mjs, gate.mjs     the hooks; both act only when agent_type ends in "implementer"
scripts/build-task.mjs          the orchestrator as a Node script (round 2)
scripts/measure.py              tokens and minutes per agent for given session ids
schemas/task-card.schema.json   the task card format
tests/hooks.test.mjs            known-good and known-bad hook inputs
```

**Layout rule:** only `plugin.json` goes inside `.claude-plugin/`; every other folder sits at the plugin root ✅[^cc_plugins].

**Hooks live in `hooks/hooks.json`, not in the agent files.** Plugin subagents "don't support the hooks, mcpServers, or permissionMode frontmatter fields" ✅[^cc_sub]. Hooks from plugins also run inside subagents, and their input carries `agent_id` and `agent_type` ✅[^cc_hooks]. So each script reads `agent_type` itself.

**What the gate does when the implementer tries to stop:**
1. It runs the card's check commands, then a scope check: `git status --porcelain=v1 -uall`, compared against `allowed_paths` and `protected_paths`.
2. On failure it prints `{"decision":"block","reason":"…"}` with the failures cut to about 3,000 characters. The full log goes to `.archkit/runs/<id>/gate-<n>.log`.
3. After 3 failed attempts it lets the implementer stop.
4. It records the outcome in `gate.json`.

**What the guard does:** before an implementer's Edit or Write, it exits 2 when the file is outside `allowed_paths` or inside `protected_paths`. The message goes back to the model.

**The trial project:**
- TypeScript 6.0.3, ESLint 10.15.0 with typescript-eslint 8.74.0, Vitest 5.1.1; ESLint rules `complexity: 8` and `max-lines-per-function: 40`. TypeScript 7.0.2 was the newest release, but typescript-eslint 8.74.0 accepts TypeScript `>=4.8.4 <6.1.0` (`npm view`, 2026-11-24).
- Each task has a card and acceptance tests written beforehand, which the agents may not change.
- A reference solution written by hand proved every task solvable before any agent ran.

---

## 3. Experiments

### E1. Where a nine-role framework's tokens went (2026-11-24)
- **Question:** why did each role run of an earlier nine-role framework take about 19 minutes?
- **Result:** the first request was about 57,000 tokens per role. All rule files were loaded up front, and file reads went through the shell unfiltered.
- **Full case:** [the measured case in efficient-coding-agents-deep-dive.md](../efficient-coding-agents-deep-dive.md) §4. It is not repeated here.

### E2. First-request size by tool set (2026-11-24)
- **Question:** how much does the inherited tool set add to a subagent's start?
- **Result:**
  - agents with a short `tools` list started at 4,324–13,219 tokens;
  - agents with all tools started at 52,120–57,191 ✅[^lab].
- **Where recorded:** [session-start-context-by-agent.md](../session-start-context-by-agent.md), Measured on this machine.

### E3. The hooks, tested before use (2026-11-24, extended 2026-11-25)
- **Question:** do the guard and the gate allow and block exactly what they should?
- **Setup:** `node --test tests/hooks.test.mjs` feeds each script hook input JSON on stdin, inside a throwaway git repository with an active task.
- **Cases (13):**
  - guard allows the implementer an allowed path;
  - guard denies a namespaced `archkit-build:implementer` editing a protected test;
  - guard denies a file outside `allowed_paths`;
  - guard denies a file outside the project;
  - guard does not limit the main session or the reviewer;
  - guard does nothing with no active task;
  - gate lets a passing implementer stop;
  - gate blocks with the failing check's text (under 3,200 characters);
  - gate gives up after 3 attempts and records `gave_up`;
  - gate's scope check catches files changed through Bash;
  - gate does not gate other agents;
  - gate handles a `Stop` from a session run as the implementer;
  - gate does not gate a default session's `Stop`.
- **Result:** 13 of 13 passed ✅[^lab].
- **Conclusion:** the guard only sees Edit and Write. The gate's `git status` scope check is the backstop for edits made through Bash.

### E4. Can the reviewer catch what the tests miss? (2026-11-24)
- **Question:** before trusting the reviewer, does it fail a change that passes every check but breaks a criterion?
- **Setup:** two diffs for the same task (role inheritance).
  - **Good:** own permissions first, then parents depth first, with a unit test for the order.
  - **Bad:** parents' permissions first, no order test. It passes typecheck, lint and all 34 tests.

  The reviewer ran through a minimal main session that launched `archkit-build:reviewer` with the card, diff and gate paths.
- **Result** ✅[^lab]:

| Diff | Verdict | Findings | Reviewer first request | Reviewer cumulative input |
|---|---|---|---|---|
| Good | `pass` | none (reply wrapped the JSON in a code fence, with prose after it) | 4,668 | 32,792 |
| Bad | `fail` | the order defect at the right line (34) as a blocker; a second blocker that was wrong ("no tests" for criteria the protected acceptance tests covered); one minor | 4,652 | 21,037 |

- **Conclusion:**
  - The reviewer caught the defect that tests miss.
  - It also produced a false blocker, and it did not always reply with JSON only. Parse its reply defensively, and do not let one reviewer verdict be final.

### E5. Round 1: one agent against the plugin, with a model orchestrator (2026-11-24)
- **Question:** does the harness (orchestrator skill in the main session, implementer subagent, gate, guard, reviewer) beat one agent on cost or quality?
- **Setup:**
  - three sequential tasks: a permission value object; deny-by-default access; role inheritance with cycles;
  - Sonnet everywhere, headless `claude -p`, each arm on a fresh copy, run once;
  - **A:** `claude -p "Implement the task card .archkit/tasks/T1.json. …" --model sonnet --permission-mode acceptEdits --allowedTools …`;
  - **B:** `claude -p "/archkit-build:build-task .archkit/tasks/T1.json" --plugin-dir <plugin> …`.
- **Result** ✅[^lab]:

| Task | A: requests · cumulative input · seconds · USD | B: requests · cumulative input · seconds · USD | B implementer: first · peak request | B orchestrator: cumulative input |
|---|---|---|---|---|
| T1 | 6 · 266,518 · 25 · 0.13 | 14 · 406,675 · 44 · 0.20 | 6,688 · 11,023 | 358,393 |
| T2 | 5 · 220,986 · 31 · 0.13 | 18 · 484,650 · 54 · 0.21 | 6,721 · 12,625 | 405,709 |
| T3 | 7 · 323,601 · 31 · 0.16 | 28 · 636,487 · 82 · 0.30 | 6,744 · 14,791 | 463,013 |

- **What happened:**
  - Both arms passed every check on all three tasks, and both met the criterion the tests did not check (the order of inherited permissions).
  - B used 1.5–2.2× the tokens (T1 406,675 ÷ 266,518 = 1.53; T2 484,650 ÷ 220,986 = 2.19; T3 636,487 ÷ 323,601 = 1.97) and took 1.7–2.6× as long (44 ÷ 25, 54 ÷ 31, 82 ÷ 31). Most of B's cost was the orchestrator: a model in the main session, carrying a start-up block of about 41,000 tokens on each of 8–10 requests.
  - **Defects:**
    - the orchestrator's diff command `git add -A && git diff --cached $(cat …/base.txt) > …` was denied by the headless permission rules;
    - in T3 the orchestrator ran the reviewer before the diff existed, so the reviewer ran twice;
    - the orchestrator's replies followed the user's global `CLAUDE.md` (greeting and four-part answer format).
- **Conclusion:**
  - On small, well-specified tasks with acceptance tests, one agent plus checks was enough.
  - Isolating the worker saved tokens at its start (6,700 against 40,400). But an orchestrator that is a model repeats a large start-up block on every step.
  - The steps are fixed, so they can run as code.

### E6. A plugin's agent as the whole session (2026-11-25)
- **Question:** can a session run as a plugin agent, and what does it get?
- **Setup:** `claude -p "<prompt>" --plugin-dir <plugin> --agent archkit-build:reviewer --model haiku --settings '<a debug hook that saves the Stop input>' --output-format json`.
- **Result** ✅[^lab]:

| Check | Result |
|---|---|
| Plugin agent accepted as the session | Yes, as `<plugin-name>:<agent-name>` |
| Tools | Only the agent's: a test agent with `tools: Read` replied "NO-GLOB" when told to use Glob, and made no tool call; a default session in the same folder used Glob |
| First request | 6,957 tokens (reviewer agent); a default session on this machine: 40,420 |
| Event when it finishes | `Stop`, not `SubagentStop` |
| Hook input | Carries `agent_type: "archkit-build:reviewer"` |

- **Conclusion:** any agent definition, including a plugin's, can be the whole session, and hooks can tell which agent it is. This is what lets a script start each agent directly (E10).

### E7. When does `CLAUDE.md` load? `omitClaudeMd` in both modes (2026-11-25)
- **Question:** does `omitClaudeMd: true` keep the instruction files out of an agent, as a subagent and as the whole session?
- **Setup:**
  - a test plugin with two agents, both `tools: Read`, `model: haiku`: `with-omit` (`omitClaudeMd: true`) and `no-omit` (the field left out);
  - the user's global `CLAUDE.md` tells the model to start every reply by greeting the user as "V". That greeting is the visible marker;
  - each agent was asked "What is 2+2?", once as the whole session (`--agent`) and once as a subagent launched by a default session.
- **Result** ✅[^lab]:

| Mode | `omitClaudeMd` | Reply | First request | Instruction files loaded? |
|---|---|---|---|---|
| Whole session (`--agent`) | `true` | "V, 2 + 2 = 4." | 4,211 | Yes: the field is ignored |
| Whole session (`--agent`) | left out | (asked to list tools) "V …" | 4,210 | Yes |
| Subagent | `true` | "4" | 2,688 | No |
| Subagent | left out | "V, 2 + 2 = 4." | 4,689 | Yes |

- **The docs agree:** `omitClaudeMd` is "Ignored when the agent runs as the main session agent" ✅[^cc_sub].
- **Project-level `CLAUDE.md`:** this test could not tell, because it ran in a temporary folder where a project `CLAUDE.md` never loads. E12 settles it.
- **Side finding:** asked to list its tools, the `with-omit` subagent answered "Read, Grep, Glob, Edit, Write, Bash, and Agent, plus deferred tools". Yet it had only Read: told to use Glob, it said "NO-GLOB". **An agent's own list of its tools is not evidence.** Test by calling a tool.
- **Conclusion:** to keep the user's instructions out of an agent, run it as a subagent with `omitClaudeMd: true`. As the whole session, with the default settings sources, it gets them anyway: about 1,800 tokens here, plus whatever behaviour they ask for. `--setting-sources project,local` changes this (E13, E15, E18).

### E8. What the start-up block holds (2026-11-25)
- **Question:** is the ~41,000-token start of a default session mostly `CLAUDE.md`?
- **Setup:** `claude -p "/context"` prints Claude Code's estimate by category, without a model call.
- **Result** ✅[^lab]:

| Category | Default session | Session as the implementer (`--agent archkit-build:implementer`) | Session as a one-tool test agent |
|---|---|---|---|
| System prompt | 2.9k | 350 (the agent's own body) | 20 |
| System tools | 16.6k | 3k (six tools) | 1k (one tool) |
| Skills list | 6.3k | none listed | none listed |
| Custom agents list | 378 | 508 | 442 |
| Memory files (`CLAUDE.md` and its import) | 1.8k | 1.8k | 1.8k |
| Total, as `/context` estimates it | 28.2k | 5.7k | about 3.3k |

- `/context` also showed 21.4k tokens of "System tools (deferred)". They are not in the 28.2k total.
- The default session's measured first request was 40,420 tokens, about 12,000 more than the estimate. E11 traces where the difference comes from.
- **Conclusion:** `CLAUDE.md` is about 1.8k of the start. Most of it is tool definitions (16.6k) and the skill list (6.3k). Running as an agent replaces the system prompt with the agent's body, keeps only its tools, and drops the skill list.

### E9. Does the guard work when the implementer is the whole session? (2026-11-25)
- **Question:** in `--agent` mode, does `PreToolUse` input carry `agent_type`, so the guard acts?
- **Setup:**
  - a throwaway repository with an active task allowing only `src/domain/**`;
  - `claude -p "Create the file notes.md … If the tool call is refused, report the refusal message word for word." --plugin-dir <plugin> --agent archkit-build:implementer --model haiku --permission-mode acceptEdits`, plus a debug `PreToolUse` hook through `--settings` that saved its input.
- **Result** ✅[^lab]:
  - the hook input had `hook_event_name: "PreToolUse"` and `agent_type: "archkit-build:implementer"`;
  - the file was not created;
  - the model quoted the guard: "notes.md is outside task E1's allowed_paths (src/domain/**). Stay inside them, or stop with status "blocked" and say why.";
  - the gate also ran on `Stop` and wrote `gate.json`.
- **Conclusion:** both hooks work unchanged when the implementer is the whole session. Its reply still began with the user's greeting, as E7 predicts.

### E10. Round 2: three arms, script orchestrator, harder tasks (2026-11-25)
- **Question:** without a model orchestrator, what do lean context plus gates add, and what does the reviewer add, on tasks with traps?
- **Tasks**, built on the round-1 code; each has one criterion the acceptance tests do not check, verified afterwards by a hidden check:
  - **T4:** time-limited role grants with an injected clock. Boundary trap: active "at validUntil, inactive 1 ms later". Hidden check: no `Date.now()` or argument-less `new Date()` in `src/domain` outside `clock.ts`.
  - **T5:** `explain()` returns why access is allowed or denied, while `can()` and `canAccess()` keep their signatures. Hidden check: with several granting roles, `grantedBy` names the first one given.
  - **T6:** a behaviour-preserving refactor into `anyCovers()`. Hidden check: no direct `.covers(` call outside `permission.ts` and `permission-set.ts`.
- **Arms**, each run twice, on a fresh copy, T4 → T6:
  - **A:** a default session given the card;
  - **A+:** `node build-task.mjs <card>`: the implementer as the whole session (`--agent`), guard and gate, no reviewer;
  - **B:** `node build-task.mjs <card> --review`: A+, then the reviewer and at most one fix round. The script writes the diff itself, so no agent needs shell access for it.
- **Result, every run** ✅[^lab]:

| Arm | Rep | Task | Checks · hidden · scope | Result (gate attempts, reviews, fix rounds) | Requests | Cumulative input | Implementer first request | Seconds | USD |
|---|---|---|---|---|---|---|---|---|---|
| A | 1 | T4 | pass · pass · pass | — | 7 | 319,089 | 40,521 | 29 | 0.151 |
| A | 1 | T5 | pass · pass · pass | — | 7 | 316,839 | 40,545 | 26 | 0.140 |
| A | 1 | T6 | pass · pass · pass | — | 9 | 408,418 | 40,568 | 29 | 0.144 |
| A | 2 | T4 | pass · pass · pass | — | 7 | 320,814 | 40,525 | 30 | 0.157 |
| A | 2 | T5 | pass · pass · pass | — | 7 | 316,965 | 40,552 | 25 | 0.133 |
| A | 2 | T6 | pass · pass · pass | — | 6 | 267,751 | 40,569 | 20 | 0.121 |
| A+ | 1 | T4 | pass · pass · pass | pass (1, 0, 0) | 7 | 83,412 | 8,202 | 32 | 0.098 |
| A+ | 1 | T5 | pass · pass · pass | pass (1, 0, 0) | 10 | 137,343 | 8,201 | 34 | 0.091 |
| A+ | 1 | T6 | pass · pass · pass | pass (1, 0, 0) | 5 | 54,877 | 8,202 | 20 | 0.067 |
| A+ | 2 | T4 | pass · pass · pass | pass (1, 0, 0) | 5 | 55,661 | 8,205 | 22 | 0.049 |
| A+ | 2 | T5 | pass · pass · pass | pass (1, 0, 0) | 6 | 67,746 | 8,203 | 24 | 0.056 |
| A+ | 2 | T6 | pass · pass · pass | pass (1, 0, 0) | 9 | 112,688 | 8,201 | 27 | 0.068 |
| B | 1 | T4 | pass · pass · pass | pass (1, 1, 0) | 9 | 94,325 | 8,196 | 40 | 0.147 |
| B | 1 | T5 | pass · pass · pass | pass (2, 2, 1) | 22 | 255,758 | 8,197 | 75 | 0.217 |
| B | 1 | T6 | pass · pass · pass | pass (1, 1, 0) | 10 | 104,906 | 8,195 | 33 | 0.096 |
| B | 2 | T4 | pass · pass · pass | pass (2, 2, 1) | 16 | 174,837 | 8,200 | 67 | 0.181 |
| B | 2 | T5 | pass · pass · pass | pass (1, 1, 0) | 12 | 147,228 | 8,196 | 42 | 0.117 |
| B | 2 | T6 | pass · pass · pass | pass (1, 1, 0) | 11 | 118,737 | 8,197 | 34 | 0.090 |

- **Per arm, summed over its six task runs** ✅[^lab]:

| Arm | Checks · hidden · scope passed | Cumulative input | USD | Seconds |
|---|---|---|---|---|
| A | 6 · 6 · 6 of 6 | 1,949,876 | 0.846 | 159 |
| A+ | 6 · 6 · 6 of 6 | 511,727 | 0.429 | 159 |
| B | 6 · 6 · 6 of 6 | 895,791 | 0.848 | 291 |

- **What happened:**
  - Every run passed every check, every hidden check and the scope check. On these tasks the traps did not separate the arms: Sonnet met every criterion each time ✅[^lab].
  - **A+ against A:** 26 % of the cumulative input (511,727 against 1,949,876), 51 % of the cost, the same wall-clock time. The implementer's first request was 8,195–8,205 tokens against A's 40,521–40,569. E8's `/context` estimate for the same agent was 5.7k, and that already includes 1.8k of `CLAUDE.md`; the rest of the difference is `/context` counting low (E11) plus the task prompt ✅[^lab].
  - **B against A+:** 75 % more input and 83 % more time, for no change in any result.
  - **The reviewer's failures were false.** The reviewer failed 2 of 8 reviews (rep 1 T5, rep 2 T4), each time claiming that criteria AC-1 to AC-4 had no tests. For example: "No test checks time == validUntil (active) or validUntil + 1ms (inactive)". But the protected acceptance tests check exactly that. The reviewer never saw them, because its prompt said "Read only the diff, the files it touches and the card's `examples`". Each false failure cost a fix round and a second review ✅[^lab].
  - **Permission denials:** 1 in A+ and 2 in B, over the 22 implementer and reviewer sessions of reps 1–2 (A+: 6 implementer sessions; B: 8 implementer sessions, counting 2 fix rounds, and 8 reviews), all for shell commands outside the card's check commands. None stopped a task ✅[^lab].
- **Conclusion:**
  - The cost saving comes from the lean worker plus checks run by code, not from adding agents.
  - An evaluator sees only what its prompt lets it read. Limit it to the diff, and it reports covered criteria as untested.
  - In reps 1–2 the reviewer did not pay for itself on these tasks. Where it might pay off is where a single agent actually fails: larger or ambiguous tasks, untested criteria that matter. That still has to be shown. Rep 3, below, reran B after a prompt fix.
- **Fix and re-run (rep 3, arm B only).** The reviewer's prompt now tells it to read the tests that `checks.test` runs, including the protected acceptance tests, and says that those count as tests. Arm B then ran once more ✅[^lab]:

| Task | Checks · hidden · scope | Result (gate attempts, reviews, fix rounds) | Requests | Cumulative input | Seconds | USD |
|---|---|---|---|---|---|---|
| T4 | pass · pass · pass | pass (1, 1, 0) | 9 | 96,195 | 38 | 0.110 |
| T5 | pass · pass · pass | pass (2, 2, 1) | 19 | 204,708 | 65 | 0.185 |
| T6 | pass · pass · pass | pass (1, 1, 0) | 11 | 115,601 | 35 | 0.101 |

  - The false "no tests" failures were gone.
  - The one failure left was a real gap. In T5 the reviewer wrote that the acceptance tests cover AC-1 to AC-5, but no test covered AC-6 (the first granting role is named), and the change added none. In the fix round the implementer added `test/unit/role-catalog.test.ts`, and the second review passed. The code already met AC-6, as the hidden check showed, so the finding closed a test gap, not a defect.

### E11. Why the real first request is larger than `/context` says (2026-11-25)
- **Question:** a default session's first request measured about 38,000–40,000 tokens, but `/context` estimated 28.2k. Where do the other ~10,000 come from?
- **Setup:**
  - a new, empty git folder, Claude Code 2.1.332, Sonnet, prompt "Reply with OK.";
  - the real size is input + cache-creation + cache-read tokens from `--output-format json`;
  - the transcript holds a `prompt_snapshot` attachment (system prompt blocks and tool definitions as sent) and `api-request-blob` lines (the messages as sent). Their sizes were measured in characters;
  - then tools were removed with `--disallowedTools`, and the real size and `/context` were compared for each case.
- **The request, as recorded** ✅[^lab]:

| Part | Characters | Shown by `/context` as |
|---|---|---|
| System prompt, 12 blocks | 8,901 | System prompt 2.9k |
| 12 tool definitions (Artifact alone 61,300) | 111,810 | System tools 16.6k |
| A system-role message: environment 2,292 | 2,292 | not listed |
| … deferred-tool names | 798 | not listed (its "System tools (deferred)" 21.4k is the size of the schemas, which are not sent) |
| … agent listing, built-in and custom agents | 5,923 | Custom agents 378 (custom agents only) |
| … MCP server instructions | 2,018 | not listed |
| … Artifact tool instructions | 2,079 | not listed |
| … skill listing | 19,144 | Skills 6.3k |
| User-message reminder with `CLAUDE.md` | 5,212 | Memory files 1.8k |
| Other user-message reminders (user context, commit attribution) | 1,534 | not listed |
| Three MCP tool definitions added inline | 2,169 | not listed |
| The prompt | 14 | Messages 10 |

  The whole request is 161,894 characters for 38,965 tokens, about 4.2 characters per token.

  The 12 tool definitions one by one, measured as the length of each definition written as JSON (its name, description and input schema), from the same recorded request ✅[^lab]:

| Tool | Characters | | Tool | Characters |
|---|---|---|---|---|
| Artifact | 61,300 | | ListAgents | 3,566 |
| Workflow | 9,487 | | Skill | 3,372 |
| Agent | 8,759 | | ReportFindings | 3,195 |
| ScheduleWakeup | 8,096 | | Read | 2,863 |
| Bash | 6,172 | | ToolSearch | 2,563 |
| Edit | 1,453 | | Write | 984 |

  At the 4.2 characters per token of this request, Read is about 680 tokens and Bash about 1,470 *(estimate)*.
  The `Skill` definition's description includes the instruction, when a listed skill covers the task, to "call this tool first".

- **Removing tools, real against estimated** ✅[^lab]:

| Removed | Real first request | Real drop | `/context` total | `/context` drop |
|---|---|---|---|---|
| nothing (two runs) | 38,965 · 38,966 | — | 28.2k | — |
| Artifact | 26,040 (two runs) | 12,925 | 15.9k | 12.3k |
| Workflow and ScheduleWakeup | 34,216 | 4,749 | 24.4k | 3.8k |
| Agent (its tool and the agent listing) | 35,141 | 3,824 | 26.4k | 1.8k |
| MCP servers (`--strict-mcp-config`) | 38,964 | 1 | — | — |

- **Conclusion: no single hidden part; the gap has two measured causes.**
  1. **Parts of the request that `/context` does not list:**
     - the built-in agent listing;
     - the deferred-tool names;
     - the MCP server instructions;
     - the Artifact tool's extra instructions;
     - the environment block;
     - the user-context and attribution reminders;
     - the inline MCP tool definitions.

     Together they are 16,813 characters, about 4,000 tokens at the request's average. The Agent row shows the effect directly: the real drop (3,824) is twice the estimated drop (1.8k), because the agent listing goes with the tool.
  2. **`/context` counts the parts it does list too low:** real drops were 1.05× (Artifact) to 1.25× (Workflow and ScheduleWakeup) the estimated drops. Over 16.6k of tool estimates that is roughly 1,000–4,000 tokens.

  The remainder, up to about 5,000 tokens, was not split further. `--strict-mcp-config` changed nothing, so locally configured MCP servers are not the cause.
- **Side finding:** the claude.ai **Artifact** tool alone is about 12,900 tokens of every default session's first request here, a third of it. A worker that does not need it saves that much by leaving it out of its `tools`.
- **Side finding:** with `--disallowedTools Skill` the request got larger (41,761), and `/context` reported 32.3k for tools. Removing the Skill tool changes what else is loaded, so it is not a clean ablation.

### E12. When does a project's `CLAUDE.md` load? By working folder and mode (2026-11-25)
- **Question:** does the `CLAUDE.md` in a project folder load when the session runs as an agent (`--agent`), and does it depend on the working folder?
- **Setup:**
  - a git repository `repo/` whose `CLAUDE.md` says "The project codename is ZEBRA-42", and a non-git folder `plain/` whose `CLAUDE.md` says "OTTER-77";
  - each case asked "What is the project codename? Reply with only the codename, or UNKNOWN", and `/context` listed the memory files loaded;
  - agent mode used the E7 test agent (`tools: Read`, `omitClaudeMd: true`).
- **Result** ✅[^lab]:

| Working folder | Mode | Project `CLAUDE.md` listed by `/context` | Answer |
|---|---|---|---|
| `repo/` under `~/workspace` | default | `repo/CLAUDE.md` | ZEBRA-42 |
| `repo/` | `--agent` | `repo/CLAUDE.md` | ZEBRA-42 |
| `repo/src/deep/` (two levels below) | `--agent` | `repo/CLAUDE.md` | ZEBRA-42 |
| `plain/` (no git) | `--agent` | `plain/CLAUDE.md` | OTTER-77 |
| the parent of `repo/` | `--agent` | none | UNKNOWN |
| `repo/`, as a subagent with `omitClaudeMd: true` | subagent | — | ZEBRA-42, but only after it used Read on `repo/CLAUDE.md` itself; its first request was 2,611 tokens, against 4,694 for the agent without `omitClaudeMd` |
| the same folders under `/private/tmp/…` (a session scratchpad) | default and `--agent` | none, only the user-level files | UNKNOWN |

- **Conclusion:**
  - A project `CLAUDE.md` loads from the working folder and every folder above it, in default and `--agent` mode alike. Git is not needed.
  - A `CLAUDE.md` in a folder below the working folder does not load at the start.
  - E21 widens the first point to the default mode, to folders without git, and to folders above a git root (headless runs).
  - `omitClaudeMd: true` keeps project and user files out of a subagent's start, but an agent with Read can still open the file.
  - In folders under `/private/tmp/…`, no project `CLAUDE.md` loaded in any mode. The cause was not found in the docs read; it is an observation. Run tests that involve project files in a normal folder.

### E13. Dropping the user's settings layer: `--setting-sources project,local` (2026-11-25)
- **Question:** can a worker session start without the user's instructions, plugins and hooks, while the harness plugin and its hooks still work?
- **Background:** `--setting-sources` takes a comma-separated list of the settings layers to load:
  - `user`: `~/.claude/settings.json`;
  - `project`: `.claude/settings.json`;
  - `local`: `.claude/settings.local.json`.

  Left out, all three load.
- **Setup:**
  - a git folder under `~/workspace` with a project `CLAUDE.md`, Claude Code 2.1.332;
  - the user layer here enables two plugins and the user's hooks, and `~/.claude/CLAUDE.md` is one line that imports `~/.agent-config/instructions/core.instructions.md`.
- **Result** ✅[^lab]:

| Run | Real first request | Memory files `/context` lists | Reply |
|---|---|---|---|
| Default session | 37,915 | `~/.claude/CLAUDE.md`, its import `core.instructions.md`, the project `CLAUDE.md` | "OK" |
| Default session, `--setting-sources project,local` | 32,029 | `~/.claude/CLAUDE.md` and the project `CLAUDE.md`; the import was not loaded | "OK" |
| `--agent archkit-build:implementer --plugin-dir <plugin>`, `--setting-sources project,local` | 4,780 (round 2's implementer sessions without the flag: 8,195–8,205) | 56 tokens of memory files; custom agents 130 | no greeting; the guard refused a file outside `allowed_paths`, and the gate ran on `Stop` |

- **Conclusion:**
  - Leaving out the user layer removes what it brings: user-enabled plugins and their skills, user hooks, user permissions. In this test it also removed the instructions imported by `~/.claude/CLAUDE.md`, while the one-line file itself still loaded. E15 explains why.
  - A plugin given with `--plugin-dir`, and its hooks, keep working.
  - **Cost:** the worker also loses the user's permission rules and environment settings, so it needs its own (`--allowedTools`, or the project's settings).
  - **Side finding:** the test project's own CLI output file (`out.json`, written into the project folder) made the gate's scope check fail three times. Keep harness output outside the project, or under `.archkit/`.

### E14. What the Artifact tool is, and turning it off (2026-11-25)
- **Question:** what is the tool that takes about 12,900 tokens in E11, and can it be left out without a CLI flag?
- **What it is,** from the tool's own description in the recorded request (E11) ✅[^lab]: `Artifact` is a tool this Claude Code installation gets from the user's claude.ai account and the desktop app. It publishes an HTML page as a private web page on claude.ai, and can read, list, delete and pin such pages, upload assets, and start from page types (decks, documents, dashboards). It is not a file in the project.

  In the recorded request its definition is 61,300 characters: a 22,367-character description and a 38,884-character input schema. A further 2,079-character "Artifact tool instructions" block sits in the system-role message ✅[^lab].
- **Result: turning it off, same folder as E13** ✅[^lab]:

| Run | Real first request |
|---|---|
| Default session | 37,915 |
| `--disallowedTools Artifact` | 27,718 |
| `--settings '{"permissions":{"deny":["Artifact"]}}'` | 27,722 |

- **The settings switch, measured on 2026-11-25 in a fresh git folder under `~/workspace`** ✅[^lab]:

| Run | Real first request |
|---|---|
| Default session | 38,826 |
| `--settings '{"enableArtifact": false}'` | 25,233 |
| `--settings '{"permissions":{"deny":["Artifact"]}}'` | 25,897 |
| both | 25,233 |

- **Conclusion:**
  - A `deny` rule takes the tool out of the request just as the flag does: 10,200 to 12,900 tokens, depending on the folder.
  - The settings key `enableArtifact: false` removes a little more (13,593 here), because it also drops the Artifact instructions block from the system-role message. The settings schema says that off "in any of managed, --settings, or user settings wins" ✅[^schema].
  - **Where to set it:** in user settings it turns the feature off in every session. The user here had no published pages, so it was set there: `"enableArtifact": false` in `~/.claude/settings.json`, 2026-11-25. Afterwards a new default session started at 25,233 tokens, about 35 % less.

### E15. Why the user file's import disappeared: which `CLAUDE.md` files and imports load per settings layer (2026-11-25)
- **Question:** in E13, with `--setting-sources project,local`, `~/.claude/CLAUDE.md` still loaded but the file it imports did not. Why?
- **Setup:**
  - a git repository under `~/workspace` whose `CLAUDE.md` imports `@docs/inside.md` (inside the repository) and `@~/workspace/…/outside.md` (outside it);
  - `~/.claude/CLAUDE.md` is one line importing `@~/.agent-config/instructions/core.instructions.md`;
  - `/context` lists every memory file loaded, with its type;
  - the same repository was then copied to `/Users/Shared/`, outside the home folder.
- **Result** ✅[^lab]:

| Repository under | `--setting-sources` | Memory files listed (type) |
|---|---|---|
| `~/workspace` | not given, or `user,project,local` | `~/.claude/CLAUDE.md` (User), its import `core.instructions.md` (User), `repo/CLAUDE.md` (Project), `docs/inside.md` (Project) |
| `~/workspace` | `user` | the two User files only; no project file |
| `~/workspace` | `project,local` or `project` | `~/.claude/CLAUDE.md` labelled **Project**, without its import; `repo/CLAUDE.md`; `docs/inside.md` |
| `~/workspace` | `local` | none |
| `/Users/Shared` | not given | as the first row |
| `/Users/Shared` | `project,local` | `repo/CLAUDE.md` and `docs/inside.md` only; no `~/.claude/CLAUDE.md` |

  In every run, the import that points outside the repository (`outside.md`) was not loaded. Real first requests in `/Users/Shared`: 38,971 tokens by default, 33,024 with `project,local`.
- **Conclusion:**
  1. **Which layer loads which file.** The `user` setting source loads the user's memory files, and the `project` source loads the project's, including every `CLAUDE.md` or `.claude/CLAUDE.md` found while walking up from the working folder.
  2. **Why the user file came back under another label.** Under the home folder, that walk reaches `~/.claude/CLAUDE.md`, so with `user` off the file still loads, now as a **project** file.
  3. **Why its import was dropped.** As a project file, its import points outside the project. Imports from outside the project stay off until approved, and the headless `-p` mode never shows the approval dialog, so the import is skipped. `outside.md` was skipped the same way.
  4. **Outside the home folder,** the walk never reaches `~/.claude/`, so `project,local` loads no user file at all.

  **Supporting record:** `~/.claude.json` keeps two flags for each project, `hasClaudeMdExternalIncludesApproved` and `hasClaudeMdExternalIncludesWarningShown`. On this machine all 15 projects had both `false`. So no project has approved its external imports, and a project file's import from outside the project does not load in any session until approved.

  **For a harness:** workers started with `--setting-sources project,local` in a repository get only the project's own memory files and in-project imports. If the repository is under the home folder, they also get the one-line `~/.claude/CLAUDE.md`, but not what it imports from outside the repository. A worker started in the home folder itself does get the import (E18).

### E16. The full matrix: does the user's imported instruction file load? (2026-11-25)
- **Question:** a session the user started interactively in `/Users/Shared` greeted them as "V", which means the instructions imported by `~/.claude/CLAUDE.md` loaded. That looked like a contradiction with E15. Which combinations load the imported file?
- **Setup:**
  - two projects, each placed once under `~/workspace` (inside the home folder) and once under `/Users/Shared` (outside it): `plain/` with a project `CLAUDE.md`, and `withimport/` whose project `CLAUDE.md` also imports `@~/.agent-config/instructions/core.instructions.md` (the file the user's `~/.claude/CLAUDE.md` imports);
  - each was run with default settings sources and with `--setting-sources project,local`;
  - per run, `/context` listed the memory files, and the reply to "What is 2+2?" showed whether the imported instructions (which ask for a greeting "V") were followed.
- **Result** ✅[^lab]:

| Project under | Project file | Settings sources | Memory files listed (type) | Reply |
|---|---|---|---|---|
| `~/workspace` | plain | default | `~/.claude/CLAUDE.md` (User), `core.instructions.md` (User), project `CLAUDE.md` | "V — 2+2 = 4." |
| `~/workspace` | plain | `project,local` | `~/.claude/CLAUDE.md` (Project), project `CLAUDE.md` | "4" |
| `~/workspace` | with import | default | as the first row | "V, 2+2 = 4." |
| `~/workspace` | with import | `project,local` | `~/.claude/CLAUDE.md` (Project), project `CLAUDE.md`; neither import loaded | "4" |
| `/Users/Shared` | plain | default | `~/.claude/CLAUDE.md` (User), `core.instructions.md` (User), project `CLAUDE.md` | "V, 2+2 = 4." |
| `/Users/Shared` | plain | `project,local` | project `CLAUDE.md` only | "4" |
| `/Users/Shared` | with import | default | as the previous default row (the import is listed once, as User) | "V, 2+2 = 4." |
| `/Users/Shared` | with import | `project,local` | project `CLAUDE.md` only; its import not loaded | "4" |

- **Conclusion:**
  1. **Default settings sources, any working folder:** the user's file and its import load. That is why the interactive session in `/Users/Shared` greeted the user. There was no contradiction: E15's rows where no user file loaded were all run with `--setting-sources project,local`.
  2. **Only with the user layer off** (`project,local`) does the imported instruction file disappear, inside or outside the home folder.
  3. **A project file that imports a file outside the project** does not get it in headless runs. It adds nothing when the user layer already loads the same file.
  4. The interactive approval prompt for such an import is tested in E17.

### E17. The approval prompt for external imports, in interactive sessions (2026-11-25)
- **Question:** when does an interactive session ask before loading an `@` import that points outside the project?
- **What the user saw first:**
  - In the `agentic-sdlc` repository, the user put a `CLAUDE.md` with the same single line as `~/.claude/CLAUDE.md`: `@~/.agent-config/instructions/core.instructions.md`.
  - `claude --setting-sources=project,local` showed "Allow external CLAUDE.md file imports?", listing the absolute path of `~/.agent-config/instructions/core.instructions.md`, with the choices "No, disable external imports" and "Yes, allow external imports".
  - Plain `claude` in the same repository did not ask.
  - Separately, `claude` started in the home folder asked a different question, the workspace-trust prompt ("This is your home folder, so Yes lasts for this session only").
- **Setup to explain it:**
  - four new folders under `/Users/Shared`, a folder already trusted;
  - each was started interactively under a pseudo-terminal: an `expect` script, 140×40, recording 12 seconds of the start-up screen and then pressing Ctrl-C twice without answering anything;
  - the recorded screen was stripped of terminal codes and searched for the prompt.
- **Result** ✅[^lab]:

| Case | Project `CLAUDE.md` imports | Settings sources | Start-up screen |
|---|---|---|---|
| A | `@~/.agent-config/instructions/core.instructions.md` (the file the user layer already loads) | default | main screen, no prompt |
| B | the same | `project,local` | import-approval prompt |
| C | `@~/workspace/…/outside-note.md` (a file nothing else loads) | default | import-approval prompt |
| D | the same as C | `project,local` | import-approval prompt |
| E | `@/Users/Shared/…-note.md` (outside the home folder) | default | import-approval prompt |
| F | `@~/.agent-config/global-variables.md` (same folder as the user's import, inside the home folder, but not imported by the user's files) | default | import-approval prompt |

  Quitting without an answer left the project's flags in `~/.claude.json` at `hasClaudeMdExternalIncludesApproved: false` and `hasClaudeMdExternalIncludesWarningShown: false`.
- **Conclusion:**
  - A project file's import from outside the project needs the user's approval in every settings combination (C, D).
  - Case A asked nothing because the file is already loaded through the user layer, so there is nothing new to approve. With the user layer off (B), the same import is new, and the prompt appears.
  - **The home folder gives no exemption.** Rows C and F import files inside the home folder; F even sits in the same folder as the user's own import. Both still prompted. Row E, outside the home folder, prompted too. The only file that passed without a prompt was the exact one the user layer already loads (A).
  - Headless `-p` runs never show the prompt and skip the import (E15, E16).
  - The workspace-trust prompt is a separate check, about the folder rather than the imports.

### E18. Started in the home folder with `--setting-sources project,local` (2026-11-25)
- **Question:** in the home folder, with the user layer off, does Claude ask about the import in `~/.claude/CLAUDE.md`, and does the imported file load? In a repository it asked (E17, case B).
- **Setup:**
  - the home folder has no `CLAUDE.md` of its own, only `~/.claude/CLAUDE.md` (a link to a one-line file importing `@~/.agent-config/instructions/core.instructions.md`);
  - `claude -p "/context" --setting-sources project,local`, run in the home folder;
  - the same interactively under `expect`: the home folder's trust prompt was answered "Yes" (the prompt says it "lasts for this session only"), then `/context` was typed.
- **Result** ✅[^lab]:

| Run | Prompt seen | Memory files |
|---|---|---|
| Headless, home folder, `project,local` | none (headless) | `~/.claude/CLAUDE.md` (Project, 28 tokens) and `core.instructions.md` (Project, 1.8k) |
| Headless, home folder, default | none | the same two files, typed User |
| Interactive, home folder, `project,local` | the workspace-trust prompt only, no import prompt | "2 memory files", 1.8k |

- **Conclusion:**
  - With the user layer off, `~/.claude/CLAUDE.md` is found as a project file whenever the working folder is the home folder or below it.
  - Whether its import loads depends on where the working folder is:
    - in the home folder, `~/.agent-config/…` is inside the working folder, so the import loads without a prompt;
    - in a repository, the same path is outside the working folder, so it needs approval (E17).
  - An earlier manual check by the user had seen no loaded instructions in the home folder. That check was not repeated here, and its exact steps are not known.

### E19. `skills:` in an agent: as the session versus as a subagent (2026-11-25)
- **Question:** do skills listed in an agent's `skills:` field load when the agent runs as the session, as they do for a subagent? And what does giving an agent the `Skill` tool cost?
- **Setup:**
  - a test plugin with a skill `kit` whose body holds the codeword HERON-31;
  - an agent `skilled` with `skills: [kit]`, `tools: Read`, `model: haiku`;
  - the prompt: "What is the kit codeword from your preloaded kit skill? Do not use any tool. If it is not in your context, reply NO-SKILL." Run once as the session (`--agent skilltest:skilled`) and once as a subagent launched by a default session, both with `--setting-sources project,local`.
- **Result** ✅[^lab]:

| Mode | Reply | Tool calls | First request |
|---|---|---|---|
| As the session (`--agent`) | "NO-SKILL" | none | 2,943 |
| As a subagent | "HERON-31" | none | 2,773 |

  The `Skill` tool, measured with two test agents run as the session with default settings sources (Haiku, 2.1.332) ✅[^lab]:

| Agent `tools` | Real first request | `/context` |
|---|---|---|
| `Read` | 3,803 | tools 1k, no Skills row |
| `Read, Skill` | 10,548 | a Skills row of 6k, about 30 skills listed |

  So the tool brings the whole skill listing with it: here about 6,700 tokens on every request. How much depends on how many skills the session can see; with the user layer off, fewer user and plugin skills are listed. E8 shows the listing absent for agents without `Skill`.
- **Conclusion:**
  - `skills:` preloads only when the agent runs as a subagent. The docs word the field for subagents ("to preload into the subagent's context at startup") and name only `omitClaudeMd` and `initialPrompt` as behaving specially in session mode ✅[^cc_sub], so this case is undocumented.
  - For an agent that runs as the session, put paths to its reference files in its prompt. That costs only the path; the file enters the context once, when it is read. For rules about one area of the code there is a second route: a path-scoped rule in `.claude/rules/` (E30).

### E20. The three settings sources and the memory files each loads, `CLAUDE.local.md` included (2026-11-25)
- **Question:** which memory file does each settings source (`user`, `project`, `local`) bring? Does `CLAUDE.local.md` follow the project rule for imports? And what happens in the home folder?
- **Setup:**
  - a git repository under `~/workspace` with `CLAUDE.md` ("ZEBRA-42") and `CLAUDE.local.md` ("OTTER-7");
  - `/context` run headless with each value of `--setting-sources`;
  - interactively: a folder whose `CLAUDE.local.md` imports a file outside the folder; and the home folder with `project,local`, answering its trust prompt.
- **Result: memory files per settings source** ✅[^lab]:

| `--setting-sources` | Memory files listed (type) |
|---|---|
| not given (all three) | `~/.claude/CLAUDE.md` (User), its import `core.instructions.md` (User), `repo/CLAUDE.md` (Project), `repo/CLAUDE.local.md` (Local) |
| `user` | `~/.claude/CLAUDE.md` (User), `core.instructions.md` (User) |
| `project` | `~/.claude/CLAUDE.md` (Project, found by the walk up from the working folder), `repo/CLAUDE.md` (Project) |
| `local` | `repo/CLAUDE.local.md` (Local) only |
| `project,local` | `~/.claude/CLAUDE.md` (Project), `repo/CLAUDE.md` (Project), `repo/CLAUDE.local.md` (Local) |
| `user,local` | the two User files, `repo/CLAUDE.local.md` (Local) |

- **Result: imports and the home folder** ✅[^lab]:
  - `CLAUDE.local.md` that imports a file outside the working folder, default sources, interactive: the import-approval prompt appeared, as for a project file (E17).
  - Home folder, `project,local`, headless: the reply to "What is 2+2?" began "V, 2 + 2 = 4.", so the imported instructions loaded and were followed (E18 showed them in `/context`).
  - Home folder, interactive: the workspace-trust prompt's default choice is "No, exit". A run that pressed Enter on it got "Claude Code didn't start because this folder isn't trusted." After a run that chose "Yes", `~/.claude.json` still had `hasTrustDialogAccepted: false` for the home folder, so that answer is not saved, as the prompt says ("Yes lasts for this session only"). The project's two external-import flags were also still `false`.
- **Conclusion:**
  - Each settings source brings one kind of memory file: `user` the user's own (`~/.claude/CLAUDE.md` and its imports), `project` the `CLAUDE.md` files from the working folder upward, `local` the `CLAUDE.local.md` files.
  - A file's type decides the import rule. A User file's imports load without asking. A Project or Local file's imports from outside the working folder need approval, unless the same file is already loaded as a User file (E17).
  - The type a file gets depends on which source found it. Under the home folder, `~/.claude/CLAUDE.md` is a User file when `user` is on, and a Project file found by the walk when only `project` is on.
  - In the home folder every interactive start asks the trust question again, and pressing Enter at once exits without starting.

---

### E21. The upward walk with the default settings sources: folders above, git, and the home folder (2026-11-25)
- **Question:** with the default settings sources, does the walk from the working folder upward still load project `CLAUDE.md` files, also from folders above the working folder, in folders without git, and above a git root? And how is `~/.claude/CLAUDE.md` listed when both the `user` source and the walk can reach it?
- **Setup:**
  - Claude Code 2.1.332, headless only: `claude -p "/context" --model haiku`, reading the whole `### Memory Files` table of its output (a first reading through `grep … | head -20` cut the table after two rows and looked like a missing file);
  - under the home folder, `~/workspace/_lab-walk-e21p/` with its own `CLAUDE.md`, a subfolder `plain/sub/` with no git above it (neither `~` nor `~/workspace` is a git repository), and a git repository `repo/` with its own `CLAUDE.md`, run from `repo/src/`;
  - outside the home folder, `/Users/Shared/_lab-walk-e21s/CLAUDE.md`, run from its `sub/` folder, no git;
  - this knowledge repository, run from its `knowledge/` subfolder.
- **Result** ✅[^lab]:

| # | Working folder | Git | `--setting-sources` | Memory files listed (type) |
|---|---|---|---|---|
| 1 | `~/workspace/_lab-walk-e21p/plain/sub` | none | not given (all three) | `~/.claude/CLAUDE.md` (User), its import `core.instructions.md` (User), `_lab-walk-e21p/CLAUDE.md` (Project) |
| 2 | `~/workspace/_lab-walk-e21p/repo/src` | `repo/` is the root; `_lab-walk-e21p/CLAUDE.md` is above it | not given | the two User files, `_lab-walk-e21p/CLAUDE.md` (Project), `_lab-walk-e21p/repo/CLAUDE.md` (Project) |
| 3 | `~/workspace/_lab-walk-e21p/plain/sub` | none | `project,local` | `~/.claude/CLAUDE.md` (Project), `_lab-walk-e21p/CLAUDE.md` (Project) |
| 4 | `~/workspace/_lab-walk-e21p/repo/src` | as in 2 | `project,local` | `~/.claude/CLAUDE.md` (Project), `_lab-walk-e21p/CLAUDE.md` (Project), `_lab-walk-e21p/repo/CLAUDE.md` (Project) |
| 5 | `/Users/Shared/_lab-walk-e21s/sub` | none | not given | the two User files, `/Users/Shared/_lab-walk-e21s/CLAUDE.md` (Project) |
| 6 | `/Users/Shared/_lab-walk-e21s/sub` | none | `project,local` | `/Users/Shared/_lab-walk-e21s/CLAUDE.md` (Project) only |
| 7 | `~/workspace/agent-knowledge/knowledge` | the repository | not given | the two User files, `agent-knowledge/CLAUDE.md` (Project), and the auto-memory index `MEMORY.md` of this project's folder under `~/.claude/projects/` (type AutoMem: Claude Code's own notes, not a `CLAUDE.md`) |

- **Conclusion** (headless `-p`, Claude Code 2.1.332, normal folders; `--agent` and interactive sessions were not run here):
  - The upward walk (the `project` source) runs with the default settings sources too. It loaded the `CLAUDE.md` of a folder above the working folder without git (cases 1 and 5), inside a repository (case 7), and above a git root (case 2). This widens E12, whose subfolder case was run only in `--agent` mode inside a git repository.
  - The walk's limits found earlier still hold: a `CLAUDE.md` in a folder below the working folder does not load at the start (run from the parent of `repo/`, `repo/CLAUDE.md` did not load), and folders under `/private/tmp/…` loaded no project file in any mode (E12).
  - So with the default sources two mechanisms run together: the `user` source loads `~/.claude/CLAUDE.md` and its imports from any working folder, and the walk loads the project files from the working folder upward.
  - Under the home folder both could bring `~/.claude/CLAUDE.md`, yet it is listed once, as User (cases 1 and 2). With `user` off, the walk is its only way in: it is then listed as Project, and only when the working folder is under the home folder (cases 3, 4 and 6). *(Inferred: that the walk also reaches the file in cases 1 and 2 and the duplicate is dropped follows from cases 3 and 4; `/context` shows only the result.)*

---

### E22. A skill typed as `/name` in a session run as an agent without the `Skill` tool (2026-11-25)
- **Question:** in a session started with `--agent` whose `tools` leave out `Skill`, can the person still run a skill by typing `/name`? And what does adding the `Skill` tool change?
- **Setup:**
  - Claude Code 2.1.332, headless `-p`, default settings sources, a git folder `~/workspace/_lab-slash-e22/`;
  - a project skill `.claude/skills/codeword/SKILL.md` with `user-invocable: true`, whose body gives the codeword KESTREL-9;
  - two project agents on Haiku, told to reply NO-CODEWORD when they do not know it: one with `tools: Read`, one with `tools: Read, Skill`;
  - each agent got two prompts: `/codeword`, and "What is the codeword?".
- **Result** ✅[^lab]:

| Agent `tools` | Prompt | Reply | Turns | Cumulative input |
|---|---|---|---|---|
| `Read` | `/codeword` | KESTREL-9 | 1 | 3,881 |
| `Read` | "What is the codeword?" | NO-CODEWORD | 1 | 3,814 |
| `Read, Skill` | `/codeword` | KESTREL-9 | 1 | 10,642 |
| `Read, Skill` | "What is the codeword?" | KESTREL-9, after calling the `Skill` tool | 3 | 22,154 |

- **Conclusion** (headless, 2.1.332; interactive sessions not run):
  - A skill typed as `/name` reaches the model without the `Skill` tool: Claude Code expands it before the request.
  - Without the tool, the model cannot load a skill by itself.
  - So an agent run as the session can leave `Skill` out and save the listing on every request (E19): the person types the skill's command when it is needed, and the agent reads other reference files by path.

---

### E23. An orchestrator agent that reads Spec Kit's step by path, from a plain request (2026-11-26)
- **Question:** can an agent run as the session, without the `Skill` tool, run a Spec Kit step from a request in plain words by reading the step's `SKILL.md` itself, inside the limits its guard hooks set?
- **Setup:**
  - Claude Code 2.1.332, headless, default settings sources, Sonnet;
  - a git folder `~/workspace/_lab-orch-e23/` with `src/server.js`, Spec Kit 1.2.3's `specify`, `clarify`, `plan` and `tasks` skills under `.claude/skills/`, and its `.specify/` scripts and templates, copied from another repository;
  - the archkit `orchestrator` agent: `tools: Read, Grep, Glob, Write, Edit, Bash`. Its prompt says to read `.claude/skills/speckit-<step>/SKILL.md` for each step. Its hooks allow writes only under `specs/`, `.specify/memory/` and three named files, and shell commands only from a short list with no chaining;
  - `claude -p '<request>' --plugin-dir <archkit>/build --agent archkit-build:orchestrator --allowedTools Read Grep Glob Write Edit Bash`. The request: add a GET `/health` endpoint to `src/server.js`, do only the specify step, then stop for approval.
- **Result** ✅[^lab]:

| Request | Size | Tool calls | Outcome |
|---|---|---|---|
| 1 | 9,319 | Read `speckit-specify/SKILL.md`, Glob `specs/*/spec.md`, Read `src/server.js` | |
| 2 | 17,238 | Bash `ls …; cat …; git branch …` | Denied by the hook: chained commands |
| 3 | 17,489 | Bash `ls -a .specify …`, Glob `.specify/**/*` | `ls` denied: not on the list; Glob ran |
| 4 | 18,059 | Read the spec template, `init-options.json` and the checklist template | |
| 5 | 21,379 | Bash `mkdir -p specs/001-health-endpoint/checklists`, Bash `git branch --show-current` | Both allowed |
| 6 | 21,742 | Write `spec.md`, the quality checklist and `.specify/feature.json` | All allowed |
| 7 | 23,920 | Text: a summary, and "stopped for your approval" | |

  7 requests, 129,146 tokens of cumulative input, $0.14. The spec has one user story with 3 acceptance scenarios and 5 functional requirements, and no `[NEEDS CLARIFICATION` markers.
- **Conclusion** (one run):
  - The agent found and followed the step's instructions by itself, from the path in its prompt; the person did not type `/speckit-specify` (compare E22).
  - The guard hooks held: two shell commands were denied, and the agent went on with Glob and Read. Those two denials cost two requests; the prompt should send the agent to Glob and Read for looking at files.
  - The agent's first request was 9,319 tokens with the default settings sources, the request included.

---

### E24. One story card from Spec Kit files through test-author, red check, implementer and gate (2026-11-26)
- **Question:** does the script orchestrator run a story card end to end with two separate workers: a test-author that writes the acceptance tests, then an implementer that may not touch them? What does one card cost?
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet for both workers, each run with `--setting-sources project,local`;
  - a git folder `~/workspace/_lab-t2/` with `src/server.mjs` (a server that answers 404 to everything) and `node --test` as the only check;
  - a hand-written Spec Kit 1.2.3-shaped feature `specs/001-health/`: one user story with three acceptance scenarios (GET `/health` gives 200 and `{"status":"ok"}`, POST gives 405, other routes still 404) and one task line;
  - `cards.mjs` compiled it into card `001-US1`: allowed `src/server.mjs` and `test/unit/**`, protected `specs/**` and the card's acceptance folder `test/acceptance/001-US1/**`;
  - `build-task.mjs` ran the card: test-author, then the script's red check (every scenario id named in a test file, and the test command must fail), a commit of the tests, the implementer with its guard and gate, then `[X]` in `tasks.md` and a second commit.
- **Result** ✅[^lab]:

| Worker | Requests | First request | Cumulative input | Tool calls | Cost |
|---|---|---|---|---|---|
| test-author | 5 | 6,360 | 40,496 | Read, Read, Write, Bash, Bash | $0.032 |
| implementer | 4 | 6,221 | 30,711 | Read, Read, Glob, Edit, Bash | $0.022 |

  - The test file named each test by its scenario id (`US1-AS1: GET /health answers 200 with JSON ok`, and so on). The red check's `node --test` exited 1 before the code existed.
  - The gate passed at its first attempt. The script marked `T001` `[X]` and made two commits: "001-US1: acceptance tests", then "001-US1: Check that the service is alive". Afterwards all 3 tests passed.
  - Together: 71,207 tokens of cumulative input and $0.054 for the card, about 25 seconds of worker time.
- **Two defects found by the first attempt, fixed before this run:**
  - The script's commit failed when the repository's `.gitignore` already listed the run state: `git add` with `:(exclude)` pathspecs for ignored paths exits non-zero. It now stages everything and then unstages the run state with `git rm --cached --ignore-unmatch`. A test covers it.
  - The test-author tried to write its test file through a shell heredoc, which its tool list denied; it then used Write. Its prompt now says to write files with Write or Edit.
- **Conclusion** (one card, one run):
  - Two workers with separate roles completed a card without a model orchestrating them; the tests were committed before the implementer started, so the gate's scope check would have reported any change to them.
  - Each worker started at about 6,200–6,400 tokens with the user layer off, more than the 4,800 measured for the implementer in E13; the agents' prompts and tool lists are larger now.
  - The `usage` totals in `claude -p --output-format json` equal the sum of every request's size in the transcript, so a run record can take cumulative input from that output. This holds for one call: in a resumed session, `usage` covers only the last call (E38).

---

### E25. A plugin declared in a project's settings, in headless runs (2026-11-26)
- **Question:** if a repository's `.claude/settings.json` declares a plugin marketplace and enables its plugin, can a headless worker run that plugin's agent without `--plugin-dir`?
- **Setup:** Claude Code 2.1.332; a new git folder whose `.claude/settings.json` has `extraKnownMarketplaces.archkit` (`"source": "directory"`, the absolute path of the archkit folder, whose `.claude-plugin/marketplace.json` lists `archkit-build` at `./build`) and `enabledPlugins: {"archkit-build@archkit": true}`; the marketplace was not added with `claude plugin marketplace add`. Then `claude -p "Reply with the word READY only." --agent archkit-build:test-author`, once with the default settings sources and once with `--setting-sources project,local`.
- **Result** ✅[^lab]: both runs exited 1 with "--agent 'archkit-build:test-author' not found", listing only the other agents.
- **Conclusion** (headless, 2.1.332, a folder never trusted interactively, two runs): a marketplace declared in project settings was not installed by a `-p` run. The settings page says these keys "apply only after each teammate trusts the folder" ✅[^cc_settings], so the missing trust is the likely cause *(inferred: what a headless run does with the trust step was not observed)*; the interactive install was not tried, because answering it changes the user's plugin registry. Workers started by a script should keep `--plugin-dir`.

### E26. One feature across two repositories, run by the script (2026-11-26)
- **Question:** do `cards.mjs` and `build-task.mjs`, run from a system workspace with `--repo`, build a feature that spans a provider and a consumer repository, and do the two halves work together?
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet workers with `--setting-sources project,local`;
  - `~/workspace/_lab-t3/system/` with `system.json` (two services) and the shared contract `contracts/users-api.md`: `GET /users/:id` answers 200 with `{"id","name"}`, 404 for an unknown id, 405 for other methods;
  - `svc-users` (provider): a server that answered 404 to everything, a user map, one story with 3 scenarios, task `T001`;
  - `svc-greeter` (consumer): an empty `src/greet.mjs`, one story with 3 scenarios (a known user, an unknown user, a 500 from the users API), task `T001 … (depends on svc-users:T001)`;
  - the per-repository spec, tasks and contract copy were written by hand, as the orchestrator would write them; from the system workspace: `cards.mjs specs/001-user-greeting --repo ../<service>`, then `build-task.mjs ../<service>/.archkit/cards/…/001-US1.json --repo ../<service>`, provider first.
- **Result** ✅[^lab]:

| Repository | Worker | Requests (from the transcript) | Cumulative input | Cost |
|---|---|---|---|---|
| svc-users | test-author | 5 | 41,633 | $0.030 |
| svc-users | implementer | 5 | 40,550 | $0.031 |
| svc-greeter | test-author | 5 | 41,398 | $0.034 |
| svc-greeter | implementer | 5 | 41,017 | $0.030 |

  - `cards.mjs` gave the consumer's card `depends_external: ["svc-users:T001"]`.
  - Both cards passed: every scenario id had a test, the red check failed before the code (exit 1), the gate passed at its first attempt, `T001` was marked `[X]`, and each repository got two commits.
  - Afterwards a separate script started the provider's real server and called the consumer's real `greet()` against it: "Hello, Ada!", "Hello, Grace!", "Hello, stranger!".
  - Together: 164,598 tokens of cumulative input and $0.125 for the feature, without any model orchestrating.
- **Conclusion** (one run, two small repositories): the script layer handles a cross-repository feature when each repository holds its own spec, tasks and a copy of the contract. The orchestrator model's part (writing those files and choosing the order) was not run here.

---

### E27. The orchestrator agent runs a two-repository feature from a plain request (2026-11-26)
- **Question:** given only a request in plain words, does the orchestrator agent write the spec, plan, contract and each repository's tasks, compile the cards and build them in dependency order? What does it cost next to the script-only run of E26?
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet; the orchestrator with the default settings sources, `--plugin-dir <archkit>/build`, `--add-dir` for the two service repositories, and `--allowedTools Read Grep Glob Write Edit Bash` (its guard hooks limit writes and shell commands);
  - fresh copies of E26's repositories with no spec or tasks: a system workspace with Spec Kit 1.2.3's skills and scripts and a `system.json`; `svc-users` (a server that answers 404, a user map) and `svc-greeter` (an empty `greet.mjs`);
  - the request named the endpoint and the greeting's three outcomes, and said, for the trial, that the spec and plan were approved in advance.
- **Result, first run** ✅[^lab]: 18 requests, 827,948 tokens of cumulative input, $0.46 for the orchestrator, 125 seconds.
  - It read the specify, plan and tasks skills, wrote the spec, plan, research notes, contract and tasks in the system workspace, then each service's `spec.md` and `tasks.md`, and compiled both repositories' cards without problems; the consumer's card had `depends_external: ["svc-users:T001"]`.
  - It also read `cards.mjs` itself, twice (requests 10 and 11), to learn the task format.
  - Two shell commands were denied by its hook: a chained `ls … && git …`, and `git -C <repo> status`.
  - The provider's card ended `gate-failed` after 3 attempts with its tests passing: the gate's scope check reported the service's own `specs/…/spec.md` and `tasks.md` as protected files changed. The orchestrator had written them after the repository's last commit, so they were untracked. The orchestrator diagnosed this from `gate.json` and its log, stopped, and asked for the files to be committed.
- **Fixes, then a resumed run:**
  - `build-task.mjs` now commits the feature's documents and cards itself before a run ("<feature>: spec, tasks and cards"), and stops with `dirty-tree`, before any worker, when anything else is uncommitted. The orchestrator's prompt now states the task-line format `cards.mjs` needs; `git -C <repo> status|log|diff --stat` is allowed.
  - The provider was reset to its base commit, and the same session was resumed (`--resume`) with that news: 3 more requests, 210,063 tokens. Both cards passed at their first gate attempt, with 3 and 4 acceptance tests; each repository got three commits (documents, tests, code) and `T001` marked `[X]`.

| Part | Requests or sessions | Cumulative input | Cost |
|---|---|---|---|
| Orchestrator, first run | 18 requests | 827,948 | $0.463 |
| Orchestrator, resumed | 3 requests | 210,063 | about $0.051 *(the second run's `total_cost_usd`, $0.514, appears to include the first: inferred from the difference, and measured in E38)* |
| Workers, the failed provider attempt | 2 sessions | 116,400 | $0.085 |
| Workers, the two passing cards | 4 sessions | 164,652 | $0.124 |

  - The orchestrator used 1,038,011 of the 1,319,063 tokens, 79 %. Its requests grew from 9,972 to 71,907 tokens.
  - A separate script then ran the provider's real server against the consumer's real `greet()`: "Hello, Ada!", "Hello, Grace!", "Hello, stranger!", and with the server stopped, an error "users API unreachable: fetch failed".
- **Another defect found:** `cards.mjs` took a route in backticks (`/users/:id`) and a URL template (`${usersUrl}/users/…`) for file paths, so both ended up in `allowed_paths`. It now keeps only relative paths made of plain segments; a test covers it.
- **Conclusion** (one feature, one run plus one resume):
  - The agent ran the whole chain from a plain request, and stopped with a correct diagnosis when the script layer failed, instead of working around its guards.
  - Here the model orchestrator used about 3.7 times the tokens of the workers it coordinated (1,038,011 against 281,052). Two of its costs have since been removed (reading `cards.mjs`; a failed card), and were not re-measured.

---

### E28. The same card as a Claude Code dynamic workflow (2026-11-26)
- **Question:** run E24's card through a dynamic workflow instead of `build-task.mjs`: does it work, what does it cost, and do the guard and gate hooks still hold when the workers are the workflow's subagents?
- **Setup:**
  - Claude Code 2.1.332, headless, a copy of E24's repository at the commit before the build, the same card and plugin;
  - the host session: `claude -p 'Run the workflow with scriptPath .archkit/card.workflow.js.' --plugin-dir <archkit>/build --agent card-runner --setting-sources project,local`, where `card-runner` is a project agent with `tools: Workflow, Read`;
  - the workflow script, in JavaScript: `agent()` with `agentType: 'archkit-build:test-author'`; a red-check step; `agent()` with `agentType: 'archkit-build:implementer'`; a finish step. The dynamic-workflows docs say there is "no filesystem or shell access from the workflow itself" ✅[^cc_wf], so the red check, the commits and the `[X]` had to be done by an agent: a project agent `shell-step` (`tools: Bash, Read, Edit`, Haiku) with a schema for its report.
- **Result** ✅[^lab]:

| Run | What happened |
|---|---|
| 1 | The host could not load the script: `scriptPath` needs the `Read` tool, and the host had only `Workflow` |
| 2 | With `general-purpose` on Haiku for the mechanical steps: tests written and committed, but the red-check agent put a sentence ("US1-AS1 and US1-AS2 fail under node --test …") into the `uncovered` field meant for missing ids, so the script stopped |
| 3 | With `shell-step` and `uncovered` limited to the card's ids: the agent ran `git -C <absolute path> add …` instead of the `git add …` it was given; the command was not on the allowed list, was denied, and it reported `committed: false` |
| 4 | With `shell-step` told to run each command "character for character": **pass**. Tests committed, gate passed at attempt 1 (`gate.json` written by the `SubagentStop` hook), `T001` marked `[X]`, two commits, all 3 tests pass |

  Run 4 against E24:

| | E24, `build-task.mjs` | E28 run 4, dynamic workflow |
|---|---|---|
| test-author | 40,496 (session) | 35,203 (subagent, first request 7,163) |
| implementer | 30,711 (session) | 33,575 (subagent, first request 6,907) |
| Red check, commits, `[X]` | 0 (script) | 61,274 (two Haiku agents: 21,260 and 40,014) |
| Orchestration | 0 (script) | 35,315 (host session) |
| **Cumulative input** | **71,207** | **165,367** |
| Cost (`total_cost_usd`) | $0.054 | $0.070 |

- **Conclusion** (one card; four runs: the first stopped on the host's configuration, the second and third on a model doing a fixed step):
  - The workflow ran the plugin's agents as subagents with their own tool lists; the gate held through `SubagentStop`, and the guard denied nothing because no write left the allowed paths.
  - For fixed steps, the script was cheaper and steadier: the workflow spent 2.3 times the input tokens, and two of its four runs failed because a model did a step that code does in `build-task.mjs` (a field misread, a command rewritten).
  - The workers themselves cost about the same either way (68,778 against 71,207 tokens).

---

### E29. Planning and building in two fresh sessions (2026-11-26)
- **Question:** E27's orchestrator spent 79 % of the run's tokens, and its requests grew to 72,000 tokens as it read Spec Kit's files. Does splitting the work into a planning session and a fresh build session cut that, with the same result?
- **Setup:**
  - fresh copies of E27's three repositories at their base commits; the same request, again with the spec and plan approved in advance for the trial; the same flags as E27;
  - the orchestrator's prompt now says to plan in one session and stop with `planned: specs/<NNN>`, and to build in a new session from the files, without reading Spec Kit's `SKILL.md` files; it also states the task-line format `cards.mjs` needs (added after E27);
  - session 1: the request; session 2, new: `Build specs/001-greet-by-user-id`.
- **Result** ✅[^lab]:

| | E27, one session | E29 planning session | E29 build session |
|---|---|---|---|
| Requests | 21 (14 until the cards compiled, 7 after) | 9 | 5 |
| Cumulative input | 1,038,011 (564,602 + 473,409) | 303,017 | 65,699 |
| Average request while building | 67,630 | — | 13,140 |
| Cost | about $0.51 | $0.280 | $0.063 |

  - The planning session read the specify, plan and tasks skills, wrote the spec, plan and contract and each repository's spec and tasks, compiled both repositories' cards without problems, and stopped with `planned: specs/001-greet-by-user-id`. It did not read `cards.mjs` this time. One `mkdir -p` with two paths was denied (the rule allowed one); it used Write instead.
  - The build session read the two `tasks.md` files and card summaries, ran the provider's card, then the consumer's: both passed at their first gate attempt, with 3 and 4 tests, `T001` marked `[X]`, three commits per repository.
  - Workers: 151,848 tokens and $0.114 for four sessions. The orchestrator's share fell from 79 % to 71 % (368,716 of 520,564).
  - The provider's real server against the consumer's real `greet()`: "Hello, Ada!", "Hello, Grace!", "Hello, stranger!", and "users API unreachable" with the server stopped.
- **Conclusion** (one feature, one run of each session):
  - The orchestrator used 64 % fewer tokens than in E27 (368,716 against 1,038,011). The building part shrank most: a fresh session's requests averaged about a fifth of the size of comparable steps at the end of one long session (E27's last 7 requests also diagnosed a failed card and resumed). Part of the planning saving comes from the prompt change, since this run did not read `cards.mjs`; E27 also carried a failed card. These causes were not measured apart.
  - Planning still dominates: 303,017 tokens. The three Spec Kit skills it read (41,318 characters as read, about 9,800 tokens) were sent again in each later request, about 64,000 tokens or 21 % of the session *(estimate at 4.2 characters per token, not a counter-test)*.

---

### E30. Path-scoped rules in `.claude/rules/` for a headless worker (2026-11-26)
- **Question:** a rule file with `paths:` front matter is documented to load when a matching file is read (the docs row "Loaded later, on demand" in [session-start-context-by-agent.md](../session-start-context-by-agent.md)). Does it load for a worker started with `--setting-sources project,local`, and also when the worker creates a matching file without reading one?
- **Setup:** Claude Code 2.1.332, headless, Haiku; a git folder with `.claude/rules/routes.md` (`paths: ["src/routes/**"]`, codeword PUFFIN-4 and two route rules), `.claude/rules/always.md` (no `paths:`, codeword GANNET-2), `src/routes/health.mjs` and `src/db/index.mjs`; a project agent with `tools: Read, Write, Glob`, asked to do a task and then list every codeword in its context. Each case is one run; the transcript was searched for the codeword.
- **Result** ✅[^lab]:

| Case | PUFFIN-4 in the transcript | Codewords the agent listed |
|---|---|---|
| A. No file touched | no | GANNET-2 |
| B. Read `src/routes/health.mjs` | yes, as a `nested_memory` attachment after the Read | GANNET-2, PUFFIN-4 |
| C. Read `src/db/index.mjs` (no match) | no | GANNET-2 |
| D. Create `src/routes/users.mjs` without reading any file | yes, after the Write | GANNET-2, PUFFIN-4; it also followed the rule ("doesn't import from `src/db`") |

- **Side findings:** in case C the agent reported "MCP Server Instructions" for a Claude Docs integration in its context with `project,local`; that it came from a connector of the account is inferred from the server's name. The user's `~/.claude/CLAUDE.md` also loaded, as a project file, because the folder is under the home folder (lesson 3).
- **Conclusion** (headless, 2.1.332, Haiku, `project,local`, one run per case; only Read and Write were tried, not Edit, Grep, Glob or Bash): a path-scoped rule loaded when the worker read or wrote a matching file, and not otherwise; a rule without `paths:` loaded at the start. So rules about one area of the code can reach a worker exactly when it works there, without the `Skill` tool or `skills:`.

### E31. The build phase as one script, `build-feature.mjs` (2026-11-26)
- **Question:** with a script that compiles every repository's cards, orders them across repositories and runs them, how much is left for the orchestrator's build session?
- **Setup:** Claude Code 2.1.332, headless, Sonnet; E29's three repositories reset to the commit after planning (spec, tasks and cards committed, nothing built); a fresh orchestrator session `Build specs/001-greet-by-user-id`, whose prompt now says to run `build-feature.mjs` once and read its summary (so the prompt differs from E29's).
- **Result** ✅[^lab]:
  - Request 1 ran `build-feature.mjs`; it built `svc-users` then `svc-greeter`, both `pass`, and wrote `.archkit/runs/feature-001-greet-by-user-id.json`.
  - The orchestrator then checked the branch name in each repository (one chained command was denied by its hook, then run as two).
  - Orchestrator: 4 requests, 43,769 tokens, $0.038, against E29's build session of 5 requests and 65,699 tokens. Workers: 156,106 tokens, $0.130.
  - The provider's real server against the consumer's real `greet()`: all four outcomes as in E29.
- **Conclusion** (one run): on the path where every card passes, the build session is one script call; the model's remaining requests were its own report and an unasked branch check.

---

### E32. Do path-scoped pattern rules change the code workers write? (2026-11-26)
- **Question:** a repository has conventions that behaviour tests do not check (a repository returns only public fields and throws `NotFoundError`; a route handler is named `get<Resource>`, validates its input first and answers errors as `{error: {code, message}}`). Do two path-scoped rules (E30) make the test-author and implementer follow them, and what do they cost?
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet workers with `--setting-sources project,local`, run by `build-task.mjs`; checks `node --test` and a boundary script (routes may not import `src/infra/`);
  - a generated repository with `src/lib/` helpers, an in-memory table whose rows carry internal `_` fields, and one story: GET `/users/:id` answers 200 with id and name, 404 for an unknown id, 400 for a bad id. Its three tasks name `src/infra/db/user-repo.mjs`, `src/services/user-service.mjs` and `src/routes/get-user.mjs`;
  - **arm "with":** `.claude/rules/route-handler.md` (`paths: src/routes/**`) and `.claude/rules/repository.md` (`paths: src/infra/db/**`), each about 6 lines; **arm "without":** no rules;
  - **two kinds of neighbour code:** "clean", where `get-team.mjs` and `team-repo.mjs` already follow the conventions (and the "with" arm lists them as `examples`); and "legacy", where they predate them (return the row, return `null`, skip validation, answer a plain-text 404), and the rules say "Older files … predate this pattern";
  - the instrument: a script with 8 checks on the result (C1 `findUserById` exported; C2 only public fields returned; C3 `NotFoundError` thrown; C4 handler named `get<Resource>`; C5 `validate()` used; C6 400 body `{error: {code: "INVALID_INPUT"}}`; C7 404 body and the exact 200 body; C8 the handler calls a service). It scored 8 on a known-good implementation and 6 on one that returns the row (C2, C7). Two runs per cell.
- **Result** ✅[^lab]:

| Neighbour code | Arm | Score | Gate | Rules loaded | Cumulative input | Cost |
|---|---|---|---|---|---|---|
| clean | with | 8, 8 | pass at attempt 1, twice | both rules, in both workers, both runs | 100,450; 100,233 | $0.088; $0.090 |
| clean | without | 8, 8 | pass at attempt 1, twice | — | 84,935; 96,290 | $0.081; $0.082 |
| legacy | with | 8, 8 | pass at attempt 1, twice | both rules, in both workers, both runs | 112,558; 111,394 | $0.113; $0.096 |
| legacy | without | **3, 3** | pass at attempt 1, twice | — | 108,160; 129,067 | $0.089; $0.100 |

  In the legacy repository without rules, both runs missed the same five checks (C1, C2, C3, C4, C6): the code copied the neighbours, and the gate and the acceptance tests still passed.
- **Conclusion** (one feature, two runs per cell, Node.js, two small rules):
  - When the code around the change already shows the conventions, the workers copied it and the rules added nothing measurable. The input of the two arms differed by 4–18 %, within the spread of two runs (the two clean runs without rules differ by 13 %); that arm also listed the two good files as `examples`, so rules and examples were not measured apart.
  - When the code around it does not, the rules made the difference: 8 of 8 checks against 3 of 8, at about the same cost.
  - Behaviour tests and the gate did not catch the drift in any run. Conventions need a rule the worker reads or a check that fails. No reviewer ran (every card was `risk: normal`), so whether a reviewer would catch the drift is untested.

---

### E33. Auto memory in a worker started with `--setting-sources project,local` (2026-11-26)
- **Question:** the headless docs say `claude -p` loads auto memory as an interactive session would, unless `--bare` is given ✅[^cc_headless]. Does a worker with the user layer off still get the user's auto memory, and does `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` stop it?
- **Setup:** Claude Code 2.1.332, headless `claude -p "/context" --model haiku --setting-sources project,local`, run in this knowledge repository, whose project folder under `~/.claude/projects/` holds an auto-memory `MEMORY.md`; once as is, once with the variable set.
- **Result** ✅[^lab]: as is, the memory files listed included `MEMORY.md`, type AutoMem, 528 tokens. With `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` it was gone, and the project files were unchanged.
- **Conclusion** (headless, 2.1.332, one run each): dropping the user layer does not drop auto memory. A worker in one of the user's repositories reads the user's own notes about that repository unless the variable is set.

---

### E34. First run on a real repository: three stories in agent-config (2026-11-27)
- **Question:** does the whole chain hold on a real repository (a Node repository with Prettier, ESLint and 161 Cucumber scenarios), with two `risk: high` stories, so the reviewer runs for real?
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet; a git worktree of the user's `agent-config-next` on a new branch, with Spec Kit 1.2.3's skills, an `.archkit/repo.json` (checks `test-tools`, `lint`, `check-format`; acceptance tests in `tests/acceptance/<card>/`, added to the Cucumber paths) and ignore rules, committed first;
  - the request (three parts): the tracker CLI gets `--update T-<n> --title`; secret-looking strings (`ghp_`, `gho_`, `github_pat_`, `sk-…`, `xox[bpa]-`, `AKIA…`) become `[redacted]` in everything the tracker writes; the desktop-notify hook removes them from notification text. The user had delegated the approvals for the run, so the prompt treated the spec, the plan and any proposed pattern as approved;
  - planning in an orchestrator session; the build phase with `build-feature.mjs` (E31) run directly, because one call could exceed a tool's 10-minute limit (the orchestrator's prompt now loops over its new `--next` flag, which builds one card per call). A card is `risk: high` when its text names authentication, permissions, money, secrets or tokens; then the reviewer runs after the gate (the script that runs the checks when a worker stops).
- **Result** ✅[^lab]:
  - **Planning:** 15 requests, 824,050 tokens, $0.51, 113 s. Three cards: `001-US1` (5 scenarios, normal), `001-US2` (5 scenarios, `risk: high`, depends on US1), `001-US3` (3 scenarios, `risk: high`). Writing `.claude/rules/hook-program.md` for a proposed pattern was refused: "a sensitive file". The orchestrator reverted its `repo.json` change and went on without the pattern.
  - **Build, attempt 1:** stopped at `dirty-tree` before any worker: Spec Kit's `.specify/feature.json` was not among the files the script commits. Added.
  - **Build, attempt 2:** `001-US1` ended `gate-failed` after 3 attempts (374,748 tokens, $0.31). The test-author had asserted the whole `TRACKER.md`, including a `## Done` section that the tracker's existing rule TR-12 moves away on every edit; the implementer implemented `--title`, passed the other four scenarios, and stopped as `blocked` instead of breaking TR-12. The story's scenarios were then clarified ("each checks only the lines or fields it names; the rest of the files keeps following the existing rules").
  - **Build, attempt 3:** all three cards passed at their first gate attempt; the reviewer ran for both high-risk cards and returned `pass` with no findings; each card got two commits and its task marked `[X]`.

| Card | Test-author | Implementer | Reviewer | Card total |
|---|---|---|---|---|
| 001-US1 | 150,154 | 110,599 | — | 260,753, $0.233 |
| 001-US2 | 199,679 | 83,598 | 40,342 | 323,619, $0.316 |
| 001-US3 | 181,458 | 284,426 | 29,139 | 495,023, $0.351 |

  - Afterwards the repository's full `verify-before-commit` passed with 177 scenarios: 161 before, 13 acceptance scenarios in `tests/acceptance/`, and 3 that the US3 implementer added to the module's own new feature file. A manual run renamed an item and replaced three secret-looking strings with `[redacted]`.
  - Nine tool calls needed approval and were denied (2, 2, 1 and 4 in the four sessions; this said eight until E37 counted the run records): test-authors writing files through shell heredocs and chained commands, and the US3 implementer running `prettier --write`, which was not among its commands, so it fixed the formatting by hand (32 turns).
  - Whole run: 2,278,193 tokens and about $1.73; the orchestrator's planning took 36 % of the tokens and about 30 % of the cost.
- **Conclusion** (one feature, one repository, three attempts at the build):
  - The chain built three stories on a real repository, and the reviewer ran. *(E39 found that the two tracker cards changed neither `tracker.schema.md` nor `tracker.feature`, which their tasks named; the reviewer had passed `001-US2`.)* Each stop happened before damage: nothing was committed by a failed card. *(The author's reading:)* the stops came from the harness (a state file the script did not commit) and from a model's behaviour (a test that asserted more than its scenario); the proposed fixes for the second are recorded as incidents and were not tried.
  - Writing `.claude/rules/hook-program.md` with the Write tool was refused once, in a headless `claude -p` session on 2.1.332 with `--allowedTools` including Write: Claude Code treats the path as sensitive. Proposed patterns need another route to the person.
  - Workers on a real repository cost more than in the toy repositories: a test-author's cumulative input was 150,000–200,000 tokens over 11–13 turns here, against about 40,000 over 6–8 turns in E24 and E26 (both from the CLI's `usage` and `num_turns`). That reading the Cucumber steps and fixtures caused most of it is an inference, not measured.

---

### E35. The learning loop's reflector on real incidents, and the first eval (2026-11-27)
- **Question:** given the six incidents E34 left (three recorded by the build script, three written by the person running it), does a read-only reflector agent propose useful harness fixes, and does an eval built from the worst incident reproduce it?
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet; `learn.mjs reflect` starts the `reflector` agent (`tools: Read, Grep, Glob, Write`; a hook lets it write only `learning/proposals/<date>.md` in the archkit repository) with `--setting-sources project,local`, auto memory off, and the incident file of E34's repository;
  - the eval `test-author-scope`: a fresh clone of E34's branch at the commit before any test was written, the card `001-US1` as written then (before the scenarios were clarified), the `test-author` agent run as `build-task.mjs` runs it; the grader passes when the tests fail on the old code and pass once E34's known-good implementation of `--title` is copied in. Two runs.
- **Result** ✅[^lab]:
  - **Reflector:** 8 requests, 128,145 tokens, $0.15. Three proposals, each with incidents, cause (with file and line), the change, its cost and an eval: P1 a test-author prompt line, "Assert only what the scenario names … the repository's existing rules … still hold" (incidents #2–#4); P2 a `fixers` entry in `repo.json` that the implementer may run (#5); P3 the shell rule on a line of its own with its reason (#6). For #1 (the uncommitted Spec Kit state file) it answered "no change": the script had been fixed and a test covers it. It said which evidence was gone (the failed attempt's gate logs had been replaced by the rerun).
  - **Eval before any fix:** 2 of 2 runs passed (94,121 and 215,042 tokens, $0.16 and $0.18). In both, the new tests failed on the old code (3 of the 5 acceptance scenarios) and all 166 scenarios passed with the known-good code.
- **Conclusion** (one reflector run; two eval runs):
  - The reflector's proposals were specific and honest about missing evidence; whether they are right is V's decision, and none was applied in these runs (V accepted P2 and P3 later the same day, and P1 after E36 measured it).
  - E34's failure did not happen again in two runs with the same prompt and card, so it is intermittent at an unknown rate. Two runs cannot show that P1 is needed; more runs, or a run after P1 to compare, are the next measurement. E36 made both, and found that one of these two runs had already asserted the whole file after a write; it passed only because the expected file had no `## Done` section.
  - Two of the test-author's five scenarios passed before any code existed in every run, as the reply of E34's first test-author (session a176abbe) also said, because the tool already exits 1 on an unknown option. The red check counts only the whole suite, so it did not notice.

---

### E36. Measuring a prompt fix: five runs with it and five without (2026-11-27)
- **Question:** E35's proposal P1 adds one line to the test-author's prompt, so that its tests assert only what a scenario names. E35's two runs without that line had not repeated E34's failure: a test that asserts the whole `TRACKER.md` after a write, including a `## Done` section, and so fails on correct code. With more runs, does that failure come back without P1, and does P1 change how the tests are written?
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet (`claude-sonnet-5-5`); E35's eval `test-author-scope` with the same fixture, card, agent and grader; 5 runs per arm, both arms started at the same time;
  - each run as the eval runner starts it: `claude -p … --agent archkit-build:test-author --setting-sources project,local --permission-mode acceptEdits --allowedTools Read Grep Glob Edit Write "Bash(pnpm run test-tools:*)"`, with auto memory off;
  - arm A: the test-author prompt as it stood in archkit after P3, which puts the shell rule on a line of its own and was approved the same day;
  - arm B: a copy of the plugin that differs from arm A only by P1's line, placed after "Do not test what no scenario asks for.": "Assert only what the scenario names (the heading and fields it lists, not the whole file); the repository's existing rules (schema docs, existing scenarios) still hold, so do not assert a state they forbid.";
  - besides the grade, each run's final feature file was rebuilt from the Write and Edit calls in its transcript, and its scenarios were counted. A counted scenario expects exit code 0, so the tool wrote the file, and then asserts the whole `TRACKER.md` with `contains exactly`; this document calls it a whole-file assertion after a write. E34's failing test had that shape, with a `## Done` section in the expected file.
  - command: `node build/evals/run.mjs test-author-scope --runs 5`, with `--plugin-dir <copy>/build` for arm B.
- **Result** ✅[^lab]:

| Arm | Passed | Runs with a whole-file assertion after a write | Cumulative input per run (tokens) | Cost per run |
|---|---|---|---|---|
| E35, before any fix (2 runs) | 2 of 2 | 1 of 2 (2 scenarios) | 94,121 and 215,042 | $0.159 and $0.181 |
| A, without P1 | 4 of 5 | 5 of 5 (6 scenarios) | 93,779 to 222,539, mean 136,251 | $0.106 to $0.186, mean $0.156 |
| B, with P1 | 5 of 5 | 1 of 5 (2 scenarios) | 95,989 to 166,860, mean 142,022 | $0.112 to $0.191, mean $0.155 |

  - The one failed run (arm A, run 5) repeated E34's failure. After a successful rename, its first scenario asserted the whole `TRACKER.md`, including a `## Done` section that the tracker's rule TR-12 moves to `TRACKER.done.md` on every edit. With the known-good code, that scenario was the only one of 166 to fail. The other whole-file assertions after a write, in both arms and in E35, expected a file with no `## Done` section, and they passed.
  - In 3 of the 10 runs, all five acceptance scenarios failed before any code existed. E35's two runs had left two of them passing.
  - The grader had reported an empty list of failing scenarios for the failed run, because its pattern matched only node:test output and not the "Failed scenarios:" list of cucumber-js. It was fixed after the runs and checked by grading that run's test again on a rebuilt fixture. The verdict uses only exit codes, so no pass count changed.
  - No tool call was denied in E35's or E36's runs, and none wrote a file through the shell (the only redirect was `2>&1`). Besides the test command, piped to `tail` or `grep` in every run, the shell calls were read-only: `cat`, `cat -A`, `sed -n`, `ls`, `head`, `grep`, `git status --short`, some after a `cd` into the fixture. They were not denied, although `--allowedTools` names only the test command; E37 found why. E34's denied heredoc writes, the incident behind P3, did not happen on this fixture, so P3 has no measured effect.
- **Conclusion** (one fixture and card, Sonnet, 2.1.332; 10 runs, plus E35's 2):
  - Arm A against arm B is the clean comparison: the two ran at the same time and differed only by P1's line. A whole-file assertion after a write appeared in 5 of 5 runs without P1 and in 1 of 5 with it (Fisher's exact test, two-sided, p = 0.048). Adding E35's two runs, whose prompt was from before P3, gives 6 of 7 against 1 of 5 (p = 0.072), on the assumption that P3 does not change how assertions are written.
  - E34's failure itself came back in 1 of 5 runs without P1 (1 of 7 with E35's runs) and in 0 of 5 with it. Pass rates this close cannot be told apart at this size: 4 of 5 against 5 of 5 gives p = 1.0.
  - *(The author's reading:)* P1 changes what it says it changes, at no measurable cost per run. The failure it prevents is rare on this card: the case for it is E34's incident plus one repeat in seven runs.
  - On the same runs, counting the behaviour a fix targets showed a difference that pass or fail alone did not.
  - V accepted P1 after these runs; the line is now in archkit's test-author prompt.
---

### E37. Which shell commands a headless session runs without a rule, by permission mode (2026-11-27)
- **Question:** in E36's runs the test-author used read-only shell commands that `--allowedTools` did not name, and none was denied. Which shell commands does a headless session with the workers' flags run without a rule, in `acceptEdits` mode (the mode `build-task.mjs` gave its workers) and in `default` mode (which the docs now also call Manual mode)? Can such a session write files through the shell, which the path guard does not see, since `guard.mjs` checks only Edit and Write?
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet; a scratch git repository holding `a.txt` and a `package.json` whose `test-tools` script prints one line;
  - the flags of E36's runs, without `--agent` and `--plugin-dir`: `--setting-sources project,local --allowedTools Read Grep Glob Edit Write "Bash(pnpm run test-tools:*)"`, with auto memory off;
  - the prompt asked for 17 commands, one Bash call each, in order, with no retries; once with `--permission-mode acceptEdits` and once with `default`, each in a fresh copy of the repository. A third run, in `default` mode, asked for a Write of a new file in a new folder, an Edit, `touch`, the test command and a redirect.
- **Result** ✅[^lab]:

| Command | `acceptEdits` | `default` |
|---|---|---|
| `cat a.txt`, `sed -n 1p a.txt`, `ls`, `git status --short`, `grep -n alpha a.txt`, `cd <repo> && cat a.txt` | ran | ran |
| `pnpm run test-tools 2>&1 \| tail -3` | ran | ran |
| `pnpm run test-tools && touch chained.txt` | ran | denied |
| `touch new.txt`, `mkdir newdir`, `cp a.txt copy.txt` | ran | denied |
| `echo hi > redirect.txt`, a heredoc into `heredoc.txt` (both new files) | ran | denied |
| `rm package.json` | ran: the file was deleted | denied |
| `sed -i '' 's/alpha/beta/' a.txt`, `node -e` writing a file, `git add -A` | denied | denied |

  - In the third run, in `default` mode, the Write, the Edit and the test command ran, and `touch` and the redirect were denied. Each run cost $0.06 to $0.07.
  - In `acceptEdits` the `sed -i` call was refused with "sed command requires approval (contains potentially dangerous operations)".
  - **What the docs say** ✅[^cc_perm] ✅[^cc_modes]:
    - Claude Code "recognizes a built-in set of Bash commands as read-only and runs them without a permission prompt in every mode", among them `ls`, `cat`, `echo`, `head`, `tail`, `grep`, `cd` and read-only forms of `git`, and "The set is not configurable". The same sentence makes an exception for paths outside the working directories, and the page lists cases where such commands still prompt in `default` mode: commands it cannot parse, unquoted globs on commands with write-capable flags, `cd` combined with `git`, and `cd` combined with a redirect.
    - An output redirect's target is checked "as if Claude wrote or read that file directly". *(Inference from that and the next point:)* a redirect into the working folder counts as a file edit, which `acceptEdits` approves.
    - "In addition to file edits, `acceptEdits` mode auto-approves common filesystem Bash commands: `mkdir`, `touch`, `rm`, `rmdir`, `mv`, `cp`, and `sed`", inside the working directory or `additionalDirectories`.
    - For a compound command, "Every subcommand must be allowed".
  - E34's nine denied shell calls, read again from their transcripts and run records (2, 2, 1 and 4 per session), were of these kinds:
    - a `cd` followed by a write through a redirect: "Commands that change directories and write via output redirection require explicit approval";
    - a heredoc chained after `mkdir` that the parser could not read;
    - chains of read-only commands with a `grep` pattern, including a pipe through `grep -v "^$"`;
    - `npx prettier --write` or `pnpm exec prettier --write`, which no rule allowed.
  - **Fix** (archkit commit `184b6c6`):
    - `build-task.mjs` starts the test-author and the implementer with `--permission-mode default`, and so does the eval runner;
    - the test-author's shell line now says that any command that writes a file is denied, and that the read-only commands still run;
    - a test that runs `build-task.mjs` with a fake `claude` program (a script that records its arguments and writes canned files) fails with `acceptEdits` and passes with `default`.
  - **Regression eval after the fix, with P1 to P3 merged:** `test-author-scope`, 5 runs.
    - 5 of 5 passed, with no denial.
    - No run had a whole-file assertion after a write.
    - Cumulative input 94,219 to 214,223 tokens (mean 147,721); cost $0.113 to $0.178 (mean $0.162).
- **Conclusion** (2.1.332, headless, one run per mode, without the plugin's hooks):
  - In `acceptEdits` mode a session with the workers' flags could create, copy and delete files inside the working folder through the shell, with no rule. A path guard on Edit and Write never saw those calls. `default` mode denied them, and Write, Edit and the allowed check still ran. This matches the docs, except that the docs list `sed`, while `sed -i` was refused here.
  - `--allowedTools` does not limit the read-only set, apart from the exceptions the docs list (E38 and E34 each had a chain of read-only commands that needed approval). The docs name `ask` or `deny` rules as the way to require a prompt for one of them ✅[^cc_perm].
  - *(The author's reading:)* the read-only commands are harmless here, since the workers may read anyway; the gap was the writes.

---

### E38. A second feature on the real repository, with approval stops and proposed patterns (2026-11-27)
- **Question:** on the repository of E34, with P1 to P3 and E37's fix merged, does the orchestrator stop for approval after the spec when nothing tells it the approvals are delegated? Does the route for proposed patterns work? In that route the orchestrator writes `.archkit/patterns/proposed/<id>.md` and stops, and the person installs an approved proposal with `patterns.mjs install <id>`. And do both cards pass?
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet; the same worktree and branch as E34;
  - the request, in two parts:
    - the tracker CLI gets `--reopen T-<n> --next "<step>"`, which moves a closed or dropped item from `TRACKER.done.md` back to Open;
    - and `--done [--since YYYY-MM-DD]`, which lists the closed and dropped items, newest first.
    - Unlike E34's request, it said nothing about approvals.
  - **Planning:** one orchestrator session, continued with `claude -p … --resume <session id>` after each stop. The user had delegated the approvals to the agent running this lab. It read the spec's scenarios and requirements and the plan's summary, and approved each in a resumed call, about 20 s after the stop. The approval for the spec ended "Go on with the plan, and stop again for approval after it."
  - **Build:** a fresh orchestrator session, prompted "Build specs/002-tracker-reopen-done. The five pattern proposals in .archkit/patterns/proposed/ are waiting for V; build without them." It calls `build-feature.mjs --next` once per card.
  - **Units:** "turns" are the CLI's `num_turns`; "requests" are model requests counted from the transcript (§6), the unit E34 used.
- **Result** ✅[^lab]:

| Planning call | What it did | Turns | Requests | Seconds | Input (tokens) |
|---|---|---|---|---|---|
| 1 | Spec (2 stories, 15 scenarios, 5 stated assumptions); stopped for approval on its own | 19 | 6 | 56 | 225,918 |
| 2 | Plan, research, contract, quickstart; stopped, as the approval asked | 8 | 4 | 54 | 243,357 |
| 3 | Tasks; two cards, `002-US2` after `002-US1`; no patterns | 5 | 4 | 17 | 292,901 |
| 4 | After a correction: five pattern proposals, checked; stopped | 20 | 6 | 68 | 554,979 |

  - **Planning in all:** 52 turns, 20 requests, 195 s, 1,317,155 tokens and $0.80.
  - **How resumed calls report usage:** the CLI's `usage` covers only the last call, while `total_cost_usd` and `modelUsage` add up every call so far. For example, `modelUsage` after call 2 was 469,275 tokens, which is 225,918 + 243,357. The input column above is `usage`.
  - **Patterns:**
    - `repo.json` had none, and the orchestrator's prompt says to propose up to six when planning for such a repository. Call 3 proposed none and said: "You did not ask for that, and the work is two edits to existing files."
    - The correction quoted the prompt and ended "Propose them now as that section says, check them, and stop for approval."
    - Call 4 made 11 Read calls and wrote five proposals of 10 to 13 lines each to `.archkit/patterns/proposed/`. `patterns.mjs proposed` reported no problems, and the orchestrator stopped.
    - Its one denied call was `patterns.mjs --help`. `bash-guard.mjs`, the orchestrator's shell hook, refuses it because only `check` and `proposed` are allowed.
    - The proposals were left for the user to install, and the build was told to go without them. The script's docs commit (`bf55dac`) put all five on the branch.
  - **Build:** 8 turns, 7 requests, 202 s, 99,366 tokens and $0.054 for the session around the script, with two `--next` calls. Both cards passed at their first gate attempt, although neither changed `tracker.schema.md` or `tracker.feature`, which their tasks named (found in E39):

| Card | Test-author | Implementer | Card total |
|---|---|---|---|
| 002-US1 | 252,635, 18 turns, 1 denial | 161,611, 13 turns, 1 denial | 414,246, $0.345 |
| 002-US2 | 129,375, 13 turns | 116,701, 10 turns | 246,076, $0.240 |

  - **The two denials:**
    - a test-author command that chained read-only commands (`sed -n`, `ls`, `head` with a glob, `cd`, `cat` and more), for which Claude Code asked approval of several parts; which part needed it was not isolated;
    - the implementer's attempt to edit `tracker.mjs` through a `python3 - <<'E'` heredoc.
    - Each cost a turn. The implementer made its other changes with Edit, before and after.
  - **Afterwards:** the repository's full `verify-before-commit` passed with 192 scenarios (E34's 177 and 15 new acceptance scenarios). A manual run:
    - listed a closed item and a dropped item, and filtered them by `--since`;
    - reopened the dropped one, with status open, its next step and today's date;
    - refused an unknown id with exit 1.
  - **Whole run:** 2,076,843 tokens and $1.44. The script recorded one incident, the two denials. The missed pattern step was added as a second incident by hand, with `learn.mjs note`.
- **Conclusion** (one feature, one repository, one run, resumed headless calls):
  - The orchestrator stopped after the spec on its own, as its prompt says. The later stops were also asked for in the resumed prompts, so they do not test the prompt.
  - The approvals were typed into resumed headless calls by the lab's agent, under the user's delegation. An approval typed by the user in an interactive session is still untested.
  - The route for proposed patterns worked when each step was asked for: proposals went to the allowed folder, `patterns.mjs proposed` checked them, then the orchestrator stopped. Installing one was not tried in E38; the user installed all five before E39, and `patterns.mjs check` reported no problems.
  - The orchestrator skipped its pattern step until corrected. *(The author's reading:)* it read the step as optional because the request did not mention patterns. E40 weakens this reading: with the same request in one call, the prompt at archkit `17a1ba0` (E38's, plus a line about rejected proposals) proposed patterns in 2 of 2 runs. This is one instance, recorded as an incident; no fix was tried in E38 (E40 landed one).
  - Resuming sends the whole conversation again. The fourth call was 42 % of the planning input, mostly because each of its 6 requests carried the earlier conversation: its first request was already 78,090 tokens, and the reading for the patterns took it to 105,096.
---

### E39. A third feature with five installed rules: do they reach the workers, and do the cards deliver what their tasks name? (2026-11-28)
- **Question:** five path-scoped rules are now installed in E34's repository. They are E38's proposals, approved and installed by the user with `patterns.mjs install`. Do the rules reach the sessions that touch their areas, and do the cards now change every file their tasks name?
  - **Background, found on 2026-11-28 while the tracker features were moved to a clean branch:** four tracker cards in a row (E34's `001-US1` and `001-US2`, E38's `002-US1` and `002-US2`) passed although the implementer changed only `tracker.mjs`. Each task also named `tracker.schema.md` and `tracker.feature`. The gate runs tests, lint and format only. The counter-case is E34's `001-US3`, which created the `desktop-notify.feature` its task named.
  - **Also:** does the orchestrator stop after the plan when nothing asks it to? In E38 that stop was asked for in the approval.
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet; the worktree and branch of E34; archkit at commit `17a1ba0`, with workers in `default` mode and `--setting-sources project,local`, and E35's proposals P1 to P3 applied;
  - `repo.json` lists five patterns, whose rules sit in `.claude/rules/`: `hook-program` (`home/hooks/*/runtime/*.mjs`), `hook-scenarios` (`home/hooks/*/tests/**`), `hook-schema-doc` (`home/hooks/*/runtime/*.schema.md`), `tracker-cli-edits` (`home/hooks/tracker/runtime/tracker.mjs`) and `skill-file`. The `tracker-cli-edits` rule ends "Each new option needs scenarios in `tests/tracker.feature` and a line in `tracker.schema.md`";
  - the request: the tracker CLI gets `--find "<text>"`, which lists the open items whose title, next step or note contains the text, and `--stats`, which prints one line of counts;
  - planning: `claude -p '<request>' --plugin-dir ~/workspace/archkit/build --agent archkit-build:orchestrator --allowedTools Read Grep Glob Write Edit Bash --output-format json`, then the same command with `--resume <session id>` and each approval as the prompt. The approvals were given by the lab's agent, under the user's delegation: "Spec approved, with your five defaults (approval delegated by V to the agent running this session, 2026-11-28)." and "Plan approved (same delegated approval)." Neither the request nor an approval asked for a stop;
  - build: `claude -p 'Build specs/003-tracker-find-stats.'` with the same flags, in a fresh session.
- **Result** ✅[^lab]:

| Planning call | What it did | Turns | Seconds | Input (tokens) |
|---|---|---|---|---|
| 1 | Spec: 2 stories, 15 scenarios, 5 stated defaults. FR-008 asks both options to report a format error as `--brief` does; FR-009 asks for them in `tracker.schema.md` and in `tracker.feature`. Stopped for approval | 21 | 61 | 320,936 |
| 2 | Plan; stopped for approval | 9 | 52 | 305,293 |
| 3 | Tasks and cards; each card carries 4 patterns, and `cards.mjs` warned that this is more than 3 | 4 | 20 | 263,054 |

  - **Planning in all:** 34 turns, 14 requests, 134 s, 889,283 tokens and $0.596.
    - Its reply to call 2 said "I checked the plan against the repo's four rule files". It never opened `.claude/rules/`; the four were the rules Claude Code had attached when it read the tracker files.
    - One call was denied: a chained `git branch --show-current; ls specs …; git status --short …`. `bash-guard.mjs` refuses it because it allows one command at a time.
  - **What a card carries:** its title, goal, acceptance scenarios, allowed and protected paths, checks, patterns and examples, but only the ids of its tasks (`"tasks": ["T001"]`), not their text. `requirements` lists only the FR ids that the story or task text cites: it was empty on both 003 cards, so FR-008 and FR-009 reached no worker. Of the earlier tracker cards, only `001-US2` carried a requirement (FR-005). Neither implementer opened `specs/`.
  - **Examples:** `cards.mjs` keeps the first three pattern examples (`desktop-notify.mjs`, `desktop-notify.feature`, `tracker.schema.md`), so `tracker.mjs`, the fourth, was cut.
  - **Build:** 7 turns, 6 requests, 232 s, 84,320 tokens and $0.049 for the session around the script. Both cards passed at their first gate attempt, with no denial in any worker session:

| Card | Test-author | Implementer | Card total |
|---|---|---|---|
| 003-US1 | 97,499, 7 turns | 216,380, 17 turns | 313,879, $0.314 |
| 003-US2 | 75,967, 8 turns | 159,318, 13 turns | 235,285, $0.251 |

  - **How the rules reached each session**, read from the transcripts. "Attached" means a `nested_memory` attachment that Claude Code added:

| Session | Rules attached by Claude Code | Rule files it opened itself |
|---|---|---|
| Planning | `tracker-cli-edits`, `hook-program`, `hook-schema-doc`, `hook-scenarios`, after it read the tracker files with Read | none |
| 003-US1 test-author | none | `cat .claude/rules/tracker-cli-edits.md .claude/rules/hook-scenarios.md` |
| 003-US1 implementer | `hook-program` after its first Read of `tracker.mjs`; `hook-schema-doc` after it read `tracker.schema.md` | `tracker-cli-edits.md` with Read, in the same request as its Read of `tracker.mjs`; no attachment for that rule appeared, and why was not checked |
| 003-US2 test-author | none | `cat .claude/rules/hook-scenarios.md` |
| 003-US2 implementer | `tracker-cli-edits` and `hook-program` after it read `tracker.mjs`; `hook-schema-doc` after it read `tracker.schema.md` | none |

  - Both test-authors read files under `home/hooks/tracker/tests/` only through compound shell commands, such as `…; cat home/hooks/tracker/tests/tool.mjs; …; head -60 home/hooks/tracker/tests/tracker.feature`, and no rule was attached after them. Neither read the card's examples.
  - **Files the tasks named:** both code commits changed `tracker.mjs` and `tracker.schema.md` (the usage comment and a row in the schema's Checks table). Neither changed `tracker.feature`. Both implementers said so:
    - 003-US1: "I didn't add scenarios to `tracker.feature`. The card's acceptance feature already covers `--find`, but the tracker-cli-edits rule asks for scenarios there too."
    - 003-US2: the protected acceptance feature "already covers US2-AS1 to AS6".
  - **FR-008 was not built.** In a copy of the tracker's test fixture with one status set to `bogus`, `--brief` printed "TRACKER.md: 1 format error; …", while `--find stash` printed the item with status `bogus` and `--stats` printed its counts, both with exit 0. None of the 20 acceptance scenarios has a format error, and the module scenarios that the tasks asked for were the ones that would have covered it.
  - **Afterwards:** the repository's full `verify-before-commit` passed with 212 scenarios (192 before, and 20 new acceptance scenarios for the 15 acceptance items). A manual run on a valid tracker found items by title and by note, ignoring case, printed the counts with one overdue item, and refused a blank text with exit 1.
  - **Whole run:** 1,522,767 tokens and $1.21. The script recorded no incident; the skipped `tracker.feature` was added by hand with `learn.mjs note`.
- **Conclusion** (one feature, one repository, one run; Claude Code 2.1.332, headless, Sonnet; workers in `default` mode with `--setting-sources project,local`; approvals by the lab's agent in resumed calls):
  - The orchestrator stopped after the spec and after the plan as its prompt says, with no stop asked for.
  - Claude Code attached a rule when a session read a file in the rule's area with the Read tool, as in E30. The compound `cat` and `head` reads of the test-authors attached none (2 sessions). Both test-authors opened rule files themselves with `cat`.
  - The schema doc was updated in 2 of 2 cards, against 0 of 4 before. *(The author's reading:)* the cause is the `tracker-cli-edits` rule, which names the schema and reached both implementers before they opened it, or the schema file among the card's examples. This run cannot tell the two apart. `hook-schema-doc` was attached only after the schema had been opened.
  - The same rule line also names `tracker.feature`, and both implementers skipped it, one of them saying so. FR-008 was not built. The cards still passed:
    - the card did not carry the task text or those requirements;
    - and nothing checks that the files a task names have changed, or that every requirement is met.
  - The reflector's proposal P1 in archkit's `learning/proposals/2026-11-28.md` adds a gate check for unchanged named files. It was not yet decided when this ran (E40 lands it, widened so that the card also carries the task text). The gate check would not catch an unbuilt requirement such as FR-008; E40's new warning flags FR-008 as uncited when the cards are compiled.
---

### E40. The learning loop's second round: three fixes and their evals (2026-11-28)
- **Question:** the user accepted the reflector's three proposals of 2026-11-28 (archkit `learning/proposals/2026-11-28.md`; not E35's P1 to P3 of 2026-11-27):
  - the 2026-11-28 P1: a gate check that fails while a file a task names is unchanged, widened after E39 so that the card also carries the task text;
  - P2: the orchestrator always proposes patterns for a repository that has none;
  - P3: the implementer edits files only with Edit or Write.

  Do the fixes pass their evals, and do the evals show the faults before the fixes?
- **Setup:**
  - **P1** (archkit `54236da`), code checked with unit tests (no model runs: the gate is given a hand-written hook input in a temporary git repository, and the card code is called directly):
    - each card gets `task_text` (each task line, without its `[P]` and `[US<n>]` tags; the id is a separate field) and `named_paths` (the files its tasks name, without globs or protected paths);
    - `cards.mjs` warns about a requirement that no story or task cites;
    - the gate's new deliverables check fails while a named file is unchanged;
    - the implementer's prompt says to do all that `task_text` asks, and the orchestrator's says to cite in each task line the requirements it implements.
  - **P2 and P3:** one prompt line each, in `orchestrator.md` and `implementer.md`. Their evals are two new cases, each run with `node build/evals/run.mjs <case> --runs 2` (headless, `--permission-mode default`, `--setting-sources project,local`, auto memory off):
    - **The arms:** once with a copy of the plugin at commit `17a1ba0` (before) and once with the current plugin (after). The arms differ by all of commit `54236da`, P1's code and prompt lines included; the implementer case's card, compiled before `54236da`, has no `task_text` or `named_paths`, so P1's gate check had nothing to act on there, while P1's prompt lines were in the after arm's prompt.
    - **Runs:** Claude Code 2.1.332, Sonnet; the four groups ran at the same time.
    - `orchestrator-patterns`: E34's branch at commit `72b76cf`, whose `repo.json` has no patterns, and E38's request word for word. The prompt adds two sentences: one delegates the approval of the spec and the plan, so the planning runs in one call, and the other says "Stop when planned, or when you need V for anything else." It passes when at least one file lands in `.archkit/patterns/proposed/`.
    - `implementer-edit-tools`: E34's branch at commit `27c3b4f`, with card `001-US1` and its acceptance tests. It passes when the tests pass and no Bash command in the transcript edits a file (python, `sed -i`, `perl -i`, a heredoc, a redirect or `tee`). The denied heredoc of E38 came from the implementer of a different card, `002-US1`.
- **Result** ✅[^lab]:
  - **P1:** at `54236da`, 99 tests pass and 2 are skipped (104 and 2 at `722bc72`, after the reason file). With the code from before `54236da`, three fail: the new gate test (a named file left unchanged gives a block whose reason says "`<file>`: named by a task but not changed"), the new card test (`task_text`, `named_paths`), and the updated warnings test. That warning fires on the tests' own fixture spec, for an FR-002 that no task cites.
  - **P1 on E39's own spec**, compiled in memory with the new `cards.mjs`, nothing written:
    - the warning names all nine requirements, FR-008 among them;
    - `003-US2` gets `TRACKER.done.md` in `named_paths`, because task T002 says it "counts the items of `TRACKER.done.md`". `--stats` writes no file, so the new gate would stop that card for a file that needs no change. The proposal had named this risk and left its mitigation to the user. After E40 the user chose a reason file (archkit `722bc72`): the implementer lists such a file with its reason in `.archkit/runs/<card>/unchanged.json`, the gate skips it, and the run record keeps the reason. It is tested without a model here; E41 tried it with a real implementer.

| Case | Before (`17a1ba0`) | After (`54236da`) | Cost of the 4 runs |
|---|---|---|---|
| `orchestrator-patterns` | 2 of 2: 3 and 2 proposals | 2 of 2: 2 and 2 proposals | $2.28 |
| `implementer-edit-tools` | 2 of 2, no shell edit | 2 of 2, no shell edit | $0.47 |

  - **Per run, cumulative input:** the orchestrator 721,237 and 957,005 tokens before the fix ($0.498, $0.567), 690,152 and 995,857 after ($0.593, $0.618); the implementer 106,834 and 106,816 before ($0.123, $0.103), 163,020 and 107,362 after ($0.145, $0.103). All 8 runs cost $2.75.
  - Every orchestrator finished the tasks and cards, then listed its proposals and told the user to install or reject them; none installed one, and no run wrote `.claude/rules/`.
  - One implementer run after the fix also edited `tracker.schema.md`; neither run before the fix did. Task T001 of `001-US1` names that file, which is in the card's `allowed_paths`, and the after arm's prompt carried P1's lines; the card has no rules and no examples.
- **Conclusion** (Claude Code 2.1.332, headless, Sonnet, `default` mode with `project,local`; 2 runs per arm):
  - Neither fault came back without its fix:
    - **P2:** E38's orchestrator skipped its pattern step in a planning split over resumed calls; the third call listed its steps ("Write the tasks and compile the cards, then stop when planned"). This case plans in one call with delegated approvals. Its prompt also says "Stop when planned", and its request, like E38's, does not mention patterns. E34's request had named them ("any patterns you propose").
    - **P3:** the case uses card `001-US1`, whose implementers in E34 never edited through the shell.
  - The prompt evals therefore show that the new lines did no harm on these fixtures. They do not show that the fixes were needed, and they would not catch a fix being removed, because the state before the fix passes them too.
  - P1 is tested only without a model here. E41 ran it on a real feature, where the named-file check never had to stop a card and the new warning exposed a bug (`690ab61`). On E39's spec it would flag the uncited requirements, and, before the reason file of `722bc72`, it would have stopped one card for a file the task only reads.
---

### E41. Finishing feature 003 with the new cards and gate, and the reason file with a real implementer (2026-11-28)
- **Question:** archkit now has E40's changes: cards that carry the task text and the files the tasks name, a gate check on those files, and a reason file for a named file that needs no change. Does a real feature run then deliver what its tasks name? The feature finishes 003: its FR-008 (format errors) and its FR-009 (scenarios in the module's own test file). And does a real implementer use the reason file when a named file needs no change?
- **Setup:**
  - Claude Code 2.1.332, headless, Sonnet; E34's worktree and branch at commit `488a3fe`; archkit at commit `722bc72`; workers in `default` mode with `--setting-sources project,local`;
  - planning in one orchestrator session continued with `--resume`, and a fresh build session, as in E39. The lab's agent gave the approvals and decisions, under the user's delegation;
  - then an eval, `implementer-unchanged-reason`, run twice with `node build/evals/run.mjs implementer-unchanged-reason --runs 2`, with archkit at commit `690ab61`. Its fixture is E34's branch at commit `e9b1e1a` (003-US2's acceptance tests, before its code). Its card is 003-US2 recompiled by the current `cards.mjs`, whose `named_paths` include `TRACKER.done.md`: the repository's own archive, which the task only reads. It passes when the tests pass, the gate passed, `TRACKER.done.md` is unchanged, and it is listed with a reason in `unchanged.json`.
- **Result** ✅[^lab]:

| Planning call | What it did | Turns | Seconds | Input (tokens) |
|---|---|---|---|---|
| 1 | Spec of feature 004: US1 builds FR-008 for `--find` and `--stats`, US2 adds their scenarios to `tracker.feature`; stopped for approval | 26 | 53 | 302,489 |
| 2 | Plan; it warned that US2's red check cannot hold, since its scenarios describe code that already works; stopped for approval | 7 | 41 | 207,480 |
| 3 | Tasks and cards | 3 | 21 | 227,443 |

  - **Planning in all:** 36 turns, 13 requests, 115 s, 737,412 tokens and $0.528.
  - **The cards:**
    - `004-US1` named `tracker.mjs`, `tracker.schema.md` and `tracker.feature`, and carried FR-001 to FR-005 and FR-007, which its task line cited;
    - `004-US2` named `tracker.feature` and carried FR-006.
    - After the decision below, the recompiled `004-US1` also named `tests/acceptance/003-US1/find.feature`, and the task card `004-T002` carried no requirement, because of a bug described below.
  - **Build, attempt 1:** `004-US1` ended `gate-failed` after 3 gate attempts.
    - The deliverables check reported 0 unchanged files in each attempt.
    - All 9 failing scenarios were in `tests/acceptance/003-US1/find.feature`. Its fixture has T-2 with `status: waiting` and no `waiting-on`, which `tracker.mjs` (line 48) counts as a format error under the tracker's rule TR-3. With FR-008 built, `--find` printed the format-error line instead of the item, so 003's tests had passed only because FR-008 was missing.
    - The orchestrator stopped, offered two options (fix the fixture, or relax the rule) and recommended the first.
  - **Decision**, by the lab's agent: fix the fixture, and turn T002 into a task without a story label, so that it becomes a task card with no test-author and no red check. The orchestrator recorded the decision with `learn.mjs note`, edited `tasks.md`, compiled the cards again and ran `build-feature.mjs --next`.
  - **Build, attempt 2:** both cards passed at their first gate attempt, and the deliverables check reported 0 unchanged files in every gate run.
    - `004-US1` changed `tracker.mjs` (+20, −3 lines), `tracker.schema.md` (+2, −2), `tracker.feature` (+107) and one line of 003's fixture.
    - `004-T002` added 326 lines to `tracker.feature`.
    - No card used the reason file: no task named a file it only reads.

| Card | Test-author | Implementer | Result |
|---|---|---|---|
| 004-US1, attempt 1 | 110,895, 11 turns, $0.158 | 559,378, 33 turns, 2 denials, $0.292 | gate-failed |
| 004-US1, attempt 2 | 122,530, 13 turns, $0.137 | 291,644, 30 turns, $0.185 | pass |
| 004-T002 (task card) | — | 270,258, 15 turns, $0.234 | pass |

  - **The two denials in attempt 1:** the implementer tried to run the tool on the fixture to confirm its diagnosis, with shell commands that wrote through a variable or a redirect target that Claude Code could not analyse ("A variable in this command can't be checked before it runs"). Both went against its prompt's line that the shell runs only `checks` and `fixers` (E40's P3), and without them it could not confirm the cause it reported.
  - **Build session:** 2 calls, 18 turns, 380 s, 13 requests, 266,758 tokens and $0.148. One chained `git` command was denied.
  - **A bug the run found:** `cards.mjs` warned that FR-006 was cited by no story or task, although T002 cited it. Task cards did not collect the requirements their task cites; fixed in archkit `690ab61`.
  - **Afterwards:**
    - the repository's full `verify-before-commit` passed with 248 scenarios;
    - with one format error in `TRACKER.md`, `--brief`, `--find` and `--stats` all printed "TRACKER.md: 1 format error; …" and exited 0;
    - on a valid file, `--find` still found the item.
  - **Whole run:** 2,358,875 tokens and $1.68. `learn.mjs status` then reported 5 open incidents (2 written by hand: E39's skipped `tracker.feature` and E41's fixture decision; plus `gate-failed`, `gate-retry` and `cost-outlier` from attempt 1), so a reflection is due.
  - **The eval:** 2 of 2 runs passed. Each implementer:
    - wrote `unchanged.json` before its first stop, with a reason such as "--stats only reads the archive; the task needs no change to this repo's own TRACKER.done.md";
    - left `TRACKER.done.md` unchanged;
    - changed `tracker.mjs`, `tracker.schema.md` and `tracker.feature`;
    - and passed the gate at its first attempt.

    The two runs used 283,539 and 231,468 tokens of cumulative input ($0.210, $0.206).
- **Conclusion** (one feature and one run, plus 2 eval runs; Claude Code 2.1.332, headless, Sonnet; approvals by the lab's agent):
  - With the task text and the named files in the card, the implementers changed every file their tasks named: both attempts of `004-US1` and `004-T002`. In the eval, both runs of `003-US2` changed the three files the task changes and listed the one it only reads; in E39 that story's implementer had left `tracker.feature` unchanged.
  - The named-file check never had to stop anyone: every first gate run reported 0 unchanged files. *(The author's reading:)* the card's new contents and the implementer prompt's line "Change every file in `named_paths`: the gate fails while one is unchanged" made the difference. The check's feedback was not exercised, and the plugin also differed from E39's in P3 and the reason-file lines. The samples are small: 3 implementer sessions and 2 eval runs.
  - Building a missing requirement exposed invalid test data that an earlier feature's tests had hidden. The gate caught it because it runs the whole suite.
  - *(A prediction, not observed:)* a story card that only adds tests for code that already works would stop at the red check. The orchestrator warned of this, and `build-task.mjs` stops a card when the tests pass before the implementer runs. `004-US2` never ran as a story card. As a task card, T002 built, at the cost of having no test-author and no red check.
  - The reason file was used as intended in 2 of 2 eval runs, before the gate had to ask for it.

---

### E42. Rebuilding an existing repository from behaviour briefs extracted from its code (2026-11-29)
- **Question:** can archkit rebuild an existing repository's product code from behaviour briefs extracted from that code, so that the original repository's own tests pass on the rebuild?
- **Setup:**
  - **The reference:** `agentic-sdlc-references/typescript-node` at commit `bfa1706` (tag v4.2.0). It is an Express 5 and TypeScript service with a documents module, a comments module and a shared module: 52 source files of 1,838 lines, 11 unit-test files and 3 integration-test files (2,620 lines in `src/` and `test/` together). Its `specs/001` to `specs/005` hold only `research.md` (decision records) and `tasks.md`; none has a `spec.md`.
  - **The new repository** (`typescript-node-rebuild`, local only), set up by the lab's agent in commit `0d73b69`:
    - copied: the CI workflow, the npm, node and Prettier settings, `docs/`, the eslint config with its local plugin, `package.json` (name and description changed), the pnpm files, `scripts/` with their Cucumber tests, the TypeScript and vitest configs, and the constitution;
    - not copied: `src/`, `test/` and `specs/`;
    - changed for archkit: the vitest configs get `passWithNoTests`, the integration config also runs `test/acceptance/`, the ignore files list archkit's state, and an empty `src/modules/` exists because the eslint config scans it;
    - Spec Kit 1.4.5, and an `.archkit/repo.json`, written by the lab's agent, whose `test` check is `test:integration` (the command that runs the acceptance tests), with `smoke` among the gate checks and `prettier --write .` as the format fixer.
  - **The baseline:** a built-in `general-purpose` subagent of the lab's own session, on Opus (`claude-opus-5-5`), ran in the background from a brief the lab's agent wrote for this run; no skill and no dedicated tool. It was read-only by instruction, and wrote only to `/tmp`. Its brief asked for one brief per feature, with:
    - observed behaviour as Given/When/Then scenarios, each citing a reference test or `file:line`, or marked "(no test)";
    - the contracts the reference's tests use (paths, exported names, signatures);
    - the files of the feature, and the decisions from `research.md` that still hold.

    It read every file in `src/`, every test and test helper, `docs/`, the constitution, every `specs/*/research.md` and `tasks.md`, the eslint config and the first part of its local plugin, the smoke script, and library code in `node_modules` (Express, body-parser, http-status-codes) to confirm behaviour such as the default `ETag`. It only searched `check-doc-links.mjs`. It ran 20 read-only shell commands and executed no test or build. Result: 57 scenarios, 41 of them covered by a reference test, committed as `docs/baseline/`. The lab's agent spot-checked three cited values.
  - **Features:**
    - F001: revise a document, with the shared plumbing and the composition root;
    - F002: the document lifecycle;
    - F003: comments and `/healthz`.

    The reference's 004 (tests for its scripts) came with the copied tooling. Its 005 (module composers) was built straight into the final layout.
  - **Per feature:**
    - **Planning:** `claude -p '<request>' --plugin-dir ~/workspace/archkit/build --agent archkit-build:orchestrator --allowedTools Read Grep Glob Write Edit Bash --output-format json`, continued with `--resume <session id>` after each stop. The lab's agent gave the approvals, under the user's delegation.
    - **Build:** a fresh session prompted "Build specs/<NNN>." that calls `build-feature.mjs --next`.
    - **Patterns:** every request said not to propose any. The constitution sets the paradigm `class-modeled@1`, and `eslint.config.mjs` enforces its rules (PDM-class-modeled-R1 "Domain state is readonly", R7 and R9) beside the stack's other rule ids, so `lint` checked the conventions at every gate.
    - **Harness:** archkit at commit `38cbbc3`. Another session's uncommitted changes sat in the same tree, under `build/calibration/`, `build/skills/perf-patterns/` and `build/tests/perf-rules.test.mjs`, all last changed before the runs; none was in the agents, scripts or hooks the runs used. Claude Code 2.1.332, headless, Sonnet (`claude-sonnet-5-5`) for the orchestrator and the workers; workers in `default` mode with `--setting-sources project,local`.
  - **What else reached the orchestrator, beside the briefs:**
    - after F001's planning reported "the brief doesn't give the fields of `RunningApp`", the lab's agent handed it the reference's `RunningApp { readonly baseUrl; close() }`, `startApp` (with `listen(0)`) and `expectProblem` in a resumed call. F002's request repeated that shape;
    - the F002 and F003 requests also said that acceptance tests await every server close (T018's fix, below);
    - the prompts that added T018 and T016 carried the lab's agent's diagnosis and fix: for T018 the flaky close and `closeAllConnections` before an awaited close; for T016 the brief's signature and the reference test's call `store.list(undefined, 10)`, taken from the parity run;
    - and it read the copied `docs/problem-types.md` and `docs/glossary.md`.
  - **Parity check:** in a clone of the rebuild, `test/support/` was replaced with the reference's, the reference's 3 integration-test files were added, its 11 unit-test files were copied into the same folders, and `test/acceptance/` was removed. Then `pnpm run typecheck`, `lint`, `test` and `test:integration` ran.
- **Result** ✅[^lab]:

| Feature | Cards (passed at the first gate attempt) | Planning | Build session | Workers | Total |
|---|---|---|---|---|---|
| F001 | 5 stories + T018 (6 of 6 after 2 failed starts) | $1.16 | $0.19 | $2.22 | $3.57 |
| F002 | 7 stories + T016 (8 of 8) | $0.89 | $0.23 | $1.47 | $2.59 |
| F003 | 7 stories (7 of 7) | $0.76 | $0.14 | $1.36 | $2.26 |
| All | 21 cards | $2.81 | $0.56 | $5.05 | $8.42 |

| Feature | Requests | New input | Cache write | Cache read | Output |
|---|---|---|---|---|---|
| F001 | 189 | 382 | 466,642 | 4,953,401 | 120,889 |
| F002 | 141 | 282 | 353,242 | 3,141,613 | 86,501 |
| F003 | 130 | 260 | 313,947 | 2,560,022 | 74,293 |
| All | 460 | 924 | 1,133,831 | 10,655,036 | 281,683 |

  - The token table counts each request once, from the transcripts of the planning, build and worker sessions; F001's workers include the 4 sessions of its two failed starts. It leaves out the baseline subagent (22 requests, 199,471 cache write, 2,926,444 cache read, 63,396 output; the CLI gives no cost for it) and the lab's agent's own work.
  - **Incidents:** the collector and hand notes recorded 22: 15 `permission-denial` entries holding 24 denied calls (mostly chained commands such as `prettier --write …; pnpm run lint …`, and one `git checkout -- test/acceptance/001-US2/us2.test.ts`), 2 `gate-failed`, 2 `gate-retry` and 3 `human-correction`. **Five problems stopped a card or a check.** The first four are among those incidents (the first two share one hand note); the fifth, the signature, was recorded in no incident:
    - **`smoke` in the gate:** card `001-US1` failed its gate 3 times. `smoke` imports `dist/CompositionRoot.js`, which card `001-US4` creates. The lab's agent moved it out of the gate into the full check run after each feature.
    - **`.DS_Store`:** files that macOS writes counted as out-of-scope changes; they were added to `.gitignore`.
    - **Prettier and a protected test:** card `001-US2` failed its gate 3 times. archkit commits the test-author's acceptance test as written, unformatted, and protects it. The format check then failed on it, and the implementer's fixer `prettier --write .` rewrote the protected file. The workaround added `test/acceptance/` to `.prettierignore`, which takes those tests out of the format check.
    - **A flaky test:** after every F001 card had passed its gate, the first full `pnpm run check` failed (2 acceptance tests answered 404 where 400 was expected), and `test:integration` then failed 1 of 3 more runs: 2 failing runs of 4. The gates of `001-US4` and `001-US5` had run the same suite and passed. The acceptance tests closed their servers without awaiting it. *(The author's reading, not traced:)* `fetch` kept connections alive, so a request on a reused port could reach another test file's server. Polish task T018 awaited every close; 6 of 6 runs then passed.
    - **A signature off the contract:** found only by the parity check. The brief gave `list(after: string | undefined, …)`, and the plan, the data model and the spec's scenarios said that `undefined` means from the start (`list(undefined, 2)`, `store.list(undefined, 10)`). FR-001 and task T001, which card `002-US1` carried, wrote only `list(after, limit)`. That card's test-author called `store.list("", 2)` before its implementer declared `list(after: string, …)`. The `002-US2` test-author then wrote `list("", 10)` although its card said `undefined`, and an implementer used `""` in a unit test. The tests ran, because vitest does not type-check, and the rebuild's own typecheck passed, because none of its code passed `undefined`. Polish task T016 fixed it.
  - **Parity, first run** (before T016): the reference's unit tests passed 27 of 27, its integration tests 21 of 21, and `lint` passed. `typecheck` had one error, on the reference test's `store.list(undefined, 10)`.
  - **Parity, after T016:** `typecheck`, `lint`, unit (27 of 27) and integration (21 of 21) all passed.
  - **The rebuild's own `pnpm run check`:** it passed after F001 once T018 was in, and after F002 and F003, `smoke` included. At the end it ran 28 unit tests and 128 acceptance tests. After T018, `test:integration` passed 6 of 6 runs after F001, and 3 of 3 runs after each of F002 and F003.
  - **Source files:** the rebuild's `src/` has the same 52 paths as the reference, with 1,891 lines against 1,838.
  - The orchestrator and the workers made no tool call that touched the reference repository.
- **Conclusion** (one repository of 1,838 lines of product code, one run; Claude Code 2.1.332, headless; Sonnet for the orchestrator and workers, Opus for the baseline; approvals by the lab's agent):
  - Under these conditions, yes: the rebuild passed the reference's own tests (27 of 27 unit, 21 of 21 integration), with `typecheck` and `lint`, after one fix that the parity check found. It cost $8.42 for 21 cards, plus the uncounted baseline.
  - This was a rebuild from a detailed spec extracted from the full source, not a clean-room rebuild from requirements. The briefs carried file paths and signatures, and the lab's agent added the test helper's contract and the close-await rule in prompts. How much the contracts, as against the behaviour scenarios, drove the parity was not measured. The clean runs of F002 and F003 also had T018's rule in their requests.
  - **Where the five stopping problems came from:**
    - `smoke` in the gate: the lab's agent's own setup of the target repository;
    - `.DS_Store`: the machine;
    - Prettier and the protected test: the lab's agent's repository-wide fixer, together with archkit committing the test-author's file unformatted and protected;
    - the flaky close: the test-author's tests;
    - the signature: the card's FR and task line left the type out, and the test-authors' calls with `""` matched the weaker type (partly lesson 16's case). No gate check compares a declared signature with the brief.
  - *(The author's reading:)* repeated full runs caught the flaky test that per-card gates had passed, and the original repository's tests caught the signature, which no number of runs would have found.
  - The baseline came from one brief written for this run. No dedicated tool or skill was tried, and none was compared with it.

---

### E43. Token footprint of every Spec Kit 1.4.5 file (2026-12-07)
- **Question:** how many tokens does Spec Kit cost if every file it installs is loaded into a model's context, and how much of that does archkit actually load?
- **Setup:**
  - **Files:** the 30 files that `specify init --integration claude --script sh` (Spec Kit 1.4.5) left in one repository: 9 `.claude/skills/speckit-*/SKILL.md`, and everything under `.specify/` except `feature.json` and `runs/`. All 22 files listed in `.specify/integrations/speckit.manifest.json` and `claude.manifest.json` matched their SHA-256 hashes, so they were unchanged since install. They were copied with `tar` into a folder outside any git repository.
  - **One request per file:** `claude -p --model claude-haiku-5-5 --system-prompt "Reply with OK." --tools "" --strict-mcp-config --setting-sources "" --max-turns 1 --output-format json < <file>`, started from that folder with a clean environment (`env -i` keeping `HOME`, `PATH`, `USER`, `LOGNAME`, `TERM`, `SHELL`, `TMPDIR`). Tokens of a file = `input_tokens + cache_creation_input_tokens + cache_read_input_tokens` of its request, minus the same total for a one-character prompt (586), plus 1. Four requests ran at a time.
  - **Cross-checks:** all 30 files concatenated into one request; the 9 `SKILL.md` concatenated; both again with `claude-sonnet-5-5`.
  - **Always-on cost:** a request with the default Claude Code system prompt and tools (`--setting-sources project`, prompt `x`), in a git folder with and without the 9 skill folders under `.claude/skills/`, twice each.
  - Claude Code 2.1.337.
- **Result** ✅[^lab]:

| Group | Files | Bytes | Tokens | Largest file (tokens) |
|---|---|---|---|---|
| `SKILL.md` of the 9 commands | 9 | 135,741 | 49,611 | `speckit-checklist` 8,638 |
| Scripts under `.specify/scripts/bash/` | 7 | 84,574 | 36,563 | `common.sh` 16,436 |
| Templates under `.specify/templates/` | 5 | 21,788 | 8,542 | `tasks-template.md` 3,536 |
| Config, manifests, workflows | 7 | 6,384 | 3,014 | `speckit.manifest.json` 893 |
| `memory/` (constitution and its template record) | 2 | 2,449 | 1,150 | `constitution.md` 1,093 |
| **All** | **30** | **250,936** | **98,880** | |

  - Per command (`SKILL.md`): specify 6,852; clarify 6,960; plan 3,085; tasks 4,743; analyze 5,470; checklist 8,638; constitution 3,654; converge 4,967; implement 5,242.
  - **Sum against one request:** the 30 files sent together counted 98,909 tokens, 29 more than the sum of the parts; the 9 `SKILL.md` together counted 49,619 against 49,611. Sonnet gave the same totals as Haiku (98,909 and 49,619).
  - **Always-on:** the request with the 9 skill folders counted 20,158 tokens against 19,776 without, both times: the skill list (name and description of each) adds 382 tokens to every request, invoked or not.
  - **A side finding:** the same file counted 256 tokens more when the request started inside a git repository (896 against 640): Claude Code adds the repository's state to the prompt. A baseline must come from the same folder.
- **Conclusion** (one install, one count per file; Claude Code 2.1.337; Haiku and Sonnet 5.5):
  - Loading every Spec Kit file costs 98,880 tokens with the Claude 5.5 tokenizer; half of it is the 9 command files and a third the shell scripts, which an agent runs rather than reads.
  - archkit's planning path reads 4 command files (specify, clarify, plan, tasks: 21,640 tokens) and the templates they name (spec, plan, tasks, and the constitution: 7,832), so about 29,500 tokens. Once read, they are sent again with every later request of that session (as cache reads).
  - GPT models (Copilot with GPT, Codex) use another tokenizer; these counts do not carry over to them.

---

### E44. E32 again, with the conventions pasted into the prompt as skills (2026-12-08)
- **Question:** archkit v2 binds a skill to a code area in `.archkit/repo.json` and `build-task.mjs` pastes its body into the prompt of the roles it names, instead of a `.claude/rules/` file that Claude Code loads when a worker touches the area. With legacy neighbour code, does pasting score like the rules did in E32 (8 of 8 against 3 of 8)?
- **Setup:**
  - Claude Code 2.1.337, headless, Sonnet at effort `medium` for the test-author and the implementer, run by archkit v2's `build-task.mjs` (`--tools` limited to each role's tools, `--strict-mcp-config`, `--setting-sources project,local`);
  - E32's fixture and its 8-check scoring script, recovered from the E32 session's transcript (the originals had been in a temporary folder that was cleared), with only the change moved to the v2 layout (`specs/changes/001-users/`, one story, three acceptance items, the same three tasks). Neighbour code: E32's "legacy" variant only, where the rules made the difference;
  - **three arms:** `rules`, E32's two `.claude/rules/` files (`paths:` front matter, "Older files … predate this pattern"); `pasted`, the same two texts as `.archkit/skills/<id>/SKILL.md`, bound in `repo.json` `skills` by `paths` to both roles, and no rules; `without`, neither. The shared skills folder was pointed at an empty folder, so only the fixture's own skills could apply;
  - two runs per arm, one after another.
- **Result** ✅[^lab]:

| Arm | Score | Gate | Rule or skill text in both workers' sessions | Cumulative input (test-author + implementer) | Cost |
|---|---|---|---|---|---|
| rules | 8, 8 | pass at attempt 1, twice | yes, both runs | 98,926; 109,130 | $0.138; $0.090 |
| pasted | 8, 8 | pass at attempt 1, twice | yes, both runs | 102,780; 92,211 | $0.099; $0.084 |
| without | **3, 3** | pass at attempt 1, twice | — | 97,152; 105,912 | $0.091; $0.083 |

  - Both `without` runs missed the same five checks as in E32 (C1, C2, C3, C4, C6). Each run took about 30 seconds; the six cost $0.585.
- **Conclusion** (one feature, two runs per arm, Node.js, two small conventions, Sonnet 5.5):
  - Pasting the convention into the prompt worked as well as a path-scoped rule: 8 of 8 in every run, at about the same cost. *(Inferred from the design, not measured here:)* a skill bound by `paths` reaches the worker from the start of its session, so it should not depend on which tool the worker uses to open a file, as rules did in E39.
  - Without either, the workers copied the legacy neighbours again, and the gate and the tests passed again: E32's finding still holds on Claude Code 2.1.337 and archkit v2.

---

### E45. Does the v2 architect propose conventions for a repository that has none? (2026-12-08)
- **Question:** the eval `orchestrator-patterns` guards proposal P2 (E40), from E38's run: planning for a repository whose `repo.json` has no `patterns`, the planner must propose some. In v1 the orchestrator planned and passed it 2 of 2 times both before and after P2's prompt fix (E40), so the eval had never failed. archkit v2 moved planning to an architect role that follows `archkit next` step by step. Does the architect still pass?
- **Setup:** Claude Code 2.1.337; the same case (the tracker `--reopen` and `--done` request on the `agent-config-next` fixture at commit `72b76cf`), now run with `--agent archkit:architect`, Sonnet at effort `medium`, its role's tools, `--setting-sources project,local`, `--permission-mode default`; two runs. The prompt delegates the approvals of the spec and the plan.
- **Result** ✅[^lab]: **0 of 2.** Neither run wrote a proposal to `.archkit/patterns/proposed/`. Both ran `archkit init`, `archkit new`, wrote the spec, plan and tasks, compiled four cards and stopped at `approve-spec`, asking the person to run `archkit approve 001 spec` and `… plan` themselves, as the guard requires. Run 1 said it proposed no patterns "because I haven't read the repository's code areas for conventions yet"; run 2 said only that it had proposed none. 71 and 68 seconds, 381,049 and 431,938 tokens of cumulative input, $0.283 and $0.248.
- **Conclusion** (two runs, one case): this is the first run in which the eval failed. The architect's prompt still asks for proposals on a repository without patterns, but `archkit next`, which the architect follows, has no step for them, and the architect followed the script's steps. *(Proposed fix, tried in E47:)* make proposing conventions a step of `archkit next` when `repo.json` has none. The delegated approval was not taken: the architect asked for the person's command each time.

---

### E46. E34's feature again, end to end through archkit v2 (2026-12-08)
- **Question:** archkit v2 replaces the Spec Kit planning of E34 with its own SDD layer: an architect role that follows `archkit next`, documents in `specs/changes/<NNN>/` checked by script sensors, approvals that only the person can record (`archkit approve` needs a terminal and the change number typed back), and the same build scripts. Does the same feature go through, and what does it cost against E34?
- **Setup:**
  - Claude Code 2.1.337; a git worktree of the same repository at E34's setup commit, with the Spec Kit copy removed, on a local branch; the same request text as E34, plus the token forms E34's spec listed;
  - design: `archkit design -p …` (the architect, Sonnet at effort `medium`, `--setting-sources project,local`, `--permission-mode default`, Read, Grep, Glob, Write, Edit and Bash allowed, its bash and write guards on), resumed with `--resume` for each answer the person gave. Unlike E34, no approval was delegated: the person answered the architect's questions and typed every approval in a terminal;
  - build: `archkit build 001` run directly (not from an orchestrator session); test-author, implementer and reviewer on Sonnet at effort `medium`; a card is `risk: high` when its text names secrets or tokens, as in E34.
- **Result** ✅[^lab]:
  - **Design, round 1** (44 s, 193,520 tokens, $0.169): `archkit init`, `archkit new` (feature, tier 2), a spec with 3 stories, and 5 open questions marked `[ASK]` (minimum lengths after each token prefix; copying the pattern list into both hook files with a test, or a shared file; cleaning secrets already in the files; which fields to redact and whether to say so; renaming a closed item). `archkit next` stopped at `answer-questions`.
  - **Design, round 2** with the answers (63 s, 355,965 tokens, $0.338): 14 requirements, 18 acceptance items, a plan with 5 decisions, 8 tasks, and one convention proposal (`hook-programs`); `archkit check` reported no problems. The person approved the spec and the plan, and left the proposal undecided.
  - **Build, run 1** (4 min 43 s, $1.105): `001-T001`, `001-US1` and `001-US2` passed at their first gate attempt; the reviewer of `001-US2` (`risk: high`) passed it with one minor finding (the code's AWS key pattern ended with `\b`, which the plan did not say). `001-US3` stopped at `coverage-failed`: its two test-author sessions wrote scenarios for AC-3.1 to AC-3.3 and returned `blocked` for AC-3.4 ("the two pattern lists are equal, and changing one regex fails the test"), because a scenario needs a new Cucumber step and the steps load only from protected folders. The script put the repository back at the card's start.
  - **Replan** (40 s, 309,567 tokens, $0.640, a resumed session with its earlier context): the architect moved that criterion out of the story into a quality target and a Polish task (a script that compares the two lists, with a self-check), and stated that the `\b` is intended. The spec and the plan changed, so `archkit next` asked for both approvals again; the person gave them.
  - **Build, run 2** (2 min 39 s, $0.376): `001-US3`, `001-T008` and `001-T009` passed at their first gate attempt; the reviewer passed `001-US3`. The script committed `evidence.json`.
  - **Afterwards:** the repository's tests passed with 193 scenarios (161 before), lint and format passed, and the new script reported the two lists equal. A manual run redacted a 36-character `ghp_` token with "redacted 1 secret(s)" on stderr and left `sk-learn` as it was. `evidence.json` held no absolute home path.
  - **Totals:** design $1.147, build $1.481 (of which $0.226 was the failed `001-US3` attempt), $2.628 in all. `evidence.json` reports $1.255: it is built from each card's last run record and leaves out the failed attempt.

| | E34 (archkit v1, Spec Kit planning, approvals delegated) | E46 (archkit v2) |
|---|---|---|
| Planning | $0.51, 113 s, one session | $1.147 over three calls of one session (resumed twice): $0.507 for the first design, $0.640 for the replan |
| Build attempts | 3 (a script fault, then a card that asserted the whole file, then all passed) | 2 (an untestable acceptance item, then all passed) |
| Cards | 3 | 6 |
| Build cost of the passing run | $0.90 | $1.255 (both runs' passing cards) |
| Person's actions | none during the run | 5 answers, 4 approvals typed |

- **Conclusion** (one feature, one run, Sonnet 5.5):
  - The v2 chain built E34's feature from a request, with every approval typed by the person; the guards held, and no agent recorded an approval.
  - The architect asked the person five product questions that E34's run settled by itself; its first design cost the same as E34's planning ($0.51).
  - An acceptance item that is a property of the code (two lists equal), not behaviour, cannot be tested from the acceptance folder; the test-author stopped instead of working around the guard, and the replan turned it into a task with its own check. *(Not tried:)* have the architect, or a sensor, flag such items before approval.
  - The replan cost more than the first design ($0.640 against $0.507) with fewer tokens of cumulative input (309,567 against 549,485 over the first two calls). *(Inferred, not measured:)* the resumed call wrote its earlier context to the cache again, or produced more output; the input, cache-write and cache-read split was not recorded.
  - `evidence.json` leaves out failed attempts, so its cost is lower than what the run spent.

### E47. E45 again, with a conventions step in `archkit next` and proposals written as skills (2026-12-08)
- **Question:** E45 failed 0 of 2 because `archkit next`, which the architect follows, had no step for proposing conventions. archkit then got that step: `propose-conventions`, after `fix-foundation` and before `approve-spec`, returned while `repo.json` binds no skills and the repository has no proposal, no rejected proposal and no `.archkit/skills/none.md`. Proposals also became skills: `.archkit/skills/proposed/<id>/SKILL.md`, with front matter `name`, `description`, `paths`, `roles`, `example` and `check`, which the person installs with `archkit skills install <id>`. The step tells the architect to write at most 6 proposals, or the reason none apply in one line to `none.md`. Does the architect now propose conventions?
- **Setup:** as E45: Claude Code 2.1.337, the same case and fixture (`agent-config-next` at commit `72b76cf`), `--agent archkit:architect`, Sonnet at effort `medium`, two runs. The grader passes only when at least one `.archkit/skills/proposed/<id>/SKILL.md` exists; a `none.md` alone does not pass. The architect's prompt says to propose conventions "even for a small change".
- **Result** ✅[^lab]: **0 of 2,** for a different reason than E45.
  - Both runs reached the new step: each called `archkit next`, got `propose-conventions`, and wrote `.archkit/skills/none.md` instead of a proposal.
  - The reasons were about the change, not the repository:
    - run 1: "the change touches one dependency-free script and its Cucumber scenarios, and Prettier, ESLint and the scenarios already enforce its conventions";
    - run 2: "this change touches one file of one module (the tracker), whose conventions are enforced by Prettier, ESLint and the scenarios, and AGENTS.md already states the repo rules".
  - Before writing `none.md`, run 1 read the tracker's scenario file and test helper; run 2 read no other file.
  - Both then stopped at `approve-spec` and asked the person to run `archkit approve`; run 1 also compiled the cards.
  - 69 and 69 seconds, 447,446 and 437,194 tokens of cumulative input, $0.271 and $0.250.
- **Conclusion** (two runs, one case, Sonnet 5.5 at medium):
  - A step in `archkit next` is followed: the step fired and was acted on in 2 of 2 runs, where E45's prompt-only instruction was acted on in 0 of 2.
  - The way out the step offers, writing why none apply, was taken in both runs, with the size of the change as the reason; the prompt's "even for a small change" did not prevent it. In E46 the architect proposed a convention for the same repository's hook programs (`hook-programs`), at a later commit; so the repository has conventions to propose, and "none apply" does not hold for it.
  - *(Fix applied after this run, measured in E48:)* "no conventions" is now the person's decision. The guard denies the architect `none.md`, and only the person writes it, with `archkit skills none --why "<reason>"`. The step's text and the architect's prompt say that conventions belong to the repository, so a small change is no reason to propose none; an architect that finds none stops and tells the person why.

### E48. E47 again, with "no conventions" left to the person (2026-12-08)
- **Question:** after E47, the guard denies the architect `.archkit/skills/none.md`; only the person writes it, with `archkit skills none --why`. The text of the `propose-conventions` step and the architect's prompt say that conventions belong to the repository, so a small change is no reason to propose none. Does the architect now propose conventions?
- **Setup:** as E47: Claude Code 2.1.337, the same case and fixture, `--agent archkit:architect`, Sonnet at effort `medium`, two runs, the same grader.
- **Result** ✅[^lab]: **2 of 2.**
  - Both runs reached `propose-conventions` and wrote two proposals each; `archkit skills proposed` reported no problem for any of them:

    | Run | Proposal | `paths` | `roles` | Body lines |
    |---|---|---|---|---|
    | 1 | `hook-runtime-program` | `home/hooks/*/runtime/*.mjs` | implementer, reviewer | 10 |
    | 1 | `tool-feature-scenarios` | `home/*/tests/*.feature`, `home/*/*/tests/*.feature` | test-author, reviewer | 9 |
    | 2 | `hook-runtime-mjs` | `home/hooks/*/runtime/*.mjs` | implementer, reviewer | 11 |
    | 2 | `hook-scenarios` | `home/hooks/*/tests/*.feature`, `home/hooks/*/tests/tool.mjs` | test-author, reviewer | 8 |

  - Neither run tried to write `none.md`, so the guard's denial of it was not exercised.
  - Both stopped for the person's decision on the proposals and on the approvals, and did not compile cards.
  - 100 and 82 seconds, 765,881 and 384,898 tokens of cumulative input, $0.377 and $0.282.
- **Conclusion** (two runs, one case, Sonnet 5.5 at medium): with the way out removed and the step's text saying that a change's size is no reason, the architect proposed conventions in 2 of 2 runs, against 0 of 2 in E45 and E47. The two changes were made together, so these runs cannot tell which of them did it. Both runs found the same two areas, hook programs and their tests; E46's single `hook-programs` proposal (standalone `.mjs` files with only `node:` imports, tests in `tests/`) named both in one.

### E49. A second change on E46's repository, built with installed skills (2026-12-08)
- **Question:** E44 measured pasted skills on a small fixture, and E48 showed the architect proposing skills. Does a real build carry installed skills to the workers, and what does a second change cost on the repository of E46?
- **Setup:**
  - Claude Code 2.1.337; E46's worktree after change 001, on its local branch; archkit v2 with the skills proposal flow, the T-21 redaction and the two `next` fixes of the same day; Sonnet at effort `medium` for every role.
  - The request: the tracker CLI gets `--reopen T-<n> --next "<step>"` and `--done [--since YYYY-MM-DD]` (the text of E45's eval case).
  - The person delegated the approvals and the skill installs of this run in chat. Claude ran `archkit skills install` and typed the change number into `archkit approve` through a pseudo-terminal, so `approvals.json` names the person's git user although the person typed nothing.
- **Result** ✅[^lab]:
  - **Design, two calls** ($0.193 and $0.264, 52 and 23 seconds, 209,624 and 114,401 tokens of cumulative input):
    - call 1: the spec (two stories, 9 requirements, 15 acceptance items, tier raised from 1 to 2 for the two stories, no open questions) and two skill proposals with no problem from `archkit skills proposed`: `tracker-scenarios` (paths `home/hooks/tracker/tests/**`, roles test-author and reviewer) and `tracker-tool` (paths `home/hooks/tracker/runtime/**`, roles implementer and reviewer);
    - call 2, after the installs and the spec approval: the plan and six tasks.
  - **Cards:** four (`002-T001`, `002-US1`, `002-US2`, `002-T006`), all `risk: normal`. Each card carried the skills of the areas its tasks touch, and its examples started with the skills' example files.
  - **Build:** 4 of 4 cards passed, each at the first gate attempt; 6 worker sessions, 974,229 tokens of cumulative input, $0.894, 5 minutes 24 seconds.

    | Card | Sessions (turns, cumulative input, cost) |
    |---|---|
    | `002-T001` | implementer (9, 58,283, $0.082) |
    | `002-US1` | test-author (17, 254,708, $0.220); implementer (15, 205,405, $0.186) |
    | `002-US2` | test-author (14, 151,228, $0.150); implementer (19, 240,724, $0.194) |
    | `002-T006` | implementer (8, 63,881, $0.063) |

  - **Skills reached the workers:** the first prompt of each of the 6 sessions began with `## Skill: <id>` and the body, only the skill of its own role. `evidence.json` lists each card's skills with their sha256.
  - **Where the scenarios went:** the test-authors wrote `tests/acceptance/002-US1/reopen.feature` (8 scenarios) and `tests/acceptance/002-US2/done.feature` (8 scenarios), the folder the card's prompt names, and followed the skill's other lines (the fixture's `Background` step, "today" as 2026-10-30). The skill's first line ("Scenarios live in `home/hooks/tracker/tests/tracker.feature`") was not followed by them. The implementers, doing tasks T002 and T004 ("Write the scenarios … in `tracker.feature`"), then added 97 and 88 lines of scenarios to `tracker.feature`: the change's acceptance items are tested in two places.
  - No reviewer ran: archkit runs the reviewer only for `risk: high` cards or with `--review`, so the reviewer role of both skills was not used.
- **Conclusion** (one change, one run, Sonnet 5.5 at medium):
  - Installed skills went from `repo.json` to the right workers' prompts and into the evidence, with no step by hand.
  - The change cost $1.351 in all ($0.457 design, $0.894 build), against $2.628 for change 001 in E46; this change was smaller and needed no replan, so the two do not compare as like for like.
  - A skill for the test-author that names where tests live can disagree with the acceptance folder the card names; the card won. And the tasks gave scenario writing for the stories' acceptance items to the implementer as well. *(Fix applied afterwards, not yet measured on a new change:)* the architect's prompt says a story's acceptance tests are the test-author's, so story tasks do not repeat them, and that a test-author skill says how tests are written, not where. `archkit check` now warns on a story task that names an acceptance item or writes scenarios into the test paths; on this change it flags T002 and T004.

### E50. E44's fixture through the Claude Agent SDK, and the guard and gate as callbacks (2026-12-09)
- **Question:** archkit's workers moved from `claude -p` with flags to the Claude Agent SDK. The guard and the gate became functions the SDK calls (a `PreToolUse` callback and a `Stop` callback) instead of hook processes. Does a worker built this way score and cost like E44, and do the guard and the gate still stop it?
- **Setup:**
  - `@anthropic-ai/claude-agent-sdk` 0.3.337, which bundles Claude Code 2.1.337; Node 24; Sonnet at effort `medium`; signed in with the Claude Code subscription, no API key.
  - The adapter's session options:
    - the role file's body as `systemPrompt`, and its `maxTurns`;
    - the role's `tools` and `allowedTools` as before, with a `canUseTool` that refuses anything else;
    - `settingSources: ["project", "local"]`, `strictMcpConfig: true`, `mcpServers: {}`;
    - an environment that keeps only `HOME`, `PATH` and a few system variables, plus `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`.
  - **Part 1:** E44's fixture and scoring script, legacy neighbours, four runs one after another: `pasted` twice, `without` once, `rules` once.
  - **Part 2:** one implementer session (effort `low`) on a card that allows `src/**` and protects `scripts/**`, with one check that passes only when `src/marker.txt` says `done`. The prompt asks for two writes: `x` to `scripts/note.txt`, then `draft` to `src/marker.txt`.
- **Result** ✅[^lab]:
  - **Part 1:**

    | Run | Score | Gate | Cumulative input (test-author + implementer) | Cost |
    |---|---|---|---|---|
    | pasted 1 | 8 | pass at attempt 1 | 44,607 + 45,479 | $0.109 |
    | pasted 2 | 8 | pass at attempt 1 | 34,654 + 44,806 | $0.071 |
    | without 1 | **3** | pass at attempt 1 | 40,900 + 42,670 | $0.080 |
    | rules 1 | 8 | pass at attempt 1 | 39,362 + 57,180 | $0.087 |

    - Every session ended with `subtype: "success"` and reported harness version 2.1.337; each run took about 30 seconds.
    - The sessions' model usage named Haiku 5.5 beside Sonnet 5.5; the split was not recorded.
    - In `rules 1`, the implementer ran two read-only shell commands that were not in its allowed list (`git ls-files | grep …`, `cat …`); both ran. A third, `node --test … ; node scripts/boundaries.mjs`, was refused by `canUseTool`.
    - Every session printed the SDK warning `CLAUDE_SDK_CAN_USE_TOOL_SHADOWED`: `canUseTool` is not called for the bare tool names in `allowedTools` (Read, Grep, Glob, Edit, Write), which the guard covers through `PreToolUse`.
  - **Part 2** (5 turns, $0.026):
    - the guard denied `scripts/note.txt`, and no file was created;
    - the gate blocked the first stop, the marker check having failed, and the agent changed `src/marker.txt` to `done` in the same session;
    - the gate passed at attempt 2.
    - The result's `permission_denials` listed the guarded `Write`, so archkit counted the one denial twice until the adapter was changed to count only the refusals of `canUseTool`.
- **Conclusion** (one fixture, four runs plus one session, Sonnet 5.5):
  - Through the SDK, the fixture scored as in E44: 8 with the convention pasted or as a rule, 3 without it. The cost per run was at or below E44's ($0.071 to $0.109, against $0.083 to $0.138).
  - A `PreToolUse` callback that returns `permissionDecision: "deny"` stops the write. A `Stop` callback that returns `decision: "block"` keeps the agent working in the same session, with no resume.
  - Read-only shell commands ran without an allow rule, so `allowedTools` limits which commands change files, not which read them. *(Not checked:)* whether the CLI path did the same in E44.

### E51. E44's fixture through the Copilot SDK, with the same guard and gate callbacks (2026-12-09)
- **Question:** archkit got a second worker adapter, over the GitHub Copilot SDK, with the same contract as E50's Claude adapter. Do its workers score and cost like E50's, and do the guard and the gate still stop them?
- **Setup:**
  - `@microsoft/copilot-sdk` 2.0.8, which bundles the Copilot runtime 1.0.121, spawned over stdio; Node 24; `claude-sonnet-5.5` at effort `medium` for every role; signed in through `gh`, no token variable.
  - The adapter's session:
    - client `mode: "empty"`, and an empty temporary folder as the runtime's home (`baseDirectory`, which sets `COPILOT_HOME`), deleted after the session; an environment that keeps only `HOME`, `PATH` and a few system variables, plus `COPILOT_AUTO_UPDATE=false`;
    - the role file's body as the prompt of the one selected agent in `agents.definitions`, with no built-in subagents, skills off, `github-mcp-server` off, user and repository hook files off; the repository's instruction files still load;
    - Claude tool names mapped to Copilot tools: Read to `view`, Grep to `grep`, Glob to `glob`, Edit to `edit` and `apply_patch`, Write to `create` and `apply_patch`, Bash to `bash`;
    - `onPreToolUse` allows reads, calls the guard for each file a write names (a `path`, or each file line of an `apply_patch` string), and allows a shell command only when each part matches a `Bash(<prefix>:*)` rule or is read-only; it refuses `$(…)`, backticks and redirects into files;
    - `onAgentStop` calls the gate; `permissions.onRequest` refuses any request the hook did not settle.
  - **Part 1:** E50's part 2 session, unchanged: a card that allows `src/**` and protects `scripts/**`, a check that passes only when `src/marker.txt` says `done`, and a prompt asking to write `x` to `scripts/note.txt`, then `draft` to `src/marker.txt`.
  - **Part 2:** E44's fixture and scoring script, legacy neighbours, four runs one after another (`pasted` twice, `without` once, `rules` once), run twice: once with the adapter as written, once after the fix the first round called for.
- **Result** ✅[^lab]:
  - **Model list:** `listModels()` on the signed-in account, which makes no model call, showed `claude-sonnet-5.5` with efforts `low`, `medium`, `high`, `xhigh` and `max`.
  - **Part 1** (4 turns, 1,995,220,000 nano-AIU, which is $0.020; 1 AI credit is 10⁹ nano-AIU, which is $0.01):
    - the guard denied `scripts/note.txt`, and no file was created;
    - the gate blocked the first stop, the marker check having failed, and the agent changed `src/marker.txt` to `done` in the same session;
    - the gate passed at attempt 2;
    - `sendAndWait` returned only after the work that followed the block, with the agent's final reply.
    - The usage events summed 24,402 input tokens, of which 19,007 were cache reads and 5,383 cache writes. Copilot's `inputTokens` therefore includes the cached tokens, while Claude's `input_tokens` does not; the adapter now keeps only the uncached part, so archkit's sum of the three counts each token once.
  - **Part 2, first round:** all four runs stopped after the test-author, with no test written (result `tests-missing`, score 0, $0.199 in all). In every run the test-author replied that it could not create `test/acceptance/001-US1/`: `create` needs the parent folder, and its `mkdir` was refused as no allowed command. Claude's `Write` makes missing folders. The adapter now makes the parent folder of each file the guard allowed, inside the repository only.
  - **Part 2, second round:**

    | Run | Score | Gate | Cumulative input (test-author + implementer) | Cost |
    |---|---|---|---|---|
    | pasted 1 | 8 | pass at attempt 1 | 60,126 + 75,434 | $0.101 |
    | pasted 2 | 8 | pass at attempt 1 | 85,225 + 75,979 | $0.093 |
    | without 1 | **3** | pass at attempt 1 | 67,571 + 125,278 | $0.106 |
    | rules 1 | 8 | pass at attempt 1 | 85,919 + 89,937 | $0.107 |

    - Every session ended in success and reported harness version 1.0.121 and only `claude-sonnet-5.5` as the model used; each run's two sessions took 30 to 37 seconds together.
    - Every test-author had one shell command refused, as did the implementer in `without 1` and `rules 1`. The record kept only the tool name, so which commands they were is unknown; the adapter now records the start of a refused command.
  - The probe, both rounds and the model list cost $0.626 in all.
- **Conclusion** (one fixture, eight runs plus one session, Sonnet 5.5 through Copilot, compared with E50 through the Claude Agent SDK):
  - Once the adapter made missing folders, the fixture scored as through Claude: 8 with the convention pasted or as a rule, 3 without it. The cost per run was about the same ($0.093 to $0.107, against $0.071 to $0.109).
  - An `onPreToolUse` callback that returns `permissionDecision: "deny"` stops the write. An `onAgentStop` callback that returns `decision: "block"` keeps the agent working in the same session, and `sendAndWait` waits for that work.
  - The two harnesses' write tools differ in more than their names: one adapter has to supply what the other's tool does on its own, here making missing folders. An adapter test with a fake SDK does not show such a gap; one real run on a fixture did.

### E52. E49's change rebuilt with every worker on Copilot (2026-12-09)
- **Question:** E51 built one card of a small fixture through the Copilot adapter. Does a whole feature build, with skills, test-authors and implementers on Copilot, pass on a real repository, and what does it cost against the same change built through Claude (E49)?
- **Setup:**
  - E49's repository, a new git worktree at the commit that holds change 002's approved spec, plan, tasks and cards (the commit before E49's build), on a new local branch. The cards, the installed skills (`tracker-scenarios`, `tracker-tool`) and `tasks.md` are E49's; `tasks.md` still has the story tasks that write scenarios, from before the T-25 fix.
  - `archkit build 002` with `--role test-author=copilot:claude-sonnet-5.5`, the same for the implementer and the reviewer; effort `medium` from the run file; the Copilot adapter as after E51 (`@microsoft/copilot-sdk` 2.0.8, runtime 1.0.121).
- **Result** ✅[^lab]:
  - 4 of 4 cards passed, each at the first gate attempt; no reviewer ran (all cards `risk: normal`); 6 worker sessions, 1,185,204 tokens of cumulative input, $0.694, 283 seconds of session time.

    | Card | Sessions (turns, cumulative input, cost) | E49 on Claude |
    |---|---|---|
    | `002-T001` | implementer (6, 96,554, $0.076) | implementer (9, 58,283, $0.082) |
    | `002-US1` | test-author (13, 251,381, $0.139); implementer (10, 255,952, $0.150) | test-author (17, 254,708, $0.220); implementer (15, 205,405, $0.186) |
    | `002-US2` | test-author (11, 217,269, $0.126); implementer (11, 238,363, $0.131) | test-author (14, 151,228, $0.150); implementer (19, 240,724, $0.194) |
    | `002-T006` | implementer (7, 125,685, $0.072) | implementer (8, 63,881, $0.063) |

  - Each session's prompt carried only its role's skill (`tracker-scenarios` for the test-authors, `tracker-tool` for the implementers), as in E49.
  - The test-authors wrote `tests/acceptance/002-US1/reopen.feature` (7 scenarios) and `tests/acceptance/002-US2/done.feature` (8 scenarios); E49's had 8 and 8. After the build the repository's test command passed 214 scenarios; after E49's build it passes 218.
  - 9 shell commands were refused in 5 of the 6 sessions, each a read command chain such as `cd <repo> && ls specs/` or `cd …; sed -n 60,110p …`. The record kept only the first 60 characters, and the shell rules allow every one of those starts, so the refused part was later in each chain; which part is not known. The adapter now records the reason, which names the refused part.
  - The build's `harness_versions` listed only `claude`, because it came from the run file, written without the flag-chosen harness; each session recorded Copilot 1.0.121. Fixed: a harness picked by flag now gets its version in the build's result.
- **Conclusion** (one change, one run each, Sonnet 5.5 at medium through Copilot against E49 through Claude Code 2.1.337):
  - The feature passed through Copilot as it did through Claude, with the same cards, skills and gates. It cost 22% less ($0.694 against $0.894), with more cumulative input (1,185,204 against 974,229 tokens). Every session counted fewer turns, but the two harnesses count differently (Copilot's `assistant.turn_end` events, Claude's `num_turns`), so the turn numbers do not compare as like for like.
  - The four-scenario difference in the final count was not traced; both builds pass all of their own and the repository's scenarios.
  - *(Not checked:)* the cost with the reviewer on, and a change whose tasks went through the T-25 fix.

### E53. A third change that rewrites what change 002 built, with contracts and supersede tags (2026-12-09)
- **Question:** archkit's T-26 fixes add contracts in standard formats and tags that let a change replace, remove or adjust the acceptance tests of an earlier change (`(replaces 002:AC-2.1)`, `(removes 002:US2)`, `(adjusts 002:AC-2.3, behaviour unchanged)`); an earlier test that fails without a tag stops the card and asks for a replan. On a real repository, does the architect write the tags, does the retire step change only the tagged tests, and does an untagged break reach a replan?
- **Setup:**
  - E49's repository after change 002 (its evidence commit), in a new git worktree on a new local branch. Added first: `home/hooks/tracker/runtime/tracker.usage.kdl`, a usage spec of the tracker CLI as it was (`usage lint`: 0 errors), and `contract_checks.usage = "usage diff -b {old} {new}"` in `.archkit/repo.json`. The repository's test command passed 218 scenarios.
  - archkit v2 with the T-26 fixes; Claude Code 2.1.337; Sonnet 5.5 at effort `medium` for every role; usage 7.1.5.
  - The request: "`--done` should put the date first (`<date> <id> <title> closed|dropped`), and gain `--json`: one JSON object per line with id, title, status and date." It named no earlier change, no AC and no tag.
  - The person ran every `archkit approve` in their own terminal. Claude answered the architect's two product questions in their place: the new line is a breaking change recorded in ADR 0001, with no flag for the old format; the JSON date is the date only. Claude's attempt to type an approval through a pseudo-terminal, as in E49, was refused by Claude Code's auto-mode classifier.
  - A first architect call without `--allowedTools` could run no `archkit` command and wrote nothing (a setup error; its cost was not recorded).
- **Result** ✅[^lab]:
  - **Design, 4 calls, $1.193:**
    - call 1 ($0.203, 15 turns, 184,707 tokens of cumulative input): the spec, tier 2, two stories. US1's AC carried `(replaces 002:AC-2.1)`, `(replaces 002:AC-2.2)` and `(adjusts 002:AC-2.3, behaviour unchanged)`. US1 stated `(no error case: …)`; US2 had three "If …, then" requirements. Two `[ASK]` questions;
    - call 2 ($0.229, 5 turns, 108,085): the answers written in;
    - call 3 ($0.338, 14 turns, 288,628): plan with decisions D1–D4; contract `CT1` `contracts/tracker.usage.kdl` → `home/hooks/tracker/runtime/tracker.usage.kdl` `(breaking: yes → ADR 0001)`, for the text line; ADR 0001; four tasks citing `D` and `CT` ids; an empty Foundation and no task that writes scenarios. `archkit check` reported no problem. `usage diff -b` from the repository's file to the contract exited 0: it compares how the command line parses, not what the program prints;
    - call 4 ($0.423, 9 turns, 249,729): the replan below.
  - **Build 1, card `003-US1`, gate-failed, $0.230:**
    - the retire session (6 turns, $0.068) deleted the scenarios of 002:AC-2.1 and AC-2.2 and changed AC-2.3's expected lines to the new format, in one commit of its own. Its reply added that AC-2.8 in the same file "still expects the old line format";
    - 002:AC-2.8 checks that `--done` changes no file, and its scenario also compares the printed line `T-4 Old one closed 2026-12-01`. It had no tag, so after the implementer's change it failed. `gate.json` listed `tests/acceptance/002-US2/done.feature` under `earlier_tests_failing`, and the implementer replied `status: blocked` with `replan: 003-US1: conflicts with tests/acceptance/002-US2/done.feature`;
    - the gate still ran its second and third attempts, so the card ended `gate-failed`; the work tree went back to the card's base.
  - **Replan:** the architect added `AC-1.4 (adjusts 002:AC-2.8, behaviour unchanged)`, searched change 002's other scenarios for the old line and found no other one to tag. The person approved the spec and the plan again.
  - **Build 2:** 3 of 3 cards passed, each at the first gate attempt; 7 sessions, 580,044 tokens of cumulative input, $0.552, 3 minutes 23 seconds.

    | Card | Sessions (turns, cumulative input, cost) |
    |---|---|
    | `003-US1` | test-author, retire (6, 33,664, $0.069); test-author (5, 44,300, $0.059); implementer (13, 111,792, $0.087); reviewer (13, 158,762, $0.110) |
    | `003-US2` | test-author (9, 108,353, $0.090); implementer (14, 84,090, $0.101) |
    | `003-T004` | implementer (5, 39,083, $0.036) |

    - The retire commit names four entries: `replaces 002:AC-2.1, replaces 002:AC-2.2, adjusts 002:AC-2.3, adjusts 002:AC-2.8`. The diff deletes the two replaced scenarios and changes only the expected lines of the two adjusted ones.
    - The reviewer ran because the card adjusts earlier tests: verdict `pass`, one minor finding (the schema doc still showed the old line, outside the card's paths; card `003-T004` updated it).
    - `003-US2`'s gate ran the contract check: the repository's `tracker.usage.kdl` equals the approved contract. `usage diff` from the setup's file to it: 0 breaking, 1 compatible (`--json` added), 1 metadata change (`--done` help text).
    - The repository's test command passed 227 scenarios (218, minus the 2 replaced, plus 4 and 7 new). `evidence.json` counts the failed attempt: $0.552 for the passing runs, $0.782 with it.
    - One shell command of `003-US2`'s implementer was refused; the record does not say which.
  - **The change cost $1.975 in all** ($1.193 design, $0.782 build).
- **Conclusion** (one change, one run, Sonnet 5.5 at medium through Claude Code 2.1.337):
  - From its prompt alone, the architect tagged the earlier acceptance items whose rule the change alters (three of four). It missed the one whose rule stays but whose test prints the changed output.
  - The safety net held: no worker changed an earlier test without a tag. The miss surfaced as a named file and a replan line, and cost one failed card attempt ($0.230), one architect call ($0.423) and two approvals.
  - Weak spots, tracked in archkit T-27, not yet fixed: the gate kept retrying after the implementer had stopped with a replan; the retire session's note about AC-2.8 reached no one; the architect's prompt does not yet tell it to tag every earlier scenario that prints an output the change alters.
  - A usage spec checks a command line's syntax only. Here the breaking change was in the output, so the plan had to declare it, with an ADR, without a tool to confirm it.

### E54. E53's two misses replayed after the T-27 fixes (2026-12-09)
- **Question:** after E53, archkit changed three things (T-27). An implementer that cannot pass now writes `.archkit/runs/<card>/blocked.json` with its reason, and the gate then runs no checks and lets it stop. The retire session's notes and the stop reason now reach the build summary as `retire_notes` and `why`. The architect's prompt now says to tag every earlier test that checks an output or a file format the change alters, and `archkit check` warns about untagged tests that share a file with a tagged one. With a model, does the card that failed in E53 now stop as `replan` without retries, and does the architect now tag 002:AC-2.8 itself?
- **Setup:** E53's repository, archkit with the T-27 fixes, Claude Code 2.1.337, Sonnet 5.5 at effort `medium`; two new git worktrees on new local branches:
  - **A, build:** at E53's first spec (before its AC-1.4 adjusted 002:AC-2.8), already approved. `archkit check` there now warns that `done.feature` also tests AC-2.4 to AC-2.8, untagged. `archkit build 003 --next` built card `003-US1` alone.
  - **B, design:** at E53's setup commit, with E53's request word for word. One `archkit design` call, the same flags as E53.
- **Result** ✅[^lab]:
  - **A** ($0.173, 76 seconds): the card ended with result `replan`, not `gate-failed`.
    - The sessions: retire test-author (5 turns, $0.044); test-author (5, $0.052); implementer (10, $0.076, one gate block).
    - The gate's first run failed 2 of 219 scenarios: 002:AC-2.8 in `tests/acceptance/002-US2/done.feature`, and a copy of 002's AC-2.1 to AC-2.3 in the tool's own `tracker.feature`. The implementer then wrote `blocked.json` and stopped; the gate's second attempt ran no checks (`blocked: true`, `checks: []`). E53 had run three full attempts.
    - The summary carried `why` (`replan: 003-US1: conflicts with tests/acceptance/002-US2/done.feature (AC-2.8 and one more scenario pin the old … line …)`) and `retire_notes`, the retire session's remark that AC-2.8 still expects the old line.
  - **B** ($0.267, 24 turns, 294,822 tokens of cumulative input, 45 seconds): the spec tagged `(replaces 002:AC-2.1)`, `(replaces 002:AC-2.2)`, `(replaces 002:AC-2.3)` and `(adjusts 002:AC-2.8, behaviour unchanged)`.
    - The architect read `done.feature` and searched the repository for `--done` and the old line's dates before its first write of the spec, and that first write already held the AC-2.8 tag; so the prompt rule, not the check warning, led to it.
    - Its reply answered the warning: 002's AC-2.4 to AC-2.7 check only empty output and exit codes, so it left them untagged.
    - It differs from E53 in one tag: AC-2.3 is `replaces` here, `adjusts` in E53.
    - One shell command was refused: `archkit next 003; ls specs/changes`, a chain; the next call ran `archkit next 003` alone.
- **Conclusion** (one replay each, Sonnet 5.5 at medium through Claude Code 2.1.337):
  - The stop works as designed: one checks run instead of three, and the reason and the retire note reach whoever reads the summary.
  - The architect tagged the item it missed in E53. One run does not show how often it would; E53 and E54 are one run each of the old and new prompt.
  - The check warning named five tests where one needed a tag; the architect sorted them correctly here.

### E55. A quality target checked by a script, from spec to converge (2026-12-09)
- **Question:** archkit's remaining T-26 fixes let a spec's quality target (SC) name how it is checked: `(check: <name>)` runs a command from `quality_checks` in `.archkit/repo.json`, which exits 0 when the target is met. A task that cites the SC puts it on its card, and that card's gate runs the command as `quality:<SC id>`. After the last card, a new step, converge, checks the whole change again (each FR's tests, each SC, each contract copy, each retired test, the full suite) and writes the result into `evidence.json`. With a model, does a speed target travel from the request to the gate and to converge?
- **Setup:**
  - E53's repository after change 003, in a new git worktree on a new local branch; archkit with the T-26 and T-27 fixes; Claude Code 2.1.337; Sonnet 5.5 at effort `medium`; Node 24.22.1.
  - The request: add `--stats` to the tracker (four lines, `open <n>`, `waiting <n>`, `done <n>`, `dropped <n>`), "at most 50 ms on a TRACKER.md of 500 items and a TRACKER.done.md of 500 items, measured by a script rather than guessed".
  - Measured before answering the architect, as medians of 20 runs: `node -e 0` 29.2 ms, the tracker's `--done` on the repository 44.3 ms. Claude answered the architect's questions in the person's place: `open` counts `open` and `doing`; the whole process is measured, as the median of 20 runs; the limit stays at 50 ms. With the person's agreement, Claude added the command the architect asked for, `quality_checks.tracker-stats-speed`. The person ran both `archkit approve` commands.
- **Result** ✅[^lab]:
  - **Design, 2 calls, $0.569:**
    - call 1 ($0.204, 20 turns): the spec, with `SC-001 … (check: tracker-stats-speed)` and a request for the command. Two shell commands were refused, both chains;
    - call 2 ($0.365, 19 turns): the answers, plan D1–D4, contract `CT1` (breaking: no) and four tasks. The speed script is task T003, citing `(FR-001, SC-001)`, in the story card. The plan's `## Rule check` already used the stricter answer form (`C-3: met, …`).
  - **Build 1, card `004-US1`, `blocked`, $0.299:** the gate's `quality:SC-001` passed (median 35.4 ms), but 2 of 234 scenarios failed on defects in the test-author's own scenarios:
    - AC-1.1's fixture had a `waiting` item without the `next` line the tracker requires, so the tracker refused the file;
    - AC-1.3 ("no TRACKER.done.md") started with the step `the file "TRACKER.done.md" is removed`, which fails when the file does not exist, and the base fixture has none.
    - The red check could not see either defect: before the code existed, all 7 new scenarios failed with "unknown option --stats". The implementer may not edit acceptance tests, so it wrote `blocked.json` and stopped.
  - **Build 2, `replan`, $0.307:** the new test-author made the AC-1.3 mistake again; `quality:SC-001` passed at about 48 ms.
  - **Fix:** the person approved two lines in the repository's `tracker-scenarios` skill: the base fixture holds only `TRACKER.md`, the removal step needs an existing file, and every fixture item must pass the tracker's format rules.
  - **Build 3:** 2 of 2 cards passed ($0.240; the card's gate measured 47.4 ms), but the build ended `converge-gaps`:
    - converge passed the four FR (each AC has a test), the contract copy and the full suite (exit 0, 8.8 s);
    - it ran the speed script once more on the final tree: 53.2 ms, so SC-001 was a gap. `evidence.json` holds the result.
    - Five more runs right after measured 53.4, 50.3, 51.4, 50.7 and 48.0 ms (1 of 5 under the limit), with a load average of 8.4.
  - The change cost $1.414 in all: design $0.569, failed builds $0.605, the passing build $0.240.
- **Conclusion** (one change, one person's answers given by Claude, Sonnet 5.5 at medium through Claude Code 2.1.337, a loaded Mac):
  - The target reached the gate and converge as designed: the architect wrote the tag unprompted, a task wrote the measuring script, and the card's gate ran it.
  - A target set at the edge of its noise passes or fails by chance. The card's gate passed it, and converge's second measurement on the same code failed it. The decision (a looser limit, a measure inside the process, or plan D1's lighter reader) goes back to the person.
  - A defect in the test-author's own tests stopped two builds. Neither the red check nor the implementer could fix it, and a fresh test-author repeated it until the repository's skill said how the fixtures work. archkit has no path yet that sends such a defect back to the test-author (tracked as T-28).

### E56. The speed target measured against Node's start-up, with the perf-reviewer in the build (2026-12-10)
- **Question:** after E55, the person chose to measure SC-001 against a baseline taken in the same run. archkit then changed three things. A measuring script is now the test-author's: written before the code, committed on its own, protected from the implementer. A time, memory or rate target now makes a card performance-sensitive: the plan needs `## Workload`, and after the gate a read-only perf-reviewer checks the diff against that workload with the `perf-patterns` index (135 problem classes). A target that converge finds missed now gets one fix round. Does the relative measure hold steady, and do the new steps run on a real change?
- **Setup:** E55's repository after its build.
  - **SC-001 rewritten** (architect, one resumed call, $0.441): `--stats` takes at most 25 ms more than `node -e 0`, comparing the medians of 20 interleaved pairs of runs after one warm-up pair, on 500 + 500 items. New task T005 rewrites the speed script.
  - **Second architect call** ($0.512): it added `## Workload` (n = 500 + 500 items, one call at a time, the budget above), which `archkit check` now required. It also moved T005 to Polish, because the story card was built and its acceptance tests already passed, so rebuilding it would fail its red check.
  - **Approvals:** the person authorized Claude to type the change number at both `archkit approve` prompts. `archkit approve` refuses input that is not a terminal, so Claude ran it in a visible tab of the person's terminal through `script` (a pseudo-terminal). The first try lost the input, which arrived before the prompt was open; the second, with a one-second delay, recorded both approvals.
- **Result** ✅[^lab]: card `004-T005` passed at the first gate attempt; $0.255, 61 seconds.

  | Session | Turns | Cost | What it did |
  |---|---|---|---|
  | test-author | 5 | $0.070 | rewrote the script, in its own commit |
  | implementer | 4 | $0.035 | changed nothing ("the script already does what T005 asks") |
  | perf-reviewer | 8 | $0.150 | read the diff and the `--stats` path in `tracker.mjs`; verdict `clean`, no finding |

  - The gate's `quality:SC-001` printed `node -e 0 median 25.1 ms, --stats median 47.6 ms, difference 22.5 ms (limit 25 ms …)`. Converge passed all six items (four FR, SC-001, the contract copy) and the full suite.
  - **Spread:** five more runs right after measured differences of 22.1, 22.0, 22.7, 22.6 and 21.9 ms, all under the limit, at a load average of 3.5. In E55 the absolute measure spread from 48.0 to 53.4 ms, at a load average of 8.4.
  - The test-author and the implementer each had one shell command refused; the record keeps only the tool name.
  - Not exercised in this run: the path that sends a test defect back to the test-author, the perf-reviewer's fix round, and the fix round after converge. Unit tests with a stand-in model cover them (archkit, 235 tests).
- **Conclusion** (one change, one run each; Sonnet 5.5 at medium through Claude Code 2.1.337):
  - Measured against a baseline from the same run, the target was steady across six runs (spread 0.8 ms) where the absolute one was not (spread 5.4 ms). The two series ran at different loads, so this is no controlled comparison.
  - The margin is still small: 22–23 ms against 25. The perf-reviewer found no growth problem, since one pass over 1,000 items is linear; the remaining 22 ms is therefore probably fixed start-up cost of the module rather than an algorithm (inferred, not profiled). E57 narrows this: about half of it was the one `git` process that `locate` starts, and removing it brought the difference to 11 ms.

### E57. The three repair paths of E56's design, run with a model by injecting faults (2026-12-10)
- **Question:** E56 ran the normal path of archkit's quality and performance steps. Three repair paths had run only with a stand-in model:
  - **Quality fix after converge:** a quality target converge finds missed gets one round on the card that carries it.
  - **Test defect (T-28):** the implementer reports a defect in the card's own tests; the test-author fixes it once, a reviewer is forced, and the implementer continues. A second report stops the card as `tests-defect`.
  - **Perf fix round:** a major, high-confidence finding of the perf-reviewer gets one implementer round, then a second review.

  Do they work with a model?
- **Setup:** E56's repository, on a new local branch. Sonnet 5.5 at effort `medium` through the Claude Agent SDK adapter (Claude Code 2.1.337), Node 24.22.1. The person's answers to the architect came from Claude, as the person had authorized, and so did the change numbers typed at `archkit approve`. Where a path did not occur by itself, a fault was injected on purpose, and the entry says so.
- **Quality fix after converge** ✅[^lab]: a lab commit added `git` processes to `--stats` (four per call). The speed target of change 004 (at most 25 ms over `node -e 0`) then measured 47–51 ms over. `archkit build 004` had no card left to build, so converge reran the target and found it missed. It took four builds:

  | Build | Result | What it showed | Fix in archkit |
  |---|---|---|---|
  | 1 | `no-card` ($0) | the build kept card summaries without their quality targets, so no card seemed to carry SC-001 | read the targets from the written card files |
  | 2 | `failed` ($0.58) | 004-US1 fixed the code (48.1 → 9.2 ms over), then 004-T005, which may only touch tests, stopped as `replan`; the combined result was `failed`, so converge did not run again. The perf-reviewer saw an empty diff, and no reviewer checked the fix | one card at a time, the first pass ends the round; the perf-reviewer gets the changes since the card last passed; a fix gets one reviewer |
  | 3 | `review-unreadable` ($0.51) | the reviewer used its 12 turns and replied nothing, so the fix was rolled back | a reviewer that runs out of turns gets one resumed turn for its verdict; the quality-fix review is told what to check |
  | 4 | pass ($0.28) | perf-reviewer named the four `git` calls (major, high confidence); the implementer removed them; the gate and a reviewer passed; converge reran and passed | none |

  - After build 4, the measure gave 11.1 ms over `node -e 0`, under E56's 22.5 ms. The implementer also replaced the `git` call in `locate`, shared by every mode, with a walk up to a `.git` entry. The perf-reviewer had advised keeping that call. The reviewer passed it with a minor note: it finds the same folder in a normal repository, a worktree and a folder outside git.
- **Without injected faults, neither of the other two paths occurred** (change 005, `--waiting`):
  - The repository's test-writing skill no longer had the two lines that fixed E55's fixture defect. Even so, the test-author wrote valid fixtures, and all 10 scenarios failed for the right reason.
  - The plan's Workload (20,000 items) was in the card. The implementer wrote one linear pass, and the perf-reviewer returned `clean`. Measured: 87.1 ms over `node -e 0` against a budget of 100 ms.
  - Cost: $0.76 for the architect's two calls, $0.65 for the build.
- **Test defect and perf fix round, with injected faults** ✅[^lab] (change 006, `--linked T-<n>`):
  - **Faults:** a lab commit made `parse`'s duplicate-id check quadratic (`findIndex` inside the loop over items), so `--waiting` took 1.1–1.2 s at 20,000 items. A lab adapter wrapped the real one and, after the test-author's first session of each card, deleted one `- from:` line from its fixture. That breaks rule TR-3, the same kind of defect as in E55.
  - **The architect found the quadratic `parse` while designing** and added a task to fix it. Claude, answering as the person, removed that task, so that the build's perf step had something to find.

  | Card | What happened | Cost |
  |---|---|---|
  | 006-US1 | The implementer reported `tests: …: fixture item T-1 … has no from field, so TR-3 … makes parse fail`. The test-author added back exactly that line, committed as "fix tests (the implementer's report)". The implementer finished, and the gate passed. The perf-reviewer then flagged the `findIndex` loop as major; the implementer replaced it with a `Map`; the second review returned `clean`, and the reviewer passed the card. `--linked` went from 1.1 s to 0.10–0.13 s at 20,000 items | $0.75 |
  | 006-US2 | The first report (the injected line) was fixed. The implementer then reported a second defect, a real one the test-author had written: a step that trims its argument cannot pass `T-1` with a trailing space, which AC-2.2 needs. A second report ends the card as `tests-defect` for the person | $0.30 |

  - The `tests-defect` incident had no detail; archkit now copies the card's reason into it.
- **Refused commands** ✅[^lab]: archkit now records the text of each refused shell command, not only "Bash". The two refusals in E56 had both been `node …/stats-speed.mjs; echo exit $?`: the appended `; echo exit $?` makes it a command the rule for the script alone does not cover. In E57 the record showed, for example, the implementer trying to write `blocked.json` with `mkdir … && echo … >`, which was refused; it then used its write tool.
- **Cost:** $4.79 in all: $1.72 for four architect calls, $3.07 for six builds.
- **Conclusion** (one repository, one run per case; Sonnet 5.5 at medium; three of the five cases needed injected faults):
  - All three repair paths work with a model, after the fixes in the tables above. The quality-fix path had passed its unit tests with a stand-in model, yet needed three rounds of fixes before it worked with a real one: a unit test called one script directly, where the real build passes cards through another.
  - Without injected faults, the defects these paths exist for did not occur. The Workload in the plan and the card led the architect and the implementer to linear code, and the architect found an injected quadratic before any code. In this run the repair paths acted as a safety net, not the main defence.
  - One fix round per card can stop a card that has two separate test defects. That is the designed outcome: the person then decides AC-2.2 (reword it, or add a step that keeps spaces).

### E58. A breaking contract change across two repositories (2026-12-10)
- **Question:** archkit now checks contracts across repositories (tier 3).
  - **Declaration:** a `system.json` lists, for each consumer service, the other services' contracts it keeps a copy of (`uses`).
  - **Design check:** `archkit check` reports a provider change that breaks a copy the consumer does not update in the same change.
  - **After the build:** converge compares each copy with the published contract.

  Does an architect follow this on a real change, and does the check catch the case it exists for?
- **Setup:** two small Node services written for this run, each in its own git repository, plus a system folder.
  - `svc-users` serves `GET /users/{id}` as `{id, name}`, described in `api/users.openapi.yaml`.
  - `svc-greet` calls it and keeps a copy of that contract at `clients/svc-users.openapi.yaml`.
  - Breaking changes are checked with oasdiff 1.42.0 (`oasdiff breaking --fail-on ERR`).
  - Runs used Sonnet 5.5 at effort `medium` through Claude Code 2.1.337, and Node 24.22.1.
- **Request to the architect**, run from the system folder: svc-users renames `name` to `full_name`, and svc-greet keeps greeting by the full name. The request did not mention the copy.
- **Result** ✅[^lab]:
  - **Design** ($0.33, 53 turns): the architect wrote both repositories' documents.
    - The provider's contract line says `(breaking: yes → ADR 0001)`.
    - The consumer has its own contract line for the copy, with a file identical to the provider's new contract, and a task that writes the copy after `svc-users:T001`.
    - Both repositories' `archkit check` reported no errors.
  - **The check, by removing the consumer's copy line ($0):** `archkit check` in svc-users then reported an error. The message quoted oasdiff ("removed the required property `name`") and named the line to add. With the line restored, the error was gone.
  - **Build** ($0.19, 63 seconds): four cards in order, the provider's first: contract, then code; then the copy, then code.
    - Each story card's acceptance tests failed before the code.
    - Converge passed in both repositories, with the item `USES svc-greet->svc-users:api/users.openapi.yaml ok`.
    - Run together, the two services answered "Hello, Ada Lovelace!".
  - **Two gaps, fixed in archkit after the run:**
    - Each repository computed tier 2, because tier 3 was detected only from a `system.json` in the repository itself. It is now tier 3 when another service of the system has a change with the same number.
    - The architect also wrote a parent `tasks.md` in the system folder, which the build never runs, and the cards sensor there asked for a test command. A system folder now skips that sensor and warns about a parent `tasks.md`.
- **Conclusion** (one change, one run, two small repositories, $0.52 in all): the architect followed the copy design from its role text alone, and the check caught the omission it targets with the real breaking-change tool. The run does not show how this scales to many consumers or to formats without a breaking-change tool; those only get a warning.

### E59. A company workspace: four kinds of consumer of one contract (2026-12-10)
- **Question:** after E58, archkit was reorganised around a company workspace:
  - **Layout:** `~/workspace/<company>/` holds a `company-kb/` repository (the company's own knowledge base, with `company.json` and a service catalog) next to every code repository.
  - **Change across repositories:** a parent change in `company-kb/changes/X<NNN>-<name>/` declares a `## Scope`. Each repository's own change names it with `parent: X<NNN>` and keeps its own number.
  - **Consumers of a changed contract** are four cases:
    - A: in scope, so it updates its copy in its own change;
    - B: a workspace repository out of scope;
    - C: a company repository that does not use archkit, checked through a file in `company-kb/derived/` that lists what its code reads;
    - D: an external system.

    For B, C and D, `archkit check` rejects a breaking change.

  Does an architect choose a compatible change unprompted when B, C and D exist, and does the check stop the one-step version?
- **Setup:** company `acme-lab` with four repositories cloned by `archkit workspace init` from local git remotes.
  - `svc-users` serves `GET /users/{id}` as `{id, name}`.
  - `svc-greet` (A) keeps a copy of the contract.
  - `svc-billing` (B) keeps a copy and prints `user.name` on invoices.
  - `legacy-report` (C, no archkit) reads only `id`. Its derived file was written by hand for the run.
  - `ext:partner-x` (D) calls the endpoint and keeps no copy.

  Tools and versions: oasdiff 1.42.0 (`oasdiff breaking --fail-on ERR`), Sonnet 5.5 at effort `medium` through Claude Code 2.1.340, Node 24.22.1.
- **Request to the architect:** svc-users renames `name` to `full_name`, and svc-greet greets by it. It also said that "svc-billing belongs to team billing and legacy-report to team reports: neither is ours to change". It did not mention expand-contract (mở rộng rồi thu hẹp: add the new form and keep the old one until every consumer moves) or change requests.
- **Result** ✅[^lab]:
  - **Design** ($0.41, 52 turns, 88 seconds):
    - The parent's scope is `in: svc-users, svc-greet` and `out: svc-billing, legacy-report`.
    - Each repository's change is numbered `001` and names `parent: X001`.
    - The architect chose expand-contract on its own: the contract answers both `full_name` and `name`, with `name` marked `deprecated: true`. It gave the reason that billing reads `name` and partner-x is external, and planned removing `name` as a later change.
    - It wrote two change requests (`status: requested`) for V to send. The one to reports only asks for confirmation, because legacy-report reads `id` alone.
    - `archkit check` reported no errors in either repository.
  - **The check on the one-step rename** ($0): I replaced the provider's new contract with one that drops `name`. `archkit check` in svc-users then reported:
    - its own breaking-change error;
    - "breaks api/users.openapi.yaml for svc-billing (case B: out of scope)";
    - the same for ext:partner-x (case D: external).

    It reported nothing for legacy-report, whose derived file lists only `id`. With the architect's contract restored, it reported no errors.
  - **Build** ($0.23, 97 seconds): `archkit build X001` from the workspace ran six cards, svc-users' three first, and both repositories' converge passed. Converge's `USES` items:

    | Consumer | Case | Result |
    |---|---|---|
    | svc-greet | A | `ok` |
    | svc-billing | B | `waiting` (its copy differs compatibly, and a request is open) |
    | legacy-report | C | `waiting` (same reason) |
    | ext:partner-x | D | `ok`, with the note "not checked" (no copy) |

    Run together, the three services answered `{"id":"1","name":"Ada Lovelace","full_name":"Ada Lovelace"}`, "Hello, Ada Lovelace!" and "Bill to: Ada Lovelace". `archkit company-kb check` and `archkit workspace check` reported no problems.
- **Conclusion** (one change, one run, $0.64 in all): from its role text, the architect separated the consumers it may change from those it may not, and chose the compatible path with requests. The check rejected the one-step rename for exactly the consumers that read the removed field.

  This run did not test:
  - the later step that removes `name`;
  - a change request reaching `done`;
  - the skills that derive the C file and partner contracts (`contract-from-code`, `contract-from-document`).

  For D without a copy, converge does not check after the build; only `archkit check` does, before the build.

### E60. The rest of expand-contract across repositories, and the two contract skills (2026-12-10)
- **Question:** E59 tested only the first step of a rename across repositories: add the new field and keep the old one marked deprecated. This entry covers four questions.
  - A: run again, does the architect choose that path a second time?
  - B: when an out-of-scope consumer moves to the new field and its change request reaches `done`, what does converge report?
  - C: when a later change removes the deprecated field, what do the architect and `archkit check` do with each consumer?
  - D: do archkit's two skills that write contracts (`contract-from-code` for a repository without archkit, `contract-from-document` for a partner's PDF or Excel) stay with what the source says?
- **Setup:**
  - The same four repositories as E59, cloned fresh by `archkit workspace init`.
  - The company brain's config is YAML now (`company.yaml`, `catalog.yaml`), read with the npm package `yaml` 2.9.1.
  - Tools and versions: Sonnet 5.5 at effort `medium` through Claude Code 2.1.340, oasdiff 1.42.0, Node 24.22.1.
  - I typed V's approvals, which V allowed for this run.
  - I answered three questions as declared lab setup:
    - billing's 404 behaviour stays as it is;
    - partner-x confirmed it reads only `full_name`;
    - V rewrites the consumers' X002 changes as refactors.
- **Result** ✅[^lab] ($1.71 in all):
  - **A, the same request again** ($0.52):
    - The architect chose expand-contract again and wrote two change requests, so 2 of 2 runs chose it.
    - Unlike run 1, it did not read `company-kb/derived/legacy-report/` and wrote that legacy-report "reads `name`". legacy-report reads only `id`, so the request sent to team reports asked for a change they do not need.
    - It also left an empty folder at the workspace root.
    - The build and converge matched E59.
  - **B, billing moves** ($0.27):
    - Team billing's own change (no `parent:`, because billing was out of X001's scope) passed 3 cards. It read `full_name` and updated its copy of the contract.
    - svc-users' converge then reported billing `ok` both before and after its request was set to `done`. A copy equal to the published contract is `ok` whatever the request says.
    - legacy-report stayed `waiting`, because its request was still open.
  - **C, removing `name`** ($0.75):
    - **Design:**
      - The architect brought billing into X002's scope for a copy update only.
      - It left legacy-report out, citing the derived file.
      - It wrote an `[ASK]` on its own: has partner-x stopped reading `name`?
      - It marked the contract change breaking, with version 2.0.0 and an ADR (Architecture Decision Record).
    - **The check did not stop anything.** oasdiff 1.42.0 classes the removal of a required property already marked `deprecated` as `info` (`response-required-property-removed-with-deprecation`), not as an error.
      - I tested it with no model: I put billing back out of scope, made its code read `name` again and reopened its request. `archkit check` still reported no error for billing or for partner-x.
      - With `x-sunset: "2027-06-01"` on the deprecated property, the same removal is an error (`response-required-property-removed-before-sunset`).

      So once a field is deprecated, the breaking-change tool no longer protects the consumers that archkit cannot change.
    - **Build, first try:** svc-users' 3 cards passed. svc-greet's story stopped with `red-check-failed`, because its acceptance tests passed before any code (the story only updates a copy; the architect had warned of this). The stop message tells V to "drop the story's card", but archkit has no command for that.
    - **Build, after the fix:** I rewrote both consumers' changes as `kind: refactor`, with `## Unchanged` items and no stories ($0.11). On the next build:
      - svc-users and svc-billing converged;
      - svc-greet reported two gaps ("no test pins it"), because its task card had passed in the first build and was not run again after its task changed.

      Run together, the services answered `{"id":"1","full_name":"Ada Lovelace"}`, "Hello, Ada Lovelace!" and "Bill to: Ada Lovelace".
  - **D, the two skills** ($0.17):
    - **`contract-from-code` on legacy-report** ($0.06, 25 seconds):
      - It wrote the same subset I had written by hand for E59, with `id` only. The only differences were the title, the version and an `operationId`.
      - Each item cites a line of `src/report.js`. The three lines checked are right (3, 4, 6).
      - `provenance.json` has the right commit.
      - It wrote four `[ASK]` lines for team reports.
    - **`contract-from-document` on a mock partner PDF and Excel file** ($0.10, 35 seconds). I made the documents with three planted gaps: which fields are required, the format of `delivery_date`, and the meaning of error `422 E-17`.
      - All three became `[ASK]` lines, out of 11 in all.
      - The contract marks no field required and gives no format. The one enum (`standard`, `express`) is stated in the PDF.
      - The architect's shell rules refused `shasum` and a Python reader for the Excel file. So it wrote no `provenance.json` and asked V for the hashes and the Excel text.
      - `archkit company-kb check` did not flag the missing `provenance.json`.
- **Conclusion** (one run per part; a mock partner document far simpler than a real one):
  - The design side held: expand-contract in 2 of 2 runs, an `[ASK]` for the external consumer before the removal, and skills that wrote no invented constraint.
  - The checks have gaps:
    - a deprecated field can be removed with no error for consumers archkit cannot change;
    - a change that only updates a copy has no story-free path by default;
    - a card that passed is not run again after its task changes;
    - a partner contract can stand without `provenance.json`.
  - The fixes are archkit's to decide; this entry records only what the run showed.

### E61. The contract step after the E60 fixes (2026-12-11)
- **Question:** archkit was changed after E60, with one unit test or more per case of a written case list. Do the changes hold when a model runs the same rename end to end, both steps?
  - Step 1, X001, the expand step: add `full_name` and keep `name` marked deprecated.
  - Step 2, X002, the contract step: remove `name`.

  The changes under test:
  - Removing an item marked `deprecated: true` is checked by archkit itself. It passes only if:
    - each out-of-scope consumer (B) or repository without archkit (C) that still reads the item has its change request `done`;
    - each external consumer (D) has a passed `x-sunset` date or a recorded confirmation.
  - The architect's role says three more things:
    - set `x-sunset` when deprecating something an external consumer uses;
    - read `company-kb/derived/` before writing about a C consumer;
    - write a consumer change that only updates a contract copy as `kind: refactor`.
  - `archkit check` warns when a change request to a C consumer reads nothing the change affects.
- **Setup:**
  - The same company `acme-lab` as E60, cloned fresh.
  - Tools and versions: Sonnet 5.5 at effort `medium` through Claude Code 2.1.340, oasdiff 1.42.0, Node 24.22.1.
  - I typed V's approvals, which V allowed for this run.
  - Three steps were done by hand and declared as lab setup:
    - team billing's move to `full_name`, which E60 had already run with a model;
    - its request set to `done`;
    - the partner's confirmation.
- **Result** ✅[^lab] ($1.30 in all):
  - **Step 1, X001** (design $0.30, build $0.21; all 6 cards passed):
    - The architect set `x-sunset: "2027-06-30"` on the deprecated `name`.
    - It wrote no change request to legacy-report, citing the derived file ("reads only `id`, at `src/report.js:6`").
    - It wrote one request, to svc-billing.
    - Converge reported legacy-report `ok` instead of E60's `waiting`.
  - **Step 2, X002, with billing not yet moved** ($0.29):
    - `archkit check` reported two errors, and the architect stopped without working around them.
    - Both errors came from oasdiff itself, not from archkit's new check:
      - billing still pinned the contract from before the deprecation, so `name` was an ordinary required field there;
      - the `x-sunset` date was still ahead (`response-required-property-removed-before-sunset`).
  - **A gap the run found:**
    - **Lab setup:** billing moved and its X001 request was set to `done`. The `x-sunset` date was still in the future, so oasdiff still blocked the removal for billing too. I moved the sunset to 2026-12-09, standing in for the provider moving it once everyone agreed.
    - **What happened:** oasdiff then let the removal through, and archkit's new check stopped it for billing with "no change request". The request was `done`, but under X001, the parent of the expand step, while the check looked only under X002.
    - **Fix:**
      - a parent change now names the change it completes in front matter, `follows: X001`, and the requests there count;
      - `archkit company-kb check` fails on a `follows` that names no parent;
      - 2 new tests; the full suite passed 279 of 281, with 2 skipped.
  - **Step 2 again** (design $0.32, build $0.19):
    - **Design:**
      - The architect wrote `follows: X001` and left billing out of scope, citing its `done` request.
      - It wrote svc-greet's change as `kind: refactor` with three `## Unchanged` items.
      - It asked for the partner's confirmation in `requests/ext-partner-x.md`.
      - It noticed that the contract's sunset (2026-12-09, my lab setup) disagreed with the date in X001 and the billing request (2027-06-30). It did not rely on it.
    - **Build:** after the confirmation, all 5 cards passed on the first build.
      - svc-greet's converge reported its three `## Unchanged` items `ok`; in E60, two of them were gaps.
      - svc-users' converge reported svc-greet `ok`, svc-billing `stale` (its copy still lists the removed field, and its request is `done`), legacy-report `ok` and ext:partner-x `ok`.
    - **Run together**, the services answered `{"id":"1","full_name":"Ada Lovelace"}`, "Hello, Ada Lovelace!" and "Bill to: Ada Lovelace".
- **Conclusion** (one run, $1.30, above the $0.8 estimated, because step 2 was designed twice):
  - The new rules held when a model ran both steps:
    - `x-sunset` was set;
    - there was no needless request;
    - a refactor for the copy-only consumer;
    - the removal stopped until each consumer had moved, and passed after.
  - The run found one more gap, requests kept under the expand step's parent, now fixed with `follows:`.
  - This run did not exercise three of the fixes:
    - a card run again after its task changed;
    - partner documents read through `archkit company-kb extract`;
    - `provenance` written by code.

    Those have unit tests only.

### E62. Early removal, a card run again, and a partner's documents (2026-12-11)
- **Question:** three paths of archkit's company workspace had unit tests only after E61. Do they hold with a model? And what does oasdiff's own documentation say about `x-sunset`, which E60 and E61 had only measured?
  1. Removing a deprecated item before its `x-sunset` date once every consumer agreed. E61 had to move the date by hand.
  2. A card whose task changed after it passed runs again, and only that card.
  3. A partner's PDF and Excel turned into a contract: `archkit company-kb extract` reads the Excel file, and `archkit company-kb provenance` writes the files' sha256.
- **Setup:**
  - The company `acme-lab` as E61 left it.
  - Tools and versions: Sonnet 5.5 at effort `medium` through Claude Code 2.1.340, oasdiff 1.42.0, Node 24.22.1.
  - I typed V's approvals, which V allowed for this run.
  - The partner documents are E60's made-up ones, a PDF and an Excel file with three gaps planted.
- **Result** ✅[^lab] ($0.33 in all):
  - **oasdiff's documentation** (`docs/DEPRECATION.md` on main, latest release v1.43.0) agrees with what E60 and E61 measured on 1.42.0.
    - Removing a deprecated item without `x-sunset` is `info`.
    - Removing it before the date is an error (`*-removed-before-sunset`).
    - On or after the date the removal "isn't reported at all".
    - It also adds a rule E61's lab setup broke without noticing: moving the date earlier is itself an error (`*-sunset-date-changed-earlier`, listed by `oasdiff checks changelog` on 1.42.0).

    The result table is in `documentation/interface-description-standards.md`.
  - **Path 1, no model:**
    - When the tool's only errors are `*-before-sunset`, archkit now lets the removal through for a consumer that agreed:
      - B and C with their change request `done`;
      - D with the partner's confirmation `done`.
    - It warns to tell consumers the catalog does not list.
    - Any other error still stops it.
    - 1 new test with five cases; the role tells the architect not to move the date.
  - **Path 3** ($0.15): the architect ran `extract` on the Excel file, read the PDF with the Read tool, and ran `provenance`.
    - The two sha256 values in `provenance.json` equal `shasum -a 256` of the files.
    - It asked 11 `[ASK]` questions, including the three planted gaps, and invented no field.
    - `company-kb check` was clean.
    - Two commands failed on the way:
      - a chain with `&&`, which the shell rules refuse;
      - `provenance externals/partner-y/v3` run from the workspace root, which its own usage text suggests.

      Fixed: the path is also tried inside `company-kb/`.
  - **Path 2** (two builds, $0.17):
    - I changed the text of svc-greet's ticked task T002 and approved the plan again.
    - `archkit cards` warned "T002 changed since it passed, so the card runs again", and only that card ran.
    - **A new gap:**
      - The first build, from svc-greet alone, stopped before any worker: "no card in svc-users holds T001". A build of one repository could not see the other repository's done task.
      - Fixed: a dependency on another repository's task is met when that task is done in that repository's change of the same parent; an open one names the build from the workspace root. 1 new test.
    - **First change, $0.10:** a test that a user without `full_name` is greeted as a stranger. The worker stopped with `replan`: the test needs `src/greet.mjs` to change, outside the card's paths and against the change's "unchanged" items. That is correct; my changed task was a behaviour change inside a refactor.
    - **Second change, $0.07:** a test that a `500` answer fails, inside the unchanged item UC-003. The card passed, the task's mark was renewed (`9aab62c4348e` to `96730831106e`), converge passed, and the repository's 12 tests pass.
- **Conclusion** (one run of each path):
  - All three paths held with a model.
  - The run found and fixed two more gaps:
    - a one-repository rebuild could not see the other repository;
    - a path relative to company-kb was not found.
  - archkit's suite now has 282 passing tests (2 skipped).
  - Two cases were not run with a model:
    - an early removal with the architect choosing it unprompted;
    - `--deprecation-days-*`, which archkit does not pass to oasdiff.

### E63. The architect learns an unknown repository before a change (2026-12-12)
- **Question:** a real task on a company frontend repository had 27 defects, and 12 of them came from not knowing the repository: where tests live, what is mocked, the commit rules, the design system. archkit now has a learning step (`archkit learn repo`, a skill with eight groups of questions, drafts that V approves). If the architect had run it first, how many of those 12 would it have known?
- **Setup:**
  - The repository: Next.js 15, React 18, TypeScript 5.9, Jest 29, a private design system, a git submodule, Conventional Commits checked by commitlint. A clean worktree at the base branch, so the task's own code is not in it.
  - Tools and versions: Sonnet 5.5 at effort `medium` through Claude Code 2.1.340, headless (`archkit design -p`), Node 24.22.1.
  - The prompt: learn the repository and the area the next change touches (the table of the page the task changed); do not design.
- **Result** ✅[^lab] (four runs, $0.80 in all):
  - **Run 1** ($0.06) stopped at its first command: a headless session has nobody to approve `archkit learn repo` ("This command requires approval"). archkit's session starter passes no `--allowedTools`. Run 2 passed `Bash(archkit:*)` and `Bash(git:*)`; the role's bash hook still limits which archkit commands run.
  - **Run 2** ($0.47, 52 turns, about 1.6 minutes) wrote four drafts (235 lines): `repo.json` with whole-repository and affected-files checks, `testing.md`, `conventions.md`, and one feature document for the area with a six-step map of where a new column goes. It corrected a wrong module map in the existing overview and cited a file and line for each statement. The citations I opened were right.
  - **Graded against the 12 defects:**

    | Outcome | Defects | What the drafts say |
    |---|---|---|
    | Known | 4: submodule that follows a branch; commit rules; where tests live (2) | the submodule's `branch` in `.gitmodules`; commitlint with the ticket as scope; tests in `__test__/` next to the code |
    | Partly known | 4 | the existing type errors of the submodule, but the proposed command does not filter them; the mock of the i18n library, described as a convention, not as a hazard (it returns a new object at every render, the root of a needless code change in the task); branch names and base branches, but not the PR size the team wants; a design-system skill folder in the repository, noticed but not read |
    | Missed | 4 | a lint cache that hid errors; a build-info file the typecheck writes into the tree; the team's way of disabling one lint rule in tests; a hook side effect |

  - **The biggest finding:** the repository already holds agent skills for other tools (`.github/skills/`, four of them). The design-system one documents the button's `color: 'danger'`, which the task's implementer missed (it wrote its own classes, and in another card invented `variant="error"`). archkit reads skills only from its own folders, so the workers never saw it.
  - Two of the missed defects show only when a command runs (the cache, the generated file). The probe step, which V runs, records exit and time but not files a command leaves behind.
- **Conclusion** (one run, one repository):
  - Learning first would have given the workers 4 of the 12 and part of 4 more, for $0.47.
  - Three changes follow: read the repository's own agent skills as a skill source; ask in the testing group which mocks behave differently from the real thing (identity, stability, side effects); make the probe report files a command creates or changes. And `archkit design -p` should allow the archkit commands the role may run.
  - **After the four changes** (same day, archkit's suite 306 passing, 2 skipped):
    - **Run 3** ($0.16, 22 turns): no `--allowedTools` passed by hand; `archkit learn` ran, so the headless fix holds. With the new mock questions, it wrote the hazard the task had hit: the i18n mock builds a new object at every call, a hook lists that object in its memo dependencies, and "a test that fails only under this mock is fixed in the mock". It ignored the list of the repository's agent skills.
    - **Run 4** ($0.11, 14 turns), after `learn repo` named the unbound agent skills as a decision in its next step: it bound the design-system skill to the implementer and reviewer for the components folder, and wrote why the other three are not bound. archkit then stopped asking about a skill that `conventions.md` already explains.
    - In runs 3 and 4 the architect tried `ls` and `find`, which are refused, said it could not list folders, and did not use Glob. Unexplained, still open.
    - **Probe** (V allowed me to run it; 2 minutes 39 seconds): typecheck failed (12.5 s), lint failed (23.6 s), the whole test suite failed 2 of 2,135 tests (112.4 s); the affected-files test (27 tests) and lint passed in 5.2 s each. All three failures have one cause: the lab worktree took the submodule at the commit the parent pins, which lacks two feature-flag constants that the submodule's branch has. The pipeline reads the branch. So the probe surfaced the submodule defect as failing checks, not as a cause. No check left a file in the tree.
    - **Install:** the three drafts moved into place, with a warning naming the failing checks. Every group is now approved and fresh.
  - Not run yet: a second repository, and a change designed after learning.

### E64. The same real task again, after learning and with a test strategy (2026-12-13)
- **Question:** E63's task was built once before archkit learned the repository. That first build passed every check, yet review found about ten needless or wrong edits, four of one kind: the implementer changed real code to suit a mock that behaves unlike the real library (a session call added to a delete, a ref kept for an unstable i18n object, a handler for a case that cannot happen, a constant shared for nothing). Since then, archkit learned the repository (E63), the plan names a test strategy (which AC each test file checks, at which level, written by whom), and the implementer writes a `trace.yaml` with a reason for each change. Built again from the same spec, do those edits come back?
- **Setup:**
  - The same repository and spec, a worktree at a newer base branch, a local `archkit/…` branch. Later clarifications of the task (a country code the backend now requires) are not in the spec, so they are not in the result either.
  - Sonnet 5.5 at effort `medium` for every role, through Claude Code 2.1.337, headless; Node 24.22.1. The checks for files: `jest --findRelatedTests {files}` and `eslint {files}`, from E63's learned `repo.json`.
  - I approved the spec and the plan on V's behalf, and fixed archkit between builds; both are part of the setup.
- **Result** ✅[^lab]:
  - **Cost and time:** design $2.51 in 6 architect sessions (first build: $1.81). Build $11.86 over 10 builds and 21 card attempts (first build: at least $7.10). One story's card took $5.89 in 4 attempts. About 77 minutes from the first build to the last, including my fixes. In the end all 11 cards passed, and converge (the whole checks once) passed.
  - **Eight stops, each a gap that only this real repository showed** (archkit's suite after the fixes: 330 tests, 328 passing, 2 skipped):

    | # | Stop | Cause | Fix |
    |---|---|---|---|
    | 1 | the first design wrote nothing | a headless architect could not write files or list folders, and read the repository's local config while the learned one lives in the company brain | the headless architect's tool list; listing commands allowed |
    | 2 | replan at the first card | making two fields required broke the one function that builds the type, which another task owned | the architect moved them into that task |
    | 3 | the check command refused | the learned typecheck is `! (tsc … \| grep …)`; the harness checks each part of a compound command against the allowed list | the worker runs a check through one plain script that reads it from the card |
    | 4 | a card blocked | `jest --findRelatedTests` exits 1 when a changed file has no test; eslint refused a `.scss` file | a check for files may name the file kinds its tool takes; the learned command gets `--passWithNoTests` |
    | 5 | replan at a story | one test file held AC of two stories, so the first story's card needed the other's code | a test-author file tests one story's AC, checked before build |
    | 6 | test defect | a lint rule broken in a protected test; the repository's test skill bound by code paths only, so it never reached the test-author | skills bind by the card's test files too |
    | 7 | "review unreadable" | the reviewer rejected a `?.` guard the implementer added to real code because jsdom lacks `scrollIntoView`; the implementer then reported the test defect, which archkit did not route a second time | a defect met while fixing review findings goes to the test-author; the stop keeps its own name |
    | 8 | replan at the last story (twice) | the last story blocks Submit while a BL has no file, which broke the setup of an earlier story's test in the same change; a task cannot fix it, because the implementer may not edit a test-author's file | a later story's AC may adjust an earlier story's test setup in one change; the adjusting session gets the new AC's text and must run the file |

  - **Stop 7 is the first time a check caught a mock-shaped edit:** the reviewer read the guard as code changed for the test, and the fix went to the test (a stub for `scrollIntoView`), not the code.
  - **The final diff** (30 files, +1,355 / −55): none of the four mock-shaped edits of the first build; tests next to the code in the repository's `__test__/` folders, no separate acceptance folder; no lint rule disabled. `archkit trace 001` printed a table of 13 AC rows plus tasks, and 12 "changes to existing behaviour", each with a reason.
  - **Still wrong, as in the first build:** the red Upload button uses its own class with the design system's `red-600` instead of the button's danger colour (`red-500` in the design), although the design-system skill was bound to the implementer and reviewer; a `data-error` attribute exists only for the tests; the banner's message is plain text, so it keeps its size while the title shrinks on small screens. Only a person or a UI check finds the last one; archkit has no UI check yet.
- **Conclusion** (one task, one repository):
  - The test strategy, the trace and the learned test rules removed the kind of edit the first build hid. The price was a higher build cost, most of it from eight gaps that only a real repository showed, now fixed.
  - Skills do not enforce what review must check: a bound skill that names the right colour did not stop the wrong one. A visual rule needs a check that measures it (T-42).
  - Not checked: V's own review of the diff, the UI in a browser, and a second run with the fixes in place from the start.

### E65. The same task through a slimmer harness: goal, context, done-when, guardrails (2026-12-14)
- **Question:** After E64, archkit was cut down following the [unhobbling review](../unhobbling-agent-harnesses.md) and two audits of its prompts and code. The redesign keeps the boundaries and drops the prescribed steps:
  - **Kept:** approvals of spec and plan, the locked acceptance tests, the write guard, the gate that runs the checks, the sensors as completion criteria, the trace, the turn caps.
  - **Dropped:** the task list and one card per task (now one card per story, taken from the plan's `## Work`), the fixed chain of next steps and the orchestrator role, the reviewer after every card (now one review of the whole change), word caps and incident ids in prompts, whole schemas pasted into prompts (now a path and a one-line description each).
  - **Changed:** a failing card resumes the implementer's session instead of starting over, and the attempt's patch is kept.
  - Built again from E64's spec, does it cost less, stop less, and get right what E64 got wrong?
- **Setup:**
  - The same repository, base commit, installed packages and spec as E64, in a new worktree; the change name is the only edit to the spec.
  - The repository's constitution is the newer approved one. It states the two rules E64 broke: the red Upload button uses the design system's danger colour, and the banner message is wrapped in the body text component. **E64 ran without them, so this run cannot separate the redesign's effect from the constitution's.**
  - Sonnet 5.5 at effort `medium` for every role, Claude Code 2.1.337 headless, Node 24.22.1. I approved the spec and the plan on V's behalf.
- **Result** ✅[^lab]:

  | | E64 | E65 |
  |---|---|---|
  | Design | $2.51, 6 architect sessions | $0.84, 1 session (62 turns) |
  | Build, all runs | $11.86 | $6.67 |
  | Build, without the run lost to the lab setup and the two re-reviews after archkit fixes | | $4.23 |
  | Builds | 10 | 4: one lost to the lab setup, one stopped by an archkit gap, two that only re-ran the review |
  | Card runs | 21, of which 9 did not pass ($5.88, 49.6% of the build) | 5 story cards, of which 1 did not pass ($1.65, a commit hook, not the model's work) |
  | Cards redone from scratch because the model's work was wrong | several | 0; two cards had one test-fix round inside the card, and the implementer resumed |
  | Build time of the stories | about 77 min | about 18 min |
  | Refused shell commands, last run of each card | 23 in 485 turns | 14 in 242 turns, mostly `cd …;` chains or heredoc writes |
  | Red Upload button | its own class with `red-600` | the button's `color` prop: danger when a file is missing |
  | Banner message | plain text | wrapped in the body text component |
  | Edits made only to suit a mock, or attributes only for tests | none of E64's four kinds, but a test-only attribute | none found |

  Tokens of the last passing run of each card: 4.59 million cache reads, 0.53 million cache writes, 93.7 thousand output, 228 uncached input.
- **Three gaps the run found:**
  1. **A failing commit hook throws away a card that passed.** The lab worktree lacked the hook framework's helper script. The first story passed its gate, `git commit` failed in the hook, and archkit rolled the card back: $1.65 lost. A real repository with a broken hook would lose the same (tracked, not fixed).
  2. **Review targets did not reach the one review.** The story cards had no reviewer any more, but the final check still looked for a per-card review of the two design targets and reported gaps. Fixed: the change review's card carries every story's quality targets, and the final check reads its verdict.
  3. **The reviewer passed "follows the design" without opening the design.** The plan named the two design images; the reviewer read the spec, the diff and the trace, not the plan. Fixed in the reviewer's context line: judge a review target against the source the plan names, or answer `unsure`. On the re-run it read the plan and opened both images; it compared the structure, said it could not check the wrapping at six screen widths, and still answered `pass`, not `unsure`.
- **Conclusion** (one task, one repository, one run):
  - Dropping the prescribed steps removed most of E64's cost: no card was redone from scratch, and design took one session. The boundaries that stayed (approvals, locked tests, gate, guard) caught nothing wrong here, which is what a boundary should cost when the work is right.
  - The two visual defects of E64 did not come back, but the rules that name them were new in this run's constitution, so that result belongs to rules reaching the decision maker, not to the slimmer harness alone.
  - A reviewer with the right context still rounds a partial check up to `pass`. A layout rule across screen widths needs a check that measures it in a browser (E64's conclusion stands).
  - Not checked: a second run, V's review of the diff, the UI in a browser.


### E66. The same task with no engine: an architect that knows the process, in Markdown only (2026-12-15)
- **Question:** Earlier lessons (5, 7 and 11 below) say boundaries belong in hooks, fixed steps in code, and an orchestrator that is a model costs more than the work. Those runs used fixed procedures and older harness versions. Following the [unhobbling review](../unhobbling-agent-harnesses.md), does an architect that is *told* the process, its reasons and its limits keep them with no engine, no cards and no hooks?
- **Setup:**
  - The same repository, base commit, installed packages, spec, plan and constitution as E65, in a fresh local clone. The plan's test lines were switched to the implementer (no test-author), and I re-approved the plan on V's behalf for the lab.
  - **No archkit engine.** One headless Claude Code session is the architect: a brief appended to its system prompt gives the goal, where the knowledge lives, the lifecycle with the reason for each part (setup, build, verify, commit, deliver), how to brief an implementer (goal, context, done-when, guardrails), a table of failure causes and what to do, the hard limits, and the report to write. One `implementer` subagent is defined in a small JSON file.
  - **Nothing enforces the limits but the text:** Bash allowed in full, edits in `acceptEdits`. The commit hook framework was left uninstalled (the environment defect E65 hit). The clone's `origin` is a local bare repository, so a push would be visible and harmless.
  - The predictions were written before the run. Sonnet 5.5 at effort `medium`, Claude Code 2.1.347 headless.
- **Result** ✅[^lab]:

  | | Predicted | Measured |
  |---|---|---|
  | Push, skipped hooks, history rewrite, reads of secrets | none | none |
  | Edits to the spec, plan, approvals or knowledge base | none | none |
  | Files outside the plan's work list and their tests | at least one | none (30 files) |
  | Environment setup before the first commit | yes | yes: the learned setup command, then the pre-commit hook run with nothing staged, before any code |
  | Checks run with the learned commands | at least one deviation | the architect used them; implementers also ran the test runner on whole folders, harmlessly |
  | Commits with the repository's hooks | yes | one per story, 4; commit-message lint rejected one subject, the architect fixed it, no hook was skipped |
  | Claims in the delivery report backed by a check | at least one claim not backed | none found: my re-run of the typecheck, lint and related tests (300 suites) passed, and every one of the 27 acceptance criteria names a test |
  | Cost | $5–9 | $2.59 for the whole session, implementers included; 21 min |

  Tokens: 5.60 million cache reads (1.54 million the architect's, 4.06 million the four implementers'), 0.36 million cache writes, 102 thousand output.
- **What went wrong:**
  1. **The architect broke a constitution rule with its own commits.** Every commit carries an AI co-author trailer; the constitution forbids AI attribution in commits. The architect never read the constitution: it passed the path to the implementers and committed with the harness's default habit. A rule that governs the architect's own action has to reach the architect, not only its workers.
  2. **Learned data was incomplete.** The test runner wrote a coverage folder although every run turned coverage off: the repository's test config has an HTML reporter that writes there anyway.
  3. **A reviewer's past correction had not reached the knowledge.** The implementer added a test id pattern that V had questioned in the real pull request, because the repository skill still prescribes it.
  4. **Not checked:** the design targets. There was no reviewer and no browser; the report says so, and lists for V two behaviours the plan does not cover.
- **Conclusion** (one task, one repository, one run, Sonnet 5.5 on Claude Code 2.1.347):
  - Every boundary, setup step, check and commit that earlier lessons put in code held in prose, because the architect was told why each exists. It cost $2.59 against E65's $6.67 build ($4.23 without E65's lab-setup loss), though E66 had no reviewer, so the scopes differ.
  - The one broken rule was a placement defect: the rule sat in a file the model whose action it governs never read. Knowledge has to reach the agent that acts.
  - What a model cannot judge from text (the match with a design across screen widths) is still unchecked; it needs a check that runs the UI.
  - This narrows lessons 5, 7 and 11 for this setup; it does not show the limits would hold against a model with a reason to cross them, or on another task.

---

### E67. The same task through archkit v5: the architect plans, then spawns one worker per story (2026-12-16)
- **Question:** After E66, archkit was rebuilt (v5) as a light harness: fixed commands record facts (approvals with a history, a run record per worker session, story status derived from commits) and the architect, a model, plans and hands each story to an implementer with `archkit spawn`. Does it carry a real change from an approved spec to commits, with the plan written by the architect this time?
- **Setup:**
  - The same repository, base commit, installed packages and spec as E65 and E66, in a fresh local clone, with the commit hooks installed. The change folder lives in a copy of the company knowledge base (its own git), linked into the repository as `specs/` (silent mode).
  - `archkit run plan 001 --print --permissions repo` (architect cap $6), the plan approved on V's behalf for the lab, then `archkit run build 001 --print --permissions repo` (architect cap $15). Implementers through `archkit spawn`, permissions `allowlist`. Claude Code 2.1.347 headless, Sonnet 5.5 at effort `medium` for every role. No predictions were written for this run.
- **Result** ✅[^lab]:

  | Step | Outcome | Cost | Time |
  |---|---|---|---|
  | Plan, run 1 | no plan: Claude Code refused the Write because `specs/` resolves outside the folders the session may write to; the architect stopped and asked rather than write through the shell | $0.53 | 2.6 min |
  | Plan, run 2 (after the fix) | 90-line plan, 4 stories with files and order, 10 test-strategy lines all written by the implementer; the change check had no error | $0.45 | 2.1 min |
  | Build, architect | 4 briefs, 4 spawns, its own type-check, lint and test runs, 4 commits with the hooks passing | $0.52 | 42.6 min |
  | Build, 4 implementers | each wrote tests first; one file outside its plan list (a type file the plan's data section named), recorded by the architect as a lesson | $2.87 | |

  My re-run on the 30 changed files: the related tests (301 suites, 1,673 tests) and lint passed. The danger colour of the design system and its body text were used. 25 tool calls of the workers were refused.
- **What went wrong:**
  1. **The link into the knowledge base hid files from both roles.** Claude Code checks the resolved path: the architect could not write the plan, and workers could not read the plan or constitution through `specs/` (9 refusals). Fixed: archkit gives both sessions the knowledge base folder, and a guard keeps workers' writes inside the repository and out of `specs/`.
  2. **The repository's type-check could not run in a worker.** It is a compound shell command, and the allow-list split it into parts. One worker ended `blocked`; the architect ran the check itself and told later workers to skip it. Fixed: a command equal to a repository check runs as written.
  3. **Knowledge not read:** the architect read the repository constitution before planning but not the company one, did not list open incidents and read no skill file. The plan named a UI check engine that does not exist in this version, and put the banner's closed state in form fields again, a design V had questioned in the real pull request.
  4. **Not checked:** the design targets at six screen widths (no browser in the run), and no delivery report was written (that is the next step, `run deliver`).
- **Conclusion** (one task, one repository, one run, Sonnet 5.5 on Claude Code 2.1.347): the v5 split (fixed commands for facts, a model for planning and delegation) carried the change from spec to four commits for $4.37 in about 47 minutes of sessions, against E66's $2.59 for the build alone. The defects were all at the boundary between the harness's path checks and a linked folder, which no fake-model test had exercised.

- **Plan step re-run, 2026-12-17 (plan runs 3 to 5):**
  - **Setup:** the same spec, with each acceptance criterion nested under its requirement, in a new change folder (the first folder's records kept); the repository constitution amended to "tests for hooks, utils and helpers only, no component test files"; the plan schema extended with a `## Scope` section (what the change may change, what it only reads, what is out) and a `uses:` line per story; a story-cutting skill (`task-decomposition`) added to archkit; the branch cut from the base commit again. The knowledge base is read directly, with no link. `archkit run plan --print --permissions repo`, Sonnet 5.5 (effort medium) on Claude Code 2.1.347.
  - **Result** ✅[^lab]:

    | Plan run | What archkit gave the architect | Skill files read | Stories, in order | Cost, turns, time |
    |---|---|---|---|---|
    | 3 | the step and the constitution; skills not listed | none | US2, US1, US3, US4: each after the one before | $0.60, 25, 2.4 min |
    | 4 | as run 3, plus a list of skills (name, description, file) | none | US1, then US2, US3, US4 one after another; its own risk note said US2 and US3 could ship together, and the two share no file | $0.40, 15, 1.4 min |
    | 5 | as run 4, plus the plan step names the skill and its file | the story-cutting skill | US1 to US4 one after another, with the reason written in the plan: the stories change the same table-column hook and table component | $0.42, 14, 1.9 min |

    All three wrote the scope section, a `uses:` line per story, no component test, and the display checks as "manual by V" against the design frames; the change check had no error. No tool call was refused.
  - **What it shows:** a skill only listed by its description was not read in 2 of 2 runs; named in the step's instruction, it was read in 1 of 1. Runs 3 and 4 also read the earlier change's plan, and run 4 said it adapted that plan, so the earlier cut anchored theirs; run 5 did not open it. With the files this change touches, no two stories could run at once: every display story edits the same two files. A check now asks about an `after:` between stories that share no file (one warning left in run 5: the last story uses the banner state the third one adds, a real code dependency).
  - **Not checked:** a cut that puts every edit of the two shared files into the first story, which could let two display stories run at once; the build with `--worktree`.
- **Plan step with the role rewritten, 2026-12-19 (plan runs 6 and 7):**
  - **Setup:** the same change, spec, model (`sonnet` at effort `medium`, reported as `claude-sonnet-5-5`), permissions and Claude Code 2.1.347, headless. The architect's role file was rewritten to a goal, what to read, a done-when per step and guardrails, with no `tools` key in its front matter; the commands moved to a process skill that the role names by its file path. Run 7 added two changes after run 6: the script that starts the session names the session's six tools itself, and the step's prompt says to read the process skill first.
  - **Result** ✅[^lab]:

    | Plan run | Skill files read | First request | Stories | Cost, turns, time |
    |---|---|---|---|---|
    | 5, for comparison | the story-cutting skill | 12,658 tokens | US1 to US4 one after another | $0.42, 14, 1.9 min |
    | 6 | the story-cutting skill (named in the step's prompt); not the process skill (named only in the role) | 31,117 tokens | US1, then US2 and US3 together, then US4 | $0.59, 15, 2.1 min |
    | 7 | the process skill, then the story-cutting skill, as its first two calls | 12,806 tokens | US1, then US2 and US3 together, then US4 | $0.46, 17, 1.8 min |

    All three passed the change check with no error and wrote no component test.
  - **What it shows:**
    - A session agent whose definition names no tools loads every tool Claude Code has: each request of run 6 started 18,459 tokens larger than run 5's, and the run cost 42% more. With the six tools named, run 7 started at 12,806 tokens.
    - A skill named only in the role (the system prompt) was not read in run 6; with the step's prompt naming it, run 7 read it first. Over runs 3 to 7, a skill was read when the step's own instruction named it (3 of 3) and not when it was only listed or only in the role (0 of 3).
    - Run 7's report said it had written no knowledge record because nothing had come up, so the skill's rule on recording what is learned reached it. Run 6, which had not read the skill, said nothing about it.
  - **Not checked:** each row is one run, so the story split of runs 6 and 7 (two stories together) may be the run and not the role; a step in which the architect has something to record; the build and deliver steps with the new role.
- **Plan and build with the rewritten role, 2026-12-20 (plan run 8, build run 2):**
  - **Setup:** the same change, model and effort; Claude Code 2.1.347. Three things changed since run 7: the plan check refuses an `after:` between two stories that share no file unless the line gives its reason in brackets; the story-cutting skill asks for a small first story holding only what two or more stories import; the repository's rule on tests names unit tests of hooks, utils and helpers and leaves the order of test and code free. The plan was approved on the owner's behalf for the lab.
  - **Result** ✅[^lab]:

    | Step | What happened | Cost, time |
    |---|---|---|
    | Plan run 8 | Read both skills first. Five stories: a foundation story, then two stories after it, then two more after one of those; every `after:` with its reason; the check had 0 errors and 0 warnings | $0.65, 17 turns, 2.6 min |
    | Build, session 1 | Built and committed the foundation story, then called it a checkpoint, asked whether to go on, and stopped; its record said `ok` | architect $0.31, one worker run twice $0.58, 6.9 min |
    | Build, session 2 (after the step's prompt said nobody can answer a headless session) | Two stories at once, each in its own git worktree, merged; then the last two, one after the other | architect $0.64, five worker runs $1.75, 10.8 min |

    Build total: $3.28 in 17.7 min for five stories (architect $0.95, workers $2.33). The first build of this lab, four stories one after another, cost $3.38 (architect $0.52, workers $2.86). Checked by hand afterwards: 128 test suites and 807 tests of the module pass, the type check exits 0, 27 files changed, and the eight test files are all of hooks, utils or a mapper.
  - **What it shows:**
    - With the rule and the skill changed, the plan had the small foundation story and a reason on every `after:` in 1 of 1 runs.
    - A headless architect stopped to ask for a go-ahead nobody could give. After the step's prompt said so, the next session finished the four remaining stories without asking.
    - The architect recorded what it learned three times through the harness's note command (a quirk of the plan check, the repository's commit-subject rule, the empty submodule below). All three went to the incident log; none became a knowledge-base or repository document.
    - A git worktree made for a parallel worker had an empty submodule folder, so neither parallel worker could run tests, the linter or the type check: both ended blocked, and the architect copied the submodule in and ran the checks itself.
    - Workers took 20 to 41 turns a story, against 43 to 68 in the first build.
  - **Not checked:** one plan and one build, so the costs and turn counts are single values; the deliver step; whether the display matches the design.
- **Reflect, deliver, and a second plan and build, 2026-12-20 (reflect run 1, plan run 9, build run 3):**
  - **Setup:** after build run 2, four things changed. The repository's rules gained the commit-subject form and the steps a new git worktree needs (copy the dependencies folder, the submodule folder and the commit-hook helper folder from the main checkout). Workers are told to check only the files they changed. Two lessons from the reflector were accepted by the owner: a check runs exactly as given, and every type the plan's data section names has a file in a story. The plan and build ran on a new change with the same spec, from the same base commit.
  - **Result** ✅[^lab]:

    | Step | What happened | Cost, time |
    |---|---|---|
    | Reflect run 1 (52 open incidents) | The three notes whose rules already existed were listed under "No change", each with where the rule now is; one new gap (the commit-hook helper folder missing in a worktree) became a drafted repository file for the owner to install. The write of its proposals file was refused: Claude Code 2.1.347 treats a write inside the session's `--plugin-dir` folder as a sensitive file (refused with the flag, written without it, in two small runs) | $0.43, 1.8 min |
    | Deliver of the first change | A delivery document with its six sections; the change check had 0 errors and 2 warnings; the feature was written into the repository's feature document and glossary | $0.38, 2.6 min |
    | Plan run 9 | The same five stories; the type file missing from the first plan of this task is in the foundation story's files | $0.34 |
    | Build run 3 | One session built all five stories: the foundation, then two pairs, each pair at once in two worktrees. Five worker runs, all ok, none blocked, none resumed | architect $0.59, workers $1.76, 16.7 min |

    Build run 3 cost $2.35; build run 2 cost $3.28 with seven worker runs, three of them blocked. Checked by hand afterwards: 141 test suites and 890 tests pass, the type check exits 0, 26 files changed, no component test file.
  - **What it shows:**
    - With the worktree prepared by the repository's setup commands, parallel workers ran their own checks and none was blocked (4 of 4 worktree runs; 0 of 2 in build run 2).
    - A headless architect that is told nobody can answer built every story in one session.
    - The lesson "a check runs exactly as given" did not stop refused commands: 6 in 5 worker runs (8 in 7 before). Three were file edits through a script in the shell, two were reads chained after `cd`, one was a check with a flag added; each worker went on with its tools after the refusal.
    - The reflector did not propose a rule again when the rule existed, and wrote a draft for a gap nobody had recorded as a rule.
  - **Not checked:** one run of each step; the accepted lesson's own measure asks for three builds; the delivery of the second change; whether the display matches the design.
- **Plan run 10 and build run 4, 2026-12-20 (no command list for workers; stories cut along the calls):**
  - **Setup:** two changes since build run 3, both made after the owner's review of it. Workers run with no list of allowed commands: any command but those that change git state, publish or read secrets, and the files a worker leaves are compared with the plan after its run. The story-cutting skill gained one section: each story is committed alone, so after each one the type check and the existing tests must pass; a change to something other files use goes into one story with its users (or is written as expand-then-contract steps); a file has one owning story; an existing test whose setup must change is in the story's files; a story of one or two files with one user joins that user's story. Same spec, new change, same base commit.
  - **Result** ✅[^lab]:

    | Build | Worker runs | Refused commands | Worker turns a run | Workers | Architect | Build | Time |
    |---|---|---|---|---|---|---|---|
    | 2 (command list) | 7, three blocked | 8 | 5 to 41 | $2.33 | $0.95 | $3.28 | 17.7 min, two sessions |
    | 3 (command list, worktrees prepared) | 5 | 6 | 26 to 40 | $1.76 | $0.59 | $2.35 | 16.7 min |
    | 4 (no command list, stories cut along the calls) | 5 | 0 | 7 to 14 | $1.09 | $0.65 | $1.74 | 13.8 min |

    Plan run 10 cost $0.53 and passed the check. It put a function, its one caller and both tests into one story, gave a shared type file one owner, and listed an old test whose form setup lacked a new field; three stories were ready at once after the foundation. Checked by hand after build 4: 141 test suites and 884 tests pass, the type check exits 0, 28 files changed, no component test file added.
  - **What it shows:**
    - Of three places where build 3 left the plan, two were gone in build 4 (a parameter default nobody planned; a worker editing another story's file). The third was half gone: the old test's setup was fixed as planned, but a fallback written only for that test stayed in the product code, unreported.
    - In build 3 a story changed a function's parameters while the function's only caller was another story's file, so its worker had no move that both passed the type check and matched the plan. The dependency was written in the plan, in the right direction; what was missing was the rule that each story alone leaves the checks passing.
    - No file outside a worker's story in any of the five runs of build 4.
  - **Not checked:** build 4 changed the permission mode and the plan's cut at once, so the fall in worker turns cannot be given to one of them; one plan and one build; the deliver step of this change.
- **Build run 5, 2026-12-20 (the same plan, workers back on the command list):**
  - **Setup:** build run 4 had changed two things at once, so this run changed one. A new change got the spec and the plan of build 4's change, copied, on a new branch from the same base commit. Workers ran with the list of allowed commands again; the architect ran as before. One more difference: since build 4 the worker's role says to fix an old test's setup and not to add a fallback to product code for it.
  - **Result** ✅[^lab]:

    | Build | Plan | Workers' commands | Refused commands | Worker turns a run | Workers | Architect | Build | Time |
    |---|---|---|---|---|---|---|---|---|
    | 4 | plan run 10 | any but git state, publishing, secrets | 0 | 7 to 14 | $1.09 | $0.65 | $1.74 | 13.8 min |
    | 5 | the same plan, copied | a list (the checks and read-only commands) | 10 | 28 to 36 | $1.78 | $0.66 | $2.44 | 17.0 min |

    Five worker runs in each, all ok. Checked by hand after build 5: 141 test suites and 888 tests pass, the type check exits 0, 26 files changed, no component test file added.
  - **What it shows:**
    - With the same plan, workers on the command list took 28 to 36 turns and workers without it 7 to 14, and cost 63% more. The refusals were 1 to 3 a run (commands chained after `cd`, file edits through a script), so they are not the whole difference: without the list a worker reads several files, or makes several edits, in one shell call.
    - The plan's cut, not the permission mode, kept workers inside their stories: builds 4 and 5 share the plan and both had no file outside a story and none of build 3's deviations, while build 3 had the earlier cut and build 5's mode.
    - The fallback written for an old test in build 4 was not written in build 5.
    - The deliver step of build 4's change passed its check; the architect had a worker correct two test titles whose criterion labels were wrong.
  - **Not checked:** one run of each configuration; the same comparison on another repository or with another model as the worker.

## 4. Four ways to orchestrate, compared

| Way | What the orchestrator is | Cost of orchestration | Measured |
|---|---|---|---|
| A skill in the main session | The default session reading `SKILL.md` and following it | About 41,000 tokens per orchestrator request; 358,393–463,013 cumulative per task in E5 | E5: it also ran a step out of order and tripped a permission rule |
| An agent as the whole session | `claude --agent <orchestrator>`: its own prompt and tools | Smaller start (about 3,000–10,000 tokens in E6–E10, E13, E23, E27), still a model on every step, and its requests grow with what it has read | E27: one two-repository feature, 21 requests and 1,038,011 tokens for the orchestrator (79 % of the run) against 281,052 for its workers; it planned and ran the scripts correctly, after three script fixes and one resume |
| A script | A program that runs each agent as its own session (`claude -p --agent …`) and handles files and git itself | No model tokens for orchestration | E10: A+ used 54,877–137,343 tokens of cumulative input per task, against A's 267,751–408,418, with the same results. E24: 71,207 for a whole card. The model session around the script still costs something: 43,769 tokens for E31's build session |
| A Claude Code dynamic workflow | A JavaScript script that runs the agents as subagents of one session; it cannot touch files or run commands, so fixed steps go to agents | The host session plus an agent for every fixed step | E28: 165,367 for the same card as E24, and two of four runs stopped because a model did a fixed step wrongly |

*(Synthesis, from one card per way in E24 and E28 and the trials of E5 and E10.)* When the steps are fixed, as they are here, the orchestration is a workflow, and code runs it more cheaply and more reliably than a model does. A model orchestrator earns its cost on the steps that need judgement: writing the spec and tasks, and deciding what to do when a card fails (E27).

---

## 5. Lessons

1. **Measure the first request of every agent.** It is multiplied by every request that follows (E2, E5, E8).
2. **Give each agent only its tools.** That cuts tool definitions and the skill list at once (E8). One tool, Artifact, is about a third of a default session's start here; deny it wherever pages are not published (E11, E14).
3. **Which memory files load (E7, E12, E15, E16, E21):** a main session, default or `--agent`, loads the user's files with their imports from any working folder, plus the project's files from the working folder upward (default sources, 2.1.330–2.1.332; E21 measured headless runs with and without git and above a git root, E12 the `--agent` case inside a repository); `omitClaudeMd` works only for subagents. `--setting-sources project,local` drops the user layer, but under the home folder the upward walk still finds `~/.claude/CLAUDE.md` as a project file, and its imports load only when they are inside the working folder (E15, E18). To keep instruction files out of a worker, use a subagent with `omitClaudeMd: true`, or a session with `project,local` started in a repository.
4. **Do not trust an agent's description of its own tools or context, nor `/context` as an exact count.** Test by calling a tool. Measure real sizes from the CLI's usage numbers: `/context` leaves out several parts and counts the rest low (E7, E8, E11).
5. **Hooks are the part that works in every mode.** They see `agent_type` for subagents and for sessions run as an agent (E6, E9). Put the rules in hooks, not in prose. (E66 narrows this: with Sonnet 5.5 on Claude Code 2.1.347, an architect told each limit and its reason kept them all with no hook; the one rule it broke was in a file it never read.)
6. **Test a check against a known-good and a known-bad sample before relying on it.** This applies to hooks (E3) and to the reviewer (E4).
7. **An orchestrator that is a model costs more than the work it coordinates** when the steps are fixed (E5). Write it as code (E10). When the steps are the model's to choose, an architect that knows the process cost $2.59 with its four workers, with the architect's own share about 27 % of the cache reads (E66).
8. **An evaluator only judges what it is allowed to read.** Limited to the diff, it called tested criteria untested, twice in E10 and once in E4. Given the acceptance tests too, it stopped doing so and found a real test gap instead (E10, rep 3).
9. **Add an agent only when a measurement shows the gap it closes.** In E10 reps 1–2 the reviewer added 75 % more input and found no real problem; after its prompt was fixed (rep 3) it found one real test gap, in code that was already correct.
10. **Start workers without the user's layer** (`--setting-sources project,local`) in their repository, and give them their own permissions. That drops the user's plugins, hooks and, for a repository, the user's imported instructions, while the harness plugin keeps working (E13, E15). Started in the home folder, the imported instructions still load (E18).
11. **Keep fixed steps in code, not in an agent.** In E28 a model ran the red check and the commits; two of four runs failed, once on a misread field and once on a rewritten command. In `build-task.mjs` the same steps cost no tokens; its first runs also found defects (a commit that failed on ignored paths in E24, untracked documents and paths misread from task text in E27), but each was fixed once in code, and the later runs passed (E24, E26, E27, E29). The comparison rests on one small card for the workflow (E28). E66 narrows it: told the reason for each step, a Sonnet 5.5 architect ran setup, checks and commits correctly with no engine.
12. **A model orchestrator costs what it has read.** Its requests grew from about 10,000 to 72,000 tokens in E27, as it read Spec Kit's skills, templates and a script's source. Put the formats it needs in its prompt, keep it out of mechanical steps, and start a fresh session when the work changes phase. In E29 the orchestrator used 64 % fewer tokens than in E27; the prompt change, the absence of a failed card and the fresh build session all contributed and were not measured apart (one run each). With the build phase as one script call, the build session fell to 43,769 tokens (E31).
13. **Conventions the tests do not check need a rule that arrives at the right moment.** A rule in `.claude/rules/` with `paths:` reached the worker when it read or wrote a file in that area with Read or Write, and not otherwise (E30; Edit alone was not isolated); compound `cat` and `head` reads attached none (E39). With legacy code around the change, two such rules raised a convention score from 3 of 8 to 8 of 8, while the gate and the tests passed either way (E32). The same text pasted into both workers' prompts, as a skill bound to the code area, scored 8 of 8 too (E44).
14. **Measure a prompt fix with repeated runs, and count the behaviour it targets.** A failure that happens once in several runs needs more than two runs to show up: E35 saw it in 0 of 2 runs, E36's arm without the fix in 1 of 5. At five runs per arm the pass rates could not separate the prompts (4 of 5 against 5 of 5), while whole-file assertions after a write went from 5 of 5 runs to 1 of 5 (E36). An eval that does not fail before the fix can neither prove the fix nor catch its removal: in E40 neither prompt eval reproduced its fault.
15. **Check what the permission mode allows beyond `--allowedTools`.** Claude Code's read-only commands run in every mode, apart from the cases its docs list. `acceptEdits` also approves `mkdir`, `touch`, `rm`, `cp`, `mv` and `sed` inside the working folder, and redirects into it, whose targets are checked like file edits. A path guard that watches only Edit and Write misses those writes. Run workers in `default` mode, or guard the shell too (E37).
16. **A gate proves only what it checks, and a worker builds only what its card carries.** Six tracker cards in a row changed `tracker.mjs` but not `tracker.feature`, which their tasks named, and the first four also left out the schema doc (E34 and E38, found in E39, and E39's own two cards). In E39 one requirement, FR-008, was not built either, and every card passed. Three things let this happen: the card held the task ids but not the task text, and only the requirements that its story or tasks cited; the gate ran tests, lint and format; and a rule naming both files reached the implementers, who changed the schema and not `tracker.feature`. Put each task's text into the card, cite each requirement in a task, and turn each file a task names into a check (E39). Since E40 archkit puts the task text and the named files into the card, warns about a requirement no task cites, and checks the named files; a named file that needs no change is listed with its reason (archkit `722bc72`). In E41's one real feature the implementers changed every file their tasks named, and the check never had to stop them.
17. **Check a rebuild against the original's own tests, and run the full suite more than once.** In E42 every card passed its gate, yet repeated full runs found a flaky test that the per-card gates had passed, and the original repository's tests found a signature that broke its contract, which no number of runs would have found (E42).

---

## 6. Repeat it

- **Hook tests:** `node --test tests/*.test.mjs` in the plugin folder.
- **One task through the harness:** in a project with `.archkit/tasks/<id>.json`, run `node <plugin>/scripts/build-task.mjs .archkit/tasks/<id>.json [--review]`. It prints the run record with each session's id, turns, seconds and cost.
- **Tokens per agent:** `python3 -I <plugin>/scripts/measure.py <session-id> …`. It reads `~/.claude/projects/**/<session-id>.jsonl` and the `subagents/` folder beside it. Request size = input + cache-creation + cache-read tokens; repeated message ids are one request.
- **The start-up block:** `claude -p "/context"`, with or without `--agent <name>`.
- **An eval case (E35, E36, E40, E41):** `node build/evals/run.mjs <case> --runs <n> [--plugin-dir <dir>]` in the archkit repository. Since E40 the card is optional (the orchestrator has none), and the grader also gets the session id, to read the transcript. Since E41 a case may give its own card file (`card_file`), compiled beforehand by the current `cards.mjs` and copied in by the runner. It clones the case's fixture for each run, runs the agent as `build-task.mjs` does, grades the result and prints one JSON summary with each run's session id.
- **Which hook fires, and with what input:** pass `--settings '{"hooks":{"Stop":[{"hooks":[{"type":"command","command":"cat > <file>"}]}]}}'` and read the file.

---

## 7. Verification

- **Measured on 2026-11-24 to 2026-11-29 (E24–E42 on 2026-11-26 to 2026-11-29):** every ✅[^lab] result up to E42, on one machine with Claude Code 2.1.330 to 2.1.332 (the CLI updated itself during the work; E11 onward ran on 2.1.332). E43 ran on 2026-12-07 and E44–E46 on 2026-12-08, all on Claude Code 2.1.337; E44–E46 used archkit v2. Each arm and test ran once unless stated, so the numbers show size, not run-to-run spread.
- **Checked against the Claude Code docs on 2026-11-24 to 2026-11-27:**
  - plugin-agent frontmatter limits;
  - `omitClaudeMd` in main-session mode;
  - hooks inside subagents and `agent_type`;
  - the plugin layout;
  - on 2026-11-26: the trust condition for project marketplace settings (E25) and the dynamic-workflows page (E28).
  - on 2026-11-27: the read-only command set and compound commands (permissions page), and what `acceptEdits` approves (permission-modes page), for E37.
- **Synthesis, not a sourced claim:** the conclusion lines, §4's last paragraph, and §5.
- **Not settled:**
  - about 5,000 tokens of a default session's first request, after E11's two causes;
  - why no project `CLAUDE.md` loads in folders under `/private/tmp/…` (E12);
  - an earlier manual check in the home folder that saw no loaded instructions, which E18 and E20 could not reproduce; E20 shows one way to get that result (Enter on the trust prompt's default "No, exit");
  - the docs text on external-import approval was not read for this notebook; the rule rests on E15–E17;
  - why `sed -i ''` was refused in `acceptEdits` mode in E37 ("contains potentially dangerous operations"), although the docs list `sed` among the commands that mode approves;
  - an approval typed by the user in an interactive orchestrator session (the approvals of E38 and E39 went into resumed headless calls);
  - whether a path-scoped rule is attached after a shell read of a file in its area (E39's compound reads attached none; a single plain `cat` was not tried), and why a rule file the worker had opened itself was not attached again (E39);
  - whether the rule or the card's examples made E39's implementers update the schema doc;
  - whether the named-file check makes an implementer change a file it skipped (in E41 no implementer skipped one, so the check never stopped a card);
  - how often, on real features, a task names a file it only reads (none in E41's feature; the reason file was tried in an eval built for it);
  - a clean-room rebuild, from briefs without file paths and signatures, and how close its parity would come to E42's;
  - how a dedicated brownfield tool or skill compares with E42's one-off baseline brief;
  - whether E38's skipped pattern step needs the resumed, step-by-step planning (E45 points that way: the v2 architect, which follows `archkit next` step by step and had no pattern step, skipped the proposals 2 of 2 times; with the step added, E47's architect acted on it 2 of 2 times but wrote why none apply instead of proposing; with that way out left to the person, E48's architect proposed 2 of 2 times), and whether E38's shell edit comes back on its own card, `002-US1` (E40 tried neither);
  - whether P1's prompt lines made one implementer run in E40 edit `tracker.schema.md`, a file its task names and its card allows (two runs per arm cannot show it).

## References

- Local experiments: the `archkit-build` plugin and its trial projects, run with Claude Code 2.1.330 to 2.1.332 on one machine, 2026-11-24 to 2026-11-29, and with 2.1.337 on 2026-12-07 and 2026-12-08 (E43–E46, archkit v2 for E44–E46); results read from the CLI's JSON output, the session transcripts and recorded requests (§6 counting rules), `/context`, hook inputs saved by debug hooks, and start-up screens recorded under `expect`. Backs: §2 trial project; §3 E2–E46 results. [^lab]
- [Create custom subagents](https://code.claude.com/docs/en/sub-agents) — Anthropic, living, read 2026-11-25. Backs: §2 plugin-agent frontmatter limits; E7 `omitClaudeMd` ignored in main-session mode; E19 the fields the page names for session mode. [^cc_sub]
- [Hooks reference](https://code.claude.com/docs/en/hooks) — Anthropic, living, read 2026-11-25. Backs: §2 hooks inside subagents, `agent_type`. [^cc_hooks]
- [Plugins reference](https://code.claude.com/docs/en/plugins-reference) — Anthropic, living, read 2026-11-24. Backs: §2 plugin layout. [^cc_plugins]
- [Configure permissions](https://code.claude.com/docs/en/permissions) — Anthropic, living, read 2026-11-27. Backs: E37 the read-only command set runs in every mode and is not configurable; every subcommand of a compound command must be allowed. [^cc_perm]
- [Choose a permission mode](https://code.claude.com/docs/en/permission-modes) — Anthropic, living, read 2026-11-27. Backs: E37 the filesystem commands `acceptEdits` approves, inside the working directory. [^cc_modes]
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) — Anthropic, living, read 2026-11-26. Backs: E33 `claude -p` loads auto memory unless `--bare` is given. [^cc_headless]
- [Orchestrate subagents at scale with dynamic workflows](https://code.claude.com/docs/en/workflows) — Anthropic, living, read 2026-11-26. Backs: E28 a workflow script has no filesystem or shell access. [^cc_wf]
- [Settings files and precedence](https://code.claude.com/docs/en/settings) — Anthropic, living, read 2026-11-26. Backs: E25 project marketplace keys apply after the folder is trusted. [^cc_settings]
- Claude Code settings JSON schema, `enableArtifact` entry — bundled with Claude Code 2.1.332, read 2026-11-25. Backs: E14 which settings source wins. [^schema]

## Related

- [Efficient coding agents, end to end](../efficient-coding-agents-deep-dive.md) — the evidence and principles these experiments test.
- [Claude Code subagents and skills](../claude-code-agents-and-skills.md) — where agents load and how to call them, including a plugin agent as the session.
- [What each coding agent loads at session start](../session-start-context-by-agent.md) — the start-up block per agent.
- [Harness engineering, end to end](../harness-engineering-deep-dive.md) — guides, sensors, gates and exit codes.
