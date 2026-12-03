---
schema: knowledge-doc/v1
type: how-to
topic: dotnet
status: draft
applies-to: [".NET SDK 10.0.401 (runtime 10.0.12, Roslyn 5.9.0, C# 14)", "macOS 26.1 arm64, Homebrew dotnet formula", "any OS with a .NET 10 SDK", ".NET SDK 11.0.100 (runtime 11.0.0, Roslyn 5.12.0, C# 15) in the mcr.microsoft.com/dotnet/sdk:11.0 container, Docker Engine 29.8.2", "Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H), .NET SDK 10.0.401 installed per user (LOCALAPPDATA), Smart App Control on, PowerShell 7.6.9 on .NET 10.0.14", "Windows 11 x64 native (Smart App Control off), the same machine and SDK, Visual Studio Build Tools 2026 18.12.1 (MSVC 14.52.37025)", "BenchmarkDotNet 0.15.8 on that machine (Step 23)"]
last-verified: 2026-12-03
last-updated: 2026-12-04
tags: [dotnet, csharp, lab, file-based-apps, dotnet-run, offline, nuget, nuget-config, dotnet-tool, docker, dotnet-11, practice, windows, smart-app-control, powershell, net-framework, benchmarkdotnet, power-plan]
ranked-sources: true
---

# Run C# and .NET examples as file-based apps

## Summary
**TL;DR:** With a .NET 10 SDK (software development kit), one `.cs` file is a whole program: `dotnet run probe.cs` builds a hidden project for it and runs it, with no `.csproj`. Put `#:property PublishAot=false` on the first line so the run restores no NuGet package at all, and `#:sdk Microsoft.NET.Sdk.Web` when the example uses ASP.NET Core. Examples that need a NuGet package or a .NET tool keep the downloads in a lab folder (`NUGET_PACKAGES`, `--tool-path`), and .NET 11 / C# 15 examples run in the official `mcr.microsoft.com/dotnet/sdk:11.0` container. Every captured output in the `dotnet/` docs comes from this lab. On Windows 11 with Smart App Control on, the same SDK builds file-based apps and projects, but Smart App Control blocks running anything built on the machine, so `dotnet run probe.cs` fails there; the Windows checks call .NET APIs from PowerShell 7 instead (Steps 14–19). With Smart App Control off, the same machine runs what it builds, and Native AOT publishing works once the Visual Studio C++ build tools are installed (Steps 20–22); BenchmarkDotNet then runs from the lab's package folder and, with `PowerPlan.UserPowerPlan`, on the power plan in use (Step 23).
**Use this when:** you want to reproduce an example from the `dotnet/` docs, try a language rule yourself, check which SDK, runtime and C# version a machine actually has, or set up the lab on Windows.
**Not this doc:** what each example shows → the concept doc that quotes it; SDK-style project files and MSBuild → `dotnet/platform/projects-and-msbuild.md`; the order to read the docs in → `dotnet/learning-path.md`.

## Goal & prerequisites
**End state:** `dotnet run probe.cs` prints the probe's output in under 2 seconds on a rerun, the compiler reports `Language version: 14.0`, and the restore step restores no package; a probe with `#:package` restores into the lab's own package folder; the .NET 11 container reports `Language version: 15.0`. On Windows with Smart App Control on, Step 7 reports the same compiler and language version, `dotnet run` stops at Smart App Control (Step 15), and PowerShell 7 reports the runtime it calls .NET APIs on (Step 16).

**Needs:**
- A .NET 10 SDK on `PATH`. The reference run used SDK 10.0.401 with runtime 10.0.12 (osx-arm64), installed by the Homebrew `dotnet` formula under `/opt/homebrew/Cellar/dotnet/10.0.401/` ✅[^1].
- One folder per example, with no `.csproj` in it (Troubleshooting explains why).
- Network access only if an example declares a NuGet package (`#:package`) or installs a tool (Steps 11–12), and once to pull the .NET 11 image (Step 13).
- For Step 13: a Docker CLI (command-line interface) with a running engine (the reference run used Docker Engine 29.8.2) ✅[^1].
- For Steps 14–19: Windows 11 x64 with a .NET 10 SDK and PowerShell 7. The Windows reference run used SDK 10.0.401 with runtime 10.0.12, installed per user under `%LOCALAPPDATA%\Microsoft\dotnet`, and PowerShell 7.6.9, all from a shell without administrator rights ✅[^winlab].
- For Step 23: the same Windows machine with Smart App Control off (Step 20), and a lab package folder that already holds BenchmarkDotNet 0.15.8 and its dependencies.

File-based apps exist from the .NET 10 SDK on ✅[^2]. C# 14 is supported only on .NET 10 and newer, and the compiler picks the newest language version that the target framework supports ✅[^3]. So the host lab speaks C# 14. .NET 11 (released 2026-11-10, with C# 15) is not installed on the host ✅[^4]; Step 13 runs it in a container instead.

## Steps
1. **Check the SDK and runtime.** `--list-sdks` shows which SDKs are installed and `--list-runtimes` which shared runtimes (`Microsoft.NETCore.App`, `Microsoft.AspNetCore.App`) they can run on.
   ```console
   $ dotnet --list-sdks
   10.0.401 [/opt/homebrew/Cellar/dotnet/10.0.401/libexec/sdk]
   $ dotnet --list-runtimes
   Microsoft.AspNetCore.App 10.0.12 [/opt/homebrew/Cellar/dotnet/10.0.401/libexec/shared/Microsoft.AspNetCore.App]
   Microsoft.NETCore.App 10.0.12 [/opt/homebrew/Cellar/dotnet/10.0.401/libexec/shared/Microsoft.NETCore.App]
   ```
