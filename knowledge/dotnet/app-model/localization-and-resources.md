---
schema: knowledge-doc/v1
type: concept
topic: dotnet/app-model
status: verified
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12)", "Microsoft.Extensions.Localization and Microsoft.AspNetCore.Localization from the Microsoft.AspNetCore.App 10.0.12 shared framework", "lab: Windows 11 x64 native, ICU globalization"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [dotnet/app-model/localization-deep-dive.md]
tags: [dotnet, localization, istringlocalizer, resx, resourcemanager, satellite-assemblies, culture-fallback, request-localization, currentuiculture]
ranked-sources: true
---

# Localization in .NET: IStringLocalizer, resource files and satellite assemblies

## Summary
**TL;DR:** Translations live in `.resx` files: the neutral one is embedded in the main assembly and each culture's file becomes a satellite assembly `<culture>/<Assembly>.resources.dll` with no code ✅[^deploy] ✅[^lab]. A lookup tries the UI culture, then each parent culture, then the neutral strings, key by key ✅[^deploy] ✅[^lab]. `IStringLocalizer<T>` returns the key itself with `ResourceNotFound = true` when nothing matches, and formats arguments with `CurrentCulture`, not `CurrentUICulture` ✅[^localizer-src] ✅[^lab].
**Use this when:** you add translations, a string appears untranslated or as its key, a price shows `¤`, or you choose how an ASP.NET Core app picks each request's language.
**Not this doc:** every lab case, the full fallback steps, request-provider matrix and invariant globalization → `dotnet/app-model/localization-deep-dive.md`; culture-aware string comparison → `dotnet/fundamentals/strings-and-text.md`.

## Problem
- A user with `fr-FR` sees English, although `Messages.fr.resx` exists, or sees `Greeting` instead of a sentence.
- French text appears with a dollar sign, or with `¤` instead of a currency.
- A shared resource class finds nothing once `ResourcesPath = "Resources"` is set.
- An app that translated fine on a developer machine shows only English in a small container image.

## Mental model
**Analogy:** an audio guide. The player (your code) is the same for everyone; the language tracks come on separate cards (satellite assemblies). For a Canadian French visitor the player tries the Canadian card, then the general French card, then the English track built into the player. If a track is missing, it reads out the track's label.

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```text
build output:   LocLab.dll                  ← Messages.resx (neutral) embedded
                fr\LocLab.resources.dll     ← Messages.fr.resx    (0 types)
                fr-CA\LocLab.resources.dll  ← Messages.fr-CA.resx (0 types)

loc["Greeting"] with CurrentUICulture = fr-CA → "Allo"      (fr-CA file)
loc["Price", 1234.5m]                         → "Total : 1 234,50 $"   (template from fr, money from fr-CA)
loc["Missing"]                                → "Missing", ResourceNotFound = True
```

## How it works
Actors: the caller, `IStringLocalizer<T>` (names the resource set), `ResourceManager` (walks the cultures), the assembly loader (finds satellites).

1. **Names.** A resource file is named `<FullTypeName><.Locale>.resx` ✅[^localization]. The build gives it a manifest name from the root namespace and folder: `Resources/Messages.resx` in `LocLab` became `LocLab.Resources.Messages.resources` ✅[^lab] ✅[^msbuild].
2. **Registration.** `AddLocalization(o => o.ResourcesPath = "Resources")` registers `IStringLocalizer<T>` and `IStringLocalizerFactory` ✅[^localization]. For `T`, the base name is the type's name relative to the root namespace with `ResourcesPath` in front ✅[^localization]: `IStringLocalizer<LocLab.Messages>` searched `LocLab.Resources.Messages` ✅[^lab].
3. **Culture used.** The lookup uses `CultureInfo.CurrentUICulture` ✅[^localizer-src].
4. **Satellite search.** The runtime loads `<culture>\<Assembly>.resources.dll` from the app folder, raising `AssemblyLoadContext.Resolving` and `AppDomain.AssemblyResolve` if it is missing ✅[^deploy].
5. **Fallback.** It repeats for each parent culture, stopping before the invariant culture, then uses the neutral resources in the main assembly ✅[^deploy]. The walk is per key: under `fr-CA`, `Greeting` came from `fr-CA`, `Price` from `fr`, `OnlyNeutral` from the neutral file ✅[^lab].
6. **Missing key.** `ResourceManager.GetString` returns `null` ✅[^deploy] ✅[^lab]; `IStringLocalizer` returns `LocalizedString(name, name, resourceNotFound: true, searchedLocation: baseName)` ✅[^localizer-src] ✅[^lab].
7. **Formatting.** `loc[name, args]` calls `string.Format(CultureInfo.CurrentCulture, …)` ✅[^localizer-src]: with UI culture `fr` and culture `en-US`, `Price` gave `Total : $1,234.50` ✅[^lab].
8. **Per request (ASP.NET Core).** `UseRequestLocalization` sets both cultures from the first provider that finds a supported culture: query string (`culture`, `ui-culture`), cookie `.AspNetCore.Culture` (`c=…|uic=…`), then `Accept-Language`; otherwise `DefaultRequestCulture` ✅[^select]. It must run before middleware that reads the culture ✅[^select]. In the lab, `Accept-Language: fr-CA,fr;q=0.9` resolved to the supported parent `fr`, and only the first 3 header values were tried ✅[^lab].

