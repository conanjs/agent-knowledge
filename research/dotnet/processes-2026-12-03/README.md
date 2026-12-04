# Child processes and signals lab, 2026-12-03

Probes behind `[^lab]`, `[^lab11]`, `[^labwin]` and `[^labsigwin]` in `knowledge/dotnet/io/processes-and-signals.md`. File-based apps
(`dotnet run <file>.cs`, .NET 10 and later), no NuGet packages; each file sets `#:property PublishAot=false`.

| File | What it checks |
|---|---|
| `proc.cs` | `ArgumentList` against `Arguments` (child `/usr/bin/printf '[%s]\n'`), `UseShellExecute` default, the redirection deadlock at stderr sizes 8,192 to 1,048,576 bytes written by `head -c`, concurrent reads, exit codes (including a normal `exit 143`), `Kill()` against `Kill(entireProcessTree: true)`, `WaitForExitAsync` with a 500 ms token, environment and a missing program. On Windows it runs the same six sections with Windows children instead (see "Windows" below) |
| `run-windows.ps1` | The Windows run: builds `proc.cs` outside the repo, runs it twice, records the SDK and OS and compares the two outputs |
| `sig.cs` | The child for the signal cases: one mode per case (`term-cancel`, `order`, `int-both`, `int-both-rev`, `hup-cancel`, `raw-usr1`, `chld`, `names` …); prints `ready <pid>` and waits up to 8 s; `term-cancel` and `hup-cancel` print the handler's thread |
| `sigdriver.cs` | Starts the compiled `sig` in each mode, sends the signal with `kill(1)` once it is ready, and prints its output and exit code |
| `sigkill.cs` | Uses `PosixSignal.SIGKILL` directly: a build error on .NET 10, `Create` throws on .NET 11 |
| `pipesz.cs` | `fcntl(F_GETPIPE_SZ)` on both redirected pipes, then the sequential read at 65,537 to 2,097,152 bytes and the stderr pipe's capacity after each write; the stderr writer comes from `WRITER` (default `head -c {n} /dev/zero`) |
| `net11.cs` | .NET 11 only: `Process.Signal(PosixSignal.SIGTERM)` and `ProcessStartInfo.StandardErrorHandle` set to a file |

## Run

macOS (Homebrew `dotnet@10`, SDK 10.0.404, runtime 10.0.15):

```sh
dotnet run proc.cs > out-proc-mac.txt
APP=$(dotnet run sig.cs -- path 2>/dev/null | grep -v warning | grep '^/' | head -1)
SIG_CHILD="'$APP'" dotnet run sigdriver.cs > out-sig-mac.txt
dotnet run sigkill.cs 2>&1 | grep -o 'error CS0117: [^[]*' | sort -u > out-sigkill-mac.txt
```

Linux (`mcr.microsoft.com/dotnet/sdk:11.0`, which was SDK 11.0.100 with runtime 11.0.0 on 2026-12-03; offline; `nuget.config` clears the package sources; the kernel was
OrbStack's `7.2.12-orbstack` on macOS):

```sh
docker run --rm --network none -e NuGetAudit=false -v "$PWD":/work -w /work mcr.microsoft.com/dotnet/sdk:11.0 sh -c '
  dotnet run proc.cs > out-proc-linux.txt
  APP=$(dotnet run sig.cs -- path 2>/dev/null | grep -E "^/[^ (]+$" | head -1)
  echo "app: $APP" > out-sig-linux.txt
  SIG_CHILD="$APP" dotnet run sigdriver.cs >> out-sig-linux.txt
  dotnet run sigkill.cs 2>/dev/null | grep -v "warning CA" > out-sigkill-linux.txt
  dotnet run net11.cs 2>/dev/null | grep -v "warning CA" > out-net11-linux.txt
  { head --version | head -1; dd --version | head -1
    for w in "head -c {n} /dev/zero" "dd if=/dev/zero bs=1 count={n} status=none" "yes | head -c {n}"; do
      echo "-- writer: $w"; WRITER="$w" dotnet run pipesz.cs; done; } > out-pipesz-linux.txt'
```

The `sig` binary's path is printed by its `path` mode, because the driver must signal the app itself, not a
`dotnet run` process in front of it. On macOS that path contains a space, hence the extra quotes.

## Windows (T-185, 2026-12-03)

Windows 11 native, not WSL and not a container: Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H), .NET SDK 10.0.401
with runtime 10.0.12 (`dotnet-info-windows.txt`), PowerShell 7.6.9. `nuget.config` clears the package sources and
nothing was downloaded. Only `proc.cs` ran: `sig.cs`, `sigdriver.cs` and `sigkill.cs` need POSIX signals and `kill(1)`,
`pipesz.cs` needs `fcntl`, and `net11.cs` needs .NET 11, so none of them ran here.

```powershell
pwsh -NoProfile -File run-windows.ps1   # build output in D:\Company\labs-windows\round-1203\w7-t185\artifacts
```