2. **Turn telemetry off for the lab shell.** The SDK sends usage data by default in Microsoft builds; `DOTNET_CLI_TELEMETRY_OPTOUT=1` stops it, and `DOTNET_NOLOGO=true` only hides the welcome banner ✅[^5].
   ```console
   $ export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=true
   ```
3. **Write the probe as top-level statements.** The file needs no `Main` method and no `using System;`: the generated project turns on implicit usings, so `Console` resolves ✅[^1]. Directives that start with `#:` go at the top of the file ✅[^2].
   ```csharp
   #:property PublishAot=false
   using System.Runtime.InteropServices;
   Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.OSArchitecture}");
   ```
4. **Keep the run free of packages with `PublishAot=false`.** File-based apps turn on native ahead-of-time publishing by default, and the property switches it off ✅[^2]. In the lab, a probe without the property restored two packages on its first run, `Microsoft.DotNet.ILCompiler` and `Microsoft.NET.ILLink.Tasks` 10.0.12 (about 3 MB). They came from the SDK's own `library-packs` folder, not from nuget.org: each package's `.nupkg.metadata` names `/opt/homebrew/Cellar/dotnet/10.0.401/libexec/library-packs` as its source, and the SDK's `Microsoft.NET.NuGetOfflineCache.targets` adds that folder as a restore source ✅[^1]. The same probe with the property restored nothing: its `project.assets.json` lists zero libraries ✅[^1].
5. **Run it.** `dotnet run <file>.cs` builds a virtual project and runs it; arguments for the program go after `--` ✅[^2].
   ```console
   $ dotnet run info.cs
   .NET 10.0.12 Arm64
   $ dotnet run args.cs -- a b
   args=[a,b] runtime=10.0.12
   ```
6. **Use the web SDK for ASP.NET Core examples.** `#:sdk Microsoft.NET.Sdk.Web` swaps the SDK, the same way `<Project Sdk="…">` does in a project file ✅[^2]. It needs no download either, because `Microsoft.AspNetCore.App` is a shared runtime already installed with the SDK (Step 1) ✅[^1].
   ```csharp
   #:sdk Microsoft.NET.Sdk.Web
   #:property PublishAot=false
   var app = WebApplication.CreateBuilder(args).Build();
   app.MapGet("/", () => "ok");
   Console.WriteLine("built web app: " + app.GetType().Name);   // built web app: WebApplication
   ```
7. **Ask the compiler which C# it speaks.** The preprocessor line `#error version` makes the build fail with error CS8304, whose text names the compiler and language versions ✅[^1].
   ```console
   $ printf '#:property PublishAot=false\n#error version\n' > ver.cs && dotnet build ver.cs
   error CS8304: Compiler version: '5.9.0-1.26423.113 (e34a38d2…)'. Language version: 14.0. …
   ```
8. **Build Release for anything you time.** The default build configuration is `Debug` ✅[^8], and in a Debug build the JIT (just-in-time compiler) compiles every method with minimal optimizations, so tiering, Dynamic PGO (profile-guided optimization) and object stack allocation never happen ✅[^1]. Add `-c Release` to performance probes.
   ```console
   $ dotnet run -c Release bench.cs
   ```
9. **Pin the culture when a probe prints numbers.** The lab machine's culture is `en-VN` (from the macOS region setting), which writes `3,5` for 3.5 and parses `"3.5"` as `35` ✅[^1]. Set `CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;` at the top of such probes, unless culture is what the example shows.
10. **Grow into a project when one file is not enough.** `dotnet project convert probe.cs` turns the file into a regular project, for examples that need several files or a test framework ✅[^2].
11. **Pin packages and keep them in the lab folder.** A `#:package Name@Version` directive adds a package reference to a file-based app ✅[^2]; always give the version, so every reader restores the same code. Point `NUGET_PACKAGES` at a lab folder first: it overrides the default `~/.nuget/packages` and takes precedence over the configuration setting ✅[^10]. In the lab, a probe with `#:package BenchmarkDotNet@0.15.8` restored 26 package versions in 24 package folders (236 MB) into that folder on a 9-second first run, and `~/.nuget/packages` gained nothing ✅[^1].
    ```console
    $ export NUGET_PACKAGES="$PWD/nuget-packages"
    $ printf '#:package BenchmarkDotNet@0.15.8\n#:property PublishAot=false\nConsole.WriteLine(typeof(BenchmarkDotNet.Running.BenchmarkRunner).Assembly.GetName().Version);\n' > bdn-smoke.cs
    $ dotnet run bdn-smoke.cs
    0.15.8.0
    ```
12. **Install .NET tools into a lab folder.** `--tool-path` installs a tool into the given folder instead of the global tools folder ✅[^11]. Under the Homebrew SDK, the tool's own executable also needs `DOTNET_ROOT` (see Troubleshooting) ✅[^1].
    ```console
    $ dotnet tool install dotnet-counters --version 10.0.750501 --tool-path ./tools
    Tool 'dotnet-counters' (version '10.0.750501') was successfully installed.
    $ DOTNET_ROOT=/opt/homebrew/Cellar/dotnet/10.0.401/libexec ./tools/dotnet-counters --version
    10.0.750501+ad724c4b85e7ae775e42f393c6e95a7557a57954
    ```
