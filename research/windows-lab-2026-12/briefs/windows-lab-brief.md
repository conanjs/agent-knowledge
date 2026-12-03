# Windows lab brief (shared by every agent working on agent-knowledge tracker items, 2026-12-02)

## Goal and authority
V asked, in this chat on 2026-12-02, to complete the Windows-related items of agent-knowledge's TRACKER.md on this
Windows machine, with extra verification effort, and allowed installing and downloading whatever the items need.
Record every result in the doc the item names, and say on which machine and architecture it ran.

## The machine (write these facts into each recorded run, as the doc's style allows)
- ASUS ROG Strix G512LI laptop, on AC power, Windows power plan "Performance"
- Windows 11 Pro 10.0.26300 (build 26300), x64
- Intel Core i7-10750H (Comet Lake, 6 cores / 12 threads, 2.6 GHz base): has SSE4.2 and AVX2, no AVX-512
- 31.8 GB RAM
- Smart App Control is ON. It blocks unsigned binaries and DLLs, for example Git Bash's msys-2.0.dll and uv's
  python3.15.exe trampoline ("An Application Control policy has blocked this file"). Record such blocks as findings.
- Docker Desktop 29.9.2, linux/amd64 engine (x86-64 Linux containers)
- WSL 3.0.5, distro `Ubuntu-24.04` (x86_64), user `vinh`: Node 24.23.0, git 2.43.0. Run with
  `wsl -d Ubuntu-24.04 -- bash -lc "<command>"` (the default distro is docker-desktop; always pass -d)

## Toolchains (all signed, all start under Smart App Control)
- .NET SDK 10.0.401, runtime 10.0.12, WindowsDesktop 10.0.12: `%LOCALAPPDATA%\Microsoft\dotnet\dotnet.exe`
  (same versions as the macOS lab). Set `DOTNET_CLI_TELEMETRY_OPTOUT=1` and `DOTNET_NOLOGO=true` in lab shells.
- Node.js (official zips, SHA-256 checked): `%LOCALAPPDATA%\Programs\node-lab\22.23.4\node.exe`,
  `...\24.22.1\node.exe`, `...\25.7.0\node.exe`. Call node.exe directly; the nvm-windows shim adds startup overhead.
- CPython 3.15.2 (python.org NuGet package): `%LOCALAPPDATA%\Programs\python-lab\3.15.2\python.exe`; CPython 3.12.7
  via pyenv-win (`python`).
- Bun 1.4.5 installed with Scoop: `%USERPROFILE%\scoop\apps\bun\1.4.5\bun.exe` (signed) and the Scoop shim
  `%USERPROFILE%\scoop\shims\bun.exe` (unsigned, but it starts).
- Chrome: `C:\Program Files\Google\Chrome\Application\chrome.exe`

## Rules
1. Use the PowerShell tool only. The Bash tool cannot run here (Git Bash is blocked). For POSIX shell scripts, use WSL
   or a Docker container.
2. Edit only inside your own worktree (given in your brief). Commit there, on its branch. Never push: agent-knowledge is
   a PUBLIC repository and V approves each push. Never touch D:\Company\agent-knowledge itself or other worktrees.
3. Nothing that needs administrator rights: this shell is not elevated and no one can answer a UAC prompt. If an item
   needs admin rights or a paid licence, record it as blocked, with the reason.
4. Timing-sensitive measurements are NOT for wave 1: other agents run at the same time. Do behaviour checks only, and
   leave timing claims for the quiet-machine pass (say which ones in your report).
5. Before writing a doc, read `frameworks/knowledge/index.md`, `frameworks/knowledge/schemas/_system.md`, the doc's
   schema, and `plugin/skills/review-knowledge-doc/SKILL.md`. Every claim is marked ✅ with a source you opened or a
   recorded run (what ran, versions, OS and machine, date, result). Windows results go next to the macOS ones, as
   their own rows, columns or paragraphs. Never overwrite or delete macOS results. Never shorten a doc silently.
6. Public repo, so no personal data in docs: no user name, no `C:\Users\<name>` paths. Write `%LOCALAPPDATA%`,
   `%TEMP%` or `%USERPROFILE%` instead.
7. Update the tracker only with `node $HOME\.agent-config\hooks\tracker\tracker.mjs` run from your worktree root:
   `--update T-n --next "..."` for partial progress, `--close T-n --note "..."` when done. Never edit TRACKER.md by
   hand.
8. Before committing: `pnpm run verify-before-commit` from the worktree root (dependencies are installed), fix every
   FAIL in your docs, then work through the review-knowledge-doc checklist. Known unrelated failure: 4 scenarios of
   `frameworks/knowledge/tools/evaluate-research/tests/evaluate-research.feature` fail on Windows (T-105, being fixed
   on another branch). Also update each changed doc's claim count, `last-verified`, `last-updated` and `applies-to`.
9. Noise to ignore: after each Edit or Write you may see "PostToolUse:Edit hook blocking error ... No stderr output".
   It comes from another repo's hook that cannot start Git Bash; the edit itself succeeded.
10. Commit message: what ran, what was recorded, what was not run and why. End it with the line
    `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Report back (your final message)
Per tracker item: what ran (commands, versions), what matched macOS, what differed, what could not run and why; the
files changed; the commit SHA on your branch; the verify-before-commit result; timing claims left for the quiet pass.
