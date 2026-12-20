# Fix-up lab on Windows 11 (2026-12-21)

`FixupLab.cs` (four follow-up tests to `HandleLab.cs`, `CritSecLab.cs` and `IocpLab.cs`), built with the C# compiler
that ships with Windows and run three times. Raw output only; nothing here is interpreted.

## Program
- `FixupLab.cs` is byte for byte `research/windows/handles-and-critical-sections-2026-12-21/lab/FixupLab.cs` on branch
  `origin/kb/windows-file-handles-and-critical-section` (commit `e2649c65`), fetched with
  `git show origin/kb/windows-file-handles-and-critical-section:research/windows/handles-and-critical-sections-2026-12-21/lab/FixupLab.cs > FixupLab.cs`.
  Git blob id of both: `29cfe7b0086097ad390e2c0e49d7876d90ec32a3` (229 lines, 14,149 bytes).
- It compiled as it is, with no compiler messages: no `compile-fix.diff`, no change to any test.
- `FixupLab.exe` (15,360 bytes) is not committed.

## Machine
- `ver`: `Microsoft Windows [Version 10.0.26300.10251]` (Windows 11 Pro, 64-bit).
- CPU: Intel(R) Core(TM) i7-10750H CPU @ 2.60GHz, 12 logical processors (the program's first line also prints 12).
- `%TEMP%` is `C:\Users\doqua\AppData\Local\Temp`; drive C: is NTFS (PowerShell `Get-Volume -DriveLetter C`:
  `FileSystem : NTFS`).
- Date: 2026-12-20 about 17:25 UTC (2026-12-21 00:25 local, UTC+7). Run by a Claude Code agent from Git Bash, no
  administrator rights, no debugger attached.

## Compiler
- Path: `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`
- Version lines (`csc.exe /help`): `Microsoft (R) Visual C# Compiler version 14.8.10001.0`, `for C# 5`.

## Commands, in the order run (from this folder)
| # | Command | Exit code | Wall time |
|---|---|---|---|
| 1 | `MSYS_NO_PATHCONV=1 C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:FixupLab.exe FixupLab.cs` | 0, no messages | – |
| 2 | `./FixupLab.exe > fixup-output-1.txt 2>&1` | 0 | 3,272 ms |
| 3 | `./FixupLab.exe > fixup-output-2.txt 2>&1` | 0 | 3,153 ms |
| 4 | `./FixupLab.exe > fixup-output-3.txt 2>&1` | 0 | 3,148 ms |

- `MSYS_NO_PATHCONV=1` stops Git Bash from rewriting the `/nologo`-style switches into Windows paths, so `csc.exe`
  receives exactly the command line above.
- Each run was inside `timeout 90` (Git Bash), to stop a hung run; none reached the limit. Wall time is Git Bash
  `date +%s%N` before and after.
- No run printed `TEST FAILED WITH AN EXCEPTION`; every run ends with `done`.
- After the runs, no `FixupLab.exe` process was left and no `fixup-lab-*` file or hard link was left in `%TEMP%`.

## Output files
| File | Content |
|---|---|
| `fixup-output-1.txt` | Run 1, tests T1–T4 |
| `fixup-output-2.txt` | Run 2, tests T1–T4 |
| `fixup-output-3.txt` | Run 3, tests T1–T4 |

## The tests (the program prints its own titles)
| Test | What it does |
|---|---|
| T1 | The identity of a file (volume serial number, file index) through four handles and a hard link |
| T2 | What the SpinCount field of a critical section holds for different requested values |
| T3 | Four threads contending for 1 s on three critical-section settings, with the field's real value printed |
| T4 | 200 overlapped reads of a cached 1 MiB file, without and with the skip mode: how many return TRUE at once, and whether a completion packet arrives |