13. **Run .NET 11 and C# 15 examples in the official SDK container.** Microsoft publishes the SDK image as `mcr.microsoft.com/dotnet/sdk` ✅[^12]. The `11.0` tag pulled digest `sha256:2794448a07118a6eaf00f29ab5d2bf44928517ce5ff86505a63a69230374f599` (linux/arm64, 910 MB, Ubuntu 26.04.1 LTS) ✅[^1]. Mount the probe folder, keep NuGet packages in a named volume, and add `--network none` whenever the probe declares no package; file-based apps then run fully offline in the container too ✅[^1].
    ```console
    $ docker pull mcr.microsoft.com/dotnet/sdk:11.0
    $ docker volume create nuget11
    $ docker run --rm --network none -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -e DOTNET_NOLOGO=true \
        -v nuget11:/root/.nuget/packages -v "$PWD":/src -w /src \
        mcr.microsoft.com/dotnet/sdk:11.0 sh -c 'dotnet --version; dotnet run info.cs'
    11.0.100
    .NET 11.0.0 Arm64
    ```

### Windows x64 with Smart App Control on
The Windows reference machine is an ASUS ROG Strix G512LI laptop: Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB of RAM, on AC power. Smart App Control is on and blocked every program built on the machine (Step 15), and the shell has no administrator rights ✅[^winlab].

14. **Check the SDK and set the lab variables in PowerShell.** The commands of Steps 1–2 work the same; PowerShell sets environment variables with `$env:` ✅[^winlab]. Besides the two runtimes of Step 1, the Windows SDK carries `Microsoft.WindowsDesktop.App`, the shared runtime for WPF (Windows Presentation Foundation) and Windows Forms, and its reference pack ✅[^winlab].
    ```console
    PS> $env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'; $env:DOTNET_NOLOGO = 'true'
    PS> dotnet --list-runtimes
    Microsoft.AspNetCore.App 10.0.12 [%LOCALAPPDATA%\Microsoft\dotnet\shared\Microsoft.AspNetCore.App]
    Microsoft.NETCore.App 10.0.12 [%LOCALAPPDATA%\Microsoft\dotnet\shared\Microsoft.NETCore.App]
    Microsoft.WindowsDesktop.App 10.0.12 [%LOCALAPPDATA%\Microsoft\dotnet\shared\Microsoft.WindowsDesktop.App]
    ```
15. **Expect Smart App Control to block every program you build.** When Smart App Control cannot predict that an app is safe, it lets the app run only if it has a valid signature, blocks it otherwise, and allows no per-app exceptions ✅[^sac]. Programs built on the machine are unsigned. `dotnet run info.cs` built the probe and then failed to start the generated `info.exe` (the app host); with `#:property UseAppHost=false`, which turns off that executable ✅[^msbuild-props], `dotnet run` started the probe through the signed `dotnet.exe`, and the runtime refused to load the probe's own DLL ✅[^winlab]. Build-only probes still work: Step 7 printed `Compiler version: '5.9.0-1.26423.113 (…)'. Language version: 14.0.`, as on macOS ✅[^winlab]. Smart App Control can be turned off in Windows Security, and recent Windows updates allow turning it back on ✅[^sac]; the lab left it on.
    ```console
    PS> dotnet run info.cs
    Unhandled exception: An error occurred trying to start process '%TEMP%\dotnet\runfile\info-aaafc74e…\bin\debug\info.exe' with working directory '…'. An Application Control policy has blocked this file.
    PS> dotnet run info2.cs        # the same probe with #:property UseAppHost=false
    Unhandled exception. System.IO.FileLoadException: Could not load file or assembly '%TEMP%\dotnet\runfile\info2-79b6193c…\bin\debug\info2.dll'. An Application Control policy has blocked this file. (0x800711C7)
    ```
16. **Call .NET APIs from PowerShell 7 when a probe needs no compiled code of its own.** PowerShell 7.6.9 from the Microsoft Store is signed by Microsoft, runs on .NET 10.0.14, and calls .NET types directly, for example `[System.Threading.EventWaitHandle]::new($false, 'AutoReset', 'Local\lab-evt', [ref]$created)`; it also ships WPF's `WindowsBase.dll` ✅[^winlab]. Two `pwsh` processes can share a named object this way. Record the runtime the host reports, because it is not the SDK's 10.0.12:
    ```console
    PS> [System.Runtime.InteropServices.RuntimeInformation]::FrameworkDescription
    .NET 10.0.14
    ```
