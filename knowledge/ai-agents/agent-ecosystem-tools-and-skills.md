---
schema: knowledge-doc/v1
type: reference
topic: ai-agents
status: verified
applies-to: ["Open-source agent harnesses, sandboxes, browser infra and Agent Skills repositories, checked 2026-12-25"]
last-verified: 2026-12-25
last-updated: 2026-12-27
ranked-sources: true
tags: [agents, harnesses, sandboxes, browser-automation, skills, guardrails, claude-code, codex, ecosystem]
---

# Open-source AI agent harnesses, infrastructure and Agent Skills repositories

## Summary
**TL;DR:** Open-source agent tooling splits into two layers: runtime infrastructure (harnesses, multi-agent workspaces, code sandboxes, browser controllers and context gateways) and portable workflow packs built on `SKILL.md` (engineering lifecycles, anti-bloat prompts, design databases and safety guardrails). Most tools are MIT- or Apache-2.0-licensed and plug into Claude Code, Codex CLI, Cursor or Copilot via CLI binaries, MCP servers, hooks or skill directories.
**Use this when:** surveying or selecting open-source agent harnesses, browser automation tools, code-execution sandboxes or community Agent Skills repositories.
**Not this doc:** token-saving utilities already benchmarked and cataloged (`claude-mem`, RTK, Serena, Repomix, Context7) → [token-saving-tools.md](token-saving-tools.md); the portable `SKILL.md` specification and host discovery paths → [agent-skills-portability.md](agent-skills-portability.md); how harnesses work internally → [harness-engineering-deep-dive.md](harness-engineering-deep-dive.md); session-start context costs of installing skills and MCP servers → [session-start-context-by-agent.md](session-start-context-by-agent.md).

## Scope
Open-source GitHub repositories verified on 2026-12-25 across two groups: (1) agent runtimes, harnesses, multi-agent fleets, sandboxes, browser automation and context gateways; and (2) Agent Skills packs, guardrails and curated skill directories.

A **harness** is the outer engine around a model (prompts, tools, hooks, memory, sandboxes and subagents), like a kitchen around a recipe — for example, running `npx @deepseek-ai/dsh web` starts a local plugin runtime with tools and planning around a chosen model ✅[^3]. A **code sandbox** is an isolated execution boundary for model-written code, like a fume hood — for example, `pydantic/monty` runs a restricted Python subset in a Rust interpreter with no filesystem or network access unless explicitly bridged ✅[^7]. A **skill pack** is a folder of reusable `SKILL.md` workflow recipes installed into a coding agent's skills or plugin directory.

`thedotmack/claude-mem` is intentionally omitted from the tables below because its hooks, SQLite worker and cross-session memory behavior are already cataloged in [token-saving-tools.md](token-saving-tools.md). GitHub star counts are omitted because live counts change rapidly and were not pulled directly via the GitHub API on 2026-12-25.

## Catalog

### Agent runtimes, harnesses, sandboxes and browser infrastructure

