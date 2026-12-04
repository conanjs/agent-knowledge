---
schema: deep-dive/v1
topic: dotnet/app-model
status: verified
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12) with Microsoft.Extensions.Localization and Microsoft.AspNetCore.Localization from the Microsoft.AspNetCore.App 10.0.12 shared framework", "lab: Windows 11 x64 native, ICU globalization", "T-203 re-run: the same machine and SDK; the mcr.microsoft.com/dotnet/runtime-deps 10.0.12 image configs (Docker Engine 29.9.2)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: dotnet/app-model/localization-and-resources.md, on: 2026-12-04 }
tags: [dotnet, localization, globalization, istringlocalizer, resx, resourcemanager, satellite-assemblies, culture-fallback, request-localization, accept-language, invariant-globalization]
ranked-sources: true
---

# Localization and resources in .NET: deep dive

## Summary
**TL;DR:** Translated strings live in `.resx` files (XML (Extensible Markup Language) resource files). The build embeds the neutral file in the main assembly and compiles each culture's file into a code-free satellite assembly, `<culture>/<Assembly>.resources.dll` ✅[^deploy] ✅[^lab]. `ResourceManager` looks a key up for `CultureInfo.CurrentUICulture`, then each parent culture, then the neutral resources ✅[^deploy]; `IStringLocalizer<T>` wraps it, turns a missing key into the key itself with `ResourceNotFound = true`, and formats arguments with `CurrentCulture`, not the UI culture ✅[^localizer-src] ✅[^lab]. In ASP.NET Core, `UseRequestLocalization` sets both cultures per request from the query string, a cookie or the first three `Accept-Language` values, and only to a supported culture ✅[^select] ✅[^lab].
**Use this when:** you add translations to a .NET app, a string comes out in the neutral language or as its own key, a price shows `¤`, a culture works on Windows but not in a container, or you choose how an API picks the request language.
**Depth:** resource files and manifest names; the satellite layout and the .NET fallback steps; `IStringLocalizer`, its factory and the `ResourcesPath` base-name rule; the UI culture versus the formatting culture; culture flow into tasks and threads; request localization providers, their order and limits; invariant globalization; a full lab run with 7 cultures, 12 HTTP requests and the shared-resource trap.

## 1. Mental model

**Analogy:** an app with translations is a museum with an audio guide. The building and the exhibits (code) are the same for every visitor. The audio tracks (resources) come on separate cards, one per language (satellite assemblies). The player asks for the card matching the visitor's language; for "Canadian French" it first tries the Canadian card, then the general French card, then the default English track built into the player. A missing track does not stop the tour; the player just reads out the track's label.

| Term | Plain meaning | Example |
|---|---|---|
| Culture | A language, optionally with a region, named by a BCP 47 (IETF Best Current Practice 47) tag ✅[^deploy] | `fr`, `fr-CA` |
| Neutral culture | A language without a region; parent of the regional cultures | `fr` is the parent of `fr-CA` ✅[^lab] |
| Invariant culture | The culture-free culture, name `""`; never used as a resource culture ✅[^deploy] | `CultureInfo.InvariantCulture` |
| UI culture (`CurrentUICulture`) | Picks which translated text is used ✅[^localizer-src] | `fr` → "Bonjour" |
| Culture (`CurrentCulture`) | Picks number, date and currency formats ✅[^localizer-src] | `en-US` → `$1,234.50` |
| Neutral resources | The default strings, in the main assembly ✅[^deploy] | `Messages.resx` |
| Satellite assembly | A DLL (dynamic-link library) with one culture's resources and no code ✅[^deploy] | `fr-CA\LocLab.resources.dll` |

**Artifact** (lab, .NET 10.0.12 ✅[^lab]): three files, one lookup per culture.
```text
Resources/Messages.resx        Greeting=Hello   OnlyNeutral=neutral only   Price=Total: {0:C}
Resources/Messages.fr.resx     Greeting=Bonjour                            Price=Total : {0:C}
Resources/Messages.fr-CA.resx  Greeting=Allo

UI culture fr-CA → Greeting "Allo", Price "Total : 1 234,50 $", OnlyNeutral "neutral only"
UI culture de-DE → Greeting "Hello" (no de file: neutral)
```

