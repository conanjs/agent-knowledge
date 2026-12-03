# Round of 2026-12-03: shared brief for every agent

V (the owner) approved this round in chat on 2026-12-03. Read this file first, then your own task.

## Machine
- Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads, AVX2, no AVX-512), 31.8 GB, AC power.
- Smart App Control is off (`VerifiedAndReputablePolicyState` = 0). Never change any security setting.
- Label native results "Windows 11 x64 native (Smart App Control off)". Label container results with the image and its digest.

## Toolchains (use these, do not install other versions unless your task says so)
- Docker Desktop 29.9.2, linux/amd64. WSL Ubuntu-24.04 (stopped; start only if your task needs it).
- Git for Windows 2.56.0 at `D:\win11-software\Git` (Git Bash works).
- Node.js: `node` on PATH is 24.22.1 (nvm). Also `%LOCALAPPDATA%\Programs\node-lab\{22.23.4,24.22.1,25.7.0}\node.exe`.
- .NET SDK 10.0.401: `%LOCALAPPDATA%\Microsoft\dotnet\dotnet.exe`. VS Build Tools 2026 18.12.1 (C++ workload, MSVC 14.52).
- CPython 3.15.2: `%LOCALAPPDATA%\Programs\python-lab\3.15.2\python.exe`, and the free-threaded build in `3.15.2-freethreaded`.
- Go 1.27.4: `%LOCALAPPDATA%\Programs\go-lab\1.27.4\go\bin\go.exe` (set `GOTOOLCHAIN=local`).
- Bun 1.4.5 (Scoop). Rust via rustup (MSVC host). Temurin 21 and PostgreSQL zips under `D:\Company\labs-windows\native-java\` (`jdk\`, `pg\`).

## Rules
1. **Your own worktree and branch.** `git -C D:\Company\agent-knowledge worktree add D:\Company\ak-wt\<name> -b <branch> origin/main` (run `git -C D:\Company\agent-knowledge fetch -q origin` first). Edit only there. Lab files go under `D:\Company\labs-windows\round-1203\<name>\`; commit to the repo only the programs and outputs a doc cites.
2. **No timing measurements.** Other agents run at the same time, so timings would be noisy. If your task needs one, write the script, run it once for correctness only, and put the exact command in your report under "Timing for the quiet wave". Directions or orders seen under load are not evidence.
3. **Knowledge docs.** Follow `AGENTS.md` and `frameworks/knowledge/index.md` of the repo. New docs are `knowledge-doc/v1` (or `deep-dive/v1` when the task says deep dive). Every claim gets ✅ with a source you read or a run you recorded (what, how, version, date 2026-12-03). Never erase correct content (KB-13): fix what is wrong, add what is new, and list any removal with its reason in your report. Before committing, apply `plugin/skills/review-knowledge-doc/SKILL.md` and run `pnpm run verify-before-commit` (it must pass, except the evaluate-research scenarios if they still fail on Windows; say so).
4. **Downloads** only from official sources (NuGet, Maven Central, PyPI, npm, Docker Hub official or vendor images, vendor sites), only what your task needs; check checksums where published; list every download in your report. Never accept a licence that is not an OSI open-source licence; stop and report instead.
5. **Docker:** name your containers `r1203-<name>-…`, remove them when done, and do not remove images, volumes or containers you did not create.
6. **Tracker:** only `node %USERPROFILE%\.agent-config\hooks\tracker\tracker.mjs` in your worktree (`--close <id> --note "…"`, `--update <id> --next "…"`, `--add "<title>" --next "<step>"` only for a real leftover). Never hand-edit TRACKER.md.
7. **Privacy:** no personal names, emails or `C:\Users\<name>` paths in anything committed; write `%LOCALAPPDATA%`, `%TEMP%`, `%USERPROFILE%`.
8. **Commit** on your branch; the message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do not push.
9. **Report back:** what ran (commands, versions), the key results with exact output lines, files changed, the commit SHA, the check results, downloads, what failed, and what is left.
