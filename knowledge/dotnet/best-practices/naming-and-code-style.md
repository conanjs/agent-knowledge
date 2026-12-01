---
schema: knowledge-doc/v1
type: reference
topic: dotnet/best-practices
status: verified
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12), macOS 26.1 arm64", "C# 14", "the `dotnet new editorconfig` template and the IDE/CA naming and style rules as shipped in SDK 10.0.401", "ASP.NET Core 10.0.12 MVC for the Async-suffix check", "re-run 2026-12-02: SDK 10.0.404 (runtime 10.0.15) on macOS 26.1 arm64 and SDK 11.0.100 (runtime 11.0.0) on linux-arm64"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [dotnet, csharp, best-practices, naming, conventions, code-style, editorconfig, ide1006, analyzers, async-suffix]
ranked-sources: true
---

# C# best practices: naming and code style

## Summary
**TL;DR:** Eleven practices, `CS-N1` to `CS-N11`, for names and code style, with the rule that checks each one. Microsoft's conventions are PascalCase for types and public members, camelCase for parameters and locals, `I` for interfaces, `_` for private fields, `s_` and `t_` for static and thread-static fields, and `Async` for methods that return awaitables ✅[^identifier-names] ✅[^tap]. The SDK (software development kit)'s own `dotnet new editorconfig` template writes these naming rules, but all as suggestions, which a command-line build never shows ✅[^lab]. The template also writes `:suggestion` after its style options, and on SDK 10.0.401 that suffix silently overrode a later `dotnet_diagnostic.IDE0161.severity = warning`, in either order ✅[^lab]. Two names change behaviour, not only looks: `t == null` called a user-defined operator and returned `True` where `t is null` returned `False`, and ASP.NET Core MVC (Model-View-Controller)'s trimming of `Async` from action names made `CreatedAtAction(nameof(GetOrderAsync), …)` fail with HTTP (Hypertext Transfer Protocol) 500 ✅[^lab].
**Use this when:** you name types, members, fields, enums and projects, set up `.editorconfig` for a repository, wonder why a style rule never fails the build, or review code for consistent modern syntax.
**Not this doc:** how analyzers, severities, `EnforceCodeStyleInBuild` and `dotnet format --verify-no-changes` work → `dotnet/tooling/analyzers-and-code-quality.md`; public API (application programming interface) shape → `dotnet/best-practices/api-and-type-design.md`; doc comments → `code-documentation/`; nullable annotations → `dotnet/type-design/nullable-reference-types.md`.

