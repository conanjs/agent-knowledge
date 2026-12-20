# Handle and critical-section labs on Windows 11 (2026-12-21)

`HandleLab.cs` (eleven tests of Windows handles, file handles in the centre) and `CritSecLab.cs` (eight tests of the
critical section next to a mutex and an SRW lock), built with the C# compiler that ships with Windows and run three
times each. Raw output only; nothing here is interpreted.

## Programs
- Both files are byte for byte the files in `research/windows/handles-and-critical-sections-2026-12-21/lab/` on branch
  `origin/kb/windows-file-handles-and-critical-section` (commit `481a8d47`), fetched with
  `git show origin/kb/windows-file-handles-and-critical-section:research/windows/handles-and-critical-sections-2026-12-21/lab/<file> > <file>`.

  | File | Git blob id (fetched and committed) | Lines | Bytes |
  |---|---|---|---|
  | `HandleLab.cs` | `6d2067166cf4472fc912ed73a9fac5777dade349` | 426 | 27,788 |
  | `CritSecLab.cs` | `6c2b413277a52975df664f416918d3424a89e0cb` | 323 | 18,234 |

- Both compiled as they are, with no compiler messages: no `compile-fix.diff`, no change to any test.
- `HandleLab.exe` (26,112 bytes) and `CritSecLab.exe` (20,992 bytes) are not committed.

## Machine
- `ver`: `Microsoft Windows [Version 10.0.26300.10251]` (Windows 11 Pro, 64-bit).
- CPU: Intel(R) Core(TM) i7-10750H CPU @ 2.60GHz, 12 logical processors (CritSecLab's first line also prints 12).
- `%TEMP%` is `C:\Users\doqua\AppData\Local\Temp`; drive C: is NTFS (PowerShell `Get-Volume -DriveLetter C`:
  `FileSystem : NTFS`). `fsutil fsinfo volumeinfo C:` answered `Error 5: Access is denied.` without administrator rights.
- Date: 2026-12-20 about 17:11 UTC (2026-12-21 00:11 local, UTC+7). Run by a Claude Code agent from Git Bash, no
  administrator rights, no debugger attached.

## Compiler
- Path: `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`
- Version lines (`csc.exe /help`): `Microsoft (R) Visual C# Compiler version 14.8.10001.0`, `for C# 5`.

## Commands, in the order run (from this folder)
| # | Command | Exit code | Wall time |
|---|---|---|---|
| 1 | `MSYS_NO_PATHCONV=1 C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:HandleLab.exe HandleLab.cs` | 0, no messages | – |
| 2 | `MSYS_NO_PATHCONV=1 C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:CritSecLab.exe CritSecLab.cs` | 0, no messages | – |
| 3 | `./HandleLab.exe > handle-output-1.txt 2>&1` | 0 | 459 ms |
| 4 | `./HandleLab.exe > handle-output-2.txt 2>&1` | 0 | 212 ms |
| 5 | `./HandleLab.exe > handle-output-3.txt 2>&1` | 0 | 217 ms |
| 6 | `./CritSecLab.exe > critsec-output-1.txt 2>&1` | 0 | 6,886 ms |
| 7 | `./CritSecLab.exe > critsec-output-2.txt 2>&1` | 0 | 6,713 ms |
| 8 | `./CritSecLab.exe > critsec-output-3.txt 2>&1` | 0 | 6,729 ms |

- `MSYS_NO_PATHCONV=1` stops Git Bash from rewriting the `/nologo`-style switches into Windows paths, so `csc.exe`
  receives exactly the command line above.
- Each run was inside `timeout 90` (Git Bash), to stop a hung run; none reached the limit. Wall time is Git Bash
  `date +%s%N` before and after.
- No run printed `TEST FAILED WITH AN EXCEPTION`; every run ends with `done`.
- After the runs, no `HandleLab.exe` or `CritSecLab.exe` process was left and no `handle-lab-*` file was left in `%TEMP%`.

## Output files
| File | Content |
|---|---|
| `handle-output-1.txt` | HandleLab run 1, tests T1–T11 |
| `handle-output-2.txt` | HandleLab run 2, tests T1–T11 |
| `handle-output-3.txt` | HandleLab run 3, tests T1–T11 |
| `critsec-output-1.txt` | CritSecLab run 1, tests T1–T8 |
| `critsec-output-2.txt` | CritSecLab run 2, tests T1–T8 |
| `critsec-output-3.txt` | CritSecLab run 3, tests T1–T8 |

## The tests (each program prints its own titles)
| Program | Test | What it does |
|---|---|---|
| HandleLab | T1 | Handle values and reuse of a closed value |
| HandleLab | T2 | Pseudo handles |
| HandleLab | T3 | Closing twice, closing a non-handle, the protect-from-close flag |
| HandleLab | T4 | A duplicated handle shares the file pointer, a second open does not |
| HandleLab | T5 | Access rights belong to the handle |
| HandleLab | T6 | A table of sharing modes |
| HandleLab | T7 | Deleting a file that is open |
| HandleLab | T8 | Which handles a child process inherits |
| HandleLab | T9 | The process handle count |
| HandleLab | T10 | The kernel object type behind eleven kinds of handle |
| HandleLab | T11 | The file pointer on a synchronous and on an overlapped handle |
| CritSecLab | T1 | The structure in memory and its fresh state |
| CritSecLab | T2 | Ownership and recursion |
| CritSecLab | T3 | Three waiting threads: the waiter count and the order they get the lock |
| CritSecLab | T4 | Processor time of a blocked thread |
| CritSecLab | T5 | Cost of an uncontended lock next to an SRW lock and a mutex |
| CritSecLab | T6 | Four threads contending for one second |
| CritSecLab | T7 | A thread ends while owning the lock, critical section against mutex |
| CritSecLab | T8 | A completion port thread that blocks on a critical section |