17. **Keep the lab's package folder path short.** MAX_PATH is 260 characters, including the terminating null, and lifting it needs both the `LongPathsEnabled` registry value and an app that declares itself long-path aware ✅[^maxpath]. With `LongPathsEnabled` = 0, a build failed with `MSB3030: Could not copy the file "…\zh-Hans\Microsoft.Testing.Extensions.CodeCoverage.resources.dll" because it was not found.` while the file existed: its path under the lab's `NUGET_PACKAGES` folder was exactly 260 characters long. A shorter `NUGET_PACKAGES` path fixed it ✅[^winlab].
18. **Build .NET Framework targets without the Developer Pack.** Where the matching Developer Pack cannot be installed, the reference assemblies come as the NuGet package `Microsoft.NETFramework.ReferenceAssemblies`, which SDK-style projects reference by default ✅[^netfx-refasm]. The lab machine had the .NET Framework runtime with registry `Release` 534296 and `Version` 4.8.10008, which is 4.8.1 or later: Microsoft's minimum-version table starts 4.8.1 at 533320 ✅[^netfx-ver]; programs report it as `.NET Framework 4.8.10008.0` ✅[^winnative]. It had no `%ProgramFiles(x86)%\Reference Assemblies\Microsoft\Framework\.NETFramework` folder; a project with `<TargetFramework>net48</TargetFramework>` restored `Microsoft.NETFramework.ReferenceAssemblies.net48` 1.0.3 by itself and built `bin\Debug\net48\FxMtp.exe` ✅[^winlab]. Running it falls under Step 15, or under Step 20 once Smart App Control is off.
19. **Check a tool's signature before you plan a run on it.** `Get-AuthenticodeSignature <file>` reports `Valid` with the signer, or `NotSigned`. In the lab, the shim and DLL of the `dotnet-trace` global tool (`dotnet tool install -g dotnet-trace --version 10.0.750501`), `PerfView.exe` 4.0.2, `vstest.console.exe` 18.12.0 and `pwsh.exe` were `Valid` and started; the apps built on the machine and the Chutzpah 4.4.13 test adapter were `NotSigned` and blocked ✅[^winlab].
    ```console
    PS> (Get-AuthenticodeSignature "$env:USERPROFILE\.dotnet\tools\dotnet-trace.exe").Status
    Valid
    ```

### Windows x64 with Smart App Control off
Later on 2026-12-02 the machine's owner turned Smart App Control off in Windows Security, and the checks of Steps 15–19 ran natively on the same machine and SDK ✅[^winnative]. The docs that cite this lab label those rows "Windows 11 x64 native (Smart App Control off)".

20. **Check that Smart App Control is off, then run probes as on macOS.** The lab read `VerifiedAndReputablePolicyState` 0 under `HKLM\SYSTEM\CurrentControlSet\Control\CI\Policy` after the change. The Step 15 probes then ran: the app host `.exe` and, with `UseAppHost=false`, the DLL through `dotnet.exe`; the files were still `NotSigned` ✅[^winnative].
    ```console
    PS> (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy').VerifiedAndReputablePolicyState
    0
    PS> dotnet run info.cs
    .NET 10.0.12 X64 Microsoft Windows 10.0.26300
    ProcessPath=%TEMP%\dotnet\runfile\info-06414f16…\bin\debug\info.exe
    ```
21. **Install the C++ build tools for Native AOT, and check them with `vswhere`.** Native AOT on Windows needs Visual Studio's Desktop development with C++ workload ✅[^native-aot]. The lab used Visual Studio Build Tools 2026 18.12.1, installed by an administrator, with MSVC 14.52.37025 ✅[^winnative].
    ```console
    PS> & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools
    ```
22. **Publish from a shell without `NoDefaultCurrentDirectoryInExePath`.** When that variable exists, `cmd.exe` does not search the current folder for a command ✅[^nocwd], and the Native AOT targets' call to Visual Studio's `vcvarsall.bat` then fails (Troubleshooting) ✅[^winnative]. Remove it for the publish shell; it is a process environment variable, so nothing else changes.
    ```console
    PS> Remove-Item env:NoDefaultCurrentDirectoryInExePath -ErrorAction SilentlyContinue
    PS> dotnet publish MsAot -c Release -r win-x64 -o native\MsAot
      MsAot -> …\native\MsAot\
    ```
