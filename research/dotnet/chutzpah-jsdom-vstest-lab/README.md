# Chutzpah JsDom engine under VSTest, native Windows (tracker item T-162)

Why Chutzpah 4.4.13's JsDom engine fails under `vstest.console` while Chutzpah's own `chutzpah.console.exe` runs the same spec, for `knowledge/dotnet/tooling/testing.md` (Edge cases). Run on 2026-12-03, Windows 11 x64 native (Smart App Control off). Other jobs shared the machine, so no times are claimed; the times printed inside the outputs are not evidence.

## Versions

| Item | Value |
|---|---|
| Machine | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, Smart App Control off (`VerifiedAndReputablePolicyState` 0) |
| VSTest | `vstest.console.exe` 18.12.0 (x64) from the `tools\net462` folder of the Microsoft.TestPlatform 18.12.0 package, and the one of Visual Studio Build Tools 2026 18.12.1 (product version `18.12.0-release-26479-13`) |
| .NET Framework | 4.8.1 (`Release` 534296); both runners run on it (`Runtime location: C:\Windows\Microsoft.NET\Framework64\v4.0.30319`) |
| Chutzpah | 4.4.13 NuGet package (`tools` folder, the same files as the 2026-12-02 run); Kestrel 2.2.0 (`Microsoft.AspNetCore.Server.Kestrel.Core` 2.2.0.0), bundled Node.js v8.11.1 |
| Probes | `probes/*.cs`, compiled with the .NET Framework's `csc.exe` (`%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`) |

No download: the Chutzpah and Microsoft.TestPlatform packages are the ones fetched and verified (`dotnet nuget verify --all`) on 2026-12-02.

## Files

| Path | What |
|---|---|
| `src/{jsdom,jsdom-slow,phantom}/` | `math.spec.js` (2 Jasmine specs, one fails on purpose) with `chutzpah.json` selecting JsDom, JsDom with `"TestFileTimeout": 60000`, or Phantom |
| `src/trace.runsettings` | `<ChutzpahAdapterSettings><EnabledTracing>true</EnabledTracing>`; under VSTest the adapter wrote only one line to `%TEMP%\chutzpah.log`, so the probes below were used instead |
| `probes/NodeWrapper.cs` | Stands in for Chutzpah's `Node\x64\node.exe` in a copy of the `tools` folder (the real one renamed `node-real.exe`): logs the command line, working folder and environment, runs node with the same arguments, passes stdout through, logs stdout and stderr. Environment values are logged only for `PATH`, `PATHEXT`, `TEMP`, `TMP` and `NODE*`, `VSTEST*`, `DOTNET*`, `COMPLUS*` variables |
| `probes/FirstChanceProbe.cs` | Runs `chutzpah.console.exe` in a new AppDomain with a chosen `.config` file and logs every first-chance exception, with the call stack for load errors |
| `testplatform-snv-redirect.patch` | The `System.Numerics.Vectors` binding redirect added to copies of `vstest.console.exe.config` and `testhost.exe.config` |
| `chutzpah-console-no-snv-redirect.patch` | The redirect removed from a copy of `chutzpah.console.exe.config` (reverse test) |
| `out/` | The outputs listed below; user folders are written `%USERPROFILE%` / `%LOCALAPPDATA%`, the tool's copyright banner line is removed, and the `/Diag` logs are kept as excerpts |

## Runs