| Repository | Category | What it does | Runtime & integration | License | Evidence |
|---|---|---|---|---|---|
| [openclaw/openclaw](https://github.com/openclaw/openclaw) | Personal agent framework | Self-hosted, local-first AI assistant and agent runtime stewarded by the OpenClaw Foundation; keeps state, memory and credentials on local hardware and configures agent behavior via Markdown files (such as `SOUL.md`) and skills | Runs on macOS, Windows, Linux, iOS and Android; connects to Discord, Slack, Telegram, WhatsApp, Microsoft Teams and iMessage; pluggable model and harness backends (Claude, Codex, Copilot, local models); install via shell script or `npm install -g openclaw@latest` | MIT | ✅[^1] |
| [affaan-m/ECC](https://github.com/affaan-m/ECC) | Agent harness optimization pack | Formerly `everything-claude-code`; provides modular skills, specialized agents, commands, hooks, memory structures and security guardrails for long coding-agent sessions | Claude Code plugin marketplace (`affaan-m/everything-claude-code`), plus cross-harness setup via `npx ecc-universal` for Codex, Cursor and OpenCode | MIT | ✅[^2] |
| [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) | Plugin-first agent runtime | DeepSeek Harness (`dsh`), an "everything-is-a-plugin" agent runtime built on Cordis supporting tools, MCP, sandboxing, subagents, multi-session workspaces, planning and scheduling | Node/TypeScript CLI and local Web UI (`npx @deepseek-ai/dsh web`, default port `3080`); supports DeepSeek API and custom OpenAI-compatible endpoints | MIT | ✅[^3] |
| [stablyai/orca](https://github.com/stablyai/orca) | Multi-agent fleet IDE | Agent Development Environment (ADE) for running parallel coding agents side by side, isolating each task in its own Git worktree with a dedicated terminal and browser tab | TypeScript desktop app (macOS, Windows, Linux) plus mobile and remote runtimes; drives Claude Code, Codex, Cursor CLI, Grok and Gemini using existing subscriptions; extensible via plugins | MIT | ✅[^4] |
| [browser-use/browser-use](https://github.com/browser-use/browser-use) | Browser automation framework | Couples LLMs with a persistent Python REPL and raw Chrome DevTools Protocol (CDP) for multi-step web navigation, form filling and scraping | Python and TypeScript libraries; runs against local Chrome/Chromium or optional managed Browser Use Cloud (proxies and cloud browsers); works with major LLM providers and MCP setups | MIT | ✅[^5] |
| [vercel-labs/agent-browser](https://github.com/vercel-labs/agent-browser) | Agent-first browser CLI | Native Rust CLI and background daemon controlling Chrome/Chromium via CDP; renders compact accessibility-tree text snapshots with short element refs (`@e1`, `@e2`) instead of raw HTML DOMs | CLI (`npm install -g agent-browser`), MCP server mode (`agent-browser mcp`), installable agent skills for Claude Code/Cursor/Copilot, and optional cloud browser providers | Apache-2.0 | ✅[^6] |
| [pydantic/monty](https://github.com/pydantic/monty) | Code-execution sandbox | Minimal, secure Python interpreter written in Rust for running untrusted LLM-generated code with sub-millisecond startup and no container overhead; blocks filesystem, environment and network access unless explicitly bridged via host functions | Packages for Python (`pydantic-monty`), JS/TS (`@pydantic/monty` via N-API or Wasm) and Rust (`monty`); integrates with Pydantic AI | MIT | ✅[^7] |
| [yvgude/lean-ctx](https://github.com/yvgude/lean-ctx) | Context gateway & compression | Local Rust engine sitting between coding agents and project files to deliver AST-aware read modes, semantic/symbol search, command-output compression and local context-operation auditing | Rust binary (`cargo install lean-ctx` or Homebrew); exposes CLI, MCP tools (`ctx_read`, `ctx_search`, `ctx_compose`), shell hooks, proxy and agent skill wrappers for Claude Code, Cursor and Copilot | Apache-2.0 | ✅[^8] |

### Agent Skills collections and workflow guardrails

| Repository | Category | What it does | Hosts & installation | License | Evidence |
|---|---|---|---|---|---|
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | Anti-over-engineering skill pack | Enforces YAGNI and minimal diffs via `lite`, `full` and `ultra` modes, plus review, repo audit, tech-debt ledger, metrics scoreboard and task-to-PR sub-skills and a local task board | Claude Code plugin marketplace (`/plugin marketplace add DietrichGebert/ponytail`, `/plugin install ponytail@ponytail`) and compatible coding agents | MIT | ✅[^9] |
| [garrytan/gstack](https://github.com/garrytan/gstack) | Sprint workflow & safety guardrails | Structures agent work into specialist phases (`/office-hours`, `/plan-ceo-review`, `/plan-eng-review`, `/review`, real-browser `/qa`, `/ship`) alongside destructive-command and directory-edit safety guards | Claude Code, Codex CLI, Cursor and Gemini CLI; install via repo clone and `./setup` into `~/.claude/skills/gstack` | MIT | ✅[^10] |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | UI/UX design-intelligence skill | Bundles a local searchable database of UI styles, palettes, typography pairings, UX/accessibility checklists and chart patterns queried offline via a standard-library Python BM25 script (`search.py`) | Claude Code, Cursor, Codex, Windsurf and other `SKILL.md`-compatible hosts; supports React, Next.js, Vue, Svelte, Tailwind, SwiftUI and Flutter stacks | MIT | ✅[^11] |
| [mattpocock/skills](https://github.com/mattpocock/skills) | Engineering workflow skills | Modular, human-guided skills covering an idea-to-ship spine (`/grill-me` / `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/implement`), skill router (`/ask-matt`), repo setup, `/handoff`, `/teach` and code review | Claude Code (`claude plugin install mattpocock-skills`), Cursor, Codex and GitHub Copilot via `npx skills@latest add mattpocock/skills` | MIT | ✅[^12] |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | SDLC skills & quality gates | Encodes software-lifecycle commands (`/spec`, `/plan`, `/build`, `/test`, `/review`, `/ship`) and specialized skills for architecture, frontend/accessibility, performance, simplification and ADRs with explicit exit checks | Claude Code, Cursor, Codex, GitHub Copilot, Windsurf, Cline and other agents via `npx skills add addyosmani/agent-skills` (supports `--list` and `--skill <name>`) | MIT | ✅[^13] |
| [ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills) | Curated skill directory | Community directory cataloging Claude Skills, templates (such as `skill-creator`), document processors, dev/testing utilities and external app integrations | Browse and install individual skills from the catalog into Claude Code or compatible hosts; individual sub-skills may carry their own licenses | Apache-2.0 | ✅[^14] |

## Lookup notes
- **Developer-preview stability:** `deepseek-ai/deepseek-harness` explicitly marks itself as a Developer Preview with compatibility-breaking changes expected ✅[^3]. Pin versions or test in a throwaway workspace before building team workflows on top of it.
- **Safety guardrails vs. host permissions:** `garrytan/gstack` provides `/careful` (destructive-command warnings/blocks), `/freeze` (directory-scoped edit boundary) and `/guard` (both combined) ✅[^10]. Skill-level guardrails reinforce, but do not replace, host-level permission rules, OS sandboxes or Git branch protection (see [agent-skills-portability.md](agent-skills-portability.md)).
- **Security and trust boundaries:** Installing a third-party skill pack, plugin, hook or MCP server can run local code or inject instructions whenever a hook or skill triggers. Inspect `SKILL.md`, hook scripts and bundled Python/Node binaries before installing, and check whether an optional hosted backend is enabled (for example, `browser-use` offers optional Browser Use Cloud ✅[^5], and `claude-mem` offers a hosted sign-in option documented in [token-saving-tools.md](token-saving-tools.md)).
- **Context-window cost of large skill packs:** Installing full packs (such as `affaan-m/ECC`, `garrytan/gstack`, `mattpocock/skills` or `addyosmani/agent-skills`) adds enabled skill names and descriptions to the session start-up block on hosts that preload skill metadata (subject to per-host listing caps; see [agent-skills-portability.md](agent-skills-portability.md) and [session-start-context-by-agent.md](session-start-context-by-agent.md)). Prefer selective installation (such as `npx skills add addyosmani/agent-skills --skill <name>` ✅[^13]) or host-level disable switches (`skillOverrides` in Claude Code, `[[skills.config]]` in Codex).
- **Overlap across tools and built-ins:**
  - **Browser control:** Choose `vercel-labs/agent-browser` when a shell-capable coding agent needs lightweight, token-efficient accessibility snapshots over CLI/MCP ✅[^6]; choose `browser-use/browser-use` when building standalone Python/TypeScript web-automation agents or needing its persistent REPL and stealth/cloud stack ✅[^5].
  - **Context compression and memory:** `yvgude/lean-ctx` overlaps with RTK (shell output compression) and Serena / `code-review-graph` (AST/symbol retrieval) in [token-saving-tools.md](token-saving-tools.md); benchmark one compression layer at a time rather than stacking hooks that rewrite the same commands. For cross-session memory (`thedotmack/claude-mem`), compare against built-in agent memory first.
  - **SDLC skill packs:** `affaan-m/ECC`, `garrytan/gstack`, `mattpocock/skills` and `addyosmani/agent-skills` all cover spec, planning, review and shipping loops. Installing multiple full packs creates overlapping slash commands and conflicting triggers; pick one spine and cherry-pick single skills (for example, `DietrichGebert/ponytail` for anti-bloat discipline or `nextlevelbuilder/ui-ux-pro-max-skill` for UI design lookup).
  - **Curated directories:** `ComposioHQ/awesome-claude-skills` is an index and collection rather than a single vetted tool; audit each referenced skill's license, maintenance state and scripts independently (tools such as `yvgude/lean-ctx` live in their own repositories outside the directory).

## Takeaways
- Treat agent infrastructure (harnesses, sandboxes, browser drivers, context gateways) and workflow packs (`SKILL.md` repos) as separate choices so you can swap one without rewriting the other.
- Install individual skills selectively rather than enabling multiple overlapping full-lifecycle packs, because enabled skills consume session-start listing budget on hosts that preload skill metadata (Claude Code, Codex, Copilot) and can compete on trigger phrasing.
- Audit third-party hooks, bundled scripts and optional cloud backends before installation, and enforce destructive-action boundaries at the host or sandbox layer rather than relying solely on prompt-level guardrails.
- Compare specialized tools (`agent-browser`, `monty`, `lean-ctx`, `orca`) against your agent host's built-in capabilities and measure actual workflow gains before adopting them.

## Verification status
- Verified: 22 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-25

## References
- [openclaw/openclaw](https://github.com/openclaw/openclaw) — OpenClaw Foundation, living. Rank 1. Backs: OpenClaw catalog row (local-first agent runtime, channels, Markdown config, install, MIT). [^1]
- [affaan-m/ECC](https://github.com/affaan-m/ECC) — Affaan Mustafa, living. Rank 1. Backs: ECC catalog row (formerly `everything-claude-code`, modular skills/hooks/memory/guardrails, cross-harness support, MIT). [^2]
- [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) — DeepSeek AI, living. Rank 1. Backs: DeepSeek Harness catalog row and Developer Preview note (Cordis plugin runtime, `dsh web`, MIT). [^3]
- [stablyai/orca](https://github.com/stablyai/orca) — Stably AI, living. Rank 1. Backs: Orca catalog row (parallel coding-agent IDE, Git worktree isolation, desktop/mobile/remote, MIT). [^4]
- [browser-use/browser-use](https://github.com/browser-use/browser-use) — Browser Use, living. Rank 1. Backs: Browser Use catalog row and cloud/comparison notes (Python/TS CDP automation, REPL, optional Browser Use Cloud, MIT). [^5]
- [vercel-labs/agent-browser](https://github.com/vercel-labs/agent-browser) — Vercel Labs, living. Rank 1. Backs: `agent-browser` catalog row and comparison note (Rust CLI/daemon, CDP accessibility snapshots with `@e` refs, MCP mode, Apache-2.0). [^6]
- [pydantic/monty](https://github.com/pydantic/monty) — Pydantic, living. Rank 1. Backs: Monty catalog row (Rust-written restricted Python sandbox, host-function bridging, Python/JS/Rust packages, MIT). [^7]
- [yvgude/lean-ctx](https://github.com/yvgude/lean-ctx) — yvgude, living. Rank 1. Backs: LeanCTX catalog row (Rust context gateway, AST read modes, MCP/CLI/hooks, auditing, Apache-2.0). [^8]
- [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) — Dietrich Gebert, living. Rank 1. Backs: Ponytail catalog row (YAGNI/minimal-diff modes, sub-skills, local board, Claude Code plugin, MIT). [^9]
- [garrytan/gstack](https://github.com/garrytan/gstack) — Garry Tan, living. Rank 1. Backs: `gstack` catalog row and guardrail note (sprint commands, browser QA, `/careful`, `/freeze`, `/guard`, MIT). [^10]
- [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) — Next Level Builder, living. Rank 1. Backs: UI/UX Pro Max Skill catalog row (local design database, Python BM25 `search.py`, multi-stack support, MIT). [^11]
- [mattpocock/skills](https://github.com/mattpocock/skills) — Matt Pocock, living. Rank 1. Backs: `mattpocock/skills` catalog row (idea-to-ship workflow commands, `/ask-matt` router, `/handoff`, `/teach`, MIT). [^12]
- [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) — Addy Osmani, living. Rank 1. Backs: `addyosmani/agent-skills` catalog row and selective-install note (SDLC commands, quality gates, `npx skills add`, MIT). [^13]
- [ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills) — ComposioHQ, living. Rank 1. Backs: `awesome-claude-skills` catalog row (curated Claude Skills directory, templates, Apache-2.0). [^14]

## Related
- [Tools and techniques that cut agent tokens](token-saving-tools.md)
- [Agent Skills: portable format and host-specific execution](agent-skills-portability.md)
- [Harness engineering, end to end](harness-engineering-deep-dive.md)
- [What each coding agent loads at session start](session-start-context-by-agent.md)
