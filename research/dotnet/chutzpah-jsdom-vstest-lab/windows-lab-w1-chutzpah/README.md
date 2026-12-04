# Lab folder `round-1203\w1-chutzpah`: the raw files behind `..` (T-162)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w1-chutzpah\`, the lab folder of tracker item T-162 (why Chutzpah's JsDom engine fails only under VSTest), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/dotnet/tooling/testing.md` (Edge cases) and `../README.md`, which holds the versions, the runs and the conclusions. Runs: 2026-12-03, 08:24 to 08:33 (UTC+7), Windows 11 x64 native, Smart App Control off.

`../out/` holds the outputs with user folders written `%USERPROFILE%` / `%LOCALAPPDATA%`, the copyright banner removed and the VSTest `/Diag` logs cut to excerpts. This folder holds the same outputs as the lab wrote them, and the full `/Diag` logs.

| Path | What it is |
|---|---|
| `out.tar.gz` (33 files, 3.3 MB unpacked) | `out/` (console outputs, first-chance exception logs, the VSTest `/Diag` logs `out/vstest-*/log*.txt` in full, the node wrapper's logs `out/wrapper-logs/`), and the `chutzpah.log` that Chutzpah wrote next to the specs in `jsdom-noredirect/`, `jsdom-slow/` and `phantom/` |
| `tools-wrapped/chutzpah.console.exe.config` | The copy of Chutzpah's config the lab used (with the `System.Numerics.Vectors` binding redirect) |
| `tools-wrapped/ctz.bat` | Chutzpah's own alias script, as shipped |
| `jsdom-srcconfig/math.spec.js.config` | The per-spec config of the `jsdom-srcconfig` run |

Every other source file of the lab folder is already in `..`, byte for byte: `jsdom*/` and `phantom/` (`chutzpah.json`, `math.spec.js`) as `../src/`, `trace.runsettings` as `../src/trace.runsettings`, `wrapper/*.cs` as `../probes/`, and the scrubbed outputs as `../out/*.txt`.

How to re-run: `../README.md`, section Runs. The `tools-wrapped` folder is the `tools` folder of the Chutzpah 4.4.13 NuGet package with `Node\x64\node.exe` renamed `node-real.exe` and replaced by `probes/NodeWrapper.cs` compiled with the .NET Framework's `csc.exe`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `testplatform-patched/` (547 files, 121 MB) | Third-party files: a copy of the VSTest folders of Visual Studio Build Tools 2026 18.12.1 (`Common7\IDE\Extensions\TestPlatform` and its neighbours under `Common7`, `Team Tools\Dynamic Code Coverage Tools`) with the binding redirect added | Copy the same folders from a Build Tools 2026 18.12.1 install, then apply `../testplatform-snv-redirect.patch` |
| `tools-wrapped/` except the two files above (3,078 files, 86 MB: Chutzpah's DLLs and PDBs, `phantomjs.exe`, the bundled Node.js v8.11.1 and its `node_modules`, `ChutzpahJSRunners/`, `ChutzpahTestHarnessFiles/`, `libuv.dll`) | Third-party binaries and package files of the Chutzpah 4.4.13 NuGet package | Unpack `Chutzpah` 4.4.13 from NuGet (`nuget install Chutzpah -Version 4.4.13`) and take its `tools` folder |
| `tools-wrapped/Node/x64/node.exe` (8 KB), `wrapper/FirstChanceProbe.exe` (6 KB) | Build output of `../probes/NodeWrapper.cs` and `../probes/FirstChanceProbe.cs` | `%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe` on each file |