23. **Benchmark with BenchmarkDotNet from the lab's package folder, on the power plan in use.** Use a project, not a file-based app (`dotnet/performance/measuring-and-reducing-allocations.md`, Edge cases). Beside it, put a `nuget.config` that clears the inherited package sources and names the lab's package folder, which already holds BenchmarkDotNet 0.15.8 and the packages its restore needs (Step 11 fills one), as the only source and as the global packages folder; set `NUGET_PACKAGES`, which takes precedence over that setting, to the same folder in the shell ✅[^10]. NuGet loads the config files of every folder from the drive root down to the folder it runs in, a command-line restore of a project treats the project's folder as the solution folder, and `<clear />` drops the values defined before it for that node ✅[^nuget-config]. The project BenchmarkDotNet generates for a run sits under the benchmark project's `bin\Release\net10.0\` folder, so it inherits the same single source: in the lab's four runs its restore took 1.20–1.33 s and exited with 0 ✅[^winbench], and the package folder held the same 25 package folders before and after ⚠️ unverified (no committed output records the two listings). BenchmarkDotNet switches Windows to the High-Performance power plan during a run and brings the previous plan back at the end ✅[^bdn-powerplans]. `.WithPowerPlan(PowerPlan.UserPowerPlan)` on every job stops that: the value maps to the marker GUID `67b4a053-3646-4532-affd-0535c9ea82a7`, for which BenchmarkDotNet sets no plan, and setting a plan is what logs `Setup power plan` ✅[^bdn-powerapplier]. The lab's run logs held no such line, and the job named `Default` appeared in the summary tables as `PowerPlanMode=67b4a053-…` ✅[^winbench]; `powercfg /getactivescheme` still reported the plan `Performance` afterwards ⚠️ unverified (its output was not committed). Build once, wait until the machine is quiet (the lab required processor use averaged over 2 seconds below 20%, read with `Get-Counter`, up to 3 tries 45 s apart), then start each run with `--no-build`, and start JIT-log runs (`DOTNET_JitStdOutFile`) on the built DLL directly (Troubleshooting) ✅[^winbench].
    ```console
    PS> Get-Content nuget.config
    <configuration>
      <packageSources>
        <clear />
        <add key="lab-local" value="<lab package folder>" />
      </packageSources>
      <config>
        <add key="globalPackagesFolder" value="<lab package folder>" />
      </config>
    </configuration>
    PS> $env:NUGET_PACKAGES = '<lab package folder>'
    PS> dotnet build -c Release
    PS> (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 2 -MaxSamples 1).CounterSamples[0].CookedValue
    PS> dotnet run -c Release --no-build -- <program arguments>     # jobs built with .WithPowerPlan(PowerPlan.UserPowerPlan)
    PS> $env:DOTNET_JitDisasmSummary = '1'; $env:DOTNET_JitStdOutFile = "$PWD\jit.txt"; dotnet bin\Release\net10.0\<name>.dll <program arguments>
    ```

## Verify
| Check | Command | Expected |
|---|---|---|
| SDK | `dotnet --version` | `10.0.401` ✅[^1] |
| Runtime the probe ran on | Step 3 probe | `.NET 10.0.12 Arm64` (or `X64` on an Intel machine) ✅[^1] |
| C# version | Step 7 | `Language version: 14.0` ✅[^1] |
| Build cache works | run the same probe twice | first run about 8 s, rerun about 1.7 s in the reference run; with warm build servers, 1.4–2.5 s and 0.2 s ✅[^1]; the SDK caches outputs per file and rebuilds only when inputs change ✅[^2] |
| No package restored | `obj/project.assets.json` in the probe's output folder | `"libraries": {}` ✅[^1] |
| Package folder | `ls "$NUGET_PACKAGES"` after Step 11 | 24 package folders, `benchmarkdotnet` and what its restore pulled in (the probe's `project.assets.json` lists 23 packages); `~/.nuget/packages` unchanged ✅[^1] |
| Tool | Step 12 | `10.0.750501+ad724c4b…` ✅[^1] |
| .NET 11 container | Step 13, plus Step 7's `#error version` probe inside it | `11.0.100`, `.NET 11.0.0 Arm64`, `Language version: 15.0` from Roslyn `5.12.0-1.26529.118` ✅[^1] |
| Where the build went | print `AppContext.BaseDirectory` | `~/Library/Application Support/dotnet/runfile/<name>-<sha256>/bin/debug/` on macOS ✅[^1] |
| Windows SDK | `dotnet --version` (Step 14) | `10.0.401` ✅[^winlab] |
| Windows compiler | Step 7 on Windows | `Language version: 14.0` from Roslyn `5.9.0-1.26423.113` ✅[^winlab] |
| Windows build folder and Smart App Control | Step 15 | `%TEMP%\dotnet\runfile\<name>-<sha256>\bin\debug\`, the folder the docs give ✅[^2], then `An Application Control policy has blocked this file.` ✅[^winlab] |
| PowerShell host | Step 16 | `.NET 10.0.14` ✅[^winlab] |
| .NET Framework build | Step 18 | `bin\Debug\net48\<name>.exe`; `obj\project.assets.json` lists `Microsoft.NETFramework.ReferenceAssemblies.net48/1.0.3` ✅[^winlab] |
| Smart App Control off | Step 20 | `0`, then `dotnet run info.cs` prints `.NET 10.0.12 X64 Microsoft Windows 10.0.26300` ✅[^winnative] |
| C++ tools for Native AOT | Step 21 | the Build Tools installation path; `dotnet publish -r win-x64` then writes a native `.exe` (Step 22) ✅[^winnative] |
| BenchmarkDotNet on Windows | Step 23, then search the run's console output for `restore` and `power plan` | `// command took 1.2 sec and exited with 0` (1.20–1.33 s in the lab) after the generated project's `dotnet restore`; no `Setup power plan` line; `powercfg /getactivescheme` names the plan that was active before the run; the package folder lists the same package folders as before ✅[^winbench] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `warning NU1903: Package 'Microsoft.DotNet.ILCompiler' 10.0.12 has a known high severity vulnerability` | NuGet audit warns when a restored package has a known vulnerability, with the code set by severity (NU1903 is "high") ✅[^6]. Restore downloads the vulnerability data from the audit sources, which default to the package sources such as nuget.org, even when the package itself came from a local folder ✅[^7]; runtime 10.0.12 (2026-09-08) has had three security releases after it, the latest 10.0.15 with SDK 10.0.404 on 2026-11-10 ✅[^4] | For the lab, add `#:property PublishAot=false` (Step 4), which drops the package. For the machine, install the latest .NET 10 patch. Note that `brew info dotnet` now shows `stable 11.0.100`: the Homebrew formula follows the newest major version ✅[^1] |
| `Warning: 'info.cs' appears to be a file-based app but was passed as an argument to the project '…other.csproj'` | A project file in the current folder wins: `dotnet run file.cs` runs that project and passes the file name as an argument ✅[^2] ✅[^1] | Run `dotnet run --file info.cs`, or keep probes in a folder without a `.csproj` |
| `warning CS7022: The entry point of the program is global code; ignoring 'Main()' entry point` | The file has top-level statements and also a `static void Main` ✅[^1] | Keep one entry point: delete `Main`, or delete the top-level statements |
| The output folder is not under `$TMPDIR` | The docs give `<temp>/dotnet/runfile/<appname>-<appfilesha>/bin/<configuration>/` ✅[^2], but SDK 10.0.401 on macOS used `~/Library/Application Support/dotnet/runfile/` ✅[^1]; on Windows the same SDK used `%TEMP%\dotnet\runfile\`, as documented ✅[^winlab] | Print `AppContext.BaseDirectory` to find it; `dotnet clean file-based-apps` deletes cached outputs unused for 30 days (`--days` changes that) ✅[^2] |
| Two runs of the same file at once fail on locked files | Concurrent invocations contend for the same build outputs ✅[^2] | `dotnet build file.cs` once, then start each copy with `dotnet run file.cs --no-build` ✅[^2] |
| JIT diagnostics such as `DOTNET_JitStdOutFile` also contain methods the probe never calls | `dotnet run` passes the `DOTNET_*` variables to the SDK process too, which is itself a .NET program, so both write to the same output ✅[^1] | Build first, then run the built assembly directly: `dotnet "<output folder>/<name>.dll"` |
| `An Application Control policy has blocked this file.` when `dotnet run`, a test app or a tool starts on Windows | Smart App Control blocks an unsigned app it cannot predict as safe ✅[^sac]; it blocked the app host `.exe` of every probe built on the machine, and with `UseAppHost=false` the runtime refused the probe's DLL (`FileLoadException`, `0x800711C7`) ✅[^winlab] | Keep that machine to build-only checks, signed tools and PowerShell calls (Steps 15–16). Turning Smart App Control off is a Windows Security setting ✅[^sac] for the machine's owner to decide; once it was off, the same builds ran (Step 20) ✅[^winnative] |
| `error MSB3073: The command ""'vswhere.exe' is not recognized as an internal or external command,;operable program or batch file.;…\link.exe" @"…\link.rsp"" exited with code 3.` from `dotnet publish -r win-x64` with the C++ tools installed | The Native AOT targets run the ILCompiler package's `findvcvarsall.bat`, which calls Visual Studio's `vcvarsall.bat` and reads the linker folder from its console output ✅[^winnative]. Visual Studio's `VsDevCmd.bat` changes to the installer folder and runs `vswhere.exe` by name; with `NoDefaultCurrentDirectoryInExePath` set, `cmd.exe` does not search the current folder ✅[^nocwd], so the script prints the error, and the targets take that text as part of the linker path ✅[^winnative] | Remove the variable from the publish shell (Step 22). `cmd /c 'set "NoDefaultCurrentDirectoryInExePath=" && "<BuildTools>\VC\Auxiliary\Build\vcvarsall.bat" amd64 > NUL && where link'` shows the fix: it prints only the `link.exe` path ✅[^winnative] |
| `MSB3030: Could not copy the file "…" because it was not found.` for a file that exists, on Windows | Its path is 260 characters or longer, and long paths are off ✅[^winlab] ✅[^maxpath] | Use a shorter `NUGET_PACKAGES` or project path (Step 17) |
| A published app's own executable (`./Hello`) fails with `.NET location: Not found`, or a tool from Step 12 prints `You must install .NET to run this application.` ✅[^1] | Homebrew's `/opt/homebrew/bin/dotnet` is a Bash wrapper that sets `DOTNET_ROOT` only for the `dotnet` process it starts ✅[^1]; apps look for that variable to find the installed runtime ✅[^9] | Export `DOTNET_ROOT=/opt/homebrew/Cellar/dotnet/10.0.401/libexec` in the shell, or start the app with `dotnet Hello.dll` |

## Rollback
Delete the probe folders and run `dotnet clean file-based-apps` to remove cached build outputs. The packages restored by Step 4's comparison were copied into `~/.nuget/packages/`; delete `microsoft.dotnet.ilcompiler` and `microsoft.net.illink.tasks` there to undo that copy. A probe that sets another target framework (for example `#:property TargetFramework=net9.0`) makes restore download that framework's reference packs from nuget.org into the same folder, as a `net9.0` probe did here (9.0.20 packs, about 87 MB) ✅[^1]; delete those package folders the same way. For Steps 11–13, delete the lab's `nuget-packages` and `tools` folders, then `docker volume rm nuget11` and `docker image rm mcr.microsoft.com/dotnet/sdk:11.0`. Nothing else changes on the machine. On Windows, also run `dotnet tool uninstall -g dotnet-trace`, and delete the downloaded `PerfView.exe` and `%APPDATA%\PerfView`, where PerfView unpacked 96 support files (43.7 MB) on its first start ✅[^winlab].

