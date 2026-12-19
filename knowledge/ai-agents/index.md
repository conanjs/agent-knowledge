---
schema: topic-index/v1
kind: topic
topic: ai-agents
last-updated: 2026-12-08
---

# Ai Agents

Agent and workflow coordination: prompt, context and harness engineering, feedback loops, graph orchestration, the relationship to specification-driven delivery, and how Claude Code, Codex and GitHub Copilot count, report and save tokens, and what each loads at session start (instructions, skills, agents, plugins, MCP tools, memory). Product setup rules live in procedures and framework configuration.

## Docs

| Doc | Type | Summary | Status |
| --- | --- | --- | --- |
| [Graph Engineering study guide](graph-engineering-study-guide.md) | concept | Introductory study guide: where the term stands (2026), the survey's three views, nodes, state, routing, feedback, five implementation steps, operational controls, and a runnable simulation | draft |
| [Graph Engineering, SDD, AI-DLC, and Spec Kit](graph-engineering-vs-sdd-ai-dlc-spec-kit.md) | concept | Concept comparison and illustrative integration with dependencies, ownership, and acceptance evidence | draft |
| [Spec-driven development, end to end](spec-driven-development-deep-dive.md) | deep-dive | Three axes of SDD; artifact layers and their standards (29148, EARS, 42010, C4, ADRs, contracts); Spec Kit, OpenSpec, Kiro, BMAD, Superpowers and AI-DLC lifecycles; brownfield and iterative patterns; change-size ladder; measured cases; failure matrix and misconceptions | draft |
| [Prompt engineering, end to end](prompt-engineering-deep-dive.md) | deep-dive | Prompt parts, message roles, techniques with evidence, reasoning models, evals, prompt injection, failure matrix | verified |
| [Context engineering, end to end](context-engineering-deep-dive.md) | deep-dive | Why long contexts fail; write/select/compress/isolate; caching, memory, compaction, sub-agents; interaction and failure matrices | verified |
| [Harness engineering, end to end](harness-engineering-deep-dive.md) | deep-dive | Agent = model + harness; guides and sensors; the five disciplines compared; Anthropic, OpenAI and LangChain cases; failure matrix | verified |
| [Unhobbling agent harnesses](unhobbling-agent-harnesses.md) | concept | Structure newer Claude models no longer need (verification rituals, per-step review, reasoning scaffolds, fixed steps, narrow tools, fixed sub-agent roles, small budgets, boosters), what to keep, and the prompt and harness audits | draft |
| [Efficient coding agents, end to end](efficient-coding-agents-deep-dive.md) | deep-dive | Cost model (requests × request size), evidence on context length, instruction count, personas, self-grading, hallucination and multi-agent scaling; a nine-role framework measured; levers mapped to Claude Code settings; a ten-technique list checked; failure matrix; measurement script | verified |
| [Model Context Protocol (MCP)](model-context-protocol.md) | deep-dive | Roles, the 2026-07-28 and 2025-11-25 revisions, primitives, transports, OAuth, security; written from a plain prompt and kept for comparison, with 3 known errors listed in its Summary | draft |
| [GitHub Spec Kit customization](spec-kit-customization-reference.md) | reference | Presets (prepend, append, wrap, replace-section), extensions (commands, templates, config, hooks), project-local overrides and bundles; resolution order, hook limits, what `.specify/memory/` holds, and the release each strategy arrived in | verified |
| [Agent Skills portability](agent-skills-portability.md) | reference | Portable format versus host discovery, invocation and execution controls; acceptance cases | verified |
| [Subagent execution boundaries](subagent-execution-boundaries.md) | reference | Claude forked skills, custom agents, Codex inheritance, permissions and delegation tickets | verified |
| [Skills, delegation and cache economics](skills-delegation-cache-economics.md) | concept | Combined workflow design, API model-family cache rules, illustrative cost comparison and measurement plan | verified |
| [What each coding agent loads at session start](session-start-context-by-agent.md) | reference | Instructions, skill list, agent list, MCP tools, memory and hooks per agent, with each budget and switch; the 9,900-token skill list measured here; synced skills reaching all four agents | draft |
| [Plugins and MCP servers: what they add](agent-plugins-and-mcp-loading.md) | reference | Plugin contents and per-turn cost, turning plugins off per scope, MCP deferral, tool limits and keeping a server inside one subagent | verified |
| [How a plugin gets from a marketplace to a loaded skill](plugin-marketplace-install-flow.md) | concept | Marketplace versus plugin files, the fixed paths each of Claude Code, Codex and Copilot CLI reads, `source` resolution, skill discovery, in-place versus cached installs; one repo tested in all three | verified |
| [Agent memory features](agent-memory-features.md) | reference | Claude Code auto memory, Copilot Memory, VS Code memory files and Codex local memories: storage, defaults, what loads, expiry | verified |
| [Claude Code subagents and skills](claude-code-agents-and-skills.md) | reference | Where agents and skills load, the four ways to call an agent, and the synced claude.ai skills folder | verified |
| [Token accounting in coding agents](agent-token-accounting.md) | concept | Why one agent turn is many requests, what each usage field counts in Claude Code vs. Codex, cache and compaction effects, counting traps | verified |
| [Claude Code usage, context and multi-agent controls](claude-code-usage-reference.md) | reference | Where usage is recorded, usage fields, commands, JSON and OpenTelemetry outputs, cache and compaction settings, subagents, teams, workflows, fast mode | verified |
| [Codex usage, context and multi-agent controls](codex-usage-reference.md) | reference | Rollout and SQLite records, usage fields, `/status` and `/usage`, `exec --json`, OTel, config keys, cache breakers, subagents, fast modes, credits | verified |
| [Audit agent sessions for token waste](audit-agent-efficiency.md) | how-to | The efficiency auditor: ten waste detectors over the Claude Code, Codex and Copilot logs, weekly reports, trends, and where findings go | verified |
| [Measure tokens in a Claude Code or Codex session](measure-agent-tokens.md) | how-to | Two tested Python scripts and jq/SQL one-liners that report requests, peak context, output, cache hits and the tool's own totals | verified |
| [How coding agents follow instruction wording](instruction-wording-findings.md) | reference | Tested wordings with complied/run counts per agent and model: triggers on visible tags and phrases work, conditions the agent must look up cause extra reads, a "default" layout is skipped | verified |
| [Counting tokens for the models behind coding agents](tokenizers-for-coding-agents.md) | reference | Each vendor's official tokenizer or count endpoint (OpenAI `tiktoken` and `input_tokens`, Anthropic `count_tokens`, Google `countTokens` and `LocalTokenizer`), Copilot's lack of one, tokenizer changes, each agent's `/context` | verified |
| [GitHub Copilot usage, AI credits and hooks](copilot-usage-reference.md) | reference | Session logs with per-call tokens and exact AI-credit cost, the monthly allowance, the shared CLI/VS Code hooks (`agentStop`, progress lines), and VS Code's stale instruction copy | verified |
| [LangGraph.js: graph runtime facts](langgraph-js-reference.md) | reference | Nodes as functions, conditional edges, `Send` fan-out, reducers and joins, SQLite checkpoints, `interrupt()` gates resumed from another process (tested) | verified |
| [Tools and techniques that cut agent tokens](token-saving-tools.md) | reference | Third-party tools (ccusage, RTK, Serena, code-review-graph, Context7, Repomix, TOON, claude-mem, routers) and vendor techniques, with activity and evidence | draft |
| [Agent autonomy levels: in, on and out of the loop](agent-autonomy-levels.md) | concept | Levels of automation (2000) and the in/on/out-of-the-loop trio (2012); how Claude Code, Codex and Copilot approvals, rules, hooks and sandboxes set the level and escalate; vibe coding versus reviewed AI-assisted programming | verified |
| [Evals and LLM-as-a-judge](evals-and-llm-as-a-judge.md) | concept | Tasks, trials, graders, transcripts and outcomes; model judges' position, verbosity and self-preference biases with Zheng et al.'s figures and mitigations; pass@k versus pass^k; who defined eval-driven development; self-healing tests and false heals | verified |
| [How coding agents find and change code](code-retrieval-for-agents.md) | concept | Embedding indexes (RAG) versus agentic search: what Claude Code, Codex, Copilot and Cursor document and measured; localisation research; AST codemods and LSP rename against text replace, with a lab; `.cursorrules` now legacy | verified |
| [Loop Engineering](loop-engineering.md) | legacy | Existing explanation of agent feedback loops | — |
| [Loop Engineering playbook](loop-engineering-playbook.md) | legacy | Existing implementation-oriented playbook | — |

## Subtopics
| Subtopic | Summary |
|---|---|
| [harness-lab](harness-lab/index.md) | Dated experiments from building a coding-agent harness on Claude Code: setup, exact commands, measured results, conclusions |

## References

- `../../frameworks/knowledge/schemas/_system.md` — document types, claim marking, and index conventions.
- [Diátaxis](https://diataxis.fr/) — Daniele Procida, living. Backs: explanation and how-to serve different documentation needs.

## Related

- [Global knowledge](../index.md).