The script deletes and rebuilds that artifacts folder, then runs `dotnet run proc.cs --artifacts-path <folder>` twice
with `NuGetAudit=false`, redirecting through `cmd.exe` so the files keep the program's bytes. It writes
`out-proc-windows.txt` (run 1), `out-proc-windows-run2.txt` (run 2), `run-windows-1.err` and `run-windows-2.err`
(stderr of each run; both empty), `dotnet-info-windows.txt` and `run-windows.log` (OS, SDK, exit codes, sizes, the
app host's path, and whether the two outputs are identical: they were). `out-proc-windows-run0.txt` is an earlier run by
hand with the same `proc.cs` and the same command (`cmd /c "dotnet run proc.cs --artifacts-path <folder> > try1.txt 2> try1.err"`,
stderr empty); it is byte-identical to the two scripted runs. The outputs have Windows line endings (CRLF), as the
program wrote them.

**The Windows change to `proc.cs`.** The Unix children (`/usr/bin/printf`, `sh`, `head`, `sleep`) are not part of
Windows, so on Windows `proc.cs` runs `WinSections` at the end of the file and returns before the Unix code, which is
unchanged. Its children are the program's own app host, `proc.exe` (`Environment.ProcessPath`), started with a mode as
its first argument (`WinChild`), and `cmd.exe`. The parent also writes its own output as UTF-8 so that `⏎` survives the
redirection, and prints the child's path as `<self>`.

| Section | Unix child | Windows child |
|---|---|---|
| 1 arguments | `/usr/bin/printf '[%s]\n' …` | `proc.exe argv …`, which prints its raw command line (`GetCommandLineW`), then each argument in brackets; one extra `ArgumentList` item, `a dir\`; then `cmd.exe /c echo …` with `ArgumentList` items `a b`, `"q"`, `%OS%`, `x&echo`, `second` |
| 2 redirection | `sh -c 'head -c N /dev/zero >&2; echo done'` | `proc.exe stderr N CHUNK`: N zero bytes to stderr in `Stream.Write` calls of CHUNK bytes (one write of N bytes, or N writes of 1 byte for N up to 65,537), then `done` to stdout; sizes 4,096 and 4,097 added; `GetNamedPipeInfo` on the parent's end of the stderr pipe, and `PeekNamedPipe` (bytes readable) when the read blocks |
| 3 exit codes | `sh -c 'exit N'` and `kill -TERM`, `-INT`, `-KILL $$` | `proc.exe exit N` (`Environment.Exit(N)`) for 0, 3, 143, 256, 257 and -1; no signal rows |
| 3 and 5 | `sleep 30` | `proc.exe sleep 30` |
| 4 killing a tree | `sh -c 'sleep 30 & echo $! > F; wait'` | `proc.exe tree F`: starts `proc.exe sleep 30`, writes its process ID to F, waits for it |
| 6 environment | `sh -c 'echo "LAB_VAR=… HOME_set=…"'`, `HOME` removed | `proc.exe env`, `USERPROFILE` removed with the lower-case key `userprofile` |

## Windows signals (T-195, 2026-12-04)

Same machine, SDK and runtime as T-185 (Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, PowerShell
7.6.9). `sigwin.cs` checks `PosixSignalRegistration` against the Windows console control events; it is a behaviour check,
not a timing measurement, and each case ran once.

```powershell
pwsh -NoProfile -File run-sigwin.ps1   # build output and child logs in D:\Company\labs-windows\round-1204\t195\artifacts
```

The script deletes that artifacts folder, then runs
`cmd /c "dotnet run sigwin.cs --artifacts-path <folder> -- parent out-sig-windows.txt <folder>\logs > run-sigwin.stdout 2> run-sigwin.err"`
with `NuGetAudit=false` and writes `run-sigwin.log` (date, OS, SDK, exit code, sizes). `run-sigwin.stdout` and
`run-sigwin.err` are empty: the parent writes its results straight to `out-sig-windows.txt`, copying each child's log
into it.

How it works: the parent calls `FreeConsole` and `AllocConsole` so the events it sends reach only itself and its own
children, clears an inherited "ignore Ctrl+C" flag (`SetConsoleCtrlHandler(NULL, FALSE)`) and installs its own handler
that returns `TRUE`, so a Ctrl+C sent to the whole console does not end it. For each case it starts its own app host
(`sigwin.exe child <log> <mode>`) with `CreateProcessW`, with or without `CREATE_NEW_PROCESS_GROUP`, waits for
`ready`, waits 200 ms, calls `GenerateConsoleCtrlEvent` and reads the exit code with `GetExitCodeProcess`. The child calls
`Create` for every `PosixSignal` member, keeps `SIGINT`, `SIGQUIT`, `SIGTERM` and `SIGHUP` registered (mode `none`
keeps nothing), and logs each handler call with its thread; in mode `cancel` the handler sets `Cancel = true`.

| Case | Child's process group | Event and target |
|---|---|---|
| `break-none`, `break-nocancel`, `break-cancel` | new (`CREATE_NEW_PROCESS_GROUP`) | `CTRL_BREAK_EVENT` to the child's group |
| `c-to-group-cancel` | new | `CTRL_C_EVENT` to the child's group |
| `c-shared-nocancel`, `c-shared-cancel` | the parent's | `CTRL_C_EVENT` to group 0 (every process on the console) |

`SIGTERM` (`CTRL_SHUTDOWN_EVENT`) and `SIGHUP` (`CTRL_CLOSE_EVENT`, closing the console window) were not sent.
