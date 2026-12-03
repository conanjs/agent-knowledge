---
schema: knowledge-doc/v1
type: concept
topic: dotnet/io
status: verified
applies-to: [".NET 10 (runtime 10.0.15, SDK 10.0.404), macOS 26.1 arm64", ".NET 11.0.0 (SDK 11.0.100) in the official linux/arm64 SDK container (Ubuntu 26.04.1, Linux 7.2)", "C# 14", "Unix only for signals and exit codes; Windows not run"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [dotnet, csharp, process, processstartinfo, argumentlist, redirection, deadlock, exitcode, kill, posixsignalregistration, sigterm, sigint, processexit, unix]
ranked-sources: true
---

# Child processes and operating-system signals in .NET

## Summary
**TL;DR:** Pass a child's arguments with `ProcessStartInfo.ArgumentList`, one string per argument ✅[^argumentlist]: `Arguments` is one string that .NET itself splits on Unix by the C++ command-line rules ✅[^process-unix], and no shell runs by default (`UseShellExecute` is `false` ✅[^useshell]), so `$HOME` and `*.cs` reached the child unchanged ✅[^lab]. Read redirected stdout and stderr at the same time: a parent that read stdout to the end first hung once the child's unread stderr filled its pipe, at 65,537 bytes with `head -c` on macOS and with 1-byte `dd` writes on Linux, while the `head` in the Ubuntu 26.04 container (uutils coreutils 0.10.0) enlarged the pipe and got 1 MiB through, so no size is safe ✅[^pipe7] ✅[^lab] ✅[^lab11]. On Unix a child ended by a signal reports `ExitCode` 128 plus the signal number (143 for `SIGTERM`, 137 for `SIGKILL`) ✅[^pal-process] ✅[^lab], `Kill()` leaves grandchildren running unless you pass `entireProcessTree: true` ✅[^kill] ✅[^lab], and in your own program a `SIGTERM`, `SIGINT`, `SIGQUIT` or `SIGHUP` that no `PosixSignalRegistration` handler cancels ends the process without running `AppDomain.ProcessExit` ✅[^pal-signal] ✅[^lab] ✅[^lab11].
**Use this when:** a .NET program starts command-line tools (`git`, `ffmpeg`, a compiler) and reads their output, adds a timeout or cancellation to a child process, or must shut down cleanly when a container runtime, Kubernetes or a terminal sends `SIGTERM` or Ctrl+C.
**Not this doc:** graceful shutdown in apps built on the .NET Generic Host (`ConsoleLifetime`) → `dotnet/app-model/host-configuration-options-and-logging.md`; streams and encodings → `dotnet/io/streams-files-and-encodings.md`; timeouts and cancellation tokens in general → `dotnet/async/cancellation-valuetask-and-async-streams.md`; Windows behaviour → not run here.

## Problem
- A file name with a space, passed in `Arguments`, arrives at the child as two arguments.
- A build step that runs a tool hangs forever on some inputs: the tool writes a long error log to stderr while the program waits for stdout to end.
- A timeout around `WaitForExitAsync` fires, the caller moves on, and the child keeps running in the background.
- `Kill()` stops a shell script but its `sleep` or server child keeps the port open.
- A worker in a container is stopped with `docker stop` and its `ProcessExit` cleanup never runs, so the last batch is lost; its exit code shows 143.

## Mental model
**Analogy:** starting a child process is like handing a contractor a work order. `ArgumentList` is a numbered list where each line is one item; `Arguments` is one sentence that has to be split into items by spaces and quotes (on Unix, .NET splits it before the contractor sees it). The contractor reports back through two mail slots (stdout and stderr) that each hold a limited amount; if you only watch one slot and the other fills, the contractor stops and waits for you. A signal is a knock on your own door: you may answer it (a handler that sets `Cancel`), or let the default happen, which for a stop request such as `SIGTERM` or Ctrl+C is leaving at once without tidying up.

**Artifact** (condensed from the lab's `proc.cs` and `sig.cs`, where `done` is the event the main thread waits on; the `printf` arguments gave the same output on .NET 10.0.15 macOS and .NET 11.0.0 Linux ✅[^lab] ✅[^lab11]):
```csharp
var psi = new ProcessStartInfo("/usr/bin/printf") { RedirectStandardOutput = true, RedirectStandardError = true };
psi.ArgumentList.Add("[%s]\n");
foreach (var a in new[] { "a b", "\"q\"", "$HOME", "", "*.cs" }) psi.ArgumentList.Add(a);
using var p = Process.Start(psi)!;
var stdout = p.StandardOutput.ReadToEndAsync();   // start both reads before waiting
var stderr = p.StandardError.ReadToEndAsync();
await p.WaitForExitAsync();
// stdout: [a b] ["q"] [$HOME] [] [*.cs]   (one argument each, nothing expanded)

using var reg = PosixSignalRegistration.Create(PosixSignal.SIGTERM, ctx => { ctx.Cancel = true; done.Set(); });
```

## How it works
Four actors take part:
- **The parent** — your .NET program; its job: describe the child (`ProcessStartInfo`), start it, read its output, wait for it and stop it.
- **The child** — the program started; its job: run with the arguments, environment and pipes it was given.
- **The kernel** — its job: create the process and the pipes, deliver signals, and keep the exit status until the parent reads it.
- **The runtime's signal machinery** — native handlers plus a dedicated thread; its job: turn a Unix signal into calls to the managed handlers registered in the process.

1. **Starting without a shell.** `UseShellExecute` defaults to `false` on .NET (it was `true` on .NET Framework), which means the process is created directly from the executable file ✅[^useshell]. Without a shell nothing expands `$HOME`, `*.cs` or `~`: they reached `printf` as literal text ✅[^lab]. A missing executable threw `System.ComponentModel.Win32Exception` with `NativeErrorCode` 2 (the Unix `ENOENT`, "no such file") ✅[^lab]. `ProcessStartInfo.Environment` starts as a copy of the parent's environment: setting `LAB_VAR=42` and removing `HOME` there gave the child `LAB_VAR=42` and no `HOME` ✅[^lab].
2. **Arguments.** `ArgumentList` takes strings that "don't need to be previously escaped" ✅[^argumentlist]; `Arguments` is a single string, and the two are independent: use one or the other, since `ArgumentList` must be empty when `Arguments` is set ✅[^arguments]. With `Arguments` set to `"[%s]\n" a b "q" back\slash trail\ $HOME "" *.cs`, the child received `a`, `b`, `q` (quotes removed), `back\slash`, `trail\`, `$HOME`, an empty argument and `*.cs`; to keep a quotation mark the string needed `\"q\"`, and to keep a space it needed `"a b"` ✅[^lab] ✅[^lab11].
3. **Pipes and the redirection deadlock.** With `RedirectStandardOutput` and `RedirectStandardError`, the child's stdout and stderr are pipes that the parent reads. The Microsoft pages warn that synchronous reads create a dependency on the child that can deadlock, and that reading all text from both streams one after the other has the same problem ✅[^redirect] ✅[^stdout]. What triggers it is the pipe capacity: Linux defaults to 16 pages ✅[^pipe7], 65,536 bytes with 4 KiB pages, which `fcntl(F_GETPIPE_SZ)` reported for both pipes .NET created ✅[^lab11]. When the child ran `head -c N /dev/zero >&2; echo done`, `StandardOutput.ReadToEnd()` called first finished for N = 65,536 and was still waiting after 3 s for N = 65,537 and 1,048,576 on macOS ✅[^lab]. In the Ubuntu 26.04 container the same script finished at both sizes, because its `head` (uutils coreutils 0.10.0) enlarged the pipe (see Edge cases; GNU coreutils `head` was not run), while a child writing one byte at a time with `dd` blocked at 65,537 ✅[^lab11]. Reading both with `ReadToEndAsync` before awaiting either finished with 1 MiB (1,048,576 bytes) on stderr, exit code 0, on both systems ✅[^lab] ✅[^lab11].
4. **Exit codes.** `ExitCode` throws `InvalidOperationException` before the process has exited ✅[^exitcode] ✅[^lab]. A normal exit passes only the low 8 bits of the status to the parent (`status & 0xFF`) ✅[^exit3]: `exit 256` read as 0 and `exit 257` as 1 ✅[^lab]. When a signal ends the child, the runtime's native code sets the exit code to 128 plus the signal number ✅[^pal-process]: `SIGINT` 130, `SIGTERM` 143, `SIGKILL` 137 on both systems ✅[^lab] ✅[^lab11]. A child that exits normally with `exit 143` also gave 143, so the number alone does not prove a signal ✅[^lab] ✅[^lab11].
5. **Killing.** `Kill()` sends `SIGKILL` to that process only ✅[^process-unix], and it is asynchronous: call `WaitForExit` afterwards ✅[^kill]. `Kill(entireProcessTree: true)` first sends `SIGSTOP` so the process cannot start more children, collects its children, sends `SIGKILL`, and repeats this for each child ✅[^process-unix]; `WaitForExit` and `HasExited` still describe only the process itself, not its descendants ✅[^kill]. In the lab, a shell had started `sleep 30` in the background: after `Kill()` the shell exited with 137 and the `sleep` was still alive; after `Kill(entireProcessTree: true)` both were gone ✅[^lab] ✅[^lab11]. .NET 11 adds `Process.Signal(PosixSignal)`, which returns `false` when the process has already exited and supports only `SIGKILL` on Windows ✅[^process-signal]; `Signal(PosixSignal.SIGTERM)` on `sleep 30` returned `true` and the exit code was 143, a way to ask a child to stop before `Kill()` ✅[^lab11].
6. **Waiting with a timeout.** `WaitForExitAsync(token)` completes when the process exits or the token is canceled, and stores `OperationCanceledException` in its task ✅[^waitforexit]. With a 500 ms token it threw `TaskCanceledException` (a subclass of `OperationCanceledException`) and `HasExited` was still `false`: the wait ended, the child did not ✅[^lab].
7. **Signals in your own process.** A signal is a small numbered notice the kernel delivers to a process: `SIGTERM` asks it to terminate, `SIGINT` is an interrupt from the keyboard (Ctrl+C), `SIGQUIT` a quit from the keyboard, `SIGHUP` a hang-up of the controlling terminal, `SIGCHLD` reports that a child stopped, ended or continued, `SIGUSR1` is free for programs to use, and `SIGKILL` and `SIGSTOP` end or pause the process and cannot be caught ✅[^signal7]. `PosixSignalRegistration.Create(signal, handler)` registers a handler; setting `PosixSignalContext.Cancel` to `true` cancels the default handling of the signal, and the default is `false` ✅[^create] ✅[^cancel]. For `SIGINT`, `SIGQUIT` and `SIGTERM` the runtime runs the handlers on a new background thread named `.NET Signal Handler`, and for other signals on the thread pool ✅[^psr-unix]: the lab's `SIGTERM` handler ran on `.NET Signal Handler` and its `SIGHUP` handler on a thread-pool thread (`.NET TP Worker`) ✅[^lab] ✅[^lab11]. If no handler cancels a termination signal, the runtime restores the original handler and sends the same signal to its own process ✅[^pal-signal], so the process ends by that signal. In the lab, `SIGTERM` with no handler, and with a handler that left `Cancel` false, both ended the process with 143 and without `ProcessExit` running; with `Cancel = true` the main thread carried on, `ProcessExit` ran at the normal end, and the exit code was 0 ✅[^lab] ✅[^lab11].
8. **Order and other handlers.** From .NET 10, handlers for the same signal run in reverse order of registration ✅[^create]: a handler registered second printed before the first on .NET 10 and .NET 11 ✅[^lab] ✅[^lab11]. `Console.CancelKeyPress` is built on the same mechanism: subscribing its first handler registers a `PosixSignalRegistration` for `SIGINT` and one for `SIGQUIT` ✅[^console-src], so it takes part in the same reverse order and shares one `Cancel` value with the other handlers ✅[^psr-unix]. On `SIGINT` in the lab, with `CancelKeyPress` subscribed first, the `PosixSignalRegistration` handler ran first and `CancelKeyPress` reported `ControlC`; subscribed the other way round, `CancelKeyPress` ran first and the other handler then saw `Cancel` already `true` ✅[^lab] ✅[^lab11]. A `SIGCHLD` handler that set `Cancel = true` did not stop `Process` from collecting a child's exit code (7) ✅[^lab] ✅[^lab11].
9. **Which signals.** `PosixSignal` names a set of signals by negative values (`SIGHUP` = -1 … `SIGTSTP` = -10); on Unix a raw signal number can be passed by casting it to `PosixSignal` ✅[^posixsignal] ✅[^create]. Raw numbers depend on the system: `SIGUSR1` is 10 on x86 and Arm Linux and 30 on macOS ✅[^signal7] ✅[^lab], and a handler registered with each number caught `kill -USR1` there ✅[^lab] ✅[^lab11]. .NET 10.0.15 has no `PosixSignal.SIGKILL` member, .NET 11.0.0 has `SIGKILL` = -11, and `Create(PosixSignal.SIGKILL, …)` threw `IOException` ("Invalid argument") ✅[^lab] ✅[^lab11]: the kernel never lets a program catch `SIGKILL` ✅[^signal7]. The member is useful for sending, not catching: on Windows it is the only signal `Process.Signal` supports ✅[^process-signal]; sending it on Unix was not run.

## Worked example
A worker stopped by a container runtime: the sequence of the lab's `term-cancel` run on Linux, .NET 11.0.0 ✅[^lab11]; the macOS .NET 10.0.15 run printed the same lines ✅[^lab].

1. **Worker → runtime:** at start it registers `PosixSignalRegistration.Create(PosixSignal.SIGTERM, handler)` and an `AppDomain.ProcessExit` handler, prints `ready <pid>`, then waits on an event for up to 8 s.
2. **Driver → kernel:** `kill -TERM <pid>`. `docker stop` also sends `SIGTERM` first, unless the image's `STOPSIGNAL` or the container's `--stop-signal` names another signal, and sends `SIGKILL` after a grace period ✅[^docker-stop].
3. **Kernel → runtime:** the native handler receives `SIGTERM` and writes its number into a pipe that the runtime's signal thread reads ✅[^pal-signal].
4. **Signal thread → handler thread:** for `SIGTERM` the runtime starts a background thread named `.NET Signal Handler` ✅[^psr-unix]; the handler runs there (managed thread 5; the main thread was 1, `IsThreadPoolThread` false), sets `Cancel = true` and sets the event ✅[^lab11].
5. **Main thread:** the wait returns, it prints `main continued after the signal`, disposes the registration and returns 0.
6. **Runtime → kernel:** a normal exit; `ProcessExit raised` is printed; the driver reads exit code 0.

The lab's `term-default` run, whose handler only prints and sets neither `Cancel` nor the event, stops after step 4: the runtime re-sends `SIGTERM` with the original handler restored ✅[^pal-signal], the process ends at once, step 5 and `ProcessExit` never happen, and the driver reads 143 ✅[^lab11].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `Arguments = "\"q\""` | The child gets `q`, without quotes; `\"q\"` gives `"q"` | `Arguments` is parsed into separate arguments, removing the grouping quotes ✅[^arguments] ✅[^lab] |
| An empty argument | Kept, both from `ArgumentList.Add("")` and from `""` in `Arguments` | Each list item is one argument; `""` groups nothing into one ✅[^lab] |
| `$HOME`, `*.cs`, `~` in arguments | Passed literally | No shell runs when `UseShellExecute` is `false` ✅[^useshell] ✅[^lab] |
| A child that enlarges its pipe (Linux) | Ubuntu 26.04's `head` (uutils coreutils 0.10.0) got exactly 1 MiB into stderr before the sequential read blocked, and the stderr pipe's capacity read 131,072 bytes after `head -c 65537` and 1,048,576 after 1 MiB; `yes \| head -c` finished at 65,537 and blocked at 1 MiB; `dd` with 1-byte writes left the capacity at 65,536 and blocked at 65,537 ✅[^lab11] | A process can change a pipe's capacity with `fcntl(F_SETPIPE_SZ)`, an unprivileged one only up to `/proc/sys/fs/pipe-max-size` (1 MiB by default), and programs should not rely on a particular capacity ✅[^pipe7]; no size is safe |
| `exit 256` in a child | `ExitCode` 0 | Only `status & 0xFF` reaches the parent ✅[^exit3] ✅[^lab] |
| Child killed by `SIGQUIT` or `SIGHUP` | `ExitCode` 131 or 129 | 128 plus the signal number ✅[^pal-process] ✅[^lab] |
| A `SIGTERM` handler that does not set `Cancel` | The handler runs, then the process ends with 143; `ProcessExit` does not run | The runtime restores the original handler and re-sends the signal ✅[^pal-signal] ✅[^lab] |
| `Kill()` on a shell that started a background job | The job keeps running | `Kill()` signals one process; use `Kill(entireProcessTree: true)` ✅[^process-unix] ✅[^lab] |
| Code that uses `PosixSignal.SIGKILL` | Fails to build on .NET 10 (error CS0117, no definition for `SIGKILL`); on .NET 11 it builds and `Create` throws `IOException: Invalid argument` | The member exists only from .NET 11, and `SIGKILL` cannot be caught ✅[^signal7] ✅[^lab] ✅[^lab11] |
| `SIGTERM` on Windows | Cannot be canceled there; `SIGINT` and `SIGQUIT` can | Per the `Create` remarks; not run here ✅[^create] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `ArgumentList` | Exact arguments, no escaping | None for new code ✅[^argumentlist] |
| `Arguments` | Copy a command line as one string | Its own quoting rules; a path with spaces or quotes breaks silently ✅[^arguments] ✅[^lab] |
| Read both streams concurrently (`ReadToEndAsync` on both, or `BeginOutputReadLine` and `BeginErrorReadLine`) | No deadlock at any output size | Both outputs are held in memory unless processed line by line ✅[^redirect] ✅[^lab] |
| Redirect only what you read: leave stderr unredirected so the child writes to your own stderr, or on .NET 11 give it a file with `StandardErrorHandle` | Nothing can fill an unread pipe: a child writing 1 MiB to a `StandardErrorHandle` file did not block the stdout read ✅[^lab11] | Output not captured in the program; `StandardErrorHandle` exists only from .NET 11 and needs `RedirectStandardError` and `UseShellExecute` to be `false` ✅[^stderrhandle] |
| `Kill(entireProcessTree: true)` | Stops background children too | A short `SIGSTOP` and a child scan; descendants may exit after `WaitForExit` returns; processes the caller cannot inspect are silently skipped ✅[^kill] ✅[^process-unix] |
| `PosixSignalRegistration` with `Cancel = true` | Finish the current work, then exit with your own code | You must actually exit; the runtime no longer does it ✅[^cancel] ✅[^lab] |
| The Generic Host's `ConsoleLifetime` | Turns `SIGINT`, `SIGQUIT` and `SIGTERM` into a graceful stop for hosted apps | Only in apps built on the host; see the host doc |

## Takeaways
- Build child-process arguments with `ArgumentList`, one item per argument; never format them into `Arguments`. [rule-candidate]
- When you redirect both stdout and stderr, start reading both before you wait on either. [rule-candidate]
- Read an `ExitCode` of 129–255 on Unix as "probably ended by signal (code − 128)": 143 is `SIGTERM`, 137 is `SIGKILL`; a child that calls `exit 143` gives the same number.
- After a timeout, kill the child yourself, with `entireProcessTree: true` when it may have started children. [rule-candidate]
- For cleanup on `SIGTERM` in a console app without the Generic Host, register `PosixSignalRegistration` for `SIGTERM`, set `Cancel = true`, finish the work and return; do not rely on `AppDomain.ProcessExit` alone. [rule-candidate]

## Verification status
- Verified: 117 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- `research/dotnet/processes-2026-12-03/` — the lab of 2026-12-03 on macOS 26.1 arm64 with .NET SDK 10.0.404 (runtime 10.0.15): `proc.cs` (arguments, redirection at stderr sizes from 8,192 to 1,048,576 bytes written by `head -c`, exit codes, tree kill, timeout, environment), `sigdriver.cs` driving `sig.cs` with `kill(1)` for each signal case (handler threads, order, `CancelKeyPress` in both orders) and `sigkill.cs` (the build error), run as file-based apps (`dotnet run <file>.cs`, `#:property PublishAot=false`); outputs `out-proc-mac.txt`, `out-sig-mac.txt` and `out-sigkill-mac.txt`. [^lab]
- `research/dotnet/processes-2026-12-03/` — the same files in `mcr.microsoft.com/dotnet/sdk:11.0` (SDK 11.0.100, runtime 11.0.0, Ubuntu 26.04.1, linux/arm64, OrbStack's Linux 7.2.12 kernel on macOS) with `--network none` and a `nuget.config` without package sources, plus `pipesz.cs` (`fcntl(F_GETPIPE_SZ)` on both redirected pipes of a fresh child, then on the stderr pipe after each write; stderr writers `head -c`, `dd bs=1` and `yes | head -c` at 65,537 bytes to 2 MiB) and `net11.cs` (`Process.Signal`, `StandardErrorHandle`); outputs `out-proc-linux.txt`, `out-sig-linux.txt`, `out-sigkill-linux.txt`, `out-pipesz-linux.txt`, `out-net11-linux.txt`. [^lab11]
- [ProcessStartInfo.ArgumentList Property](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.processstartinfo.argumentlist) — Microsoft, living. Rank 1. Backs: strings added don't need to be escaped. [^argumentlist]
- [ProcessStartInfo.Arguments Property](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.processstartinfo.arguments) — Microsoft, living. Rank 1. Backs: `Arguments` and `ArgumentList` are independent; `ArgumentList` must be empty when `Arguments` is used; spaces separate arguments. [^arguments]
- [ProcessStartInfo.UseShellExecute Property](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.processstartinfo.useshellexecute) — Microsoft, living. Rank 1. Backs: default `false` (`true` on .NET Framework); `false` creates the process directly from the executable. [^useshell]
- [ProcessStartInfo.RedirectStandardOutput Property](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.processstartinfo.redirectstandardoutput) — Microsoft, living. Rank 1. Backs: synchronous reads can deadlock; reading both streams one after the other has the same issue; asynchronous reading. [^redirect]
- [Process.StandardOutput Property](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.process.standardoutput) — Microsoft, living. Rank 1. Backs: the deadlock between a parent's synchronous read and the child's writes. [^stdout]
- [Process.ExitCode Property](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.process.exitcode) — Microsoft, living. Rank 1. Backs: reading it before exit throws. [^exitcode]
- [Process.Kill Method](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.process.kill) — Microsoft, living. Rank 1. Backs: `Kill` is asynchronous; `WaitForExit` and `HasExited` do not reflect descendants. [^kill]
- [Process.WaitForExitAsync(CancellationToken) Method](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.process.waitforexitasync) — Microsoft, living. Rank 1. Backs: completes on exit or cancellation; `OperationCanceledException` stored in the task. [^waitforexit]
- [PosixSignalRegistration.Create Method](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.interopservices.posixsignalregistration.create) — Microsoft, living. Rank 1. Backs: raw values by casting on Unix; `Cancel`; `SIGINT` and `SIGQUIT` cancelable on Windows and Unix, `SIGTERM` only on Unix; reverse order of registration from .NET 10. [^create]
- [PosixSignalContext.Cancel Property](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.interopservices.posixsignalcontext.cancel) — Microsoft, living. Rank 1. Backs: cancels the default handling; default `false`. [^cancel]
- [PosixSignal Enum](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.interopservices.posixsignal) — Microsoft, living. Rank 1. Backs: the named signals and their negative values. [^posixsignal]
- [Process.Unix.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Diagnostics.Process/src/System/Diagnostics/Process.Unix.cs) — .NET runtime team, 2025. Rank 1. Backs: `Kill` sends `SIGKILL`; `KillTree` sends `SIGSTOP`, collects children, sends `SIGKILL`, recurses; `ParseArgv` splits `Arguments` with `ParseArgumentsIntoList`, which follows the "Parsing C++ Command-Line Arguments" rules. [^process-unix]
- [pal_process.c, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/native/libs/System.Native/pal_process.c) — .NET runtime team, 2025. Rank 1. Backs: `SystemNative_WaitPidExitedNoHang` sets the exit code to `128 + WTERMSIG(status)` for a child ended by a signal. [^pal-process]
- [pal_signal.c, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/native/libs/System.Native/pal_signal.c) — .NET runtime team, 2025. Rank 1. Backs: `SystemNative_HandleNonCanceledPosixSignal` restores the original handler and calls `kill(g_pid, signalCode)` for a termination signal no handler canceled. [^pal-signal]
- [PosixSignalRegistration.Unix.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.CoreLib/src/System/Runtime/InteropServices/PosixSignalRegistration.Unix.cs) — .NET runtime team, 2025. Rank 1. Backs: a new background thread named `.NET Signal Handler` for `SIGINT`, `SIGQUIT` and `SIGTERM`, the thread pool for other signals; one `PosixSignalContext` passed to every handler in reverse order of registration; `HandleNonCanceledPosixSignal` when no handler canceled. [^psr-unix]
- [Console.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Console/src/System/Console.cs) — .NET runtime team, 2025. Rank 1. Backs: subscribing the first `CancelKeyPress` handler creates `PosixSignalRegistration`s for `SIGINT` and `SIGQUIT`. [^console-src]
- [Process.Signal(PosixSignal) Method](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.process.signal) — Microsoft, living (.NET 11). Rank 1. Backs: returns `false` if the process has already exited; on Windows only `SIGKILL` is supported. [^process-signal]
- [ProcessStartInfo.StandardErrorHandle Property](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.processstartinfo.standarderrorhandle) — Microsoft, living (.NET 11). Rank 1. Backs: a `SafeFileHandle` used as the child's standard error, for example a file opened with `OpenHandle`; `RedirectStandardError` and `UseShellExecute` must both be `false`. [^stderrhandle]
- [docker container stop](https://docs.docker.com/reference/cli/docker/container/stop/) — Docker, living. Rank 1. Backs: the main process receives `SIGTERM`, then `SIGKILL` after a grace period; `STOPSIGNAL` or `--stop-signal` changes the first signal. [^docker-stop]
- [pipe(7)](https://man7.org/linux/man-pages/man7/pipe.7.html) — Linux man-pages project, living. Rank 1. Backs: the default pipe capacity is 16 pages; `F_GETPIPE_SZ` and `F_SETPIPE_SZ` query and set it; `/proc/sys/fs/pipe-max-size` defaults to 1,048,576 (1 MiB); applications should not rely on a particular capacity. [^pipe7]
- [exit(3)](https://man7.org/linux/man-pages/man3/exit.3.html) — Linux man-pages project, living. Rank 1. Backs: `status & 0xFF` is returned to the parent. [^exit3]
- [signal(7)](https://man7.org/linux/man-pages/man7/signal.7.html) — Linux man-pages project, living. Rank 1. Backs: what each standard signal means; `SIGKILL` and `SIGSTOP` cannot be caught, blocked or ignored; `SIGUSR1` is 10 on x86 and Arm Linux. [^signal7]

## Related
- `dotnet/app-model/host-configuration-options-and-logging.md` — `ConsoleLifetime` and graceful stop in hosted apps.
- `dotnet/io/streams-files-and-encodings.md` — the stream contract behind `StandardOutput` and `StandardError`.
- `dotnet/async/cancellation-valuetask-and-async-streams.md` — cancellation tokens and timeouts.
- `dotnet/errors-and-resources/disposal-and-finalization.md` — exit-time cleanup and `ProcessExit`.
- `dotnet/best-practices/secure-coding.md` — `CS-S10`: argument lists instead of command lines for untrusted input.