Commands (PowerShell, from the spec's folder; `$T` = Chutzpah `tools`, `$V` = `vstest.console.exe`):

```console
PS> & "$T\chutzpah.console.exe" <spec> [/trace]
PS> & $V <spec> "/TestAdapterPath:$T" [/InIsolation] "/Diag:<out>\log.txt"
```

| Run | Output | Result |
|---|---|---|
| Console, JsDom, `TestFileTimeout` 60000 | `out/console-jsdom-slow.txt`, trace `out/console-jsdom-slow-trace.log` | 2 total, 1 failed (the intended failure); trace: `Creating Web Server Host at path D:\ and port 9876`, node started with `http://localhost:9876/…/_Chutzpah.<sha>.test.html` |
| Console, JsDom, default timeout | `out/console-jsdom-debug.txt` | `Timeout occurred when executing test file` (as on 2026-12-02) |
| Console, Phantom | `out/console-phantom.txt`, trace `out/console-phantom-trace.log` | 2 total, 1 failed; no web server; `phantomjs.exe` started with a `file:///…` URL |
| VSTest (package), JsDom 60000, in process | `out/vstest-jsdom-slow.txt`, `out/diag-excerpt-vstest-jsdom-slow.txt` | `Unknown error occurred when executing test file. Received exit code of 2`, `No test is available`; diag: `running test in process(inside vstest.console.exe process)`, then `AssemblyResolver.OnResolve: System.Numerics.Vectors, Version=4.1.3.0 …: File exists but version/public key is wrong` and `Failed to load assembly` |
| VSTest (package), JsDom 60000, `/InIsolation` | `out/vstest-jsdom-slow-isolation.txt`, `out/diag-excerpt-vstest-jsdom-slow-isolation.txt` | Same failure, now in `testhost.exe` |
| VSTest (Build Tools), JsDom 60000 | `out/vstest-buildtools-jsdom-slow.txt`, `out/diag-excerpt-vstest-buildtools-jsdom-slow.txt` | Same failure and the same resolve failure |
| VSTest (package), Phantom | `out/vstest-phantom.txt`, `out/diag-excerpt-vstest-phantom.txt` | 2 tests, 1 passed, 1 failed; no `System.Numerics.Vectors` resolve |
| Node wrapper: console and VSTest, JsDom 60000 | `out/wrapper-console.log`, `out/wrapper-vstest.log`, `out/wrapper-env-compare.txt` | Same node path, arguments and working folder, identical recorded environment (`NODE_PATH` = the bundled `node_modules` in both). Console: node exit 1 (one spec failed). VSTest: node printed `!!_!! Error: Error: socket hang up` and exited with 2 |
| Console without Chutzpah's `System.Numerics.Vectors` redirect | `out/console-no-snv-redirect.txt`, `out/wrapper-console-no-snv-redirect.log` | The VSTest failure reproduced: exit code 2, `socket hang up` |
| First-chance probe, same config | `out/firstchance-no-redirect.txt` | `System.IO.FileLoadException: Could not load file or assembly 'System.Numerics.Vectors, Version=4.1.3.0, …' … (Exception from HRESULT: 0x80131040)` thrown in `Kestrel.Core.Internal.Infrastructure.StringUtilities.TryGetAsciiString`, called from `Http1Connection.OnOriginFormTarget` while parsing the request line |
| VSTest copy with the redirect, JsDom 60000 and default timeout | `out/vstest-patched-jsdom-slow.txt`, `out/vstest-patched-jsdom.txt`, `out/diag-excerpt-vstest-patched-jsdom-slow.txt` | `Passed math adds two numbers`, `Failed math fails on purpose` (`Expected 4 to be 5.`), total 2; no resolve failure |
| VSTest copy, `testhost.exe.config` patched too, `/InIsolation` | `out/vstest-patched-isolation-jsdom-slow.txt` | Total 2, 1 passed, 1 failed |
| Original VSTest with `math.spec.js.config` next to the spec | `out/vstest-srcconfig-inproc.txt`, `out/vstest-srcconfig-isolation.txt`, `out/diag-excerpt-vstest-srcconfig-isolation.txt` | Still exit code 2, in process and with `/InIsolation`: a config named after a `.js` source is not applied |

`out/versions.txt` lists the assembly versions in both folders, the Chutzpah assemblies that reference `System.Numerics.Vectors` (Kestrel.Core → 4.1.3.0, System.Memory → 4.1.4.0), and how many lines of each host config mention `Numerics.Vectors` (Chutzpah's console 1, every VSTest and test host config 0).

A control run of `FirstChanceProbe` with Chutzpah's original config did not pass either: no `FileLoadException`, but a later resource request hit a connection reset, and Chutzpah's `chutzpahRunner.js` line 221 then threw `ReferenceError: error is not defined` (its resource-error branch reads an undefined `error`). The plain console runs above are the controls; the probe only shows which exception the failing configuration throws.

## Rerun

1. Copy Microsoft.TestPlatform 18.12.0's `tools\net462` folder, apply `testplatform-snv-redirect.patch` to the copy, run `src/jsdom-slow/math.spec.js` with the copy's `vstest.console.exe` and `/TestAdapterPath` at Chutzpah 4.4.13's `tools` folder: expect 2 tests, 1 failed.
2. Build the probes with `csc.exe /out:<name>.exe <name>.cs`; for the wrapper, rename `Node\x64\node.exe` in a copy of Chutzpah's `tools` folder to `node-real.exe` and put the wrapper there as `node.exe`; set `T162_LOGDIR` to choose where its logs go.