## 2. Concept architecture

```
 build time                                   run time
 ──────────                                   ────────
 Resources/Messages.resx ──► LocLab.dll       IStringLocalizer<Messages>["Greeting"]
   (manifest LocLab.Resources.Messages          │  base name = root namespace + ResourcesPath + type's relative name
    .resources)                                 ▼
 Resources/Messages.fr.resx ──► fr\LocLab.resources.dll      ResourceManager.GetString(name, CurrentUICulture)
 Resources/Messages.fr-CA.resx ──► fr-CA\LocLab.resources.dll   │  fr-CA satellite → fr satellite → main assembly
                                                                ▼
                                              LocalizedString(name, value ?? name, ResourceNotFound, SearchedLocation)
                                                                │  arguments: string.Format(CurrentCulture, …)
 ASP.NET Core: UseRequestLocalization ──► sets CurrentCulture and CurrentUICulture for the request
```

- **Packages.** `Microsoft.Extensions.Localization` (`IStringLocalizer`) and `Microsoft.AspNetCore.Localization` (the middleware) are part of the `Microsoft.AspNetCore.App` shared framework; the lab's web project used them without restoring a package ✅[^lab]. The docs' console examples reference the `Microsoft.Extensions.Localization` and `Microsoft.Extensions.Hosting` packages instead ✅[^localization].
- **Satellite compiler.** .NET Core and .NET 5+ projects always build satellite assemblies with `csc.exe` ✅[^msbuild].

## 3. How it works

### 3.1 Resource files and manifest names
1. A resource file is named `<FullTypeName><.Locale>.resx`; the locale part is optional and the file without it holds the neutral strings ✅[^localization].
2. The build embeds a `.resources` file whose manifest name comes from the root namespace and the folder path, unless a co-located `.cs` file gives it a type name (`EmbeddedResourceUseDependentUponConvention`, on by default since .NET Core 3.0) ✅[^msbuild]. In the lab, `Resources/Messages.resx` in project `LocLab` became `LocLab.Resources.Messages.resources` in `LocLab.dll`, and `Messages.fr.resx` became `LocLab.Resources.Messages.fr.resources` inside `fr\LocLab.resources.dll` ✅[^lab].
3. Each satellite holds resources only: the lab's `fr` and `fr-CA` satellites contained 0 types and one resource each ✅[^lab].
4. `-p:SatelliteResourceLanguages=fr` did not remove the project's own `fr-CA` satellite in the lab ✅[^lab]; the property is documented for satellite assemblies that come from NuGet packages ✅[^msbuild].

### 3.2 The .NET resource fallback process
Actors: the caller (asks for a key), `ResourceManager` (walks the cultures), the assembly loader (finds satellite files), and the resource files.

1. **Satellite for the requested culture.** The runtime looks for a subfolder named after the culture next to the executing assembly and loads the satellite from it. If none is found, `AssemblyLoadContext.Resolving` and then `AppDomain.AssemblyResolve` give your code a chance to supply one ✅[^deploy].
2. **Search it.** If the satellite has the resource file and the key, that value is used; otherwise the search continues ✅[^deploy].
3. **Parents.** The same is repeated for `CultureInfo.Parent`, then its parent, stopping before the invariant culture ✅[^deploy]. In the lab `fr-CA`, `fr-FR` and `fr-BE` all have parent `fr`, and `fr`'s parent is the invariant culture ✅[^lab].
4. **Neutral resources.** Then the default culture's resources are used, normally from the main assembly; `NeutralResourcesLanguageAttribute` with `UltimateResourceFallbackLocation.Satellite` moves them to a satellite ✅[^deploy]. The SDK build in the lab emitted no `NeutralResourcesLanguageAttribute` ✅[^lab]; the docs recommend it to speed lookups ✅[^deploy].
5. **Failure.** With no resource file even for the default culture, `MissingManifestResourceException` or `MissingSatelliteAssemblyException` is thrown; when the file exists but the key does not, `GetString` returns `null` ✅[^deploy]. In the lab, `GetString("Missing")` returned `null`, and a `ResourceManager` with a wrong base name threw `MissingManifestResourceException` ✅[^lab].

