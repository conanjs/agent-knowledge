# agent-knowledge

V's knowledge base for coding agents (Claude Code, GitHub Copilot, Codex): source-traced docs on tools, runtimes and design, plus the framework that defines how the docs are written.

| Folder | What | When to use |
|---|---|---|
| `knowledge/` | The docs, one folder per topic; start at `knowledge/index.md` | Looking something up: how a tool, runtime or design technique works and why |
| `frameworks/knowledge/` | How docs are written: `index.md` (the framework), `schemas/` (the shape of each doc type) and `tools/` (the validator and its scenarios) | Writing, updating or reviewing a doc |

## README and AGENTS.md

- **README.md** (this file) is for people, and for an agent asked to set this repo up. No agent loads it by itself.
- **AGENTS.md** is the rules for an agent working inside this repo. Codex and Copilot load it at session start; Claude Code loads it through `CLAUDE.md` (`@AGENTS.md`). It is not loaded when the session runs in another folder.

## Checks

| Command | What it does |
|---|---|
| `pnpm run validate-docs` | Checks every doc and index under `knowledge/` against the schemas (legacy docs skipped) |
| `pnpm run validate-docs-urls` | The same, and also requests every URL the docs cite (32 at a time, at most 4 per host; a URL that answered < 400 in the last 7 days is skipped, see `.cache/url-check.json`; add `-- --no-cache` to request it again) |
| `pnpm run validate-docs-urls-changed` | The same, but only the URLs cited by docs that differ from `main` (committed, staged, unstaged or untracked) |
| `pnpm run test-tools` | Runs the scenarios of the tools under `frameworks/knowledge/tools/` |
| `pnpm run verify-before-commit` | `validate-docs`, then `test-tools`; CI runs this |

Run `pnpm install` once first (pnpm version: `packageManager` in `package.json`). The validator also runs on its own: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs [knowledge-root] [--urls]`.

## Use it from your coding agent

1. Clone it anywhere, for example: `git clone https://github.com/conanjs/agent-knowledge.git ~/workspace/agent-knowledge`. Below, `<clone>` is that folder.
2. Add one line to the instructions your coding agent loads for every session, pointing at the clone, for example:
   > Knowledge base: look things up from `<clone>/knowledge/index.md`; to write or update a doc there, follow `<clone>/frameworks/knowledge/index.md`.
3. Link the skills and agents (below) for the `review-knowledge-doc` skill and the research agents.

## Skills and agents

Each is written once for every coding agent, with no plugin and nothing to build:

- `skills/<name>/SKILL.md`: the skills for working on this knowledge base (today `review-knowledge-doc`).
- `frameworks/knowledge/agents/<name>.md`: the research agents (`research-orchestrator`, `research-worker`, `knowledge-judge`), one Markdown file each with `name`, `description` and `metadata` in the front matter. A limit an agent must keep (which agents it may start, no web fetch) is a rule in its body, not a tool list.

[agent-config](https://github.com/conanjs/agent-config-next)'s installer links them when `{{KNOWLEDGE_REPO}}` names this clone: each skill into `~/.agent-config/skills`, `~/.claude/skills` and `~/.agents/skills`, each agent into `~/.claude/agents`. Without that installer, link them yourself, for example:

```bash
ln -s <clone>/skills/review-knowledge-doc ~/.claude/skills/review-knowledge-doc
```

A link reads the clone, so an edit shows in the next session.
