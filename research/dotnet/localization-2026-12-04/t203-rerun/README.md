# T-203 re-run of the localization lab, 2026-12-04

**What and why.** T-203 (background: `research/_audit/t202-markers-2026-12-04/README.md`, "R list"). Four claims that
the docs mark "(analysis, ours) ⚠️ unverified" rest on this lab (`../`, T-94); a short run settles or corrects each.

| # | Doc and line (main at 7d42aa0) | Claim |
|---|---|---|
| 1 | `knowledge/dotnet/app-model/localization-and-resources.md:75` | A neutral culture has no region, so no currency |
| 2 | `knowledge/dotnet/app-model/localization-deep-dive.md:116` | A culture set at the start of a request or job reaches the work it starts; pool threads already running other work were not tested |
| 3 | `knowledge/dotnet/app-model/localization-deep-dive.md:145` | An invariant-globalization image cannot serve translations unless the setting is off; this is common for small images |
| 4 | `knowledge/dotnet/app-model/localization-deep-dive.md:156` | Listing `fr-FR` or `fr-CA` as a supported culture gives real currency formats |

**Run-time estimate** (written before the run): smoke about 1 minute (build plus one mode), main about 1 minute, image
check about 1 minute plus one small pull.

## How

`LocLab/` is the T-94 project with a new `Program.cs`; the project file, `Shared.cs` and the four `.resx` files are
byte-identical copies (`out/00-resx-hashes.txt`). `Program.cs` has four modes:

| Mode | For claim | What it prints |
|---|---|---|
| `region` | 1 | For `fr`, `fr-FR`, `fr-CA`, `en`, `de`, `sr-Cyrl`, `zh-Hans`: `IsNeutralCulture`, LCID, `NumberFormat.CurrencySymbol`, `1234.5m.ToString("C")`; `new RegionInfo(name)` and `new RegionInfo(lcid)`; counts over every neutral and every specific culture on the machine |
| `flow` | 2 | Warm-up: 16 thread-pool work items held by a barrier, each setting its own cultures to `de-DE` (so 16 pool threads exist and have run other work). Then the "job" sets both cultures to `fr-CA` and starts work 32 times each with `Task.Run`, `ThreadPool.QueueUserWorkItem`, `ThreadPool.UnsafeQueueUserWorkItem` (contrast: no `ExecutionContext`), `Task.Run` under `ExecutionContext.SuppressFlow()` (contrast), `new Thread` (4), and continuations after `await Task.Delay(10)` with and without `ConfigureAwait(false)`; for each, the cultures seen and how many of the threads were warm-up threads |
| `invariant` | 3 | `new CultureInfo` and `CultureInfo.GetCultureInfo` for `fr`, `fr-FR`, `fr-CA`, `xx-YY`; then, with both cultures set to `fr`, `fr-CA`, `fr-FR`: `ResourceManager.GetString("Greeting")`, `IStringLocalizer<Messages>["Greeting"]` and `["Price", 1234.5m]`; the satellites loaded. It also prints the runtime's internal `GlobalizationMode` flags (read by reflection) |
| `web <A\|B\|C>` | 4 (and 2, 3) | The T-94 web setup (`UseRequestLocalization`, default `en-US`) with supported cultures A = `en-US, fr` (the T-94 set), B = `en-US, fr, fr-FR, fr-CA` for both lists, C = `en-US, fr-FR, fr-CA` for formatting and `en-US, fr` for text. Nine requests over loopback Kestrel; `/` returns the cultures, provider, `Greeting` and `Price` (1234.5); `/flow` returns the cultures seen in the handler, `Task.Run`, `QueueUserWorkItem`, `UnsafeQueueUserWorkItem` and after `await` |