Lab results of `ResourceManager.GetString` ✅[^lab]:

| Culture asked | `Greeting` | `Price` template | Where from |
|---|---|---|---|
| `fr-CA` | Allo | `Total : {0:C}` | `fr-CA` satellite, then `fr` for the key it lacks |
| `fr-FR` | Bonjour | `Total : {0:C}` | `fr` satellite (no `fr-FR` file) |
| `de-DE` | Hello | `Total: {0:C}` | main assembly (no `de` file); `GetSatelliteAssembly(de)` threw `FileNotFoundException` |

Fallback is per key, not per file: `fr-CA` got `Greeting` from its own file and `Price` from `fr` ✅[^lab]. The docs show the same chain for Serbian (`sr-Cyrl-RS` → `sr-Cyrl` → `sr` → neutral) and warn that a culture with no matching file, like `fr-FR` with only Serbian files, lands on the neutral file ✅[^localization].

### 3.3 `IStringLocalizer<T>` and its factory
1. `AddLocalization` registers `IStringLocalizer<T>` and `IStringLocalizerFactory` in DI (dependency injection) ✅[^localization]; consumers should ask for `IStringLocalizer<T>` rather than the factory ✅[^localization].
2. **Base name.** With `ResourcesPath` set, `Create(Type)` takes the type's name relative to the root namespace and puts `ResourcesPath` in front ✅[^localization]. In the lab, `IStringLocalizer<LocLab.Messages>` with `ResourcesPath = "Resources"` searched `LocLab.Resources.Messages` ✅[^lab].
3. **The shared-resource trap.** A marker class inside the `Resources` namespace gets `Resources` twice ✅[^localization]. In the lab, `IStringLocalizer<LocLab.Resources.Shared>` searched `LocLab.Resources.Resources.Shared` and returned the key, while `factory.Create("Shared", "LocLab")` searched `LocLab.Resources.Shared` and found `shared value` ✅[^lab].
4. **Root namespace.** When the assembly name differs from the root namespace, `[assembly: RootNamespace("…")]` tells the factory which to use ✅[^localization].
5. **Missing keys.** The indexer returns `new LocalizedString(name, value ?? name, resourceNotFound: value == null, searchedLocation: baseName)` ✅[^localizer-src]. In the lab, `loc["Missing"]` gave the value `Missing`, `ResourceNotFound = True` and `SearchedLocation = LocLab.Resources.Messages` in every culture ✅[^lab]. Nothing throws, so a typo in a key shows up only as untranslated text (analysis, ours) ✅[^localizer-src] ✅[^lab].
6. **Arguments.** `loc[name, args]` formats with `string.Format(CultureInfo.CurrentCulture, format ?? name, args)` ✅[^localizer-src]; a missing key becomes the format: `loc["No {0} here", 42]` gave `No 42 here` with `ResourceNotFound = True` ✅[^lab].
7. **Lookup culture.** Without an explicit culture, the lookup uses `CultureInfo.CurrentUICulture` ✅[^localizer-src]. A `MissingManifestResourceException` during lookup is caught and remembered per key and culture, so the localizer returns the key rather than throwing ✅[^localizer-src].
8. **`GetAllStrings`.** With `includeParentCultures: true` it merges the culture chain; under `fr-CA` it returned four strings (`Greeting=Allo` plus three inherited); with `false`, only `Greeting=Allo` ✅[^lab]. On a base name with no resources at all, `GetAllStrings(true)` threw `MissingManifestResourceException: No manifests exist for the current culture.` ✅[^lab] ✅[^localizer-src].

### 3.4 Two cultures: text versus formatting
`CurrentUICulture` chooses the template and `CurrentCulture` formats the values ✅[^localizer-src]. Lab results for `Price = 1234.5m` ✅[^lab]:

| UI culture | Culture | Result |
|---|---|---|
| `en-US` | `en-US` | `Total: $1,234.50` |
| `fr` | `en-US` | `Total : $1,234.50` (French text, US money) |
| `en-US` | `fr-FR` | `Total: 1 234,50 €` (English text, French money) |
| `fr-CA` | `fr-CA` | `Total : 1 234,50 $` |
| `fr` | `fr` | `Total : 1 234,50 ¤` (a neutral culture has no currency) |
| invariant | invariant | `Total: ¤1,234.50` |

