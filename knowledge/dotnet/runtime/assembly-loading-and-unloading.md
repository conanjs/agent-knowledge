---
schema: knowledge-doc/v1
type: concept
topic: dotnet/runtime
status: verified
applies-to: [".NET 10 (runtime 10.0.12), macOS 26.1 arm64", "C# 14"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [dotnet, csharp, assemblyloadcontext, alc, plugins, assemblydependencyresolver, enabledynamicloading, type-identity, side-by-side-versions, collectible, unloading, loadfile, loadfrom, fileloadexception, invalidcastexception]
ranked-sources: true
---

# Assembly loading, plugins and unloading in .NET

## Summary
**TL;DR:** Every assembly lives in an `AssemblyLoadContext` (ALC). One context holds exactly one version per simple assembly name ✅[^alc]. In the lab, loading `Util` 2.0 into the default context after 1.0 failed with `FileLoadException … Assembly with same name is already loaded` ✅[^lab].

A plugin host gives each plugin its own context with an `AssemblyDependencyResolver`, and two plugins then ran `Util` 1.0 and 2.0 side by side ✅[^plugins] ✅[^lab]. A type is the same type only if it comes from the same `Assembly` instance ✅[^alc]. When a plugin shipped its own copy of the contract DLL (dynamic-link library), its object failed `is IPlugin` and the cast threw `InvalidCastException`, although the full names matched ✅[^lab].

A collectible context unloads cooperatively. `Unload()` only starts the process, and anything outside that still references a type, object or assembly from the context keeps it alive ✅[^unload]. In the lab, a context unloaded after 2 GC (garbage collection) rounds, and did not unload after 20 rounds while one plugin object sat in a static field ✅[^lab].
**Use this when:** you build a plugin or extension system, need two versions of one library in one process, see `InvalidCastException` between types with identical names, choose between `Assembly.LoadFrom`, `LoadFile` and a custom context, or need to unload code and memory keeps growing.
**Not this doc:** reflection over loaded types and the trimmer → `dotnet/metaprogramming/reflection-and-attributes.md`; the GC that finally frees an unloaded context → `dotnet/runtime/garbage-collection.md`; how the host chooses a runtime and probes the app folder → `dotnet/platform/runtime-and-versions.md`; Native AOT (ahead-of-time compilation), which cannot load assemblies dynamically → `dotnet/runtime/jit-tiering-and-aot.md`.

## Problem
- Plugin A needs `Newtonsoft.Json` 12, plugin B needs 13, and the host can only load one of them.
- `(IPlugin)Activator.CreateInstance(type)` throws `InvalidCastException: Unable to cast object of type 'X.Plugin' to type 'Contracts.IPlugin'`, although `X.Plugin` implements `Contracts.IPlugin`.
- Two plugins share a static counter that should be private to each, or the reverse.
- Reloading a plugin after an update leaks memory, because the old version never leaves.
- `Assembly.LoadFile` and `Assembly.LoadFrom` behave differently, and it is unclear why.

## Mental model
**Analogy:** a context is an apartment, and an assembly is a named piece of furniture. Each apartment can hold only one "sofa" (one version per name). Two families who want different sofas need two apartments. Shared things such as the building's mailboxes (the contract interface) must be the one in the lobby (the default context). A mailbox that looks identical but sits in a private apartment does not accept the building's mail. Moving out (unloading) is only complete once nobody outside holds a key to the apartment.

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```csharp
sealed class PluginLoadContext(string pluginPath, string name, bool collectible)
    : AssemblyLoadContext(name, collectible)
{
    private readonly AssemblyDependencyResolver _resolver = new(pluginPath);
    protected override Assembly? Load(AssemblyName assemblyName)
    {
        string? path = _resolver.ResolveAssemblyToPath(assemblyName);   // from the plugin's .deps.json
        return path is null ? null : LoadFromAssemblyPath(path);         // null: fall back to Default
    }
}
// "A#1 uses Util 1.0.0.0 | B uses Util 2.0.0.0"
```

## How it works
Four kinds of actor take part:
- **The host**: it owns the default context and the shared contract assembly.
- **Contexts**: `AssemblyLoadContext.Default` plus one custom context per plugin. Their job: map simple names to assemblies.
- **The resolver**: `AssemblyDependencyResolver`. Its job: read a plugin's `.deps.json` and return paths.
- **The GC (garbage collector)**: it frees a collectible context once nothing references it.

1. **One version per name, per context.** A context can load exactly one version of an assembly per simple name, and each context keeps its own name-to-assembly map. That is how conflicting versions can live in one process ✅[^alc]. In the lab ✅[^lab]:
   - `PluginA` with `Util` 1.0 and `PluginB` with `Util` 2.0 each ran in their own context: `Util 1.0.0.0 in 'A'; 2.0.0.0 in 'B'`.
   - Loading both versions by path into `Default` threw `FileLoadException: Could not load file or assembly 'Util, Version=2.0.0.0, …'. Assembly with same name is already loaded`.
2. **The search order for a name.** For a load by name, a context checks:
   1. its own cache,
   2. then its `Load` override,
   3. then the default context's cache and probing,
   4. then its `Resolving` event,
   5. then `AppDomain.AssemblyResolve` ✅[^loading].

   Returning `null` from `Load` therefore hands the name to the default context. The runtime's own assemblies can only be loaded there, and shared dependencies should be loaded there too ✅[^alc]. In the lab, the `IPlugin` a plugin saw came from `'Default'`, while the plugin itself lived in `'A'` ✅[^lab].
3. **The plugin's project file.**
   - **`EnableDynamicLoading`** prepares a project to be a plugin and copies all its dependencies to the output ✅[^plugins].
   - **`<Private>false</Private>`** on the reference to the contract project stops MSBuild copying the contract DLL. **`<ExcludeAssets>runtime</ExcludeAssets>`** does the same for package references ✅[^plugins].
   - **In the lab**, `PluginA`'s output held `PluginA.dll`, `PluginA.deps.json` and `Util.dll` but no `Contracts.dll`. `PluginBad`, built without those settings, shipped `Contracts.dll` ✅[^lab].
   - **The resolver** maps assembly and native-library names to paths, using the dependencies of a given assembly ✅[^resolver].
4. **Type identity.** Types with the same name in two contexts are not the same type. They are the same only if they come from the same `Assembly` instance ✅[^alc]. If a plugin's output contains the contract DLL and the context's `Load` resolves it from there, as the resolver-based context shown here does, the context loads that copy, and the plugin's types implement a different interface type from the host's (the tutorial's `ICommand`) ✅[^plugins]. In the lab, `PluginBad`'s interface had the same full name as `Contracts.IPlugin`, but `theirs == typeof(IPlugin)` was `False`, its assembly came from context `'Bad'`, `is IPlugin` was `False`, and the cast threw `Unable to cast object of type 'PluginBad.Plugin' to type 'Contracts.IPlugin'.` ✅[^lab]
5. **Static state follows the assembly instance.** A static field belongs to a type, and a type to one `Assembly` instance: an assembly loaded separately into two contexts has two sets of statics, while a type both contexts get from `Default` (such as the contract) has one ✅[^alc]. Types in a custom context are isolated from other contexts, so code outside reaches their statics through reflection ✅[^alc]. Loading `PluginA` into a second context gave a second `Plugin` type (`same Type=False`) with its own static counter: the first context's counter reached 2 while the second's started at 1 ✅[^lab].
6. **`LoadFile` and `LoadFrom`.**
   - **`Assembly.LoadFile`** loads into a new context ✅[^loading]. The lab's context was named `Assembly.LoadFile(<path>)`, and a second call with the same path returned the same `Assembly` ✅[^lab].
   - **`Assembly.LoadFrom`** loads into `Default` and adds an `AssemblyResolve` handler that loads dependencies from the assembly's folder ✅[^loading]. The lab's context name was `'Default'` ✅[^lab].
7. **Collectible contexts and unloading.**
   - **Opting in.** `isCollectible: true` enables `Unload()`, and the default is `false` because unloading has a performance cost ✅[^alc-api].
   - **Unloading is cooperative.** `Unload()` only initiates it. It completes when no thread runs code from the context and nothing outside references its assemblies, types or instances, except weak references ✅[^unload].
   - **Keep references off the stack.** Put load-and-run code in a separate non-inlined method, so JIT (just-in-time compiler) locals cannot keep the context alive ✅[^unload].
   - **The `Unloading` event** is for cleanup when unloading starts ✅[^unload].
   - **In the lab:**
     - `Unloading` fired inside the `Unload()` call, `Assembly.IsCollectible` was `True`, and the context's `WeakReference` died after 2 rounds of `GC.Collect()` plus `GC.WaitForPendingFinalizers()`.
     - With one plugin object stored in a static field, the context was still alive after 20 rounds. After the field was cleared, it unloaded in 2 rounds.
     - `AssemblyLoadContext.All` then listed only the non-collectible contexts ✅[^lab].
   - **Non-collectible contexts.** `Unload()` on a non-collectible context throws `InvalidOperationException` ✅[^alc-api]. The lab's message was `Cannot unload non-collectible AssemblyLoadContext.` ✅[^lab]

## Worked example
A host loads two plugins and then reloads one of them ✅[^lab]:

| Step | Action | Observed |
|---|---|---|
| 1 | Build `PluginA` (→ `Util` 1.0) and `PluginB` (→ `Util` 2.0) with `EnableDynamicLoading` and `Private=false` on `Contracts` | No `Contracts.dll` in either output; each has its own `Util.dll` |
| 2 | Load each into its own `PluginLoadContext`, create the type, cast to `IPlugin` | `A#1 uses Util 1.0.0.0 \| B uses Util 2.0.0.0` |
| 3 | Load `PluginBad`, which ships `Contracts.dll` | `is IPlugin` = `False`; the cast throws `InvalidCastException` |
| 4 | Reload A in a collectible context inside a `NoInlining` method, run it, call `Unload()` | `Unloading` fired; the context was collected after 2 GC rounds |
| 5 | Same, but keep the plugin object in a static | Still alive after 20 rounds; collected 2 rounds after clearing the static |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Contract DLL copied next to the plugin | Cast to the host's interface fails ✅[^lab] | Two `Assembly` instances, two types ✅[^alc] |
| `Assembly.LoadFrom` for a plugin with an old dependency version | Lands in `Default`, where one version per name applies ✅[^loading] ✅[^alc] | `Default` already holds the version the host or an earlier plugin loaded, and one context keeps one version per simple name ✅[^alc]; a custom context per plugin avoids the clash |
| A plugin starts a thread, timer or event subscription and is "unloaded" | The context stays alive ✅[^unload] | Any running method or outside reference blocks the unload; clean up in `Unloading` ✅[^unload] |
| Fields on your custom context subclass point into the context | Unload can stall even after you drop the context ✅[^unload] | The runtime holds the context strongly while unloading; clear those fields ✅[^unload] |
| Plugin code in a Native AOT host | Not possible ✅[^aot] | Native AOT has no dynamic loading such as `Assembly.LoadFile` ✅[^aot] |

## Takeaways
- Give each plugin its own `AssemblyLoadContext` with an `AssemblyDependencyResolver`, and share only the contract assembly through `Default`. [rule-candidate]
- In plugin projects set `EnableDynamicLoading`, and mark the contract reference `Private=false` and `ExcludeAssets=runtime`. [rule-candidate]
- When a cast fails between identically named types, check which context each type's assembly came from (`AssemblyLoadContext.GetLoadContext`).
- Make a context collectible only if you will unload it. Keep every reference to its types inside it, and test that a `WeakReference` to it dies.
- Prefer a custom context over `Assembly.LoadFrom` and `LoadFile` for plugins.

## Verification status
- Verified: 47 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- `dotnet/lab-setup.md` — the .NET SDK (software development kit) 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64). Every behaviour marked with this note ran there on 2026-12-01: seven projects built with `-c Release` (`Contracts`, `Util` 1.0 and 2.0, `PluginA`, `PluginB`, `PluginBad`) and a `Host` console app run with `dotnet Host.dll`. Outputs are quoted in each section. [^lab]
- [Understanding System.Runtime.Loader.AssemblyLoadContext](https://learn.microsoft.com/en-us/dotnet/core/dependency-loading/understanding-assemblyloadcontext) — Microsoft, living. Rank 1. Backs: one version per simple name per context; per-context maps; runtime and shared assemblies in `Default`; type identity by `Assembly` instance; isolated statics. [^alc]
- [Managed assembly loading algorithm](https://learn.microsoft.com/en-us/dotnet/core/dependency-loading/loading-managed) — Microsoft, living. Rank 1. Backs: the load-by-name order; `LoadFile` into a new context; `LoadFrom` into `Default` with an `AssemblyResolve` handler. [^loading]
- [Create a .NET application with plugins](https://learn.microsoft.com/en-us/dotnet/core/tutorials/creating-app-with-plugin-support) — Microsoft, living. Rank 1. Backs: `EnableDynamicLoading`; `Private=false` and `ExcludeAssets=runtime`; the type-identity failure when the contract DLL is copied. [^plugins]
- [How to use and debug assembly unloadability in .NET](https://learn.microsoft.com/en-us/dotnet/standard/assembly/unloadability) — Microsoft, updated 2026-03-18. Rank 1. Backs: cooperative unload and its conditions; the non-inlined method; the `Unloading` event; references held by context fields. [^unload]
- [AssemblyLoadContext Class](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.loader.assemblyloadcontext) — Microsoft, living. Rank 1. Backs: `isCollectible` and its default and cost; `Unload` throws `InvalidOperationException` when unloading is not allowed. [^alc-api]
- [AssemblyDependencyResolver Class](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.loader.assemblydependencyresolver) — Microsoft, living. Rank 1. Backs: resolves assemblies and native libraries from a component's dependencies. [^resolver]
- [Native AOT deployment](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/) — Microsoft, living. Rank 1. Backs: no dynamic loading under Native AOT. [^aot]

## Related
- `dotnet/metaprogramming/reflection-and-attributes.md` — creating and inspecting the loaded types.
- `dotnet/runtime/garbage-collection.md` — the collections that complete an unload.
- `dotnet/app-model/tracing-metrics-and-diagnostic-tools.md` — `dotnet-dump` and `gcroot` for finding what keeps a context alive.
- `dotnet/platform/projects-and-msbuild.md` — project references and MSBuild properties.
