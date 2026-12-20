# Windows handles and critical sections: sources and lab programs (2026-12-21)

Material behind two deep dives in `knowledge/windows/processes/`: `handles-and-file-objects-deep-dive.md` and
`critical-sections-deep-dive.md`.

## Sources

`sources.json` lists every page that was fetched with `frameworks/knowledge/tools/fetch-source/fetch-source.mjs`
on 2026-12-20 and 2026-12-21: its URL, the time, the HTTP status and the SHA-256 of the saved text. The saved texts
are in `cache/`, which git ignores; fetch them again with the same tool to read them.

| Group | Pages |
|---|---|
| Microsoft Learn, handles | Handles and objects; Kernel objects; Object categories; Handle inheritance; File handles; Creating and opening files; File pointers; `CreateFileW`, `ReadFile`, `DuplicateHandle`, `CloseHandle`, `SetHandleInformation`, `CompareObjectHandles`, `GetFileType`, `DeleteFileW`, `GetProcessHandleCount`, `GetCurrentProcess`; Socket handles; `_get_osfhandle`, `_open_osfhandle` |
| Microsoft Learn, Windows drivers | Object handles; Life cycle of an object; Kernel-mode object manager; `FILE_OBJECT`; `IRP_MJ_CLEANUP`; `IRP_MJ_CLOSE`; `FILE_DISPOSITION_INFORMATION_EX` |
| Microsoft Learn, locks | Critical Section Objects; `EnterCriticalSection`, `TryEnterCriticalSection`, `LeaveCriticalSection`, `InitializeCriticalSectionAndSpinCount`, `InitializeCriticalSectionEx`, `SetCriticalSectionSpinCount`, `DeleteCriticalSection`; Mutex Objects; Slim Reader/Writer Locks; Displaying a Critical Section; Critical Section Time Outs |
| Other | The Old New Thing, "Why are kernel HANDLEs always a multiple of four?"; ReactOS 0.4.15 `sdk/lib/rtl/critical.c` |

ReactOS is an open-source system that implements the Windows interfaces. Its code is used to show one readable
implementation; it is not the code of Windows.

## Lab programs

Three C# files (C# 5, no dependencies) in `lab/`. Each calls the Win32 functions directly, prints what it did and what
came back, and asserts nothing. `HandleLab.exe 4 7` runs only tests 4 and 7; the same for `CritSecLab.exe`.

```
C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:HandleLab.exe HandleLab.cs
C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:CritSecLab.exe CritSecLab.cs
```

| Program | Tests |
|---|---|
| `HandleLab.cs` | T1 handle values and reuse; T2 pseudo handles; T3 closing twice, a non-handle, the protect-from-close flag; T4 duplicate against second open and the file pointer; T5 access rights per handle; T6 the sharing matrix; T7 deleting an open file; T8 inheritance by a child process; T9 the handle count; T10 the object type behind eleven handles; T11 the file pointer on synchronous and overlapped handles |
| `FixupLab.cs` | written after the first runs, to close the defects below and one open point of the completion port doc: T1 the file identity through a first open, a duplicate, a second open, another file and a hard link; T2 the `SpinCount` field after each kind of request; T3 four threads contending with the default, with 4,000, and with the count set to 0 afterwards; T4 200 overlapped reads of a file in the cache on a handle attached to a completion port, without and with `FILE_SKIP_COMPLETION_PORT_ON_SUCCESS` |
| `CritSecLab.cs` | T1 the structure and its fresh state; T2 ownership and recursion; T3 waiters and order; T4 processor time of a blocked thread; T5 uncontended cost next to an SRW lock and a mutex; T6 four threads contending; T7 the owner thread ends; T8 a completion port thread blocked on the lock |

On macOS the files were only compiled (`dotnet build` with `LangVersion` 5). They ran three times each on Windows 11
Pro 10.0.26300 x64 on 2026-12-21; the outputs, the machine details and the exact commands are in
`../handles-and-critical-sections-lab-windows/`. The `.cs` files there are the same as the ones here.

## The Unix side (`unix/`)

`unix/fd-lab.c` asks the same questions of Unix file descriptors, for the comparison table of the handles deep dive:
which number a new descriptor gets, what `dup` and a second `open` share, what a child made by `fork` shares, the
close-on-exec default, opening for read and write at once, and `unlink` of an open file.

```
cc -Wall -o fd-lab fd-lab.c && ./fd-lab
```

| Output | System |
|---|---|
| `unix/macos-output.txt` | macOS 26.1 arm64, Apple clang 17.0.0 |
| `unix/linux-output.txt` | Linux 7.2.12 arm64 (OrbStack), Debian 12, gcc 12.2.0, in the Docker image of `research/js-runtime/poll-backends-lab/` |

Both files have the same lines apart from the first one and the device and inode numbers. Run on 2026-12-21.

## Known defects of the programs, and where they were measured again

- `HandleLab.cs`, T4: the "file identity" line is wrong. The structure for `GetFileInformationByHandle` is declared
  with 64-bit time fields, which shifts every later field by 4 bytes. **Measured again** by `FixupLab.cs` T1 with the
  right layout (52 bytes): the first open, the duplicate, the second open and the hard link all gave volume serial
  `02427B37` and file index `00AB00000000FC07`; another file gave `023500000000FCD0`.
- `CritSecLab.cs`, T6: the label "spin count 0" is what the program asked for. The `SpinCount` field then read
  `0x20007D0`, the same as after plain `InitializeCriticalSection`, so that row measures the system's default.
  **Measured again** by `FixupLab.cs` T2 and T3: asking for 0 at initialisation stores 2,000 with the flag `0x02` in
  the top byte; `SetCriticalSectionSpinCount(0)` afterwards sets the low 24 bits to 0 and keeps the flag; that lock
  made about 15 million acquisitions per second against about 7 million with the default.
- `CritSecLab.cs` reads the fields of `CRITICAL_SECTION` at fixed offsets for 64-bit Windows. Windows documents the
  structure as opaque; the offsets match the field order shown in Microsoft's debugger documentation.

The outputs of `FixupLab.cs` (three runs on Windows 11 Pro 10.0.26300 x64, 2026-12-21) are in
`../fixup-lab-windows/`.