The docs show the same split for `fr-CA` with no `fr-CA` resources: English text with French-Canadian date and currency, which they call partial localization ✅[^localization].

### 3.5 Culture flow
In the lab, after setting both cultures to `fr-CA`, code inside `Task.Run` and a newly started `Thread` both saw `fr-CA/fr-CA` ✅[^lab]. Setting the culture at the start of a request or a job therefore reaches the work it starts on this runtime ✅[^t203]. In the T-203 re-run, 16 thread-pool threads first ran work items that set their own cultures to `de-DE`; after the job set `fr-CA`, `Task.Run`, `ThreadPool.QueueUserWorkItem`, a new `Thread` and the continuations after `await Task.Delay(10)` (with and without `ConfigureAwait(false)`) all saw `fr-CA/fr-CA`, on those same pool threads ✅[^t203] (`t203-rerun/out/03-flow.txt:5, 8–9, 12–14`). Inside a request, the cultures `UseRequestLocalization` had set reached `Task.Run`, `QueueUserWorkItem` and the code after `await` the same way ✅[^t203] (`t203-rerun/out/05-web-B.txt:12–13`). Two ways of starting work did not pass the culture on: `ThreadPool.UnsafeQueueUserWorkItem` and `Task.Run` inside `ExecutionContext.SuppressFlow()` saw the process default (`en-US/en-AU` on that machine), neither `fr-CA` nor the `de-DE` the pool threads had set before ✅[^t203] (`t203-rerun/out/03-flow.txt:4, 10–11`). Settled on 2026-12-04 by the T-203 re-run: the claim read "Setting the culture at the start of a request or a job therefore reaches the work it starts on this runtime; we did not test pool threads that were already running other work", marked "(analysis, ours)" and unverified; the two exceptions were found by the run.

### 3.6 Request localization in ASP.NET Core
1. **Placement.** `UseRequestLocalization` must run before any middleware that reads the request culture ✅[^select]; with `RouteDataRequestCultureProvider`, after `UseRouting` ✅[^select].
2. **Providers.** On each request the providers are tried in order and the first that yields a culture wins; the defaults are query string, cookie, then `Accept-Language`, and `DefaultRequestCulture` applies when none does ✅[^select]. The DI defaults in the lab listed exactly those three, with `FallBackToParentCultures` and `FallBackToParentUICultures` both `True` and `MaximumAcceptLanguageHeaderValuesToTry = 3` ✅[^lab].
3. **Query string.** Keys `culture` and `ui-culture`; either one alone sets both ✅[^select].
4. **Cookie.** `.AspNetCore.Culture`, value `c=<culture>|uic=<ui culture>` ✅[^select]; `MakeCookieValue(new RequestCulture("fr", "en-US"))` returned `c=fr|uic=en-US` ✅[^lab].
5. **Response header.** `ApplyCurrentCultureToResponseHeaders = true` writes `Content-Language` from the UI culture ✅[^select] ✅[^lab].

Lab, supported cultures `en-US` and `fr`, default `en-US` ✅[^lab]:

| Request | Culture / UI culture | Provider |
|---|---|---|
| no hints | en-US / en-US | default |
| `?culture=fr` | fr / fr | query string |
| `?ui-culture=fr` | fr / fr | query string |
| `?culture=en-US&ui-culture=fr` | en-US / fr | query string |
| `?culture=de` (unsupported) | en-US / en-US | default |
| `?culture=fr-CA` | fr / fr | query string (parent fallback) |
| `Accept-Language: fr-CA,fr;q=0.9` | fr / fr | Accept-Language |
| `Accept-Language: de-DE,es;q=0.9,fr;q=0.8` | fr / fr | Accept-Language |
| `Accept-Language: de,es,it,fr` | en-US / en-US | default (`fr` was the fourth value) |
| cookie `c=fr\|uic=fr` | fr / fr | cookie |
| cookie `fr` plus `?culture=en-US` | en-US / en-US | query string beats cookie |
| cookie `fr` plus `Accept-Language: en-US` | fr / fr | cookie beats header |

