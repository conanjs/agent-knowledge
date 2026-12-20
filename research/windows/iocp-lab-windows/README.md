# I/O completion port lab on Windows 11 (2026-12-20)

`IocpLab.cs` (ten tests of the Windows I/O completion port mechanism), built with the C# compiler that ships with
Windows and run three times. Raw output only; nothing here is interpreted.

## Program
- `IocpLab.cs` is byte for byte the file `research/windows/iocp-2026-12-20/lab/IocpLab.cs` on branch
  `origin/kb/event-loop-phase-examples` (commit `f868313c`), fetched with
  `git show origin/kb/event-loop-phase-examples:research/windows/iocp-2026-12-20/lab/IocpLab.cs > IocpLab.cs`.
  Git blob id of both: `ccfcf2017aa5019aa53afe8030c729ddb2e35741` (428 lines, 25,337 bytes).
- It compiled as it is: no `compile-fix.diff`, no change to any test.
- `IocpLab.exe` (26,112 bytes) is not committed.

## Machine
- `ver`: `Microsoft Windows [Version 10.0.26300.10251]` (Windows 11 Pro, 64-bit).
- CPU: Intel(R) Core(TM) i7-10750H CPU @ 2.60GHz, 12 logical processors (the program's first line also prints 12).
- Date: 2026-12-20, about 16:50 UTC (23:50 local, UTC+7). Run by a Claude Code agent from Git Bash, no administrator rights.

## Compiler
- Path: `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`
- Version lines (`csc.exe /help`): `Microsoft (R) Visual C# Compiler version 14.8.10001.0`, `for C# 5`.

## Commands, in the order run (from this folder)
| # | Command | Exit code | Wall time |
|---|---|---|---|
| 1 | `MSYS_NO_PATHCONV=1 C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:IocpLab.exe IocpLab.cs` | 0, no messages | – |
| 2 | `./IocpLab.exe > output-1.txt 2>&1` | 0 | 8,097 ms |
| 3 | `./IocpLab.exe > output-2.txt 2>&1` | 0 | 7,896 ms |
| 4 | `./IocpLab.exe > output-3.txt 2>&1` | 0 | 7,893 ms |

- Build: a first try without `MSYS_NO_PATHCONV=1` failed with `error CS2001: Source file 'D:/win11-software/Git/nologo'
  could not be found`, because Git Bash rewrites an argument that starts with `/` into a Windows path. With the rewrite
  turned off, the command line `csc.exe` received is exactly the one above.
- Runs: each inside `timeout 60` (Git Bash), to stop a hung run; none reached the limit. Wall time is Git Bash
  `date +%s%N` before and after. No run printed `TEST FAILED WITH AN EXCEPTION`; every run ends with `done`.
- After the runs, no `IocpLab.exe` process was left and no `iocp-lab-*` file was left in `%TEMP%`.

## Output files
| File | Content |
|---|---|
| `output-1.txt` | Run 1, tests T1–T10 |
| `output-2.txt` | Run 2, tests T1–T10 |
| `output-3.txt` | Run 3, tests T1–T10 |

Lines that differ between the three files: wait times in ms, handle values and `lpOverlapped` addresses, and the order
in which the T4b and T4c threads printed their lines.

## The ten tests (each prints its own title)
| Test | What it does |
|---|---|
| T1 | Posted packets come out in order; an empty port times out |
| T2 | `GetQueuedCompletionStatusEx` takes several packets per call |
| T3 | Four waiting threads: which one gets each packet |
| T4 | The concurrency value: threads that compute versus threads that sleep |
| T5 | Concurrency value 1 with looping threads: who handles six packets |
| T6 | The port is closed while a thread waits |
| T7 | A file: a packet even when the call returned TRUE, `FILE_SKIP_COMPLETION_PORT_ON_SUCCESS`, a second association, a handle without `FILE_FLAG_OVERLAPPED`, the low bit of `hEvent` |
| T8 | A named pipe: a pending read cancelled with `CancelIoEx`, then a read completed by a write |
| T9 | A TCP socket: a zero-byte overlapped `WSARecv` before and after data arrives, with and without the skip mode |
| T10 | An event object signalled through the port with `NtAssociateWaitCompletionPacket` |
