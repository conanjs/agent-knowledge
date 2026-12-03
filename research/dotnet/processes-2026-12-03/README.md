# Child processes and signals lab, 2026-12-03

Probes behind `[^lab]` and `[^lab11]` in `knowledge/dotnet/io/processes-and-signals.md`. File-based apps
(`dotnet run <file>.cs`, .NET 10 and later), no NuGet packages; each file sets `#:property PublishAot=false`.

| File | What it checks |
|---|---|
| `proc.cs` | `ArgumentList` against `Arguments` (child `/usr/bin/printf '[%s]\n'`), `UseShellExecute` default, the redirection deadlock at stderr sizes 8,192 to 1,048,576 bytes written by `head -c`, concurrent reads, exit codes (including a normal `exit 143`), `Kill()` against `Kill(entireProcessTree: true)`, `WaitForExitAsync` with a 500 ms token, environment and a missing program |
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
