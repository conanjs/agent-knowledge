# I/O completion ports: sources and lab (2026-12-20)

Material behind `knowledge/windows/io-completion-ports-deep-dive.md`.

## Sources

`sources.json` lists every page that was fetched with `frameworks/knowledge/tools/fetch-source/fetch-source.mjs`
on 2026-12-20: its URL, the time, the HTTP status and the SHA-256 of the saved text. The saved texts are in
`cache/`, which git ignores; fetch them again with the same tool to read them.

| Group | Pages |
|---|---|
| Microsoft Learn, Win32 | I/O Completion Ports; `CreateIoCompletionPort`; `GetQueuedCompletionStatus` and `…Ex`; `PostQueuedCompletionStatus`; `OVERLAPPED`; `OVERLAPPED_ENTRY`; `SetFileCompletionNotificationModes`; Synchronous and Asynchronous I/O; `CancelIoEx`; `GetOverlappedResult`; Alertable I/O; thread pool pages; job object port; Winsock (`WSARecv`, `WSASend`, `AcceptEx`, `ConnectEx`, overlapped I/O); wait completion packets; `CreateIoRing` |
| Microsoft Learn, Windows drivers | `KeInitializeQueue`, `KeInsertQueue`, `KeRemoveQueue`; `FILE_COMPLETION_INFORMATION`; `FILE_INFORMATION_CLASS`; `IoCompleteRequest`; I/O status blocks |
| ReactOS 0.4.15 source | `ntoskrnl/io/iomgr/iocomp.c`, `irp.c`, `iofunc.c`; `ntoskrnl/ke/queue.c`, `wait.c`; `dll/win32/kernel32/client/file/iocompl.c`, `rw.c` |

ReactOS is an open-source system that implements the Windows interfaces. Its code is used to show one readable
implementation; it is not the code of Windows.

## Lab

`lab/IocpLab.cs` is one C# file (C# 5, no dependencies) that calls the Win32 functions directly. Ten tests, each
prints what it did and what came back; nothing is asserted.

Build and run on Windows:

```
C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:IocpLab.exe IocpLab.cs
IocpLab.exe > output-1.txt 2>&1
```

`IocpLab.exe 7 9` runs only tests 7 and 9.

| Test | Subject |
|---|---|
| T1 | posted packets come out in order; an empty port times out |
| T2 | `GetQueuedCompletionStatusEx` takes several packets per call |
| T3 | four waiting threads: which one gets each packet |
| T4 | the concurrency value: threads that compute against threads that sleep |
| T5 | concurrency value 1 with looping threads: who handles six packets |
| T6 | the port is closed while a thread waits |
| T7 | a file: a packet after an immediate success, the skip mode, a second association, a handle without `FILE_FLAG_OVERLAPPED`, the low bit of `hEvent` |
| T8 | a named pipe: a pending read cancelled, then a read completed |
| T9 | a TCP socket: zero-byte overlapped receive before and after data, with and without the skip mode |
| T10 | an event signalled through the port (`NtAssociateWaitCompletionPacket`) |

On macOS the file was only compiled (`dotnet build` with `LangVersion` 5), since the functions exist on Windows only.

A follow-up to T7 is test T4 of `../handles-and-critical-sections-2026-12-21/lab/FixupLab.cs`: 200 overlapped reads of a
file that is in the cache, without and with the skip mode. All 200 returned "pending" in both cases, in three runs
(outputs in `../fixup-lab-windows/`, 2026-12-21).

It was run three times on Windows 11 Pro 10.0.26300 x64 on 2026-12-20. The outputs, the machine details and the
exact commands are in `../iocp-lab-windows/` (`output-1.txt` to `output-3.txt`, `README.md`); the `IocpLab.cs` there
is the same file as `lab/IocpLab.cs` here.