### 3.7 Invariant globalization
- `InvariantGlobalization=true` (or `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1`) runs without culture data, and with `PredefinedCulturesOnly` at its default no culture except the invariant one can be created ✅[^globalization].
- In the lab with the variable set, `new CultureInfo("fr-FR")` and `new CultureInfo("fr")` threw `CultureNotFoundException`, `CurrentUICulture` was the invariant culture, strings came from the neutral resources and `1234.5m.ToString("C")` gave `¤1,234.50`; without it the same calls gave `fr-FR`, `fr` and `$1,234.50` ✅[^lab].
- So with `PredefinedCulturesOnly` at its default, an app in invariant mode creates no culture but the invariant one; in the T-203 re-run even `UseRequestLocalization` threw `CultureNotFoundException` for `en-US` at startup ✅[^t203] (`t203-rerun/out/04-invariant-on.txt:5`, `t203-rerun/out/06-web-B-invariant-on.txt:5–6`). With `DOTNET_SYSTEM_GLOBALIZATION_PREDEFINED_CULTURES_ONLY=false` added, every culture name could be created, each with no parent, LCID 4096 and invariant formats, and translations were served from a satellite with the exact culture name: `fr` gave `Bonjour` and `fr-CA` `Allo`, but `fr-FR` got the neutral `Hello` (no fallback to `fr`), an unlisted `fr-BE` request fell to the default culture, and every price read `¤1,234.50` ✅[^t203] (`t203-rerun/out/04-invariant-on-predefined-false.txt:5–15`, `t203-rerun/out/06-web-B-invariant-on-predefined-false.txt:6–10`). Of the official `runtime-deps` 10.0.12 images, `alpine3.24`, `noble-chiseled` and `azurelinux3.0-distroless` set `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=true`, while their `-extra` variants and the `noble` and `azurelinux3.0` images do not; the pulled Alpine image holds no ICU library ✅[^t203] (`t203-rerun/out/07-images.txt:5–70, 90–95`). Corrected on 2026-12-04 by the T-203 re-run: this read "So a container image built with invariant globalization (common for small images) cannot serve translations unless that setting is turned off", marked "(analysis, ours)" and unverified; turning `PredefinedCulturesOnly` off also served translations, with the limits above, and "common for small images" is now the list of images read.
- On Windows 10 May 2019 Update and later, .NET 5+ uses ICU (International Components for Unicode) rather than NLS (National Language Support) for culture data, unless `UseNls` is set ✅[^globalization].

## 4. Worked examples

### 4.1 One request, end to end
A browser sends `GET /` with `Accept-Language: fr-CA,fr;q=0.9` to an app supporting `en-US` and `fr` ✅[^lab]:
1. The query-string provider finds no `culture` key; the cookie provider finds no cookie.
2. The `Accept-Language` provider tries `fr-CA`; it is not supported, but its parent `fr` is, and parent fallback is on, so the request culture becomes `fr` ✅[^lab].
3. The middleware sets `CurrentCulture` and `CurrentUICulture` to `fr` and writes `Content-Language: fr` ✅[^lab].
4. The handler's `IStringLocalizer<Messages>["Greeting"]` looks in `fr\LocLab.resources.dll` and returns `Bonjour` ✅[^lab].
5. A price formatted in this request would show `¤`, because `fr` is a neutral culture ✅[^lab]; listing `fr-FR` (or `fr-CA`) as a supported culture gives real currency formats to the requests that resolve to it ✅[^t203]. With `en-US`, `fr`, `fr-FR` and `fr-CA` supported, `Accept-Language: fr-CA` gave culture `fr-CA`, `Allo` and `Total : 1 234,50 $`, and `fr-FR` gave `Total : 1 234,50 €`, while `fr` and the unlisted `fr-BE` still resolved to `fr` and `¤` ✅[^t203] (`t203-rerun/out/05-web-B.txt:6, 8–10`). Listing the specific cultures for formatting only (`SupportedCultures` `en-US`, `fr-FR`, `fr-CA`; `SupportedUICultures` `en-US`, `fr`) gave `fr-CA` requests French text from `fr` with `$` ✅[^t203] (`t203-rerun/out/05-web-C.txt:6`). Settled on 2026-12-04 by the T-203 re-run: the clause after the semicolon read "listing `fr-FR` (or `fr-CA`) as a supported culture gives real currency formats", marked "(analysis, ours)" and unverified.

