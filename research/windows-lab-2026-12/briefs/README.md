# The briefs the Windows lab agents worked from (2026-12-02 and 2026-12-03)

Copied on 2026-12-03, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. They record the machine, the toolchains and the rules every run in `research/**/windows-lab-*` followed.

| File | From | What it is |
|---|---|---|
| `windows-lab-brief.md` | `C:\Users\doqua\AppData\Local\Temp\claude\08ac4b108ef42ad1\cc5c2db2-f096-4709-b588-1c5a1813f02a\scratchpad\windows-lab-brief.md` (the coordinating session's scratchpad), 2026-12-02 07:51 UTC | The first Windows lab of 2026-12-02 (wave 1, Smart App Control on): machine facts, toolchain paths, rules (no admin rights, no timing claims while agents run in parallel) |
| `NATIVE-BRIEF.md` | `D:\Company\labs-windows\NATIVE-BRIEF.md`, 2026-12-02 16:24 UTC | The native rerun of the same evening after V turned Smart App Control off: admin steps allowed through UAC (User Account Control) prompts V approves, wave A (no timing) and wave B (timing alone on the machine, see `../wave-b/`) |
| `ROUND-1203-BRIEF.md` | `D:\Company\labs-windows\ROUND-1203-BRIEF.md`, 2026-12-03 01:19 UTC | The round of 2026-12-03 (the `round-1203\` lab folders): machine, toolchains, rules (own worktree, no timing, official downloads only, container names `r1203-<name>-…`) |

`NATIVE-BRIEF.md` points at `windows-lab-brief.md` by its scratchpad path; this folder keeps both side by side.

Left out: nothing.
