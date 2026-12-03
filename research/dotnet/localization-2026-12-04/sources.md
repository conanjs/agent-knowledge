# Sources for T-94 (retrieved 2026-12-04)

Dates are each page's `ms.date` / `updated_at`. Quotes are short excerpts.

1. **Localization (.NET)** — https://learn.microsoft.com/en-us/dotnet/core/extensions/localization (ms.date 2026-03-12, updated 2026-04-03)
   - File name form `<FullTypeName><.Locale>.resx`; fallback for `sr-Cyrl-RS`: `sr-Cyrl-RS` → `sr-Cyrl` → `sr` → neutral; "If the culture was set to `"fr-FR"`, localization would end up falling to the *MessageService.resx* file".
   - `RootNamespaceAttribute` when the assembly name differs from the root namespace.
   - `AddLocalization` enables DI of `IStringLocalizer<T>` and `IStringLocalizerFactory`; `ResourcesPath = "Resources"`.
   - "When `ResourcesPath` is configured, `IStringLocalizerFactory.Create(Type)` resolves the resource file path by computing the type's relative name (relative to the root namespace) and prepending the `ResourcesPath`." Shared class in `MyApp.Resources` → `Resources/Resources/SharedResource.resx`; fixes: root namespace, or `factory.Create(string baseName, string location)`.
   - "it is preferred for consuming services to require the `IStringLocalizer<T>`"; indexers return `LocalizedString` with an implicit conversion to `string?`.
   - fr-CA run without fr-CA files: "you end up with partial localization" (English text, French-Canadian formatting).
2. **Package and deploy resources in .NET apps** — https://learn.microsoft.com/en-us/dotnet/core/extensions/package-and-deploy-resources (ms.date 2023-03-13, updated 2026-03-26)
   - Hub and spoke: main assembly holds code plus neutral resources; "Each spoke connects to a satellite assembly that contains the resources for a single culture, but does not contain any code."
   - .NET Core fallback: culture subdirectory of the executing assembly's directory; then `AssemblyLoadContext.Resolving`, then `AppDomain.AssemblyResolve`; then parent cultures until `InvariantCulture` (not a resource culture); then the default culture's resources (main assembly unless `NeutralResourcesLanguageAttribute` with `UltimateResourceFallbackLocation.Satellite`); finally `MissingManifestResourceException` or `MissingSatelliteAssemblyException`; "If the resource file is found but the requested resource is not present the request returns `null`."
   - Culture folder names are case-sensitive on Linux and macOS.
   - `NeutralResourcesLanguageAttribute` improves lookup performance.
3. **Strategies for selecting language and culture in a localized ASP.NET Core app** — https://learn.microsoft.com/en-us/aspnet/core/fundamentals/localization/select-language-culture?view=aspnetcore-10.0 (ms.date 2026-11-17)
   - Middleware "must be configured before any middleware that might check the request culture"; first provider that determines a culture wins; default providers: query string, cookie, `Accept-Language`; else `DefaultRequestCulture`.
   - Query keys `culture` and `ui-culture`; one of them sets both.
   - Cookie `.AspNetCore.Culture`, format `c=…|uic=…`; one value sets both.
   - `ApplyCurrentCultureToResponseHeaders` sets `Content-Language` from `CurrentUICulture`.
   - `RouteDataRequestCultureProvider` needs `UseRequestLocalization` after `UseRouting`.
   - `AddInitialRequestCultureProvider` puts a provider first; `CultureInfoUseUserOverride` (no effect on Linux).
4. **Globalization config settings** — https://learn.microsoft.com/en-us/dotnet/core/runtime-config/globalization (ms.date 2020-05-18, updated 2025-12-03)
   - `InvariantGlobalization` / `System.Globalization.Invariant` / `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT`.
   - `PredefinedCulturesOnly` (default `true` when omitted): in invariant mode, "don't allow creation of any culture except the invariant culture."
   - ICU by default on Windows 10 May 2019 Update and later (.NET 5+); `UseNls` switch.
5. **MSBuild reference for .NET SDK projects** — https://learn.microsoft.com/en-us/dotnet/core/project-sdk/msbuild-props (ms.date 2026-11-12)
   - `SatelliteResourceLanguages`: keep satellite assemblies only for the listed languages; aimed at NuGet packages' satellites; "must be set in the project that references the NuGet package".
   - ".NET Core and .NET 5+ projects always use *csc.exe* to generate satellite assemblies."
   - `EmbeddedResourceUseDependentUponConvention`: manifest name from the first type in a co-located `.cs` file; `true` by default since .NET Core 3.0.
6. **ResourceManagerStringLocalizer.cs (release/10.0)** — https://github.com/dotnet/aspnetcore/blob/release/10.0/src/Localization/Localization/src/ResourceManagerStringLocalizer.cs
   - `new LocalizedString(name, value ?? name, resourceNotFound: value == null, searchedLocation: _resourceBaseName)`.
   - With arguments: `string.Format(CultureInfo.CurrentCulture, format ?? name, arguments)`.
   - Lookup culture `culture ?? CultureInfo.CurrentUICulture`; a `MissingManifestResourceException` is caught and the key cached in `_missingManifestCache`.
   - `GetAllStrings(true)` throws `MissingManifestResourceException` when no culture in the hierarchy has resources.