## Takeaways
- Start every probe with `#:property PublishAot=false`, so restore needs no package and never hits an audit warning for a package the example does not use. [rule-candidate]
- Keep probes on the SDK's own target framework (`net10.0` here): any other target framework or runtime identifier makes restore download reference or runtime packs from nuget.org. [rule-candidate]
- Record the SDK, runtime and language versions next to every captured output (Step 7 prints the last two in one line), because C# features are tied to the target framework.
- Keep probe folders free of `.csproj` files, or always pass `--file`.
- On a Windows machine with Smart App Control on, plan for build-only checks: programs and test apps built there, and unsigned downloaded tools, do not start, so record such a check as blocked and quote the error.
- Before a Native AOT publish on Windows, run the `vswhere` check of Step 21 and make sure the shell does not set `NoDefaultCurrentDirectoryInExePath` (Step 22).

## Verification status
- Verified: 105 claims (✅) · Unverified: 2 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab run, 2026-11-24: macOS 26.1 (arm64), .NET SDK 10.0.401 from the Homebrew `dotnet` formula, runtime 10.0.12, Roslyn 5.9.0; BenchmarkDotNet 0.15.8 and dotnet-counters 10.0.750501 restored into lab folders; Docker Engine 29.8.2 with `mcr.microsoft.com/dotnet/sdk:11.0` (SDK 11.0.100, runtime 11.0.0, Roslyn 5.12.0); the commands and outputs above. [^1]
- Windows lab run, 2026-12-02: ASUS ROG Strix G512LI laptop, Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB of RAM, Smart App Control on; .NET SDK 10.0.401 (runtime 10.0.12, WindowsDesktop 10.0.12, Roslyn 5.9.0) under `%LOCALAPPDATA%\Microsoft\dotnet`; PowerShell 7.6.9 (.NET 10.0.14) from the Microsoft Store; a shell without administrator rights. Packages restored into a lab `NUGET_PACKAGES` folder under `%TEMP%`; `dotnet-trace` 10.0.750501 installed as a global tool; PerfView 4.0.2, Microsoft.TestPlatform 18.12.0 and Chutzpah 4.4.13 downloaded from their official GitHub release or nuget.org; the commands and outputs of Steps 14–19. Programs: [`research/dotnet/windows-lab-2026-12-02/dotnet-native/`](../../research/dotnet/windows-lab-2026-12-02/dotnet-native/README.md) (`src/`); the outputs were lost: they were written to a lab folder under `%TEMP%` and not kept. [^winlab]
- Windows native rerun, 2026-12-02 to 2026-12-03 (around midnight, UTC+7): the machine of the Windows lab run above after Smart App Control was turned off; the same SDK; Visual Studio Build Tools 2026 18.12.1 with MSVC 14.52.37025, installed by an administrator; the commands and outputs of Steps 18 and 20–22 and the Troubleshooting rows that cite this note. The lab shell had `NoDefaultCurrentDirectoryInExePath` set to `1` in its process environment; neither the user nor the machine environment defines it. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-native/`](../../research/dotnet/windows-lab-2026-12-02/dotnet-native/README.md). [^winnative]
- Windows benchmark lab, 2026-12-03 (17:04 to 17:48, UTC+7): the machine of the Windows lab run above with Smart App Control off, on AC power, the power plan `Performance` active; the same SDK (runtime 10.0.12); one BenchmarkDotNet 0.15.8 project (`net10.0`, Release, NuGet audit off) restored only from a lab package folder of 25 package folders through its `nuget.config` and `NUGET_PACKAGES`; four BenchmarkDotNet runs (two sets, each run twice, 536–652 s each) with every job on `PowerPlan.UserPowerPlan`, started only when processor use averaged over 2 seconds was below 20% (5.7–11.9% at the starts); JIT logs and probes started on the built DLL; the commands and outputs of Step 23. The benchmark results are in `dotnet/runtime/jit-tiering-and-aot.md` and `dotnet/performance/measuring-and-reducing-allocations.md`. Programs and outputs: [`research/dotnet/pgo-memorydiagnoser-lab/`](../../research/dotnet/pgo-memorydiagnoser-lab/README.md). [^winbench]
- [File-based apps](https://learn.microsoft.com/en-us/dotnet/core/sdk/file-based-apps) — Microsoft, living. Rank 1. Backs: available from the .NET 10 SDK; `#:` directives; `dotnet run file.cs -- args`; a project in the folder wins; native AOT on by default and `PublishAot=false`; output and cache folders; `dotnet clean file-based-apps`; concurrent runs; `dotnet project convert`. [^2]
- [C# language versioning](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning) — Microsoft, living. Rank 1. Backs: C# 14 needs .NET 10, C# 15 needs .NET 11; the default follows the target framework. [^3]
- [.NET releases index](https://github.com/dotnet/core/blob/main/release-notes/releases-index.json) — .NET team, living. Rank 1. Backs: .NET 11.0.0 released 2026-11-10; .NET 10 latest patch 10.0.15 with SDK 10.0.404; 10.0.12 released 2026-09-08 as a security release, followed by 10.0.13, 10.0.14 and 10.0.15. [^4]
- [.NET SDK telemetry](https://learn.microsoft.com/en-us/dotnet/core/tools/telemetry) — Microsoft, living. Rank 1. Backs: telemetry on by default; `DOTNET_CLI_TELEMETRY_OPTOUT`; `DOTNET_NOLOGO` hides only the banner. [^5]
- [NuGet warning NU1903](https://learn.microsoft.com/en-us/nuget/reference/errors-and-warnings/nu1903) — Microsoft, living. Rank 1. Backs: the warning means a restored package has a known vulnerability, and the code depends on severity. [^6]
- [dotnet run](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-run) — Microsoft, living. Rank 1. Backs: `-c|--configuration`, whose default for most projects is `Debug`. [^8]
- [Install .NET on macOS](https://learn.microsoft.com/en-us/dotnet/core/install/macos) — Microsoft, living. Rank 1. Backs: some apps look for `DOTNET_ROOT` to find where .NET is installed. [^9]
- [Managing the global packages, cache, and temp folders](https://learn.microsoft.com/en-us/nuget/consume-packages/managing-the-global-packages-and-cache-folders) — Microsoft, living. Rank 1. Backs: `NUGET_PACKAGES` overrides the global-packages folder and takes precedence over the configuration setting. [^10]
- [dotnet tool install](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-tool-install) — Microsoft, living. Rank 1. Backs: `--tool-path` installs a tool into the given folder. [^11]
- [.NET SDK container images](https://github.com/dotnet/dotnet-docker/blob/main/README.sdk.md) — .NET team, living. Rank 1. Backs: the SDK image is published as `mcr.microsoft.com/dotnet/sdk`. [^12]
- [Smart App Control Frequently Asked Questions](https://support.microsoft.com/en-us/topic/what-is-smart-app-control-285ea03d-fa88-4d56-882e-6698afdb7003) — Microsoft, living. Rank 1. Backs: an app Smart App Control cannot predict as safe runs only with a valid signature, an unsigned one is blocked; no per-app exceptions; it can be turned off in Windows Security and, after recent updates, turned back on. [^sac]
- [MSBuild properties for Microsoft.NET.Sdk](https://learn.microsoft.com/en-us/dotnet/core/project-sdk/msbuild-props) — Microsoft, living. Rank 1. Backs: `UseAppHost=false` turns off the generated executable. [^msbuild-props]
- [Maximum Path Length Limitation](https://learn.microsoft.com/en-us/windows/win32/fileio/maximum-file-path-limitation) — Microsoft, living. Rank 1. Backs: MAX_PATH is 260 characters including the terminating null; long paths need the `LongPathsEnabled` registry value and a long-path-aware app manifest. [^maxpath]
- [Build apps against Microsoft.NETFramework.ReferenceAssemblies](https://learn.microsoft.com/en-us/dotnet/framework/migration-guide/reference-assemblies) — Microsoft, 2024. Rank 1. Backs: the package replaces a Developer Pack that cannot be installed; SDK-style projects include the reference by default. [^netfx-refasm]
- [Determine which .NET Framework versions are installed](https://learn.microsoft.com/en-us/dotnet/framework/install/how-to-determine-which-versions-are-installed) — Microsoft, living. Rank 1. Backs: the `Release` value; 533320 is the minimum for .NET Framework 4.8.1. [^netfx-ver]
- [Native AOT deployment overview](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/) — Microsoft, updated 2026-11-03. Rank 1. Backs: Native AOT on Windows needs Visual Studio's Desktop development with C++ workload. [^native-aot]
- [NeedCurrentDirectoryForExePathW function](https://learn.microsoft.com/en-us/windows/win32/api/processenv/nf-processenv-needcurrentdirectoryforexepathw) — Microsoft, living. Rank 1. Backs: when `NoDefaultCurrentDirectoryInExePath` exists, `cmd.exe` searches `%PATH%` only instead of `.;%PATH%` for a command without a backslash. [^nocwd]
- [Common NuGet configurations](https://learn.microsoft.com/en-us/nuget/consume-packages/configuring-nuget-behavior) — Microsoft, 2024. Rank 1. Backs: config files loaded from every folder on the path from the drive root to the current folder; a command-line restore of a project treats the project's folder as the solution folder; `<clear />` ignores the values defined before it for that node. [^nuget-config]
- [Power Plans](https://benchmarkdotnet.org/articles/configs/powerplans.html) — .NET Foundation and contributors, living. Rank 1. Backs: BenchmarkDotNet switches Windows to the High-Performance power plan, saves the current plan and brings it back when the benchmarks finish. [^bdn-powerplans]
- [PowerManagementApplier.cs at v0.15.8](https://github.com/dotnet/BenchmarkDotNet/blob/v0.15.8/src/BenchmarkDotNet/Running/PowerManagementApplier.cs) — .NET Foundation and contributors, tag v0.15.8 (commit 1e8238ef6c08e18821edae83ac8d6b0a2bb1bb98), 2025. Rank 1. Backs: `PowerPlan.UserPowerPlan` maps to the GUID `67b4a053-3646-4532-affd-0535c9ea82a7`; for that GUID no plan is set, only a plan changed earlier is reverted; setting a plan logs `Setup power plan`. [^bdn-powerapplier]
- [Auditing package dependencies for security vulnerabilities](https://learn.microsoft.com/en-us/nuget/concepts/auditing-packages) — Microsoft, living. Rank 1. Backs: restore downloads the `VulnerabilityInfo` resource from the audit sources, which default to the package sources. [^7]

## Related
- `dotnet/learning-path.md` — the order to read the `dotnet/` docs in.
- `dotnet/platform/runtime-and-versions.md` — SDK versus runtime, target frameworks and the support policy.
- `linux/lab-setup.md` — a disposable lab of the same kind, for the Linux topic and the other languages' examples.