`run-t203.ps1` builds (Release) to `D:\Company\labs-windows\round-1204\t203n\loc\` (outside the repo) and runs the modes,
Windows native as the T-94 lab. `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1` and
`DOTNET_SYSTEM_GLOBALIZATION_PREDEFINED_CULTURES_ONLY=false` are set as environment variables for the runs named so.
`run-t203-images.sh` (Git Bash) reads the image configuration of nine `mcr.microsoft.com/dotnet/runtime-deps` 10.0.12
variants with `docker buildx imagetools inspect` (manifests and configs only, no layers), pulls one of them and looks
inside it.

## Versions and downloads

Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401, runtime and `Microsoft.AspNetCore.App` 10.0.12, ICU
globalization (`out/00-dotnet-info-windows.txt`, identical to the T-94 lab's 45 lines: `out/00-dotnet-info-diff.txt`).
Docker Desktop, Engine 29.9.2, buildx v0.38.1. No NuGet package was restored (`nuget.config` has no source).

**Download** (allowed by the T-203 brief for claim 3): `mcr.microsoft.com/dotnet/runtime-deps:10.0.12-alpine3.24`, index
digest `sha256:f23f2bc63f69aca51ae93beccf344123d9a0d79c114a5c4f24835bdbc43b9101`, linux/amd64 manifest
`sha256:1a0b81201bbfac0b73077221db659b72865fa9d6cbb56b37ee0583c085dbf659`, created 2026-09-18, 17,117,913 bytes as
`docker image inspect` reports it (`out/07-images.txt:72–90`; one of its three layers was already on the machine). The
image is kept. The other eight variants: manifests and image configs only (a few kilobytes each), digests in
`out/07-images.txt`. The only container, `t203n-alpine-icu`, ran with `--rm` and `--network none`.

## Result

**Claim 1, a neutral culture has no region, so no currency.**

| Check | Result | Raw output |
|---|---|---|
| Neutral `fr`, `en`, `de`, `sr-Cyrl`, `zh-Hans` | `IsNeutralCulture=True`, `CurrencySymbol='¤'`; `fr` formats `1 234,50 ¤` | `out/02-region.txt:4, 7–10` |
| Specific `fr-FR`, `fr-CA` | `€`, `$` | `out/02-region.txt:5–6` |
| `new RegionInfo(lcid)` with a neutral culture's LCID (`fr` 12, `de` 7, `sr-Cyrl` 27674) | `ArgumentException: Culture ID 12 (0x000C) is a neutral culture; a region cannot be created from it.` | `out/02-region.txt:21, 23–24` |
| `new RegionInfo("en")`, `("sr-Cyrl")`, `("zh-Hans")` | `ArgumentException: The region name en should not correspond to neutral culture; a specific culture name is required.` | `out/02-region.txt:16, 18–19` |
| `new RegionInfo("fr")`, `("de")` | **No exception**: France (`EUR`) and Germany (`EUR`). The string is read as the two-letter region code, the same as `"FR"`; it is not the neutral culture's region | `out/02-region.txt:12–13, 17` |
| `new RegionInfo("fr-FR").ISOCurrencySymbol` | `EUR`; `fr-CA` gives `CAD` | `out/02-region.txt:14–15` |
| All 284 neutral cultures on the machine | All 284 have `CurrencySymbol '¤'` | `out/02-region.txt:27–28` |
| All 605 specific cultures | 596 have a currency symbol; the 9 with `¤` are `ar-001`, `en-001`, `en-150`, `eo-001`, `es-419`, `ia-001`, `prg-001`, `vo-001`, `yi-001`: their "region" is the world (001), Europe (150) or Latin America (419), not a country | `out/02-region.txt:29–31` |

The brief expected `new RegionInfo("fr")` to throw; it did not, for the reason above. The neutral-culture case throws
when it is reached through the LCID or a name that is not a region code. The claim holds, with the counter-case that a
specific culture with a non-country region also has `¤`.

**Claim 2, a culture set at the start of a job or request reaches the work it starts.** Console job
(`out/03-flow.txt`): the 16 warm-up threads had each set `de-DE` (line 5); after the job set `fr-CA`:

| Started with | Cultures seen | Threads | Line |
|---|---|---|---|
| `Task.Run` ×32 | `fr-CA/fr-CA` ×32 | 16, all warm-up threads | 8 |
| `ThreadPool.QueueUserWorkItem` ×32 | `fr-CA/fr-CA` ×32 | 15, all warm-up threads | 9 |
| `ThreadPool.UnsafeQueueUserWorkItem` ×32 | `en-US/en-AU` ×32 (the process default, line 4), not `de-DE` | 15, all warm-up threads | 10 |
| `Task.Run` ×32 under `ExecutionContext.SuppressFlow()` | `en-US/en-AU` ×32 | 16 | 11 |
| `new Thread` ×4 | `fr-CA/fr-CA` | 4 new threads | 12 |
| after `await Task.Delay(10)` ×32, with and without `ConfigureAwait(false)` | `fr-CA/fr-CA` | 2 warm-up threads | 13–14 |

In a request (`/flow`), the cultures that `UseRequestLocalization` set (`fr-CA`, `fr`, or culture `fr-CA` with UI
culture `fr` in config C) were seen in `Task.Run`, `QueueUserWorkItem` and after `await`, and `UnsafeQueueUserWorkItem`
saw `en-US/en-AU` (`out/05-web-A.txt:12–13`, `out/05-web-B.txt:12–13`, `out/05-web-C.txt:12–13`). The format is
UI culture / culture; this machine's process default is UI `en-US`, culture `en-AU`.

So the claim holds for the ways of starting work that carry the `ExecutionContext`, including pool threads that ran
other work and changed their own culture before; it does not hold for `UnsafeQueueUserWorkItem` or under
`SuppressFlow`, which see the process default.

**Claim 3, invariant globalization and translations.**

| Setting | Culture creation | `Greeting` with both cultures `fr` / `fr-CA` / `fr-FR` | Price | Raw output |
|---|---|---|---|---|
| `INVARIANT=1` | every `new CultureInfo` and `GetCultureInfo` throws `CultureNotFoundException` ("Only the invariant culture is supported in globalization-invariant mode"); no satellite loaded | not reached (the culture cannot be created) | — | `out/04-invariant-on.txt:3, 5–27` |
| `INVARIANT=1` + `PREDEFINED_CULTURES_ONLY=false` | every name is created, `xx-YY` too; each has LCID 4096, `Parent` `''` (none), `CurrencySymbol '¤'`, decimal separator `.` | `Bonjour` / `Allo` / **`Hello`** (`fr-FR` gets the neutral text: no parent, so no fallback to `fr`); satellites `fr` and `fr-CA` loaded | `Total : ¤1,234.50` / `Total: ¤1,234.50` (the `fr-CA` file has no `Price`, and without the parent `fr` the neutral template is used) | `out/04-invariant-on-predefined-false.txt:3, 5–16` |
| neither (control) | normal | `Bonjour` / `Allo` / `Bonjour` | `1 234,50 ¤` / `1 234,50 $` / `1 234,50 €` | `out/04-invariant-off.txt:13–16` |

In the web app (config B): with `INVARIANT=1` alone, `UseRequestLocalization` threw `CultureNotFoundException` for
`en-US` at startup (`out/06-web-B-invariant-on.txt:5–6`). With `PredefinedCulturesOnly=false` added, the app served
`Allo` for `Accept-Language: fr-CA` and `Bonjour` for `fr`, but `Hello` for `fr-FR` and the default `en-US` for
`fr-BE` (no parent fallback), and every price as `¤1,234.50` (`out/06-web-B-invariant-on-predefined-false.txt:6–10`).

Images (`out/07-images.txt`): of the nine `runtime-deps` 10.0.12 variants read, `alpine3.24`, `noble-chiseled` and
`azurelinux3.0-distroless` set `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=true` (lines 34–41, 19–26, 56–63); their `-extra`
variants (lines 42–48, 27–33, 64–70) and the full `10.0.12` (= `noble`), `noble` and `azurelinux3.0` images (lines 5–18,
49–55) do not. The pulled Alpine image has the variable in its config (line 90), a container sees it (line 92), and it
holds no `libicu*` file and no ICU package (lines 94–95).

So the claim is wrong as written: an invariant-mode app does serve translations once `PredefinedCulturesOnly` is
`false`, for cultures that have their own satellite, but without parent fallback and with invariant formatting. "Common
for small images" holds for the official images read: the small variants of three distributions set the variable, and
the `-extra` variants (with ICU) do not.

**Claim 4, listing `fr-FR` or `fr-CA` gives real currency formats.**

| Config | `Accept-Language` | Culture / UI culture | `Price` | Raw output |
|---|---|---|---|---|
| A (`en-US`, `fr`) | `fr-CA` | `fr` / `fr` | `Total : 1 234,50 ¤` | `out/05-web-A.txt:6` |
| B (plus `fr-FR`, `fr-CA`) | `fr-CA` | `fr-CA` / `fr-CA` | `Total : 1 234,50 $`, `Greeting` `Allo` | `out/05-web-B.txt:6` |
| B | `fr-FR` | `fr-FR` / `fr-FR` | `Total : 1 234,50 €` | `out/05-web-B.txt:8` |
| B | `fr`, or `fr-BE` (not listed) | `fr` / `fr` | `Total : 1 234,50 ¤` | `out/05-web-B.txt:9–10` |
| C (`fr-FR`, `fr-CA` for formatting, `fr` for text) | `fr-CA` | `fr-CA` / `fr` | `Total : 1 234,50 $`, `Greeting` `Bonjour` | `out/05-web-C.txt:6` |
| C | `fr` | `en-US` / `fr` | `Total : $1,234.50` | `out/05-web-C.txt:9` |

So listing a specific culture gives real currency formats to the requests that resolve to it; a request that resolves
to the neutral `fr` still gets `¤`, and in config C one that matches no formatting culture gets the default's `$`.

## Commands

```powershell
pwsh -NoProfile -File run-t203.ps1 -Stage smoke
pwsh -NoProfile -File run-t203.ps1 -Stage main
```
```bash
bash run-t203-images.sh > out/07-images.txt 2>&1
```

Outputs were captured with `cmd /c` redirection (CRLF) and converted to LF before commit.

## Not run

- The LocLab app inside a Linux container (the brief asked for the image's variable only).
- `InvariantGlobalization` set in the project file, rather than by environment variable.
- `ThreadPool.UnsafeQueueUserWorkItem` with a work item that sets a culture and a later item on the same thread (the
  warm-up shows only that culture changes in earlier `Task` work items did not reach later ones).

## Files

| File | What it is |
|---|---|
| `run-t203.ps1`, `run-t203-images.sh` | The scripts |
| `LocLab/` | The project (`Program.cs` new; the rest copied from `../LocLab/`) |
| `nuget.config` | No package source (copy of `../nuget.config`) |
| `out/00-*` | `dotnet --info` and its comparison; the copies' hashes |
| `out/01-build.txt` | Release build, exit 0 |
| `out/02-region.txt` | Claim 1 |
| `out/03-flow.txt` | Claim 2, console job |
| `out/04-invariant-*.txt` | Claim 3, three settings |
| `out/05-web-A.txt`, `-B.txt`, `-C.txt` | Claim 4 and the request part of claim 2 |
| `out/06-web-B-invariant-*.txt` | Claim 3, web app |
| `out/07-images.txt` | Claim 3, images |
| `out/08-validate-docs-urls.txt` | `pnpm run validate-docs-urls` over the whole knowledge base, run during the docs review (before the last wording fixes): exit 1 from 73 FAILs in docs this change does not touch (71 `ar5iv.labs.arxiv.org` HTTP 503, the `bun.report` placeholder 404, metacpan.org 402); the four changed docs had only HTTP 429 warnings (35 learn.microsoft.com URLs, not checked by that run) |