### 4.2 The shared-resource class
```csharp
namespace MyApp.Resources;           // marker class inside the Resources folder namespace
public class SharedResource { }

// ResourcesPath = "Resources": IStringLocalizer<SharedResource> looks for MyApp.Resources.Resources.SharedResource
```
In the lab the equivalent returned the key with `ResourceNotFound = True`; the documented fixes are moving the class to the root namespace or calling `factory.Create("SharedResource", assemblyName)` ✅[^localization] ✅[^lab].

## 5. Reference & invariants

| Setting or API | Default | Effect |
|---|---|---|
| `LocalizationOptions.ResourcesPath` | none (resources beside the types) | Prefix of every base name ✅[^localization] |
| `RootNamespaceAttribute` | the assembly name | Root namespace for base names ✅[^localization] |
| `RequestLocalizationOptions.RequestCultureProviders` | query string, cookie, `Accept-Language` | Tried in order ✅[^select] ✅[^lab] |
| `FallBackToParentCultures` / `FallBackToParentUICultures` | `true` | `fr-CA` may resolve to supported `fr` ✅[^lab] |
| `AcceptLanguageHeaderRequestCultureProvider.MaximumAcceptLanguageHeaderValuesToTry` | 3 | Later values are ignored ✅[^lab] |
| `CookieRequestCultureProvider.DefaultCookieName` | `.AspNetCore.Culture` | Cookie read by the cookie provider ✅[^select] ✅[^lab] |
| `ApplyCurrentCultureToResponseHeaders` | default not checked here | `true` writes `Content-Language` from the UI culture ✅[^select] ✅[^lab] |
| `InvariantGlobalization` | `false` | `true`: no culture data ✅[^globalization] |
| `PredefinedCulturesOnly` | `true` | In invariant mode, only the invariant culture can be created ✅[^globalization] |
| `SatelliteResourceLanguages` | all | Keeps only listed languages' package satellites ✅[^msbuild] |

**Invariants:**
- A satellite assembly has no code ✅[^deploy] ✅[^lab].
- The invariant culture is never a resource culture ✅[^deploy].
- `IStringLocalizer` never throws for a missing key; `GetAllStrings(true)` throws when nothing exists ✅[^localizer-src] ✅[^lab].

## 6. Trade-offs, pitfalls & misconceptions

| Belief or pitfall | What is true |
|---|---|
| "Setting `CurrentUICulture` localizes prices too" | Formatting follows `CurrentCulture` ✅[^localizer-src] ✅[^lab] |
| "A missing translation throws" | It falls back to parents and the neutral file; a missing key returns the key ✅[^deploy] ✅[^lab] |
| "`fr-FR` users need an `fr-FR` file" | They fall back to `fr` ✅[^lab]; an `fr` file covers all French regions ✅[^deploy] |
| Supporting only neutral cultures (`fr`) | Text works, currency shows `¤` ✅[^lab] |
| A shared marker class in the `Resources` namespace | Base name doubles `Resources`; nothing is found ✅[^localization] ✅[^lab] |
| Relying on `Accept-Language` alone | Only 3 values are tried ✅[^lab], and the docs say the header is not a reliable signal and apps should let users choose ✅[^select] |
| Culture folders named `fr-ca` on Linux | Folder lookup is case-sensitive on Linux and macOS ✅[^deploy] (not run here) |
| Invariant-globalization images | With `PredefinedCulturesOnly` at its default, cultures cannot be created, so resources stay neutral ✅[^globalization] ✅[^lab]; `PredefinedCulturesOnly=false` was not run in the lab; the T-203 re-run ran it, and translations were served from exact-name satellites, without parent fallback and with invariant formats (§3.7) ✅[^t203]. Updated on 2026-12-04 (T-202): this cell read "Cultures cannot be created, so resources stay neutral", without the `PredefinedCulturesOnly` condition that the source states |
| `SatelliteResourceLanguages` to drop your own languages | It did not drop the project's own satellite in the lab ✅[^lab] |

