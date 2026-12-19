---
schema: knowledge-doc/v1
type: reference
topic: ai-agents
status: verified
applies-to: ["Codex CLI 0.164.0-alpha.11.1 (bundled with the ChatGPT desktop app)", "Codex CLI 0.166.0-alpha.6 (instruction-file benchmark)", "Codex docs read 2026-10-30", "codex-cli 0.166.0-alpha.6 (harness probe 2026-12-06)", "@openai/codex-sdk 0.174.0 (local test 2026-12-07)", "codex-cli 0.166.0-alpha.6 (MCP and worker runs 2026-12-19)"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [codex, openai, tokens, usage, rate-limits, prompt-caching, compaction, opentelemetry, subagents, agents-md, harness, hooks, mcp]
---

# Codex usage, context and multi-agent controls

## Summary
**TL;DR:** Codex shows usage in `/status` (context left and plan limits) and `/usage` (daily, weekly, cumulative tokens), in `codex exec --json` (`turn.completed.usage`), and through OpenTelemetry; on disk, each thread's rollout file holds a usage record per model response and a running thread total. OpenAI counts cached tokens inside `input_tokens` and reasoning inside `output_tokens`. Context is managed by prompt caching and automatic compaction; parallel work runs as subagents. A script can drive `codex exec` as a harness worker (tested on 0.166.0-alpha.6): role text through `-c developer_instructions`, `exec resume`, and per-run hooks with their trust passed by `-c`, whose `Stop` block sends the agent back; `--ignore-user-config` still loads `~/.codex/AGENTS.md`, and only a separate `CODEX_HOME` (with a symlink to the login file) leaves it out.
**Use this when:** looking up which Codex command, field, config key or multi-agent option to use for tokens, limits, context size or throughput, or to drive `codex exec` from a script as a harness worker.
**Not this doc:** why the numbers mean what they mean → `agent-token-accounting.md`; scripts → `measure-agent-tokens.md`; third-party tools → `token-saving-tools.md`; the Claude Code counterpart → `claude-code-usage-reference.md`.

## Scope
The Codex harness (CLI, IDE extension and the Codex part of the ChatGPT desktop app share it ✅[^1]): local usage records as observed with Codex CLI 0.164.0-alpha.11.1, and the official docs read on 2026-10-30. The docs moved from `developers.openai.com/codex` to `learn.chatgpt.com/docs` (HTTP 308 redirect) ✅[^9]. When Codex comes with the ChatGPT desktop app, `codex` may not be on `PATH` (it was not in the local test); the binary ships inside the app at `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex` ✅[^9].

## Catalog

### Where usage is recorded

| Place | What it holds | Status |
|---|---|---|
| `~/.codex/sessions/YYYY/MM/DD/rollout-<time>-<thread-id>.jsonl` | One file per thread (`CODEX_HOME` moves `~/.codex`) | ✅[^9] |
| `session_meta` line | `cli_version`, `originator` (e.g. `Codex Desktop`), model provider | ✅[^9] |
| `turn_context` line | Per turn: `model`, `effort`, sandbox and approval policy | ✅[^9] |
| `token_usage_record` line | Per model response: `usage`, `turn_token_usage`, `thread_token_usage`, `response_id`, `turn_id` | ✅[^9] |
| `event_msg` with `type: token_count` | `info.total_token_usage` (thread so far), `info.last_token_usage` (last response), `info.model_context_window`; `rate_limits` | ✅[^9] |
| `rate_limits` | `primary` and `secondary` windows with `used_percent`, `window_minutes` (300 and 10080 observed), `resets_at`; `plan_type`; `credits` | ✅[^9] |
| `event_msg` `task_started` / `task_complete` | Start and end of each user turn | ✅[^9] |
| `~/.codex/state_<n>.sqlite`, table `threads` | `tokens_used` (= thread input + output), `model`, `reasoning_effort`, `rollout_path`; table `thread_spawn_edges` links subagent threads to their parent | ✅[^9] |
| `~/.codex/history.jsonl` | Prompt history; `history.persistence = "none"` turns it off, `history.max_bytes` caps it | ✅[^4] |
| `codex exec --ephemeral` | Runs without writing rollout files | ✅[^2] |

### Usage fields (one model response)

| Field | Meaning | Status |
|---|---|---|
| `input_tokens` | All input of the request, cached part included: the context size | ✅[^9] |
| `cached_input_tokens` | The part of `input_tokens` served from the cache | ✅[^9] |
| `cache_write_input_tokens` | Present in the record; 0 in every response observed. Credit billing has no cache-write charge | ✅[^9][^5] |
| `output_tokens` | All output, reasoning included | ✅[^9] |
| `reasoning_output_tokens` | The reasoning part of `output_tokens` | ✅[^9] |
| `total_tokens` | `input_tokens + output_tokens` | ✅[^9] |

### Commands

| Command | Effect on tokens or what it shows | Status |
|---|---|---|
| `/status` | Active model, approval policy, writable roots, token usage and remaining context; also the remaining plan limits | ✅[^3][^5] |
| `/usage [daily\|weekly\|cumulative]` | Account token activity, or redeem an earned rate-limit reset | ✅[^3] |
| `/statusline` | Footer items: model, reasoning, context stats, rate limits, token counters (saved to `tui.status_line`) | ✅[^3] |
| `/compact` | Summarizes the chat so far to free context | ✅[^3] |
| `/new`, `/fork` | Fresh chat in the same session; copy of the chat to try another path | ✅[^3] |
| `/model`, `/fast` | Change model; toggle the Fast service tier | ✅[^3] |
| `/agents`, `/subagents` | Agent command center; steer subagents | ✅[^3] |
| `/debug-config` | Shows which config layer set each value | ✅[^3] |

### Programmatic and telemetry outputs

| Output | Token data | Status |
|---|---|---|
| `codex exec --json "<task>"` | JSON Lines: `thread.started`, `turn.started`, `turn.completed` with `usage` {`input_tokens`, `cached_input_tokens`, `output_tokens`, `reasoning_output_tokens`}, `turn.failed`, `item.*`, `error` | ✅[^2] |
| `-o <file>` / `--output-last-message`, `--output-schema <schema.json>` | Final message to a file; final answer that matches a JSON Schema | ✅[^2] |
| `codex exec resume --last` / `<SESSION_ID>` | Continue a non-interactive thread | ✅[^2] |
| `[otel]` `exporter = "otlp-http"` or `"otlp-grpc"` | Log events: `codex.conversation_starts`, `codex.api_request`, `codex.sse_event` (token counts on `response.completed`), `codex.user_prompt` (redacted unless enabled), `codex.tool_decision`, `codex.tool_result` | ✅[^6] |
| OTel metrics | `codex.api_request`, `codex.api_request.duration_ms`, `codex.sse_event`, `codex.tool.call`, `codex.tool.call.duration_ms`, websocket counters; tags `auth_mode`, `originator`, `model`, `app.version` | ✅[^6] |
| `analytics.enabled = false` | Stops anonymous usage metrics, and custom OTLP metrics exporters too | ✅[^6][^4] |

### Hooks for per-turn reporting

| Hook or field | Behaviour | Status |
|---|---|---|
| Where hooks are set | `hooks.json` or inline `[hooks]` tables in `config.toml`, next to each config layer; usually `~/.codex/hooks.json` or `~/.codex/config.toml`; plugins can bundle hooks | ✅[^11] |
| Command hook fields (2026-11-21) | `command`, `commandWindows` (a Windows-only override of `command`), `timeout` (600 s when omitted, for most events), `async`, `statusMessage`, `additionalContextLimit`: the field list of `HookHandlerConfig::Command` in the Codex 0.166.0-alpha.6 binary, and the hooks page. Which shell runs either command is not stated | ✅[^11] |
| Trust | A non-managed hook runs only after you review and trust it in `/hooks`; trust is tied to the hook's hash, so a changed hook is skipped until trusted again | ✅[^11] |
| Events during a turn | `PreToolUse`, `PermissionRequest`, `PostToolUse`, `PreCompact`, `PostCompact`, `UserPromptSubmit`, `SubagentStop`, `Stop` | ✅[^11] |
| Common input | `session_id` (subagent hooks get the parent's), `transcript_path`, `cwd`, `hook_event_name`, `model`; turn hooks add `turn_id` | ✅[^11] |
| `Stop` input and output | Adds `turn_id`, `stop_hook_active`, `last_assistant_message`. On exit 0 it must print JSON (plain text is invalid); `systemMessage` is shown as a warning in the UI | ✅[^11] |
| `PreToolUse` | Fires for shell, `apply_patch`, MCP and local function tools, including `spawn_agent` (the subagent launch, also matched as `Agent`); not for hosted tools such as web search. Input adds `turn_id`, `tool_name`, `tool_use_id`, `tool_input`. Denies with `hookSpecificOutput.permissionDecision: "deny"` and a reason, legacy `{"decision": "block"}`, or exit code 2 | ✅[^11] |
| `SubagentStart`, `SubagentStop` | Run when a subagent starts and stops; the matcher applies to `agent_type` | ✅[^11] |
| `PreToolUse` in `codex exec` (0.164.0-alpha.11.1) | Ran for `apply_patch` and its deny stopped the patch; did **not** run for `spawn_agent` (logged as `namespace: "collaboration"`) with the matcher `Agent\|apply_patch\|Edit\|Write`, although the docs say `spawn_agent` matches `Agent` (live test, 2026-11-03) | ✅[^12] |
| `UserPromptSubmit` in `codex exec` | Runs for the exec prompt; input keys `cwd`, `hook_event_name`, `model`, `permission_mode`, `prompt`, `session_id`, `transcript_path` (the rollout file), `turn_id` | ✅[^12] |
| User message in a rollout | A `response_item` line whose payload is `{"type":"message","role":"user","content":[{"type":"input_text","text":…}]}` | ✅[^12] |
| `spawn_agent` arguments in a rollout | `task_name` and `message`; the `message` text is stored encrypted (`gAAAAA…`) | ✅[^12] |
| Why `Agent` did not match | The `Agent` matcher alias is attached only when `spawn_agent` is in the default or `multi_agent_v1` namespace; any other namespace gives the hook the namespace glued to the name with no alias, here `collaborationspawn_agent` (`function_hook_tool_name`, `flat_tool_name`, same code at tag `rust-v0.164.0-alpha.11` and on `main`) | ✅[^13] |
| `collaboration` spawn arguments | Collaboration tools can carry `encrypted_function_args`; the client, and so a hook, sees the `message` as ciphertext; `task_name` is plaintext ("lowercase letters, digits, and underscores") | ✅[^13][^12] |
| `codex features list` (0.164.0-alpha.11.1) | `multi_agent` stable true, `multi_agent_v2` stable false, `hooks` stable true; yet the spawn tool was in the `collaboration` namespace, and `-c features.multi_agent_v2=false` did not change it | ✅[^12] |
| A launch guard in Codex | Works with a `PreToolUse` matcher `*` and the run read from the plaintext `task_name` (`r004_p4_architecture`): live, the spawn was refused at an unapproved gate and allowed after approval (0.164.0-alpha.11.1). The alias rule is the same at tag `rust-v0.166.0`, so a newer Codex does not change it | ✅[^12][^13] |
| `--dangerously-bypass-hook-trust` | Runs hooks without persisted trust for one invocation; refused by Claude Code's safety classifier when an agent passes it, so a changed hook needs the human to trust it in `/hooks`. A per-run alternative that passes the trust record itself on the command line is in "Driving `codex exec` from a script" below | ✅[^12] |
| Transcript format | "isn't a stable interface for hooks and may change over time" | ✅[^11] |
| `notify = ["python3", "/path/to/notify.py"]` | Runs a program on `agent-turn-complete` with one JSON argument: `type`, `thread-id`, `turn-id`, `cwd`, `input-messages`, `last-assistant-message` (no token counts) | ✅[^6] |

### Driving `codex exec` from a script

What a program needs to run Codex as a worker, one headless thread per task, the way a harness runs `claude -p`. Runs used `gpt-6-luna` at `model_reasoning_effort=low` in a throwaway git folder that Codex does not trust. `codex debug prompt-input` prints the exact prompt a run would send, without a model call, so the instruction rows were checked with it.

| Need | What worked | Status |
|---|---|---|
| Thread id and tokens | The first `--json` event, `thread.started`, carries `thread_id`; `turn.completed.usage` carries `input_tokens`, `cached_input_tokens`, `cache_write_input_tokens`, `output_tokens`, `reasoning_output_tokens`. No cost field | ✅[^15] |
| Usage after a resume | On a resumed thread `turn.completed.usage` is the thread's running total, not the new turn: 18,500 input tokens on the first run, 37,036 on the resume (18,500 + 18,536). A subagent's tokens are not in the parent's figure (the parent reported 55,842; the child thread, 16,918, was found only through the `thread_spawn_edges` table of the state database) | ✅[^15] |
| A role's instructions | No flag starts the main thread as a custom agent; the docs describe custom agents only as spawned subagents. `-c developer_instructions="<text>"` adds the text to the developer message and keeps Codex's base prompt: the run answered the role's codeword, and the resumed thread still knew it without the flag. `-c model_instructions_file=<file>` replaces the base prompt instead (21,524 characters became 92) | ✅[^15] |
| `--profile` | Takes a plain name and reads `$CODEX_HOME/<name>.config.toml`; a path is rejected, and a profile that does not exist is ignored without an error (the run still answered) | ✅[^15] |
| Model and effort | `-m <slug>`; `codex debug models` prints the catalog as JSON (12 entries; `--bundled` skips the refresh); `-c model_reasoning_effort=low`. The thread's `turn_context` recorded both | ✅[^15] |
| Sandbox | `codex exec` defaults to a read-only sandbox with approval `never`, so a refusal goes straight back to the model. With `-s workspace-write`, `npm test` ran, a write under `$HOME` failed (`operation not permitted`), and a write to `/tmp` outside the repository succeeded, because `/tmp` is writable by default; `-c sandbox_workspace_write.exclude_slash_tmp=true` and `exclude_tmpdir_env_var=true` close that | ✅[^15] |
| One shell command | Execpolicy rules match command prefixes, and a command no rule matches gets no decision (`codex execpolicy check -- ls` printed `{"matchedRules":[]}`) and falls back to the sandbox, so rules cannot allow one command only. Project `.codex/rules` load only in a trusted project. A `PreToolUse` hook on `Bash` did it: it denied `ls` and let `npm test` run | ✅[^15] |
| Resume | `codex exec resume <id> --json -m <slug> "<prompt>"`, options after `resume`: the resumed thread answered both earlier codewords | ✅[^15] |
| Leave out the user's own layer | `--ignore-user-config` drops `config.toml` only (its MCP servers and plugin choices). Still loaded: `~/.codex/AGENTS.md` (the run followed the user's instructions), `~/.codex/agents/*.toml`, `$CODEX_HOME/skills` and `~/.agents/skills`; plugins the user had disabled came back at their defaults, 36 plugin skills listed instead of 15 (`--disable plugins` removes them). `CODEX_HOME` set to an empty folder drops all of that, but the run failed with HTTP 401 ("Missing bearer"), so it needs `CODEX_API_KEY` | ✅[^15] |
| No switch for the user's `AGENTS.md` | The global instructions are read only from `$CODEX_HOME/AGENTS.override.md`, then `$CODEX_HOME/AGENTS.md` (`codex-rs/codex-home/src/instructions/mod.rs` at tag `rust-v0.166.0-alpha.6`), separately from the repository's `AGENTS.md`. With `codex debug prompt-input`, the user's file was still in the prompt under `-c project_doc_max_bytes=0` (which removed only the repository's file), `--disable plugins --disable apps --disable memories --disable multi_agent --disable skill_search`, `-c skills.bundled.enabled=false`, `--enable skip_host_skill_discovery`, `-c skills.include_instructions=false`, and a project `AGENTS.override.md` | ✅[^16] |
| A clean home that still signs in | A temporary `CODEX_HOME` (mode 700) holding a **symlink** to `~/.codex/auth.json`, a symlink to `~/.codex/auth.lock` (the lock that serialises token refreshes) and a `config.toml` with `cli_auth_credentials_store = "file"`, run with `--disable plugins --disable apps -c skills.include_instructions=false`: the run signed in with the ChatGPT login and its prompt had none of the user's `AGENTS.md`, custom agents, hooks or skills, while the repository's `AGENTS.md` still loaded. Input fell from 20,581 to 12,614 tokens for a one-word reply (prompt 77,124 → 62,031 characters); a role passed with `-c developer_instructions` was still followed. After each run the link was still a link and `~/.codex/auth.json` kept its modification time. Why the link survives a refresh, from the source only (no refresh happened): `FileAuthStorage::save` opens the path with truncate and write, no temporary file and rename, and a refresh happens only within 5 minutes of the access token's expiry or after an HTTP 401. A home with a different path does not share keyring-stored credentials, whose key is a hash of the home path. Projects trusted in the user's `config.toml` are not trusted under that home (source, not run) | ✅[^16] |
| Completion signal | A finished run ends with `turn.completed` (with `usage`) and exits 0, 0.7–2.3 s after that event. An unknown model: `error` events, then `turn.failed`, exit 1; a failed sign-in: about 10 `error` events ("Reconnecting… n/5") and `turn.failed` after 17.6 s, exit 1. The source (`exec/src/lib.rs`) also exits 1 for an interrupted turn, which sends no `turn.*` event, and for any error that is not retried. So: pass only on exit 0 with a last event `turn.completed`; `error` events alone also come from retries and warnings. Without stdin redirected, stderr prints "Reading additional input from stdin…" (use `</dev/null`) | ✅[^16] |
| Hooks for one run, trusted per run | Inline: `-c 'hooks.PreToolUse=[…]'`; the hook's key becomes `/<session-flags>/config.toml:pre_tool_use:0:0`. Its trust goes in the same way, as one whole table: `-c 'hooks.state={"<key>"={trusted_hash="sha256:…"}}'` (a dotted path does not work, because the `.` in `config.toml` splits the key). The hash comes from the app-server's `hooks/list` (`currentHash`) and covers the hook definition (the command string), not the script it runs. With both, the hooks ran in `codex exec` without the `/hooks` screen and without `--dangerously-bypass-hook-trust` | ✅[^15] |
| Project hooks | `.codex/hooks.json` loads only in a project trusted in `~/.codex/config.toml`; `-c projects."<path>".trust_level="trusted"` was refused with a message to add the project in that file. The docs mention `exec --trust`; this build has no such option | ✅[^15] |
| Path guard | A `PreToolUse` deny stopped an `apply_patch`, whose `tool_input.command` is the whole patch text with absolute paths. This build runs tools from inside a JavaScript `exec` tool, and the hooks still fired | ✅[^15] |
| A stop gate | A `Stop` hook that printed `{"decision":"block","reason":"…"}` sent the agent back with the reason as a new prompt in the same turn; the next `Stop` arrived with `stop_hook_active: true` | ✅[^15] |
| Skills | Found in the repository's `.agents/skills` (working folder, its parent, the repository root), `~/.agents/skills`, `$CODEX_HOME/skills` (not in the docs), `/etc/codex/skills`, built-in skills and plugins; symlinked folders are followed. A `skills.config` entry with a `path` only turns a skill on or off; it does not add one, so a skill from another folder needs a symlink into one of these | ✅[^15] |
| Subagents with their own model | `-c 'agents.reviewer={description="…",config_file="/abs/reviewer.toml"}'` declared a role for one run; it appeared as an `agent_type` of `spawn_agent`, and the child ran `gpt-5.6-luna` while the parent ran `gpt-6-luna` | ✅[^15] |
| The TypeScript SDK | `@openai/codex-sdk` 0.174.0 is a thin wrapper (about 550 lines of JavaScript): it spawns `codex exec --experimental-json`, writes the prompt to stdin, parses the JSON Lines events and puts `resume <id>` last. `npm install` pulled the CLI `@openai/codex` 0.174.0 with its darwin-arm64 binary, 354 MB in `node_modules`; the rollout recorded `cli_version` 0.174.0 and `originator` `codex_sdk_ts`. `codexPathOverride` set to the installed 0.166.0-alpha.6 binary also worked. Its `env` option replaces the whole environment, so `PATH` and `HOME` must be passed with `CODEX_HOME` | ✅[^17] |
| SDK options against the CLI flags | `config: {features: {plugins: false, apps: false}}` gives nearly the same prompt as `--disable plugins --disable apps` (56,350 against 56,348 bytes in `codex debug prompt-input`); `config.developer_instructions` carried the role. A one-word reply with the symlinked home took 12,286 input tokens on 0.174.0 and 12,645 on 0.166. `config` turns nested objects into dotted paths, which breaks `hooks.state` (the key's `.config.toml` is split); a raw `configOverrides` string passed it through unchanged (arguments checked, hook not run) | ✅[^17] |
| SDK results and failures | `run()` returns `{items, finalResponse, usage}` once the turn ends; an unknown model throws a plain `Error` with the server's message; aborting through `signal` throws `AbortError` and ends `codex`, but a `sleep 30` the agent had started stayed alive with parent PID 1, so a harness must kill the whole process group. A binary that exits 0 without `turn.completed` makes `run()` resolve with `usage: null` and no error. Commands the sandbox denied were missing from the SDK's items too (2 cases), only in the rollout; a non-zero exit shows as `status: "failed"`. `resumeThread(id)` keeps the context but not the thread options (model, sandbox), which must be passed again; usage stays cumulative (25,277 → 38,132 → 64,284 → 91,961) | ✅[^17] |
| MCP servers for one run | With the temporary home above, `-c 'mcp_servers.<id>={command="…",args=[…],default_tools_approval_mode="approve"}'` added a stdio server for that run. Without the approval key the call failed: its `mcp_tool_call` item ended `status: "failed"` with "MCP tool call requires approval, but approval policy is never", and the turn went on and exited 0. With `approve` the call completed. The docs list `auto`, `prompt`, `writes` and `approve` for `mcp_servers.<id>.default_tools_approval_mode` and for the per-tool `mcp_servers.<id>.tools.<tool>.approval_mode` | ✅[^4][^18] |
| Hook input for MCP and shell calls | `PreToolUse` got `tool_name: "mcp__<server>__<tool>"` (`mcp__echo__echo`) with the call's arguments as `tool_input`, and a shell call as `tool_name: "Bash"` with `tool_input.command: "ls"` while the `--json` event showed `/bin/zsh -lc ls`. The `--json` item for an MCP call is `mcp_tool_call` with `server`, `tool`, `arguments`, `result`, `error` and `status` | ✅[^18] |
| Reads outside the working folder | Under `-s workspace-write`, `cat` of a file in another folder (outside the repository the run started in) succeeded (macOS, one file checked); the sandbox limits writes to the workspace, and did not block this read | ✅[^18] |
| One worker turn, measured | `gpt-6-luna` at medium effort, a role in `developer_instructions` and a brief for one small story: 38 s, 15 completed items, `input_tokens` 77,632 of which `cached_input_tokens` 72,416, `output_tokens` 1,089, `reasoning_output_tokens` 200; 0.0448 credits at the Standard rates (computed by the script; Codex reports no cost) | ✅[^5][^18] |
| zsh heredocs with `/tmp` excluded | With `exclude_slash_tmp=true`, zsh heredocs failed ("can't create temp file for here document"): zsh writes them under `TMPPREFIX` (default `/tmp/zsh`), not `TMPDIR`. With `TMPDIR` and `TMPPREFIX` set to a scratch folder and `exclude_tmpdir_env_var=false`, `codex sandbox` ran the heredoc while `/tmp` stayed blocked | ✅[^17] |

**Gaps a harness must cover** ✅[^15]:
- **Failed and denied tool calls may not appear in `--json`:** on 0.166.0-alpha.6 only successful commands came out as `command_execution` items; a write that exited 1 was only in the rollout file. On 0.174.0, through the SDK, a non-zero exit showed as `status: "failed"` and only commands the sandbox denied were missing (see "SDK results and failures"); whether the 0.166 write was a sandbox denial was not recorded. A script needs the rollout file or a hook log to see refusals.
- **Per-turn cost needs the difference between totals** on a resumed thread, and subagent threads read separately.
- Hook input reports `permission_mode: "bypassPermissions"` when approval is `never`.

### Config keys that change token use (`~/.codex/config.toml`)

| Key | Default | Effect | Status |
|---|---|---|---|
| `model_auto_compact_token_limit` | model default | Token count that triggers automatic compaction | ✅[^4] |
| `model_auto_compact_token_limit_scope` | `total` | `body_after_prefix` counts only growth after the carried prefix | ✅[^4] |
| `compact_prompt` | built-in | Replaces the compaction prompt | ✅[^4] |
| `model_context_window` | model value | Context window Codex assumes | ✅[^4] |
| `tool_output_token_limit` | not stated | Tokens kept per tool output in history | ✅[^4] |
| `mcp_servers.<id>.tools.<tool>.output_token_limit` | model truncation | Output budget for one MCP tool | ✅[^4] |
| `skills.max_context_tokens` | 2% of the context window, max 10,000 | Budget for the list of available skills | ✅[^4] |
| `project_doc_max_bytes` | 32 KiB | Combined size of `AGENTS.md` files read, root to current directory | ✅[^7] |
| `model_reasoning_effort`, `plan_mode_reasoning_effort` | model / preset | `low` … `ultra`; less effort, fewer reasoning tokens | ✅[^4] |
| `model_reasoning_summary`, `model_verbosity`, `hide_agent_reasoning` | auto / model | Shorter or no reasoning summaries; terser answers | ✅[^4] |
| `web_search` | `cached` (`live` with full access) | `disabled` removes web results from context | ✅[^4] |
| `service_tier = "fast"` with `[features] fast_mode = true` | standard | Fast mode by default | ✅[^8] |
| `[agents] max_concurrent_threads_per_session` (legacy `max_threads`) | Codex chooses | Open subagent threads per session | ✅[^4][^10] |
| `[agents] default_subagent_model`, `default_subagent_reasoning_effort` | inherit | Cheaper model or effort for subagents | ✅[^10] |

### Global instructions that point to other files

Codex has no import syntax for `AGENTS.md` (Claude Code has `@path` imports; Copilot CLI loads every `~/.copilot/instructions/*.instructions.md` itself). A global `~/.codex/AGENTS.md` can only ask Codex, in prose, to read other files.

| Behavior | Observed | Status |
|---|---|---|
| A global `AGENTS.md` that says "read and follow these files" | Codex ran `cat` on each of the three named files before answering, in all 10 sessions, whatever the task, a one-line email included | ✅[^14] |
| Cost of those reads | The email took 51,137 and 51,093 input tokens with the pointer file (three files, about 3,400 tokens), against 22,542 and 22,516 with a 7-line core that names files to read only on a trigger | ✅[^14] |
| A conditional pointer ("if the message begins with `pattern:`, read X") | Followed: the pattern file was read in both `pattern:bugfix` sessions and in neither email session | ✅[^14] |

### What breaks the prompt cache

| Cause | Why | Status |
|---|---|---|
| Tools change mid-conversation (an MCP server sends `tools/list_changed`) | Tool definitions are part of the prefix | ✅[^1] |
| Model changes | The model-specific instructions are early in the prompt | ✅[^1] |
| Sandbox, approval mode or working directory changes | Codex appends a new message instead of editing the old one, to limit the damage | ✅[^1] |
| Compaction | Codex calls `/responses/compact`; the history is replaced by a list with an encrypted `compaction` item | ✅[^1] |

### Multi-agent and throughput options

| Option | What runs | Token effect | Status |
|---|---|---|---|
| Subagents (on by default, `agents.enabled = true`) | Built-in `default`, `worker`, `explorer`; custom ones in `~/.codex/agents/` or `.codex/agents/` (TOML: `name`, `description`, `developer_instructions`, optional `model`, `model_reasoning_effort`) | Each does its own model and tool work: more tokens than one agent; summaries return to the parent. Best for read-heavy parallel work | ✅[^10] |
| Subagent permissions | Inherit the parent turn's sandbox and approvals | A new approval that cannot be shown fails back to the parent | ✅[^10] |
| `codex exec` in scripts and CI | Non-interactive runs, with `--json` usage per turn | Usage counts against the same plan or API key | ✅[^2] |
| Fast mode (`/fast`) | Faster supported models (1.5× for GPT-5.6) | Uses included limits at 2.5× the Standard rate; credits at 2× | ✅[^8] |
| Ultrafast | Up to 8× faster on GPT-6 Astra (Pro $500, eligible Enterprise and Edu) | 8× included limits; 6× credits | ✅[^8] |

### Billing

| Item | Fact | Status |
|---|---|---|
| Plans | ChatGPT plans include Codex; limits run in a short window and a weekly window (300 and 10080 minutes in the local records) | ✅[^5][^9] |
| Where to check | Usage dashboard at chatgpt.com/codex/settings/usage, or `/status` | ✅[^5] |
| Credits per million tokens (Standard speed) | GPT-6 Astra 250 input / 25 cached / 1,250 output; GPT-6.1 Sol 50 / 2.5 / 250; GPT-6 Luna 2.5 / 0.25 / 12.5 | ✅[^5] |
| API key | API token pricing instead of plan limits | ✅[^8] |
| Official tips | Precise prompts, fewer source files, outputs sized to the need, smaller or nested `AGENTS.md`, fewer MCP servers | ✅[^5] |

## Lookup notes
- Never add `cached_input_tokens` to `input_tokens`: it is already inside. `threads.tokens_used` and `total_tokens` measure processed volume, not cost.
- The rollout format is not documented and changes with versions (`token_usage_record` is newer than `token_count`); the per-response records summed to exactly Codex's own thread total in all 4 threads tested ✅[^9].
- Subagent threads have their own rollout files; find them through `thread_spawn_edges` ✅[^9].
- In `codex exec --json`, a `command_execution` item's `exit_code` belongs to the whole command line. Codex chains commands, so a command can read a file and still fail: `cat AGENTS.md services/payments/AGENTS.md; command -v code-review-graph; rg … | rg 'graph|sqlite'` printed both files and exited 1 because the last search found nothing ✅[^14]. To tell whether a file was read, match the command text of every command, not only those that exited 0; scoring only exit-0 commands misscored 1 of 44 benchmark runs ✅[^14].

## Takeaways
- For one thread, `/status`; for a script, `codex exec --json` and sum `turn.completed.usage`; for a fleet, `[otel]`.
- Keep the tool set and model fixed during a thread; add MCP servers only when needed.
- Use subagents for read-heavy parallel work and give them a cheaper `default_subagent_model`.
- In `codex exec` (approval `never`), give each MCP server `default_tools_approval_mode = "approve"` and let a `PreToolUse` hook decide each `mcp__<server>__<tool>` call; without it every MCP call fails.

## Used by
- _Not cited by any rule yet._

## Verification status
- Verified: 114 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/) — OpenAI (Michael Bolin), 2026. Backs: shared harness, cache-miss causes, appended config messages, `/responses/compact`. [^1]
- [Non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode) — OpenAI, living. Backs: `codex exec --json` events and usage, `-o`, `--output-schema`, `--ephemeral`, `resume`. [^2]
- [Developer commands](https://learn.chatgpt.com/docs/developer-commands) — OpenAI, living. Backs: `/status`, `/usage`, `/statusline`, `/compact`, `/new`, `/fork`, `/fast`, `/agents`, `/debug-config`. [^3]
- [Configuration Reference](https://learn.chatgpt.com/docs/config-file/config-reference) — OpenAI, living. Backs: config keys and defaults. [^4]
- [Pricing](https://learn.chatgpt.com/docs/pricing) (Codex docs) — OpenAI, living. Backs: limits, dashboard, credit rates, no cache-write charge, tips. [^5]
- [Advanced Configuration](https://learn.chatgpt.com/docs/config-file/config-advanced) — OpenAI, living. Backs: OTel events and metrics, analytics opt-out, `notify` payload. [^6]
- [Custom instructions with AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md) — OpenAI, living. Backs: discovery order, 32 KiB limit. [^7]
- [Speed](https://learn.chatgpt.com/docs/agent-configuration/speed) — OpenAI, living. Backs: Fast and Ultrafast rates, API-key billing. [^8]
- `~/.codex/sessions/2026/10/*/rollout-*.jsonl`, `~/.codex/state_5.sqlite` (read from a copy), `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex --version` — local test, 2026-10-30, Codex CLI 0.164.0-alpha.11.1: record types, fields, rate-limit windows, `tokens_used` = input + output, per-response sums = thread totals in 4 threads; docs URL redirect checked with `curl`. [^9]
- [Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) — OpenAI, living. Backs: built-in agents, TOML fields, `[agents]` keys, inheritance, token warning. [^10]
- [Hooks](https://learn.chatgpt.com/docs/hooks) — OpenAI, living. Backs: hook locations, trust, events, input and output fields, `PreToolUse` on `spawn_agent` and its deny forms, transcript stability warning. [^11]
- [codex-rs/core/src/tools/registry.rs at rust-v0.164.0-alpha.11](https://github.com/openai/codex/blob/rust-v0.164.0-alpha.11/codex-rs/core/src/tools/registry.rs), [hook_names.rs](https://github.com/openai/codex/blob/main/codex-rs/core/src/tools/hook_names.rs), [tools/mod.rs](https://github.com/openai/codex/blob/main/codex-rs/core/src/tools/mod.rs), [tools/router.rs](https://github.com/openai/codex/blob/main/codex-rs/core/src/tools/router.rs), [multi_agents_spec.rs](https://github.com/openai/codex/blob/rust-v0.164.0-alpha.11/codex-rs/core/src/tools/handlers/multi_agents_spec.rs) — OpenAI, read 2026-11-03 (also `registry.rs` at [rust-v0.166.0](https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/core/src/tools/registry.rs)). Backs: hook tool names and aliases, flat names, encrypted collaboration arguments, `task_name` rules. [^13]
- `codex exec` runs (codex-cli 0.164.0-alpha.11.1) with the workflow guard's trusted hooks, a logging wrapper on the hook's stdin, and the session's rollout file — local test, 2026-11-03 (agent-config `specs/019-workflow-graph/`). [^12]

- Harness capability probe, local test, 2026-12-06: codex-cli 0.166.0-alpha.6, `gpt-6-luna` (low effort) and `gpt-5.6-luna` for a subagent, 6 billed `codex exec` runs plus one that failed with HTTP 401, in a throwaway untrusted git folder: `--json`, `exec resume`, `-c developer_instructions`, `-c model_instructions_file`, `--profile`, `-s workspace-write` with writes under `$HOME` and `/tmp`, `--ignore-user-config`, `CODEX_HOME` set to an empty folder, inline `-c hooks.PreToolUse` and `hooks.Stop` with `-c hooks.state` trust (hashes from the app-server `hooks/list`), and `-c agents.<name>` subagents; free checks with `codex debug prompt-input`, `codex debug models`, `codex execpolicy check`, and the `threads` and `thread_spawn_edges` tables of a copy of the state database. Nothing under `~/.codex` was edited and no auth file was copied. [^15]
- Global-instruction isolation probe, local test, 2026-12-06: codex-cli 0.166.0-alpha.6 and its source at tag `rust-v0.166.0-alpha.6` (`codex-home/src/instructions/mod.rs`, `login/src/auth/storage.rs`, `login/src/auth/manager.rs`, `config/src/types.rs`, `exec/src/lib.rs`); `codex debug prompt-input` with each candidate flag in a throwaway git folder whose `AGENTS.md` held a marker; 6 `codex exec --json` runs with `gpt-6-luna` at low effort (normal home and the symlinked temporary home, with and without `-c developer_instructions`, an unknown model, an empty home). The token's remaining lifetime (65.5 hours) was printed without any token value; nothing under `~/.codex` was edited and no auth file was copied. [^16]
- Local benchmark, 2026-11-07, re-checked 2026-11-09 — Codex CLI 0.166.0-alpha.6 (bundled in the ChatGPT app), `codex exec --ignore-user-config --ephemeral --json -m gpt-6.1-sol -c model_reasoning_effort="medium"`. Variant A: a copy of this repo's `codex/AGENTS.md` and the three `copilot/instructions/*.instructions.md` files, byte-identical to the repo on 2026-11-09. Variant B: a 7-line core with conditional reads. Five prompts, two runs each per variant. Event logs `~/Documents/Codex/2026-11-06/referenced-chatgpt-conversation-this-is-an/work/bench/out/codex-*.jsonl`, scored in `…/outputs/cli-instructions-benchmark.csv`; on 2026-11-09 the CSV totals were re-added and every run's commands were re-read, including those that exited non-zero. [^14]

- Codex TypeScript SDK probe, local test, 2026-12-07: `@openai/codex-sdk` 0.174.0 (with `@openai/codex` 0.174.0) installed in a throwaway folder with V's approval, Node.js 24.22.1, `gpt-6-luna` at low effort, 7 billed turns plus one rejected unknown model, the symlinked temporary `CODEX_HOME`; the SDK's JavaScript read for its arguments; `codex sandbox` for the heredoc check; a fake binary for the missing `turn.completed` case. `~/.codex/auth.json` kept its modification time. [^17]
- MCP and worker probe, local test, 2026-12-19: codex-cli 0.166.0-alpha.6, macOS arm64, Node.js 24.22.1, `gpt-6-luna`; two `codex exec` runs at low effort with a minimal stdio MCP server (one `echo` tool) and a `PreToolUse` hook that logged its input, the first without and the second with `default_tools_approval_mode="approve"`; three worker runs at medium effort started by a harness script (archkit `spawn`) in throwaway git repositories, with the temporary home, a per-run `PreToolUse` hook and the MCP server: one story (test first, then code, `node --test` passing) and twice a write probe. [^18]

## Related
- `ai-agents/agent-token-accounting.md`
- `ai-agents/measure-agent-tokens.md`
- `ai-agents/claude-code-usage-reference.md`
- `ai-agents/token-saving-tools.md`