## Scope
Eleven practices, `CS-N1` to `CS-N11`, checked on 2026-12-01 with the .NET 10 SDK (10.0.401, C# 14) on macOS 26.1 arm64 ✅[^lab]. The lab generated the template with `dotnet new editorconfig`, copied it into a `dotnet new classlib` project with one sample of each naming and style mistake, and built it four ways: default; `-p:EnforceCodeStyleInBuild=true` with the template as generated; the same with `dotnet_diagnostic.<id>.severity = warning` lines added; and with the template's `:suggestion` suffixes changed to `:warning`. A second project tested the precedence of the two severity forms with two lines in both orders. Naming rules from the CA (code analysis) set were checked with `-p:AnalysisMode=All`. No result depends on timing.

How to read the **Applies** column: `always` (the better form is as clear as the other: use it by default), `no gain` (popular advice the lab found makes no difference). In the **Check** column, `—` means that no analyzer or compiler rule finds the practice.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| PascalCase, camelCase | Every word capitalized (`OrderLine`), or every word but the first (`orderLine`) | Title Case versus a sentence that starts in lower case |
| Naming rule | An `.editorconfig` triple: which symbols, which naming style, which severity; reported as IDE1006 | A filing rule: which folders, which label format, how loudly to complain |
| Code-style option | An `.editorconfig` setting such as `csharp_style_namespace_declarations = file_scoped`, checked by an IDE (integrated development environment) rule | A house rule for how the shelves are arranged |
| Severity suffix | The `:suggestion`, `:warning` or `:error` after an option's value | The volume knob on the house rule |
| Suggestion | A severity the editor shows and a command-line build does not | A sticky note, not an alarm |

Already covered elsewhere, not repeated here: turning style rules on in builds and checking formatting in CI (`dotnet/tooling/analyzers-and-code-quality.md`, How it works 4–5 and its Worked example).

## Catalog
| Id | Situation in the code | Practice | Applies | Check | Evidence |
|---|---|---|---|---|---|
| `CS-N1` | `class orderService`, `interface Repository`, `getName()`, parameter `MaxItems`, project folder `lab` | PascalCase for types, namespaces, methods, properties, events and constants; camelCase for parameters and locals; `I` and `T` prefixes; acronyms of three or more letters as words | always | `IDE1006` (naming rules), `CA1715` | IDE1006 reported `Repository`, `orderService`, `getName` and `MaxItems` once escalated, plus `namespace lab;` from the lowercase project name ✅[^lab] |
| `CS-N2` | `private int Count;`, `private static int total;` | `_camelCase` for private and internal fields, `s_` for static, `t_` for thread-static | always | `IDE1006` | "Missing prefix: '_'" and "Missing prefix: 's_'" ✅[^lab] |
| `CS-N3` | `Task<Order> GetOrder()`; an MVC action `GetOrderAsync` used in `CreatedAtAction(nameof(…))` | `Async` suffix on methods that return awaitables; in MVC, keep the suffix in link generation working | always | a custom naming rule | MVC trimmed the suffix: HTTP 500, "No route matches the supplied values"; with `SuppressAsyncSuffixInActionNames = false`, 201 ✅[^lab] |
| `CS-N4` | `enum Colors` (not flags), `[Flags] enum Permission`, `enum StatusEnum` | Singular names for normal enums, plural for flags; no `Enum`/`Flags` suffix; no reserved suffixes | always | `CA1711`, off by default; `CA1714` and `CA1717` are documented but not shipped in the .NET SDK | CA1711 reported `Permission`; CA1714 and CA1717 reported nothing ✅[^lab], because the SDK does not ship them ✅[^shipped] |
| `CS-N5` | `namespace X { … }` blocks; unused `using` lines | File-scoped namespaces; `System` usings first; no unused usings | always | `IDE0161`, `IDE0005`; using order through `dotnet_sort_system_directives_first` and the formatter | IDE0005 appeared in the build only with `GenerateDocumentationFile=true` ✅[^lab] |
| `CS-N6` | `var x = GetThing();` where the type is not visible | `var` only when the right side shows the type; the explicit type otherwise | always | `IDE0007`, `IDE0008` | Microsoft's conventions ✅[^conventions]; the template prefers explicit types, silently ✅[^lab] |
| `CS-N7` | `if (x == null)` on a type that overloads `==` | `x is null` / `x is not null` | always | — | `t == null` was `True`, `t is null` was `False` for the same object ✅[^lab] |
| `CS-N8` | `var x = o as T; if (x != null)`, `new List<int>()`, `new int[] { 1, 2 }` | Pattern matching, collection expressions and target-typed `new` | always | `IDE0019`, `IDE0028`, `IDE0300`, `IDE0090` | IDE0019 and IDE0028 reported the samples once their options were set to `:warning` ✅[^lab] |
| `CS-N9` | A private field assigned only in its declaration or constructor | Mark it `readonly` | always | `IDE0044` | The template sets it to `:warning`, so it reported in the first enforced build ✅[^lab] |
| `CS-N10` | `dotnet_diagnostic.IDE0161.severity = warning` added to a file that already says `file_scoped:suggestion` | Change the severity suffix on the option itself (or drop it) | always | the build | With the `:suggestion` suffix present, 0 IDE0161 warnings in either order; without it, reported ✅[^lab]; IDE0028's `dotnet_diagnostic` line did win over its suffix ✅[^rerun] |
| `CS-N11` | Review comments asking for `string.Empty` instead of `""` | Either is fine; pick one for consistency | no gain | — | `ReferenceEquals("", string.Empty)` was `True` ✅[^lab] |

## Lookup notes
### `CS-N1` Capitalization follows the kind of symbol
**Seen in code as:** `class orderService`, `interface Repository`, `public string getName()`, `void Run(int MaxItems)`, `XMLReader`, a project created with `dotnet new classlib -o lab`.
**Prefer:** `OrderService`, `IRepository`, `GetName()`, `Run(int maxItems)`, `XmlReader`, `IOStream`, a project folder named `Lab.Orders`.
**Why:** C# uses PascalCase for type names, namespaces and public members, camelCase for parameters and locals, and starts interface names with `I` ✅[^identifier-names]. Acronyms of more than two letters are capitalized like words (`HtmlTag`), two-letter acronyms keep both capitals (`IOStream`) ✅[^capitalization]. A naming rule combines a symbol group, a naming style and a severity, and violations are reported as IDE1006 ✅[^naming-rules].
**Evidence:** with the template's naming rules raised to warnings (`dotnet_diagnostic.IDE1006.severity = warning`, which worked here because naming rules carry their severity in a separate key) and `EnforceCodeStyleInBuild=true`, IDE1006 reported "Missing prefix: 'I'" for `Repository`, upper-case violations for `orderService` and `getName`, "must begin with a lower case character" for the parameter `MaxItems`, and the template's own `Class1.cs`, whose `namespace lab;` came from the lowercase project folder name. Under `AnalysisMode=All`, CA1715 also asked to "Prefix interface name Repository with 'I'" ✅[^lab].
**Exceptions:** names fixed by an external contract (generated clients, interop structs), with a suppression and a reason.
**Check it:** `dotnet new editorconfig` writes the naming rules; raise their severity (or `IDE1006`) for builds.

### `CS-N2` Fields carry their scope in a prefix
**Seen in code as:** `private int Count;`, `private static int total;`, `[ThreadStatic] private static int counter;`.
**Prefer:** `private int _count;`, `private static int s_total;`, `[ThreadStatic] private static int t_counter;`, `private const int MaxRetries = 3;`.
**Why:** Microsoft's identifier conventions, taken from the .NET runtime team's style, start private and internal non-constant instance fields with `_`, private and internal static fields with `s_`, thread-static fields with `t_`, and use PascalCase for constants ✅[^identifier-names]. The page notes that `s_` is not the Visual Studio default nor part of the Framework Design Guidelines, but can be configured in `.editorconfig` ✅[^identifier-names].
**Evidence:** the SDK 10.0.401 template contains rules `private_fields_should_be__camelcase` and `private_static_fields_should_be_s_camelcase`, and no `t_` rule; IDE1006 reported "Missing prefix: '_'" for `Count` and "Missing prefix: 's_'" for `total` ✅[^lab].
**Exceptions:** a code base that already uses another consistent convention; consistency within the repository wins.
**Check it:** add a `t_` naming rule yourself if thread-static fields matter.

### `CS-N3` Methods that return awaitables end in `Async`, and MVC link generation knows it
**Seen in code as:** `public Task<Order> GetOrder(int id)`; an MVC controller action `GetOrderAsync` referenced by `CreatedAtAction(nameof(GetOrderAsync), …)` or `Url.Action(nameof(…))`.
**Prefer:**
```csharp
public Task<Order> GetOrderAsync(int id, CancellationToken ct);
// MVC: either keep the suffix in action names…
builder.Services.AddControllers(o => o.SuppressAsyncSuffixInActionNames = false);
// …or name the action without it: public async Task<ActionResult<Order>> GetOrder(int id)
```
**Why:** in the Task-based Asynchronous Pattern, asynchronous methods put `Async` after the operation name when they return an awaitable type ✅[^tap]. Since ASP.NET Core 3.0, MVC trims the `Async` suffix from action names by default, which affects routing and link generation ✅[^mvc-suffix].
**Evidence:** a controller with `GetOrderAsync` and a `POST` that returned `CreatedAtAction(nameof(GetOrderAsync), new { id = 7 }, 7)`: with default options the `POST` returned 500 and the log showed `System.InvalidOperationException: No route matches the supplied values.`; with `SuppressAsyncSuffixInActionNames = false` it returned 201 with `Location: http://127.0.0.1:…/orders/7` ✅[^lab].
**Exceptions:** methods whose asynchrony is already clear from their type or purpose (for example combinators such as `WhenAll`) ✅[^tap]; event handlers.
**Check it:** a naming rule can require it: the naming-rules page shows a rule for `async` methods ending with `Async` ✅[^naming-rules].

### `CS-N4` Enum names say whether values combine
**Seen in code as:** `enum Colors { Red, Green }`, `[Flags] enum Permission { … }`, `enum StatusEnum`, `[Flags] enum AccessFlags`.
**Prefer:** `enum Color { … }`, `[Flags] enum Permissions { … }`, `enum Status`.
**Why:** the Framework Design Guidelines use a singular name for an enum unless its values are bit fields, a plural name for a flags enum, and no `Enum`, `Flag` or `Flags` suffix ✅[^fdg-names].
**Evidence:** under `AnalysisMode=All`, CA1711 reported "Rename type name Permission so that it does not end in 'Permission'" (a suffix reserved for other base types), while CA1714 and CA1717 reported neither the singular flags enum `Permission` nor the plural ordinary enum `Colors` ✅[^lab]. They cannot: the .NET SDK does not ship these two rules, which are missing from the analyzers' list of shipped rules ✅[^shipped] and from the SDK's `analysislevel_10_all.globalconfig` and `analysislevel_11_all.globalconfig` ✅[^rerun], although Microsoft Learn documents them as off by default ✅[^ca1714] ✅[^ca1717]; their code is in Roslyn's separate Text.Analyzers, which lists both as unshipped ✅[^text-analyzers]. CA1711 is off by default in .NET 10 ✅[^ca1711]. A clean analyzer run does not prove the enum names are right.
**Exceptions:** enums generated from external schemas.
**Check it:** review enum declarations by hand; enable `CA1711` to catch reserved suffixes.

### `CS-N5` One file-scoped namespace, and only the usings in use
**Seen in code as:** `namespace Shop.Orders { … }` wrapping a whole file; `using System.Text;` that nothing uses.
**Prefer:** `namespace Shop.Orders;` at the top, `System` usings first (`dotnet_sort_system_directives_first = true` in the template ✅[^lab]), unused ones deleted.
**Why:** IDE0161 enforces file-scoped namespace declarations ✅[^ide0161]. IDE0005 removes unnecessary usings, and to run it on build the project must enable XML (Extensible Markup Language) documentation comments ✅[^ide0005].
**Evidence:** with `dotnet_diagnostic.IDE0005.severity = warning` and `EnforceCodeStyleInBuild=true`, the unused `using System.Text;` produced no warning; adding `-p:GenerateDocumentationFile=true` produced `Style.cs(1,1): warning IDE0005` ✅[^lab].
**Exceptions:** files that declare several namespaces (rare; usually split them).
**Check it:** IDE0161 and IDE0005 do not check the order of usings; `dotnet_sort_system_directives_first` is an option of the formatting rule IDE0055, which `dotnet format` applies ✅[^formatting]. Set `GenerateDocumentationFile` to `true` in `Directory.Build.props` when IDE0005 must hold in CI; it also turns on the doc-comment warnings described in `code-documentation/`.

### `CS-N6` `var` when the type is in plain sight
**Seen in code as:** `var result = Process(input);`, `var x = repo.Get(5);`.
**Prefer:** `var orders = new List<Order>();`, `var count = (int)value;`, `Order order = repo.Get(5);`.
**Why:** Microsoft's conventions use `var` when the type is obvious from the right side of the assignment, and not when it is not apparent, without assuming a method name makes it clear ✅[^conventions].
**Evidence:** the SDK 10.0.401 template sets `csharp_style_var_for_built_in_types`, `csharp_style_var_when_type_is_apparent` and `csharp_style_var_elsewhere` all to `false:silent`, so it prefers explicit types but never reports anything ✅[^lab]: set the options to your team's choice.
**Exceptions:** query and range variables of LINQ (language-integrated query), where the conventions use implicit typing ✅[^conventions]; anonymous types, which have no name to write.
**Check it:** `IDE0007` (use `var`) and `IDE0008` (use the explicit type) follow the three options.

### `CS-N7` Null checks use `is null`
**Seen in code as:** `if (token == null)`, `if (x != null)` on types from libraries that overload `==`.
**Prefer:** `if (token is null)`, `if (x is not null)`.
**Why:** when an expression is matched against `null` with `is`, the compiler guarantees that no user-overloaded `==` or `!=` operator runs ✅[^is-operator].
**Evidence:** a class whose `==` treated an empty token as equal to null: for the same non-null object, `t == null` returned `True`, `t is null` returned `False`, `ReferenceEquals(t, null)` returned `False` ✅[^lab]. IDE0041 concerns this choice ✅[^ide0041], but in the lab it did not report `o == null` on a variable of type `object`, even at warning ✅[^lab].
**Exceptions:** code that intends to use the type's own equality.
**Check it:** search for `== null` and `!= null` on types that define operators.

### `CS-N8` Modern syntax where it removes noise
**Seen in code as:** `var x = o as Order; if (x != null) { … }`, `List<int> list = new List<int>();`, `int[] a = new int[] { 1, 2 };`.
**Prefer:** `if (o is Order x) { … }`, `List<int> list = [];` or `List<int> list = new();`, `int[] a = [1, 2];`.
**Why:** IDE0019 replaces `as` plus a null check with pattern matching ✅[^ide0019]; IDE0028 prefers collection initializers or expressions ✅[^ide0028]. What a collection expression builds for each target type is in `dotnet/collections-and-linq/collections.md`.
**Evidence:** once the template's options were switched from `:suggestion` to `:warning`, IDE0019 reported the `as` sample and IDE0028 the `new List<int>()` line ✅[^lab]. IDE0028 did not need the switch: with the template's `:suggestion` options left as generated, its `dotnet_diagnostic.IDE0028.severity = warning` line already reported the same line ✅[^rerun].
**Exceptions:** code that must compile with an older C# version.
**Check it:** the options `csharp_style_pattern_matching_over_as_with_null_check` and `dotnet_style_prefer_collection_expression` (the template writes `when_types_loosely_match:suggestion` for the second).

### `CS-N9` Fields that never change are `readonly`
**Seen in code as:** `private int _limit = 10;` never assigned again; dependencies stored from a constructor in a mutable field.
**Prefer:** `private readonly int _limit = 10;`.
**Why:** IDE0044 adds the `readonly` modifier to fields that are assigned only in their declaration or constructor ✅[^ide0044]; the compiler then rejects later assignments.
**Evidence:** the template sets `dotnet_style_readonly_field = true:warning`, so the first build with `EnforceCodeStyleInBuild=true` reported IDE0044 for a static field that was never assigned ✅[^lab].
**Exceptions:** mutable structs such as `SpinLock` must not be `readonly` fields (`dotnet/best-practices/threads-and-synchronization.md`, `CS-T7`).
**Check it:** keep the template's `:warning` for this option.

### `CS-N10` Severities are raised on the option, where the template put them
**Seen in code as:** a repository `.editorconfig` generated by `dotnet new editorconfig`, followed by a block of `dotnet_diagnostic.IDE0xxx.severity = warning` lines that "do nothing" for some rules.
**Prefer:**
```ini
csharp_style_namespace_declarations = file_scoped:warning     # was file_scoped:suggestion
```
**Avoid:**
```ini
csharp_style_namespace_declarations = file_scoped:suggestion
dotnet_diagnostic.IDE0161.severity = warning                   # ignored on SDK 10.0.401
```
**Why:** code-style rules on build need `EnforceCodeStyleInBuild` plus a warning or error severity, set either with `dotnet_diagnostic.<id>.severity` or, from .NET 9, with the option's own severity suffix ✅[^ca-overview]; the docs do not say which wins when both are present.
**Evidence:** a two-line `.editorconfig` in a fresh project: option with `:suggestion` then `dotnet_diagnostic.IDE0161.severity = warning`: 0 warnings; the same two lines in the other order: 0 warnings; the option without a suffix plus the `dotnet_diagnostic` line: IDE0161 reported. In the full template the same happened to IDE0019; naming rules, whose severity is a separate key, were raised by `dotnet_diagnostic.IDE1006.severity` ✅[^lab]. IDE0028 behaved the other way: with `:suggestion` on both of its options (`dotnet_style_collection_initializer` and `dotnet_style_prefer_collection_expression`), `dotnet_diagnostic.IDE0028.severity = warning` raised it to a warning in either order on SDK 10.0.404, and also on 11.0.100, while IDE0161 and IDE0019 stayed silent in the same file ✅[^rerun]. Which form wins therefore depends on the rule.
**Exceptions:** options written without a suffix, where the `dotnet_diagnostic` line works; and rules such as IDE0028, whose `dotnet_diagnostic` line won over the suffix in the re-run.
**Check it:** after editing `.editorconfig`, build with `--no-incremental` and `-p:EnforceCodeStyleInBuild=true` and confirm the warning appears.

### `CS-N11` `string.Empty` versus `""` is a matter of taste
**Seen in code as:** review comments or rules requiring one form "for performance".
**Prefer:** whichever the team picked; be consistent.
**Why:** both refer to the empty string; the choice changes no behaviour.
**Evidence:** `ReferenceEquals("", string.Empty)` printed `True` on .NET 10.0.12 ✅[^lab].
**Exceptions:** places that need a compile-time constant: `const string A = string.Empty;` failed with CS0133, `[Obsolete(string.Empty)]` with CS0182 and a default parameter value `= string.Empty` with CS1736, while `""` works in all three ✅[^lab].
**Check it:** none needed.

## Takeaways
- Generate `.editorconfig` with `dotnet new editorconfig`, then raise the naming rules and the options you care about from `suggestion` to `warning`: as generated, a command-line build reports none of them ✅[^lab]. [rule-candidate]
- Raise an option's severity by editing its own `:suggestion` suffix: with the suffix present, a `dotnet_diagnostic` line was ignored for IDE0161 and IDE0019 but honoured for IDE0028, so only the suffix edit worked for every rule tested ✅[^lab] ✅[^rerun]. [rule-candidate]
- Name methods that return awaitables with `Async`, and in MVC either keep the suffix in action names or drop it from those actions. [rule-candidate]
- Use `is null`: it cannot be redirected by an overloaded `==` ✅[^is-operator]. [rule-candidate]
- Set `GenerateDocumentationFile` when IDE0005 (unused usings) must hold in CI ✅[^ide0005].

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64) where every behaviour marked with this note ran on 2026-12-01: `dotnet new editorconfig` (389 lines), a `dotnet new classlib` style sample built four ways, a two-line precedence project, `AnalysisMode=All` for the CA naming rules, and the file-based apps `isnull.cs`, `emptyconst.cs` and `asyncsuffix.cs` (web SDK, controllers on `127.0.0.1:0`); outputs are quoted in each note. [^lab]
- `dotnet/lab-setup.md` — review re-run on 2026-12-02, on .NET SDK 10.0.404 (runtime 10.0.15, macOS 26.1 arm64, Apple M2, outbound network blocked) and, where stated, on SDK 11.0.100 (runtime 11.0.0, linux-arm64, in the `mcr.microsoft.com/dotnet/sdk:11.0` container with `--network none`): (1) a fresh `dotnet new classlib` built with `dotnet build --no-incremental -p:EnforceCodeStyleInBuild=true` and an `.editorconfig` holding `dotnet_style_collection_initializer = true:suggestion`, `dotnet_style_prefer_collection_expression = when_types_loosely_match:suggestion`, `csharp_style_pattern_matching_over_as_with_null_check = true:suggestion`, `csharp_style_namespace_declarations = file_scoped:suggestion` and a `dotnet_diagnostic.<id>.severity = warning` line for IDE0028, IDE0019 and IDE0161, in both orders on SDK 10.0.404 and in one order on SDK 11.0.100: IDE0028 reported each time, IDE0019 and IDE0161 never; the two-line IDE0161 project gave 0, 0 and 2 warnings on SDK 10.0.404, as in the first lab; (2) on SDK 10.0.404, the style sample with the unchanged template plus the `dotnet_diagnostic` lines: IDE0028, IDE0044 and the IDE1006 messages reported, IDE0019 and IDE0161 not; (3) a search of the SDK's `analyzers/build/config/analysislevel_10_all.globalconfig` (SDK 10.0.404) and `analysislevel_11_all.globalconfig` (SDK 11.0.100), which list every shipped rule: entries for CA1711 and CA1715, none for CA1714 or CA1717. [^rerun]
- [C# identifier naming rules and conventions](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/coding-style/identifier-names) — Microsoft, living. Rank 1. Backs: PascalCase and camelCase use, `I` prefix, `_`, `s_` and `t_` prefixes, PascalCase constants, the note on `s_`. [^identifier-names]
- [Common C# code conventions](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/coding-style/coding-conventions) — Microsoft, living. Rank 1. Backs: when to use `var`; implicit typing in LINQ queries. [^conventions]
- [Capitalization Conventions](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/capitalization-conventions) — Microsoft, living. Rank 1. Backs: acronyms in PascalCase (`HtmlTag`, `IOStream`). [^capitalization]
- [Names of Classes, Structs, and Interfaces](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/names-of-classes-structs-and-interfaces) — Microsoft, living. Rank 1. Backs: singular and plural enum names; no `Enum`, `Flag` or `Flags` suffixes. [^fdg-names]
- [Task-based asynchronous pattern (TAP)](https://learn.microsoft.com/en-us/dotnet/standard/asynchronous-programming-patterns/task-based-asynchronous-pattern-tap) — Microsoft, living. Rank 1. Backs: the `Async` suffix and its exception for task combinators. [^tap]
- [Breaking changes in .NET Core 3.0: MVC Async suffix trimmed from controller action names](https://learn.microsoft.com/en-us/dotnet/core/compatibility/3.0#mvc-async-suffix-trimmed-from-controller-action-names) — Microsoft, living. Rank 1. Backs: MVC trims `Async` from action names by default, affecting routing and link generation. [^mvc-suffix]
- [Code-style naming rules](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/naming-rules) — Microsoft, living. Rank 1. Backs: symbol group, naming style and severity; IDE1006; `required_modifiers` including `async` and a rule for `Async` method names. [^naming-rules]
- [Namespace declaration preferences (IDE0160 and IDE0161)](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/ide0160-ide0161) — Microsoft, living. Rank 1. Backs: file-scoped namespace rule. [^ide0161]
- [Remove unnecessary using directives (IDE0005)](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/ide0005) — Microsoft, living. Rank 1. Backs: XML documentation comments must be enabled to run the rule on build. [^ide0005]
- [.NET formatting options](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/dotnet-formatting-options) — Microsoft, living. Rank 1. Backs: `dotnet_sort_system_directives_first` is an option of IDE0055. [^formatting]
- [is operator (C# reference)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/is) — Microsoft, living. Rank 1. Backs: no user-overloaded `==` or `!=` runs when matching against `null`. [^is-operator]
- [IDE0041: Use 'is null' check](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/ide0041) — Microsoft, living. Rank 1. Backs: the rule concerns pattern-matching null checks versus `==` and `ReferenceEquals`. [^ide0041]
- [IDE0019: Use pattern matching to avoid 'as' followed by a 'null' check](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/ide0019) — Microsoft, living. Rank 1. Backs: the rule. [^ide0019]
- [IDE0028: Use collection initializers or expressions](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/ide0028) — Microsoft, living. Rank 1. Backs: the rule. [^ide0028]
- [IDE0044: Add readonly modifier](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/ide0044) — Microsoft, living. Rank 1. Backs: the rule. [^ide0044]
- [Code analysis in .NET](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/overview) — Microsoft, living. Rank 1. Backs: `EnforceCodeStyleInBuild` plus a severity; the option severity format respected on build from .NET 9. [^ca-overview]
- [AnalyzerReleases.Shipped.md (Microsoft.CodeAnalysis.NetAnalyzers)](https://github.com/dotnet/sdk/blob/main/src/Microsoft.CodeAnalysis.NetAnalyzers/src/Microsoft.CodeAnalysis.NetAnalyzers/AnalyzerReleases.Shipped.md) — .NET team, living. Rank 1. Backs: Catalog and Lookup notes `CS-N4` (the shipped rules list CA1711 but no CA1714 or CA1717 row). [^shipped]
- [AnalyzerReleases.Unshipped.md (Text.Analyzers)](https://github.com/dotnet/roslyn/blob/main/src/RoslynAnalyzers/Text.Analyzers/Core/AnalyzerReleases.Unshipped.md) — .NET team, living. Rank 1. Backs: Lookup notes `CS-N4` (CA1714 and CA1717 listed under new, unshipped rules, both `Disabled`). [^text-analyzers]
- [CA1711: Identifiers should not have incorrect suffix](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1711) — Microsoft, living. Rank 1. Backs: not enabled by default in .NET 10. [^ca1711]
- [CA1714: Flags enums should have plural names](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1714) — Microsoft, living. Rank 1. Backs: not enabled by default in .NET 10. [^ca1714]
- [CA1717: Only FlagsAttribute enums should have plural names](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1717) — Microsoft, living. Rank 1. Backs: not enabled by default in .NET 10. [^ca1717]

## Related
- `dotnet/tooling/analyzers-and-code-quality.md` — how severities and `EnforceCodeStyleInBuild` work.
- `dotnet/best-practices/api-and-type-design.md` — the shape of public APIs.
- `code-documentation/` — XML doc comments, which `GenerateDocumentationFile` also checks.
- `dotnet/best-practices/testing.md` — test method names, which use underscores by convention.