## Worked example
App supporting `en-US` and `fr` (default `en-US`), resources `Messages.resx`, `.fr.resx`, `.fr-CA.resx`; one request each ✅[^lab]:

| Request | Request culture | `Greeting` | Why |
|---|---|---|---|
| `GET /` | en-US | Hello | No provider matched; default culture |
| `GET /?culture=de` | en-US | Hello | `de` is not supported, so the query is ignored |
| `GET /` with `Accept-Language: de-DE,es;q=0.9,fr;q=0.8` | fr | Bonjour | Third value is supported |
| `GET /` with `Accept-Language: de,es,it,fr` | en-US | Hello | `fr` is the fourth value; only 3 are tried |
| `GET /?culture=en-US` with cookie `c=fr\|uic=fr` | en-US | Hello | Query string beats cookie |

The `fr` request culture is neutral, so a currency formatted during it would show `¤` (lab: `Total : 1 234,50 ¤` under culture `fr`) ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| UI culture `de-DE`, no German file | Neutral strings ✅[^lab] | Fallback ends at the main assembly ✅[^deploy] |
| Key typo | Returns the key, `ResourceNotFound = True`, no exception ✅[^lab] | `value ?? name` in the localizer ✅[^localizer-src] |
| Missing key used with arguments | The key is used as the format string: `No 42 here` ✅[^lab] | `format ?? name` ✅[^localizer-src] |
| Marker class `MyApp.Resources.SharedResource` with `ResourcesPath = "Resources"` | Base name doubles `Resources`; nothing found ✅[^localization] ✅[^lab] | Relative type name plus `ResourcesPath` ✅[^localization] |
| `GetAllStrings(true)` on a base name with no resources | `MissingManifestResourceException` ✅[^lab] ✅[^localizer-src] | Only the indexer swallows missing manifests ✅[^localizer-src] |
| Invariant globalization (`DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1`) | `new CultureInfo("fr")` throws `CultureNotFoundException`; text stays neutral ✅[^lab] | Only the invariant culture can be created by default ✅[^globalization] |
| Supported culture is neutral (`fr`) | Text works, currency is `¤` ✅[^lab] | A neutral culture has no region, so no currency: all 284 neutral cultures on the lab machine had the currency symbol `¤`, and `new RegionInfo(12)` (the LCID of `fr`) threw "Culture ID 12 (0x000C) is a neutral culture; a region cannot be created from it" ✅[^t203] (`t203-rerun/out/02-region.txt:21, 27`). `new RegionInfo("fr")` did not throw: it returned France, reading `fr` as the region code `FR` ✅[^t203] (`t203-rerun/out/02-region.txt:12–13`). The 9 specific cultures whose region is not a country, such as `en-001` (world) and `es-419` (Latin America), also had `¤` ✅[^t203] (`t203-rerun/out/02-region.txt:29–31`). Settled on 2026-12-04 by the T-203 re-run: this cause was marked "(analysis, ours)" and unverified |
| Culture folder name case on Linux | `fr-ca` does not match `fr-CA` ✅[^deploy] | Case-sensitive file systems (not run here) |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `IStringLocalizer<T>` from DI | Per-type files; no exception for missing keys ✅[^localization] ✅[^localizer-src] | Typos are silent; base-name rules |
| `ResourceManager` directly | No DI; `null` signals a missing key ✅[^deploy] | You pass or set the culture yourself |
| One neutral-language satellite (`fr`) for all regions | Fewer files to translate ✅[^deploy] | Regional wording differences are lost |
| Cookie or query-string culture choice | The user decides ✅[^select] | The app must offer a way to set it |
| `Accept-Language` only | Works with no UI ✅[^select] | Not a reliable signal, and only 3 values are tried ✅[^select] ✅[^lab] |

