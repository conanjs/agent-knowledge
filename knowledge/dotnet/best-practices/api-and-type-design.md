---
schema: knowledge-doc/v1
type: reference
topic: dotnet/best-practices
status: verified
applies-to: [".NET 10 (runtime 10.0.12, SDK 10.0.401), macOS 26.1 arm64", "C# 14", "code analysis rules and package validation as shipped in SDK 10.0.401", "re-run 2026-12-02: SDK 10.0.404 (runtime 10.0.15) on macOS 26.1 arm64 and SDK 11.0.100 (runtime 11.0.0) on linux-arm64"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [dotnet, csharp, best-practices, api-design, framework-design-guidelines, collections, enums, obsolete, package-validation, breaking-changes, analyzers]
ranked-sources: true
---

# C# best practices: API and type design

## Summary
**TL;DR:** Eleven practices, `CS-D1` to `CS-D11`, from Microsoft's Framework Design Guidelines (FDG) for code that other assemblies compile against, each checked in the lab. A default .NET 10 build of a class that broke twelve of these guidelines reported nothing; `AnalysisMode=All` reported CA1819, CA2227, CA1044, CA1024, CA1068, CA1051, CA1008, CA1052, CA1040, CA1027, CA2217 and CA1002 ✅[^lab]. Two tools protect callers when an API (application programming interface) changes: `[Obsolete]` with a `DiagnosticId` made the compiler report `APID001` with a documentation link instead of the generic CS0618 ✅[^lab], and package validation failed `dotnet pack` with `CP0002` when version 2.0.0 removed a method that 1.0.0 had ✅[^lab].
**Use this when:** you design or review a public class library, a NuGet package or a contract shared between services: collection-typed members, properties versus methods, enums, overloads, fields, static classes, marker interfaces, deprecations and version-to-version compatibility.
**Not this doc:** classes versus structs versus records, members, `const` versus `static readonly`, `required`, sealing and `virtual` calls in constructors → `dotnet/type-design/`; optional parameters and `ref`/`out` → `dotnet/fundamentals/methods-and-parameters.md`; `IEnumerable<T>` parameters and variance → `dotnet/generics/variance.md`; the event pattern → `dotnet/delegates-and-events/events.md`; the dispose pattern → `dotnet/errors-and-resources/disposal-and-finalization.md`; exception types → `dotnet/best-practices/exceptions-and-errors.md`; names → `dotnet/best-practices/naming-and-code-style.md`.

## Scope
Eleven practices, `CS-D1` to `CS-D11`, checked on 2026-12-01 with the .NET 10 SDK (10.0.401, runtime 10.0.12, C# 14) on macOS 26.1 arm64 ✅[^lab]. The guideline text comes from the FDG pages on Microsoft Learn; the analyzer results from one `dotnet new classlib` project with a sample of each mistake, built with default settings and with `-p:AnalysisMode=All`; the deprecation and compatibility results from a small consumer app and from packing a library twice into a local folder feed, with no download. Each rule's default state was read on its rule page.

How to read the **Applies** column: `public API` (only for code that other assemblies compile against: libraries, packages, shared contracts; inside one application the cost of change is lower, though the practices still help), `always` (the better form is as clear as the other: use it by default). In the **Check** column, `—` means that no analyzer or compiler rule finds the practice.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Public API | Every type and member another assembly can see and call | The buttons on a machine's front panel |
| Binary breaking change | A change after which code compiled against the old version fails without being recompiled | Moving a light switch: old habits now hit the wall |
| Baseline package | The last released version that a new version is compared with | Last year's floor plan, held next to the new one |
| Flags enum | An enum whose values are bits that can be combined with `|` | A row of light switches, any of which can be on |
| Marker interface | An interface with no members, used only as a label | An empty folder used only for its colour |

Already covered elsewhere, not repeated here: the rules of `dotnet/type-design/` (records, structs, sealing, `const`, `required`, equality, operators, conversions, extension members), optional parameters in `dotnet/fundamentals/methods-and-parameters.md`, collection parameters in `dotnet/generics/variance.md`.

## Catalog
| Id | Situation in the code | Practice | Applies | Check | Evidence |
|---|---|---|---|---|---|
| `CS-D1` | `return null;` from a member typed as a collection | Return an empty collection or array | always | — | FDG: never return null from collection properties or methods ✅[^fdg-collections] |
| `CS-D2` | `public List<T> Items { get; set; }`, `List<T>` parameters and returns | Get-only collection properties; `Collection<T>`, `ReadOnlyCollection<T>` or `IReadOnlyList<T>` in public signatures | public API | `CA2227`, `CA1002`, off by default | CA2227 reported the setter ✅[^lab]; CA1002 reported the property, the method's return type and the parameter ✅[^rerun] |
| `CS-D3` | `public string[] Tags { get; }`, `public static readonly int[] Primes` | Return a read-only collection or a copy from a method | public API | `CA1819`, off by default | CA1819 reported the property ✅[^lab]; read-only array fields keep their elements writable ✅[^fdg-arrays] |
| `CS-D4` | `GetCount()` that just reads state; a property that is slow, converts or returns a copy; a set-only property | A property for cheap reads of state; a method for work, conversions, copies and arrays; no set-only properties | public API | `CA1024`, `CA1044`, off by default | Both reported under `AnalysisMode=All` ✅[^lab] |
| `CS-D5` | An enum with no zero value, flag values that are not powers of two, or no validation of enum arguments | Zero for "none" or the most common default; powers of two for `[Flags]`; validate arguments | always | `CA1008`, `CA1027`, `CA2217`, off by default | `(Color)42` compiled and ran; `Enum.IsDefined` was `false` for it and for the flags combination `Read | Write` ✅[^lab] |
| `CS-D6` | `LoadAsync(CancellationToken ct, int page)`; overloads that reorder parameters | Same parameter order in every overload; `CancellationToken` last; only the longest overload `virtual` | public API | `CA1068`, an IDE (integrated development environment) suggestion by default | CA1068 reported the method under `AnalysisMode=All` ✅[^lab] |
| `CS-D7` | `public int Version;` on a class | Expose state through properties; keep fields private | public API | `CA1051`, off by default | CA1051 reported the field ✅[^lab] |
| `CS-D8` | `public class Helpers` with only static members, or one `Utils` class for everything | A `static class` named for one purpose | always | `CA1052`, off by default | CA1052 reported `Helpers` ✅[^lab] |
| `CS-D9` | `public interface IMarker { }` | Use an attribute for metadata, or give the interface members | public API | `CA1040`, off by default | CA1040 reported the interface ✅[^lab] |
| `CS-D10` | Removing or renaming a public member in one release | Mark it `[Obsolete(message, DiagnosticId = …, UrlFormat = …)]` for at least one release first | public API | the compiler, through the new ID | A caller got `warning APID001` with the documentation link, not CS0618 ✅[^lab] |
| `CS-D11` | A package released without comparing its public surface to the previous version | `EnablePackageValidation` plus `PackageValidationBaselineVersion` | public API | `CP0002` and the other API compatibility rules at `dotnet pack` | Changing `int Add(int, int)` to `long Add(long, long)` failed the pack with `CP0002` ✅[^lab] |

## Lookup notes
### `CS-D1` Collection results are never null
**Seen in code as:** `if (!found) return null;` in a method returning `IReadOnlyList<Order>`; a collection property that stays null until something is added.
**Prefer:** `return [];` (for `IEnumerable<T>` targets this is the cached `Array.Empty<T>()`, as `dotnet/collections-and-linq/collections.md` shows), `Array.Empty<T>()`, or an empty collection created in the constructor.
**Why:** the FDG say not to return null from collection properties or from methods that return collections, and to return an empty collection or array instead ✅[^fdg-collections]; every caller can then `foreach` or call LINQ (Language-Integrated Query) without a null check.
**Exceptions:** an API that must distinguish "no list" from "an empty list" (for example a JSON (JavaScript Object Notation) patch where null means "unchanged"); document it and annotate it as nullable.
**Check it:** nullable reference types report a `return null` from a non-nullable collection type (see `dotnet/type-design/nullable-reference-types.md`).

### `CS-D2` Collection members are read-only properties of collection types
**Seen in code as:** `public List<string> Items { get; set; }`, `public List<Order> GetOrders()`, `void Send(List<int> ids)`.
**Prefer:**
```csharp
public Collection<string> Lines { get; } = new();                 // callers may add and remove
public ReadOnlyCollection<string> View { get; }                    // callers may only read; set once in the constructor: View = _items.AsReadOnly();
public IReadOnlyList<Order> GetOrders() => _orders.AsReadOnly();    // a method, so it may create a wrapper per call
```
**Why:** the FDG say not to use `ArrayList` or `List<T>` in public APIs and not to provide settable collection properties, and recommend `Collection<T>` for read/write and `ReadOnlyCollection<T>` for read-only collections ✅[^fdg-collections]. A settable property lets a caller replace the whole collection; `Collection<T>` lets the library later override `InsertItem` and its siblings to react to changes ✅[^collection-t], which a `List<T>` in the signature rules out.
**Evidence:** under `AnalysisMode=All`, CA2227 reported `Items` ("Change 'Items' to be read-only by removing the property setter") ✅[^lab]. CA1002 reported `List<T>` in all three places of the same sample: "Change 'List<string>' in 'Catalog.Items' to use 'Collection<T>', 'ReadOnlyCollection<T>' or 'KeyedCollection<K,V>'" for the property, and the same message for a method's `List<int>` return type and for a `List<int>` parameter, on SDK 10.0.404 and on SDK 11.0.100 ✅[^rerun].
**Exceptions:** data-transfer objects that serializers fill through setters; internal code.
**Check it:** `CA2227` and `CA1002`, both off by default in .NET 10 ✅[^ca2227] ✅[^ca1002].

### `CS-D3` Arrays are not exposed through properties or read-only fields
**Seen in code as:** `public byte[] Key { get; }`, `public static readonly string[] Supported = { … };`.
**Prefer:** `public IReadOnlyList<string> Supported { get; } = ["a", "b"];`, `ImmutableArray<T>`, or a method `public byte[] GetKey()` that returns a copy.
**Why:** a `readonly` array field cannot be replaced, but its elements can still be changed ✅[^fdg-arrays]; a property returning the internal array hands the same power to every caller.
**Evidence:** CA1819 ("Properties should not return arrays") reported `string[] Tags { get; }` under `AnalysisMode=All`; the default build was silent ✅[^lab].
**Exceptions:** performance-critical members documented as returning the caller's own buffer.
**Check it:** `CA1819`, off by default in .NET 10 ✅[^ca1819].

### `CS-D4` Properties read state; methods do work
**Seen in code as:** `public int GetCount() => _items.Count;`; a property that queries a database, converts units or returns a new array on every read; `public string Password { set { … } }`.
**Prefer:** a property when the member is as cheap as a field read and returns the same value twice in a row; a method when CA1024's documentation lists a reason: it takes noticeably longer than a field access, performs a conversion, has an observable side effect, returns different results on successive calls, or returns an array ✅[^ca1024].
**Avoid:** set-only properties, and setters more visible than their getters ✅[^fdg-property].
**Evidence:** under `AnalysisMode=All`, CA1024 ("Use properties where appropriate") reported `GetCount()`, and CA1044 reported the write-only `Secret` property ✅[^lab].
**Exceptions:** `GetX()` methods that mirror a framework pattern, such as `GetEnumerator`.
**Check it:** `CA1024` and `CA1044`, both off by default in .NET 10 ✅[^ca1024] ✅[^ca1044].

### `CS-D5` Enums have a zero, honest flags, and validated inputs
**Seen in code as:** `enum Status { Active = 1, Closed = 2 }`; `[Flags] enum Color { Red = 1, Green = 2, Odd = 5 }`; a public method that stores an enum argument without checking it.
**Prefer:**
```csharp
public enum Status { None = 0, Active = 1, Closed = 2 }
[Flags] public enum Access { None = 0, Read = 1, Write = 2, Delete = 4, All = Read | Write | Delete }

public void SetStatus(Status s)
{
    if (!Enum.IsDefined(s)) throw new ArgumentOutOfRangeException(nameof(s));
}
public void Grant(Access a)
{
    if ((a & ~Access.All) != 0) throw new ArgumentOutOfRangeException(nameof(a));   // flags: mask, not IsDefined
}
```
**Why:** the FDG ask for a zero value on simple enums, powers of two for flag values, no flag combinations that are invalid, and no enums for open sets such as operating-system versions ✅[^fdg-enum]. A zero matters because an uninitialized enum, like any value type, is zero ✅[^ca1008].
**Evidence:** `(Color)42` compiled and ran and printed `42`; `Enum.IsDefined` returned `false` for it, and also for the valid flags combination `Read | Write`, which printed as `"Read, Write"`; without `[Flags]`, the value 3 printed as `"3"`; `default(Color)` of an enum without zero was the unnamed 0. Under `AnalysisMode=All`, CA1008 asked for a `None` member, CA1027 reported an enum whose values included a combination but lacked `[Flags]`, and CA2217 reported a `[Flags]` enum with the value 5, which is neither a power of two nor a combination of its other values ✅[^lab].
**Exceptions:** enums mirroring an external protocol whose values you do not control.
**Check it:** `CA1008`, `CA1027`, `CA2217`, all off by default in .NET 10 ✅[^ca1008] ✅[^ca1027] ✅[^ca2217].

### `CS-D6` Overloads line up, with the token last
**Seen in code as:** `Load(string id, int page)` next to `Load(int page, string id, bool deep)`; `LoadAsync(CancellationToken ct, int page)`.
**Prefer:**
```csharp
public Task<Page> LoadAsync(string id, CancellationToken ct = default) => LoadAsync(id, 0, ct);
public virtual Task<Page> LoadAsync(string id, int page, CancellationToken ct = default) { … }
```
**Why:** the FDG ask that parameters with the same name sit in the same position in every overload, and that only the longest overload be virtual while the shorter ones call it ✅[^fdg-overloading]. CA1068 asks for `CancellationToken` parameters to come last ✅[^ca1068]. The same FDG page (from the 2008 second edition, which it marks as possibly out of date) also prefers overloads to default arguments, which are not CLS-compliant ✅[^fdg-overloading]; the sample keeps a default only for the token.
**Evidence:** CA1068 reported `LoadAsync(CancellationToken ct, int page)` under `AnalysisMode=All`; the default build did not ✅[^lab].
**Exceptions:** CA1068 does not fire when everything after the `CancellationToken` is optional, or is `ref` or `out` parameters ✅[^ca1068]. The analyzer also skips a trailing `params` array, trailing caller-information parameters and one trailing `IProgress<T>` ✅[^ca1068-src]. Under `AnalysisMode=All`, `(CancellationToken, params int[])`, `(CancellationToken, IProgress<int>)` and `(CancellationToken, [CallerMemberName] string m = "")` were not reported, while `(CancellationToken, int)`, `(CancellationToken, int, out int)` and `(CancellationToken, IProgress<int>, int)` were ✅[^rerun]. A token followed by a plain required parameter is still reported.
**Check it:** `CA1068` is a suggestion by default (IDE only) in .NET 10 ✅[^ca1068].

### `CS-D7` Fields stay private
**Seen in code as:** `public int Version;`, `protected List<T> items;`.
**Prefer:** `public int Version { get; private set; }`; `protected IReadOnlyList<T> Items => _items;`.
**Why:** the FDG say not to provide public or protected instance fields ✅[^fdg-field]. A property can later add validation or change its storage behind the same accessor methods; a field cannot become a property without breaking every caller compiled against the field.
**Evidence:** CA1051 ("Do not declare visible instance fields") reported `public int Version;` under `AnalysisMode=All`. A console app compiled against a library with that field ran (`Version = 2`); after the library's DLL (dynamic-link library) was replaced by a build where `Version` was an auto-property, the same app failed with `System.MissingFieldException: Field not found: 'BrkLib.Settings.Version'.` and exit code 134 ✅[^lab].
**Exceptions:** `const` and `static readonly` fields of immutable types; structs used as plain data in performance code.
**Check it:** `CA1051`, off by default in .NET 10 ✅[^ca1051].

### `CS-D8` Static classes are few and focused
**Seen in code as:** `public class Helpers { public static … }` with no instance members; a `Utils` class with string, date and file helpers.
**Prefer:** `public static class Percent { public static decimal Of(decimal value, decimal rate) … }`, one purpose per class, or extension members on the type they serve.
**Why:** the FDG ask to use static classes sparingly and not to treat them as a miscellaneous bucket ✅[^fdg-static]. Declaring the class `static` stops anyone from creating or inheriting a meaningless instance.
**Evidence:** CA1052 reported `Helpers` as "a static holder type but … neither static nor NotInheritable" under `AnalysisMode=All` ✅[^lab].
**Exceptions:** none for the `static` keyword; size is a judgment call.
**Check it:** `CA1052`, off by default in .NET 10 ✅[^ca1052].

### `CS-D9` Metadata goes in attributes, not empty interfaces
**Seen in code as:** `public interface IAggregateRoot { }` checked with `is IAggregateRoot`.
**Prefer:** `[AggregateRoot] public sealed class Order { … }`, or an interface with the members callers really use.
**Why:** the FDG say to avoid marker interfaces (interfaces with no members) ✅[^fdg-interface].
**Evidence:** CA1040 ("Avoid empty interfaces") reported `IMarker` under `AnalysisMode=All` ✅[^lab].
**Exceptions:** a marker used as a generic constraint (`where T : IAggregateRoot`), which an attribute cannot express.
**Check it:** `CA1040`, off by default in .NET 10 ✅[^ca1040].

### `CS-D10` A member is deprecated with its own diagnostic before it is removed
**Seen in code as:** a public method deleted or renamed between two minor versions; `[Obsolete]` with no message.
**Prefer:**
```csharp
[Obsolete("Use LoadAsync instead.", DiagnosticId = "APID001", UrlFormat = "https://example.com/obsoletions/{0}")]
public static void Load() { … }
```
**Why:** `DiagnosticId` is the ID the compiler reports for a use of the API, and `UrlFormat` is a format string that builds a documentation URL (web address) from that ID ✅[^obsolete]. Callers can then suppress this one deprecation (`<NoWarn>APID001</NoWarn>`) without hiding every other CS0618. How `[Obsolete]` itself works is in `dotnet/metaprogramming/reflection-and-attributes.md`.
**Evidence:** a file-based app referencing the library got "warning APID001: 'Legacy.Load()' is obsolete: 'Use LoadAsync instead.' (https://example.com/obsoletions/APID001)" ✅[^lab].
**Exceptions:** pre-1.0 packages, where breaking changes are expected (see `versioning/`).
**Check it:** build a consumer of the library and look for the custom ID.

### `CS-D11` Each release is compared with the last one
**Seen in code as:** a NuGet package whose `dotnet pack` runs with no comparison to the version already on the feed.
**Prefer:**
```xml
<EnablePackageValidation>true</EnablePackageValidation>
<PackageValidationBaselineVersion>1.0.0</PackageValidationBaselineVersion>
```
**Why:** package validation runs checks after the pack step, including that there are no breaking changes across versions ✅[^pkg-validation]; with a baseline version it compares the new package with that released version ✅[^pkg-baseline]. `CP0002` means a member visible outside the assembly is missing from the compared assembly ✅[^apicompat-ids].
**Evidence:** version 1.0.0 of a library with `int Add(int, int)` was packed into a local folder feed; version 2.0.0 changed it to `long Add(long, long)`. `dotnet pack -p:Version=2.0.0` printed "Successfully created package", then failed with "error CP0002: Member 'int SampleLib.Calc.Add(int, int)' exists on [Baseline] lib/net10.0/SampleLib.dll but not on …" and exit code 1; it restored the baseline from the local feed, with no download ✅[^lab].
**Exceptions:** intentional breaking changes in a new major version: record them in the suppression file the error message points to, and raise the major version (`versioning/`).
**Check it:** run `dotnet pack` in CI (continuous integration) and fail on its exit code.

## Takeaways
- Turn on the design rules (CA1819, CA2227, CA1002, CA1024, CA1044, CA1068, CA1051, CA1008, CA1027, CA2217, CA1052, CA1040) in library projects: a default .NET 10 build reports none of them ✅[^lab]. [rule-candidate]
- In public APIs, return empty collections instead of null (`CS-D1`), keep `List<T>` out of signatures and make collection properties get-only except on serializer-filled data-transfer objects (`CS-D2`), and expose arrays only as copies returned by methods (`CS-D3`). [rule-candidate]
- Validate enum arguments: any integer converts to an enum, and `Enum.IsDefined` rejects valid flag combinations ✅[^lab].
- In a stable (1.0 or later) package, deprecate with `[Obsolete(…, DiagnosticId, UrlFormat)]` for at least one release before removing anything public. [rule-candidate]
- Enable package validation for every published package, and set a baseline version from the second release on, when there is a previous version to compare with. [rule-candidate]

## Verification status
- Verified: 63 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, Apple M2, 8 cores) where every behaviour marked with this note ran on 2026-12-01: a `dotnet new classlib` project with one sample per guideline (default build and `-p:AnalysisMode=All`), a consumer file-based app with `#:project`, the probe `enums.cs`, a console app run against a library DLL swapped from a field to a property, and a library packed as 1.0.0 and 2.0.0 into a local folder feed with `NUGET_PACKAGES` in the lab folder; outputs are quoted in each note. [^lab]
- `dotnet/lab-setup.md` — review re-run on 2026-12-02 of the same `dotnet new classlib` sample (a `Catalog` class with a settable `List<string> Items` property, plus a `ListUser` class with a `List<int>` return type and a `List<int>` parameter): `dotnet build --no-incremental -p:AnalysisMode=All` on .NET SDK 10.0.404 (runtime 10.0.15, macOS 26.1 arm64, Apple M2, outbound network blocked) and on SDK 11.0.100 (runtime 11.0.0, linux-arm64, in the `mcr.microsoft.com/dotnet/sdk:11.0` container with `--network none`); both printed three CA1002 warnings, one each for `Catalog.Items`, `ListUser.GetIds()` and `ListUser.Use(List<int>)`; the other eleven rules, the enum probe, `APID001`, the `MissingFieldException` after the field-to-property swap and `CP0002` reproduced on SDK 10.0.404. A second class library held CA1068 cases, built with `-p:AnalysisMode=All` on SDK 10.0.404 and on SDK 11.0.100: reported `(CancellationToken, int)`, `(int, CancellationToken, int, int = 0)` and `(CancellationToken, int, out int)`; not reported `(CancellationToken, int = 0)`, `(CancellationToken, out int)`, `(CancellationToken, ref int)` and `(CancellationToken, params int[])`. Three more cases ran on SDK 10.0.404 only: `(CancellationToken, IProgress<int>, int)` reported; `(CancellationToken, IProgress<int>)` and `(CancellationToken, [CallerMemberName] string m = "")` not reported. [^rerun]
- [Guidelines for Collections](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/guidelines-for-collections) — Microsoft, living. Rank 1. Backs: no null collections; no `List<T>` or `ArrayList` in public APIs; no settable collection properties; `Collection<T>` and `ReadOnlyCollection<T>`. [^fdg-collections]
- [Arrays (design guidelines)](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/arrays) — Microsoft, living. Rank 1. Backs: read-only array fields keep their elements writable. [^fdg-arrays]
- [Property Design](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/property) — Microsoft, living. Rank 1. Backs: no set-only properties; no setter broader than its getter. [^fdg-property]
- [CA1024: Use properties where appropriate](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1024) — Microsoft, living. Rank 1. Backs: when a method is preferable to a property; not enabled by default in .NET 10. [^ca1024]
- [Enum Design](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/enum) — Microsoft, living. Rank 1. Backs: a zero value on simple enums; powers of two for flags; no invalid combinations; no enums for open sets. [^fdg-enum]
- [Member Overloading](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/member-overloading) — Microsoft, living. Rank 1. Backs: consistent parameter order; only the longest overload virtual. [^fdg-overloading]
- [CA1068: CancellationToken parameters must come last](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1068) — Microsoft, living. Rank 1. Backs: the rule and its special cases (optional, `ref` and `out` parameters); a suggestion by default in .NET 10. [^ca1068]
- [CancellationTokenParametersMustComeLast.cs (Microsoft.CodeAnalysis.NetAnalyzers)](https://github.com/dotnet/sdk/blob/main/src/Microsoft.CodeAnalysis.NetAnalyzers/src/Microsoft.CodeAnalysis.NetAnalyzers/Microsoft.CodeQuality.Analyzers/ApiDesignGuidelines/CancellationTokenParametersMustComeLast.cs) — .NET team, living. Rank 1. Backs: Lookup notes `CS-D6` (CA1068 skips a trailing `params` array, caller-information parameters, optional parameters, further tokens, `ref`/`out` parameters and one trailing `IProgress<T>` before checking the token's position). [^ca1068-src]
- [Field Design](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/field) — Microsoft, living. Rank 1. Backs: no public or protected instance fields. [^fdg-field]
- [Static Class Design](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/static-class) — Microsoft, living. Rank 1. Backs: static classes sparingly; not a miscellaneous bucket. [^fdg-static]
- [Interface Design](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/interface) — Microsoft, living. Rank 1. Backs: avoid marker interfaces. [^fdg-interface]
- [CA2227: Collection properties should be read only](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2227) — Microsoft, living. Rank 1. Backs: settable collection properties; not enabled by default in .NET 10. [^ca2227]
- [CA1002: Do not expose generic lists](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1002) — Microsoft, living. Rank 1. Backs: `List<T>` in visible members; not enabled by default in .NET 10. [^ca1002]
- [CA1819: Properties should not return arrays](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1819) — Microsoft, living. Rank 1. Backs: array-returning properties; not enabled by default in .NET 10. [^ca1819]
- [CA1044: Properties should not be write only](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1044) — Microsoft, living. Rank 1. Backs: write-only properties; not enabled by default in .NET 10. [^ca1044]
- [CA1008: Enums should have zero value](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1008) — Microsoft, living. Rank 1. Backs: a zero member; an uninitialized enum is zero; not enabled by default in .NET 10. [^ca1008]
- [CA1027: Mark enums with FlagsAttribute](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1027) — Microsoft, living. Rank 1. Backs: flag-like enums without `[Flags]`; not enabled by default in .NET 10. [^ca1027]
- [CA2217: Do not mark enums with FlagsAttribute](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2217) — Microsoft, living. Rank 1. Backs: `[Flags]` on values that are no powers of two or combinations; not enabled by default in .NET 10. [^ca2217]
- [CA1051: Do not declare visible instance fields](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1051) — Microsoft, living. Rank 1. Backs: visible instance fields; not enabled by default in .NET 10. [^ca1051]
- [CA1052: Static holder types should be Static or NotInheritable](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1052) — Microsoft, living. Rank 1. Backs: static holder types; not enabled by default in .NET 10. [^ca1052]
- [CA1040: Avoid empty interfaces](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1040) — Microsoft, living. Rank 1. Backs: empty interfaces; not enabled by default in .NET 10. [^ca1040]
- [Collection&lt;T&gt; Class](https://learn.microsoft.com/en-us/dotnet/api/system.collections.objectmodel.collection-1) — Microsoft, living. Rank 1. Backs: a derived collection can override the protected `InsertItem` member. [^collection-t]
- [ObsoleteAttribute Class](https://learn.microsoft.com/en-us/dotnet/api/system.obsoleteattribute) — Microsoft, living. Rank 1. Backs: `DiagnosticId` and `UrlFormat`. [^obsolete]
- [.NET Package Validation](https://learn.microsoft.com/en-us/dotnet/fundamentals/apicompat/package-validation/overview) — Microsoft, living. Rank 1. Backs: `EnablePackageValidation`; checks after pack; no breaking changes across versions. [^pkg-validation]
- [Baseline Package Validator](https://learn.microsoft.com/en-us/dotnet/fundamentals/apicompat/package-validation/baseline-version-validator) — Microsoft, living. Rank 1. Backs: `PackageValidationBaselineVersion` and the comparison with a released version. [^pkg-baseline]
- [API compatibility diagnostic IDs](https://learn.microsoft.com/en-us/dotnet/fundamentals/apicompat/diagnostic-ids) — Microsoft, living. Rank 1. Backs: the meaning of `CP0002`. [^apicompat-ids]

## Related
- `dotnet/type-design/` — the type-level rules these practices build on.
- `dotnet/best-practices/naming-and-code-style.md` — how the public names are spelled.
- `dotnet/best-practices/exceptions-and-errors.md` — the exceptions an API throws.
- `dotnet/tooling/analyzers-and-code-quality.md` — enabling rules and failing builds on them.
- `versioning/` — what a major, minor and patch version promise.
