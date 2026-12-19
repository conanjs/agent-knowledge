---
schema: knowledge-doc/v1
type: reference
topic: ai-agents
status: verified
applies-to: ["Antigravity CLI (agy) 1.5.32, macOS arm64 (local tests 2026-12-16)", "agy 1.5.32 and 1.6.1 (deny-rule probes 2026-12-19)", "Antigravity docs read 2026-12-16 (CLI changelog up to v1.5.30)"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [antigravity, agy, gemini, google, headless, permissions, hooks, mcp, harness, stream-json]
---

# Antigravity CLI headless runs, permissions and harness controls

## Summary
**TL;DR:** The Antigravity CLI (`agy`) runs one prompt headless with `agy -p … --output-format stream-json` and signs in with the Antigravity desktop app's login (the OS keychain). A script controls one run through `--settings` (session-only settings, never saved), whose `permissions` rules (`write_file(<path>)`, `command(<prefix>)`, deny wins) decide what the agent may do. In headless mode an action no rule allows is denied, not asked. There is no system prompt flag, no turn limit (only `--print-timeout`), no cost field, and no per-run MCP or rule isolation.
**Use this when:** installing `agy`, driving it from a script as a harness worker, writing its permission rules, or reading its `stream-json` events and usage.
**Not this doc:** the Claude Code, Codex and Copilot counterparts → `claude-code-usage-reference.md`, `codex-usage-reference.md`, `copilot-usage-reference.md`; what each agent loads at session start → `session-start-context-by-agent.md`.

## Scope
The `agy` CLI as installed on macOS arm64 on 2026-12-16 (version 1.5.32, from the installer's manifest), its `--help` output, a read of the installer script, three headless runs (two in a throwaway git folder, one as a scripted worker on a throwaway change), and the official Antigravity docs read the same day ✅[^1][^9]. The docs' CLI changelog listed v1.5.30 (2026-12-12) as its latest entry when read ✅[^8].

## Catalog

### Install and sign-in

| Item | Value | Status |
|---|---|---|
| Official install | `curl -fsSL https://antigravity.google/cli/install.sh \| bash`; binary `agy`, default `~/.local/bin/agy` | ✅[^1] |
| What `install.sh` does | Reads a platform manifest (`version`, `url`, `sha512`) from Google's auto-updater, downloads the archive, stops if its SHA-512 differs from the manifest, copies the binary to `~/.local/bin/agy` (or the `--dir` folder), removes the macOS quarantine attribute, then runs `agy install` ("Configuring shell environment") and ignores its exit code | ✅[^9] |
| Installer options | Only `-d`/`--dir <path>` and `-h`/`--help`; any other argument prints "Unknown parameter" and exits 1 | ✅[^9] |
| Download size (darwin arm64, 1.5.32) | 102,872,311-byte `.tar.gz`; 287,480,832-byte binary; code signature team identifier `EQHXZ8M8AV` | ✅[^9] |
| Sign-in shared with the desktop app | One sign-in layer for all local Antigravity surfaces, kept in the OS keyring (Apple Keychain on macOS) | ✅[^1] |
| Check sign-in | `agy login --status`: exit 0 when signed in, 1 otherwise. With only the desktop app signed in, a fresh `agy` reported "Signed in … (Google OAuth)", exit 0 | ✅[^1][^9] |
| Other headless auth | `GEMINI_API_KEY` with `"modelProvider": "gemini"` in the user settings; or `AGY_ADC_AUTH=true` after `gcloud auth application-default login` | ✅[^2] |
| Updates | Between two runs on 2026-12-19 the binary at `~/.local/bin/agy` changed from 1.5.32 to 1.6.1 (new modification time) with no `agy update` or installer run; the docs describe only the manual `agy update` ("Update CLI to latest build") and no setting or variable that turns updates off | ✅[^6][^9] |
| Unauthenticated headless run | Exits with an `authentication required` error instead of waiting | ✅[^2] |

### Headless flags (`agy --help`, 1.5.32)

| Flag | Effect | Status |
|---|---|---|
| `-p`, `--print`, `--prompt` | Run one prompt and print the response | ✅[^9] |
| `--output-format text\|json\|stream-json` | Default `text`; `stream-json` prints one JSON event per line | ✅[^2][^9] |
| `--input-format text\|stream-json` | `stream-json` reads one message per line from stdin and runs a turn for each; needs `--output-format stream-json` | ✅[^9] |
| `--print-timeout <duration>` | Time limit for print mode; default `0s` (wait until the turn ends) | ✅[^9] |
| `--model <slug>`, `--effort none\|low\|medium\|high\|xhigh\|max` | Model and reasoning effort for this session; an unknown model exits 1 headless | ✅[^2][^9] |
| `--mode accept-edits\|auto\|plan` | Execution mode; headless runs default to `auto` where it is available | ✅[^2][^9] |
| `--settings <json or file>` | Settings for this session only, never saved | ✅[^9] |
| `--add-dir <path>` | Adds a folder to the workspace (repeatable); the workspace is the start folder | ✅[^6][^9] |
| `--conversation <id>` (`-r`, `--resume`), `-c` (`--continue`) | Resume a conversation by id, or the latest one | ✅[^7][^9] |
| `--disable-slash-commands` | No slash command or skill expansion in print mode | ✅[^9] |
| `--dangerously-skip-permissions` | Approves every tool request | ✅[^2][^9] |
| `--sandbox` | Runs with terminal restrictions | ✅[^9] |

### `stream-json` events and the result

| Event or field | Content | Status |
|---|---|---|
| `init` | `conversation_id`; `init.cwd`, `init.tools`, `init.model` | ✅[^2][^9] |
| `step_update` | `step_index`, `state` (`ACTIVE`, `DONE`, and `ERROR` for a failed tool), `step_type` (`user_input`, `agent_response`, `tool`, …), `tool_name`, `tool_info` (`parameters`, `output`, `error`), per-step `usage` | ✅[^2][^9] |
| Tool names seen | `read_file`, `write_file`, `edit_file`, `run_command` (parameter `CommandLine`; file tools take `Path`) | ✅[^9] |
| `result` | `conversation_id`, `status`, `response`, `duration_seconds`, `num_turns`, `usage`; `error` on failure | ✅[^2][^9] |
| `result.denied_actions` | `[{ "action": "write_file", "display_name": "Edit" }]` when no rule allowed the action (headless auto-deny); the key was absent from `result` in three runs whose refusals all matched a deny rule (3, 3 and 2 refused writes; 1.5.32 and 1.6.1) | ✅[^9] |
| `status` values | `SUCCESS`, `ERROR`, `CANCELED`, `INTERRUPTED`, `INVALID`, `WAITING`, `RUNNING` | ✅[^2] |
| `usage` fields | `input_tokens`, `output_tokens`, `thinking_tokens`, `cache_read_tokens`, `total_tokens`; no cost field | ✅[^2] |
| `num_turns` | 1 for a one-prompt run, however many model calls it made (12 `agent_response` steps in one run) | ✅[^9] |

### Permission rules (`permissions` in settings)

| Item | Value | Status |
|---|---|---|
| Shape | `{"permissions": {"allow": [...], "ask": [...], "deny": [...]}}`, each entry `action(target)` with no space before `(` | ✅[^4][^5] |
| Actions | `read_file`, `write_file`, `read_url`, `execute_url`, `command`, `unsandboxed`, `mcp` | ✅[^5] |
| Precedence | Deny, then Ask, then Allow; deny rules apply in every mode | ✅[^5][^6] |
| Shell matching | Literal prefix: `command(ls)` allowed `ls`, `ls src` and `ls -a` | ✅[^5][^9] |
| Headless, no matching rule | The action is denied (no prompt); the agent gets a "permission check failed" tool error; stderr names the rule to add | ✅[^2][^9] |
| `--mode accept-edits`, headless | Did not allow a file write: the write was denied until a `write_file` rule matched | ✅[^9] |
| Path the check uses | The resolved path: a write the agent asked for at `/tmp/e32r/agy-smoke/hello.txt` was checked, and denied, as `write_file(/private/tmp/e32r/agy-smoke/hello.txt)` on macOS | ✅[^9] |
| `write_file(<folder>)` | Allowed both `write_file` and `edit_file` under the folder | ✅[^9] |
| Deny on a command | `deny: ["command(git push)"]` refused `git push origin main` ("Matches user-config deny rule"); the run went on and answered | ✅[^9] |
| File rule targets | A deny `write_file(<repo>/vendor)` refused new files under the folder and did not refuse `vendor2/probe.txt` (a sibling sharing the prefix); `write_file(<repo>/specs)` refused a write to the existing `specs/plan.md`; `write_file(<repo>/package.json)` refused `edit_file` on that file (the error names `write_file`); `write_file(<repo>/lib/*.ts)` did not refuse `lib/a.ts`. Same results on 1.5.32 and 1.6.1. The docs list targets as absolute or workspace-relative paths, a folder covering everything inside it, and `*` alone for every target | ✅[^5][^9] |
| Only action denied | The run ended with `status: SUCCESS`, an empty `response`, exit 0, and stderr "no output produced" naming the rule to add | ✅[^9] |

### Instructions, hooks, MCP and settings files

| Item | Value | Status |
|---|---|---|
| System prompt | No CLI flag, environment variable or file for it in the docs | ✅[^2][^3] |
| Workspace rule files | `AGENTS.md` or `GEMINI.md`, `.agents/AGENTS.md` or `.agents/GEMINI.md`, `.agents/rules/*.md`, in the start folder and each parent up to the repository root | ✅[^3][^10] |
| Global rule files | `~/.gemini/AGENTS.md`, `~/.gemini/GEMINI.md`, `~/.gemini/config/AGENTS.md`, `~/.gemini/config/GEMINI.md`, `~/.gemini/config/rules/*.md`; the docs give no flag to skip them | ✅[^3][^10] |
| Hook files | `~/.gemini/config/hooks.json` (global), `<workspace>/.agents/hooks.json`; hooks in `settings.json` never load | ✅[^11] |
| Hook events | `SessionStart`, `PreToolUse`, `PostToolUse`, `PreInvocation`, `PostInvocation`, `Stop` | ✅[^11] |
| `PreToolUse` decisions | `allow`, `auto_approve`, `deny`, `ask`, `force_ask`, `deny_unless_prior_grant`, with `reason` | ✅[^11] |
| Hook failure | A user or workspace hook that crashes, exits non-zero, times out or prints bad JSON is ignored: the tool runs | ✅[^11] |
| Transcript | `~/.gemini/antigravity-cli/brain/<conversationId>/.system_generated/logs/transcript.jsonl` | ✅[^11] |
| MCP servers | `~/.gemini/config/mcp_config.json` (global, shared with the desktop app's folder), `<workspace>/.agents/mcp_config.json`; no per-run flag | ✅[^12] |
| User settings | `~/.gemini/antigravity-cli/settings.json` (mode 0600, only non-default values) | ✅[^4] |
| Conversations | `agy conversations list`, `clean`, `compact`; conversations are scoped to the current folder | ✅[^7] |
| Models | `agy models` lists slugs such as `gemini-4-neon-medium`, `gemini-4-carbon-high`, `gemini-4-hydrogen-low`; the list for one signed-in account also held Claude Opus 5.5 and Sonnet 5.5 slugs | ✅[^9] |

### Driving `agy` as a harness worker (measured)

| Item | Value | Status |
|---|---|---|
| Command | `agy -p "<role text>\n\n---\n\n<task>" --output-format stream-json --mode accept-edits --disable-slash-commands --model <slug> --print-timeout <s> --settings '<json>'`, started in the repository | ✅[^9] |
| Settings for one worker | `allow`: `write_file(<repository real path>)` and `command(<check prefix>)` per allowed command (or `command(*)`); `deny`: `command(git commit)`, `command(git push)` and the other git-state, publish and `sudo` prefixes | ✅[^9] |
| One run (role prompt and brief for one small story, `gemini-4-neon-medium`) | 76 s; 12 model calls; 22 tool calls; wrote the test, saw it fail, wrote the code, saw it pass; no denial; no commit | ✅[^9] |
| Its usage | `input_tokens` 39,021, `output_tokens` 5,974, `thinking_tokens` 3,257, `cache_read_tokens` 128,921, `total_tokens` 44,995 | ✅[^9] |
| Keeping a worker out of folders inside the repository | Deny rules `write_file(<folder>)` on top of the `write_file(<repository>)` allow rule. A worker (1.6.1, `gemini-4-neon-medium`, 37 s) asked to write into `specs/`, `vendor/` and `src/` was refused the first two ("Matches user-configured deny rule"), wrote the third, and reported both refusals | ✅[^9] |

## Lookup notes
- `total_tokens` equalled `input_tokens + output_tokens` in both runs checked (16,001 + 388 = 16,389; 39,021 + 5,974 = 44,995); `cache_read_tokens` is reported apart and can be larger than `input_tokens` ✅[^9]. Whether `thinking_tokens` sits inside `output_tokens` is not in the docs.
- The headless docs say a run that produces no response exits non-zero ✅[^2]. In the run whose only action was denied, agy 1.5.32 exited 0 with an empty `response` ✅[^9]: check `response` and `denied_actions`, not only the exit code.
- The docs' install page lists `--skip-aliases` and `--skip-path` options, but `install.sh` accepts neither: they are not installer flags ✅[^1][^9]. To install without shell changes, the binary can be fetched the way the script does it and `agy install` left out ✅[^9].
- The permission check names the resolved path. On macOS `/tmp` and `/var/folders/…` are symlinks into `/private`, so build `write_file` targets from the resolved path (`realpath`) ✅[^9]; whether a rule written with `/tmp/…` also matches was not tested.
- On 2026-12-19 the installer's darwin arm64 manifest offered `agy` 1.6.1, while the docs' CLI changelog still ended at v1.5.30 (2026-12-12). The installed `agy` updated itself to 1.6.1 that day; only the file-rule rows and the worker run with deny rules were run on 1.6.1, the other rows on 1.5.32 ✅[^8][^9].
- A deny rule cannot carry a glob inside a path: a harness that keeps a worker out of `src/**/*.d.ts` has to check the changed files after the run ✅[^9].
- MCP servers and global rule files cannot be switched off per run: a worker started in a folder loads the person's `~/.gemini` rules and MCP servers. Check those paths before a run ✅[^3][^12].

## Takeaways
- Record `agy --version` with every run: the CLI can update itself between runs.
- Give an unattended `agy` run an explicit `--settings` with `write_file(<resolved path>)` and per-command `command(...)` allow rules, plus deny rules for git state and publishing; do not rely on `--mode accept-edits` for writes. [rule-candidate]
- Pass `--mode accept-edits` (or another explicit mode) so a headless run does not fall back to `auto`.
- Treat an empty `response` with `status: SUCCESS` as a failed run, and read `denied_actions`, stderr and the `ERROR` tool steps: a refusal by a deny rule shows only in the tool step's error.
- Bound runs with `--print-timeout`: `agy` has no turn limit.

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- [Install Antigravity (CLI tab)](https://antigravity.google/docs/install/?tab=cli) — Google, living, read 2026-12-16. Backs: install command, binary path, shared sign-in, keyring, `agy login --status`. [^1]
- [Headless mode](https://antigravity.google/docs/cli/headless/) — Google, living, read 2026-12-16. Backs: `-p`, output formats, envelope and event fields, status values, soft-denial, auth options, headless default mode. [^2]
- [Rules](https://antigravity.google/docs/rules/) — Google, living, read 2026-12-16. Backs: rule file locations, global files, no system prompt flag. [^3]
- [Settings (CLI tab)](https://antigravity.google/docs/settings/?tab=cli) — Google, living, read 2026-12-16. Backs: user settings path, `permissions` object. [^4]
- [Permissions (CLI tab)](https://antigravity.google/docs/permissions/?tab=cli) — Google, living, read 2026-12-16 and 2026-12-19. Backs: rule syntax, actions, precedence, prefix matching, file targets (absolute or workspace-relative, a folder covers its contents, `*` alone). [^5]
- [CLI reference](https://antigravity.google/docs/cli/reference/) — Google, living, read 2026-12-16 and 2026-12-19. Backs: `toolPermission`, deny rules in every mode, the workspace and `--add-dir`, `agy update`, no update setting or variable. [^6]
- [Conversations](https://antigravity.google/docs/cli/conversations/) — Google, living, read 2026-12-16. Backs: resume flags, `agy conversations` commands. [^7]
- [Changelog (CLI tab)](https://antigravity.google/docs/changelog/?tab=cli) — Google, living, read 2026-12-16 and 2026-12-19. Backs: latest listed CLI version (v1.5.30 on both dates). [^8]
- Local tests, 2026-12-16, macOS arm64, Node.js 24.22.1: `install.sh` read (SHA-256 `62966c07…e5042`); darwin_arm64 manifest (1.5.32) fetched, archive SHA-512 checked, `codesign -dv`; `agy --version`, `--help`, `login --status`, `models`; two headless runs of a three-step prompt (write a file, `ls`, `git push`) with `gemini-4-neon-low`, the first with only `command(ls)` allowed, the second also with `write_file(<resolved folder>)` allowed and `command(git push)` denied; one worker run with `gemini-4-neon-medium` started by a harness script (archkit `spawn`) on a throwaway change, with `command(git status)`, `command(git diff)`, `command(ls)` and `command(node --test)` allowed; `--help` and `agy models` re-read after the runs; on 2026-12-19, the darwin_arm64 manifest re-read (version 1.6.1), two headless runs of a six-write prompt with `gemini-4-neon-low` under deny rules on a folder, one file and a `*.ts` pattern (on 1.5.32, then on 1.6.1 after the CLI updated itself), and one worker run with `gemini-4-neon-medium` started by archkit `spawn` with deny rules on `specs/` and `vendor/`. [^9]
- [Customization discovery](https://antigravity.google/docs/customization-discovery/) — Google, living, read 2026-12-16. Backs: discovery order of workspace and global files. [^10]
- [Hooks (CLI tab)](https://antigravity.google/docs/hooks/?tab=cli) — Google, living, read 2026-12-16. Backs: hook files, events, decisions, fail-open, transcript path. [^11]
- [MCP (CLI tab)](https://antigravity.google/docs/mcp/?tab=cli) — Google, living, read 2026-12-16. Backs: MCP config files, no per-run flag. [^12]

## Related
- `ai-agents/codex-usage-reference.md`
- `ai-agents/claude-code-usage-reference.md`
- `ai-agents/copilot-usage-reference.md`
- `ai-agents/session-start-context-by-agent.md`
- `ai-agents/harness-engineering-deep-dive.md`