| Choice | Gains | Costs |
|---|---|---|
| `IStringLocalizer<T>` | DI-friendly, per-type files, no throw on missing keys ✅[^localization] ✅[^localizer-src] | Typos are silent; base-name rules to learn |
| `ResourceManager` or the generated `Resources` class | No DI; `null` for a missing key ✅[^deploy] | Must pass or set cultures yourself |
| Query string / cookie providers | User choice, testable ✅[^select] | Must be offered by the app |
| `Accept-Language` | Free default ✅[^select] | 3 values; not a reliable preference ✅[^select] ✅[^lab] |

## References
- `research/dotnet/localization-2026-12-04/` ([README](../../../research/dotnet/localization-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, `Microsoft.AspNetCore.App` 10.0.12, offline: project `LocLab` (three `Messages` `.resx` files plus `Shared.resx`), `run-windows.ps1`; outputs `out-console.txt`, `out-web.txt`, `out-invariant.txt`, `out-invariant-off.txt`, `out-satellites.txt`. [^lab]
- `research/dotnet/localization-2026-12-04/t203-rerun/` ([README](../../../research/dotnet/localization-2026-12-04/t203-rerun/README.md)) — T-203 re-run of 2026-12-04 on the same machine, SDK 10.0.401 and runtime 10.0.12 (`dotnet --info` identical to the lab's), the lab's project and `.resx` files with a new `Program.cs`, offline; plus the `mcr.microsoft.com/dotnet/runtime-deps` 10.0.12 image configs and one pulled image (`runtime-deps:10.0.12-alpine3.24`, digest `sha256:f23f2bc6…`): `run-t203.ps1`, `run-t203-images.sh`; outputs `out/02-region.txt`, `out/03-flow.txt`, `out/04-invariant-*.txt`, `out/05-web-*.txt`, `out/06-web-B-invariant-*.txt`, `out/07-images.txt`. [^t203]
- [Localization (.NET)](https://learn.microsoft.com/en-us/dotnet/core/extensions/localization) — Microsoft, 2026-03-12. Rank 1. Backs: §2, §3.1, §3.2, §3.3, §3.4, §4.2, §5, §6. [^localization]
- [Package and deploy resources in .NET apps](https://learn.microsoft.com/en-us/dotnet/core/extensions/package-and-deploy-resources) — Microsoft, 2023-03-13 (updated 2026-03-26). Rank 1. Backs: Summary, §1, §3.2, §5, §6. [^deploy]
- [Strategies for selecting language and culture in a localized ASP.NET Core app](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/localization/select-language-culture?view=aspnetcore-10.0) — Microsoft, 2026-11-17. Rank 1. Backs: Summary, §3.6, §5, §6. [^select]
- [Globalization config settings](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/globalization) — Microsoft, 2020-05-18 (updated 2025-12-03). Rank 1. Backs: §3.7, §5, §6. [^globalization]
- [MSBuild reference for .NET SDK projects](https://learn.microsoft.com/en-us/dotnet/core/project-sdk/msbuild-props) — Microsoft, 2026-11-12. Rank 1. Backs: §2, §3.1, §5 (`SatelliteResourceLanguages`, `csc.exe` satellites, `EmbeddedResourceUseDependentUponConvention`). [^msbuild]
- [ResourceManagerStringLocalizer.cs, release/10.0](https://github.com/dotnet/aspnetcore/blob/release/10.0/src/Localization/Localization/src/ResourceManagerStringLocalizer.cs) — ASP.NET Core team, 2025. Rank 1. Backs: Summary, §1, §3.3, §3.4, §5, §6. [^localizer-src]

## Related
- `dotnet/app-model/localization-and-resources.md` — the concept doc distilled from this deep dive.
- `dotnet/fundamentals/strings-and-text.md` — strings, culture-aware comparison and formatting.
- `dotnet/app-model/aspnet-core-pipeline.md` — where `UseRequestLocalization` sits in the middleware order.
- `dotnet/app-model/dependency-injection.md` — how `IStringLocalizer<T>` is resolved.
- `dotnet/runtime/assembly-loading-and-unloading.md` — assembly loading and load contexts, where satellite assemblies are resolved.
