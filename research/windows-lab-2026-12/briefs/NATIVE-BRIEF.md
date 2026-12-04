# Native Windows rerun brief (agent-knowledge, 2026-12-02, evening)

## Goal
Earlier today these tracker items ran on this machine. Many of those runs used WSL or Docker linux/amd64 containers,
or were blocked by Smart App Control. V has now turned Smart App Control off, is at the machine, and asked to:
- re-run on **Windows native** everything that ran only in Linux or was blocked;
- run the admin-only steps, because V can approve UAC prompts;
- record native Windows results next to the existing macOS and Linux x64 results.

Read the shared brief first (machine facts, toolchain paths, rules):
`C:\Users\doqua\AppData\Local\Temp\claude\08ac4b108ef42ad1\cc5c2db2-f096-4709-b588-1c5a1813f02a\scratchpad\windows-lab-brief.md`.
This file overrides that brief where they differ.

## Changes since that brief
- **Smart App Control is OFF** (`HKLM\SYSTEM\CurrentControlSet\Control\CI\Policy` `VerifiedAndReputablePolicyState` = 0).
  Locally built binaries, Git Bash, unsigned adapters and so on now start.
  - Record both states for each check: "blocked while Smart App Control was on (earlier today)", then the native
    result now.
- **Git Bash starts**: `D:\win11-software\Git\usr\bin\bash.exe`, the official Git for Windows 2.56.0, installed on D:.
  The Bash tool may work now, but use PowerShell unless you need bash.
- **Admin steps are allowed.** V is at the machine and approves each UAC prompt.
  - Start elevated work with `Start-Process -Verb RunAs -Wait ...` and capture its output to a file. The shell itself
    is not elevated.
  - Keep elevated steps few and say what each one does. Never change a security setting.
- **Visual Studio Build Tools 2026 with the C++ workload** (VCTools) is being installed. It provides the MSVC linker
  for Native AOT and Rust MSVC. Check with:
  `"C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe" -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`.
  If it is not there yet, do your other steps first.
- **Downloads and user-level installs** of the official toolchains your items need are approved. Check signatures
  and checksums. Examples: Temurin JDK zips, the Go 1.27.4 Windows zip, rustup with the MSVC host, EDB PostgreSQL
  Windows binaries (zip), the npm Electron, NuGet packages.
- **Worktree.** Yours is `D:\Company\ak-wt\nat-<stack>`, branch `kb/native-<stack>`, based on PR #52's branch
  `kb/windows-lab-2026-12-02`. Commit there and never push.
- **Timing rules.** Wave A (now) runs several agents at once, so no timing claims.
  - Prepare your native timing runs: build them and smoke-test with tiny counts.
  - Report the exact commands and run time for wave B, which runs alone on a quiet machine.
  - If your item has no timing part, finish it fully.
- **Recording.** Label every native row "Windows 11 x64 native (Smart App Control off)" with the toolchain versions.
  - Keep the macOS and Linux x64 rows.
  - Where a Linux-only check has no native Windows meaning (for example `vm.overcommit_memory`), run the nearest
    Windows equivalent if one exists, cite the Windows docs for it, or record why there is none.
- **Tracker.** Update or close items with tracker.mjs. Never add new items; list the ones you want in your report, and
  I add them at integration. Item ids must not collide across branches.
- **Before committing:** run `pnpm run verify-before-commit` (all 128 scenarios should pass on this base) and the
  review-knowledge-doc checklist. No personal names and no `C:\Users\<name>` paths in any doc.

## Report
Per item:
- what ran natively, with commands and versions;
- what matched the earlier runs and what differed;
- what is still blocked, and why;
- your commit SHA;
- the wave-B timing commands and run times;
- the tracker items you want added.