## Takeaways
- Supply a neutral `.resx` for every resource set, so every key has a last fallback. [rule-candidate]
- List specific cultures (`fr-FR`, `fr-CA`) as supported formatting cultures when you format money or dates; neutral cultures give `¤`. [rule-candidate]
- Put a shared resource marker class in the root namespace, or use `factory.Create(baseName, assemblyName)`.
- Test translations by checking `LocalizedString.ResourceNotFound`, since a missing key does not throw.
- Do not ship invariant globalization in an app that must translate.

## Verification status
- Verified: 55 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/dotnet/localization-2026-12-04/` ([README](../../../research/dotnet/localization-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, offline; project `LocLab` and `run-windows.ps1`; outputs `out-console.txt`, `out-web.txt`, `out-invariant.txt`, `out-satellites.txt`. [^lab]
- `research/dotnet/localization-2026-12-04/t203-rerun/` ([README](../../../research/dotnet/localization-2026-12-04/t203-rerun/README.md)) — T-203 re-run of 2026-12-04 on the same machine, SDK 10.0.401 and runtime 10.0.12 (`dotnet --info` identical to the lab's), the lab's project and `.resx` files with a new `Program.cs`, offline; plus the `mcr.microsoft.com/dotnet/runtime-deps` 10.0.12 image configs and one pulled image (`runtime-deps:10.0.12-alpine3.24`, digest `sha256:f23f2bc6…`): `run-t203.ps1`, `run-t203-images.sh`; outputs `out/02-region.txt`, `out/03-flow.txt`, `out/04-invariant-*.txt`, `out/05-web-*.txt`, `out/06-web-B-invariant-*.txt`, `out/07-images.txt`. [^t203]
- `dotnet/app-model/localization-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [Localization (.NET)](https://learn.microsoft.com/en-us/dotnet/core/extensions/localization) — Microsoft, 2026-03-12. Rank 1. Backs: How it works 1–2, Edge cases, Trade-offs. [^localization]
- [Package and deploy resources in .NET apps](https://learn.microsoft.com/en-us/dotnet/core/extensions/package-and-deploy-resources) — Microsoft, 2023-03-13 (updated 2026-03-26). Rank 1. Backs: Summary, How it works 4–6, Edge cases, Trade-offs. [^deploy]
- [Strategies for selecting language and culture in a localized ASP.NET Core app](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/localization/select-language-culture?view=aspnetcore-10.0) — Microsoft, 2026-11-17. Rank 1. Backs: How it works 8, Trade-offs. [^select]
- [Globalization config settings](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/globalization) — Microsoft, 2020-05-18 (updated 2025-12-03). Rank 1. Backs: Edge cases (invariant mode). [^globalization]
- [MSBuild reference for .NET SDK projects](https://learn.microsoft.com/en-us/dotnet/core/project-sdk/msbuild-props) — Microsoft, 2026-11-12. Rank 1. Backs: How it works 1 (manifest names). [^msbuild]
- [ResourceManagerStringLocalizer.cs, release/10.0](https://github.com/dotnet/aspnetcore/blob/release/10.0/src/Localization/Localization/src/ResourceManagerStringLocalizer.cs) — ASP.NET Core team, 2025. Rank 1. Backs: Summary, How it works 3, 6, 7, Edge cases. [^localizer-src]

## Related
- `dotnet/app-model/localization-deep-dive.md` — all lab cases, the fallback steps and the request-provider matrix.
- `dotnet/fundamentals/strings-and-text.md` — culture-aware comparison and formatting.
- `dotnet/app-model/aspnet-core-pipeline.md` — middleware order.
- `dotnet/app-model/dependency-injection.md` — resolving `IStringLocalizer<T>`.
