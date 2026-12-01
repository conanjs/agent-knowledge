---
schema: topic-index/v1
kind: subtopic
topic: dotnet/best-practices
last-updated: 2026-12-02
---

# C# best practices

Practices for writing C# on .NET 10, in small catalogs. Each practice names the situation in the code, what to prefer, when it matters, the analyzer or compiler check that finds it with its default state (or `—` when none does, and the gaps the lab found), and its evidence: a lab run, or a statement from authoritative documentation (Microsoft, xUnit.net, OWASP (Open Worldwide Application Security Project)). The mechanisms behind the practices live in the other `dotnet/` subtopics, which these catalogs link to instead of repeating. Not covered: UI (user interface) frameworks, Entity Framework Core, and doc-comment conventions (see `code-documentation/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [testing.md](testing.md) | reference | Ten practices (`CS-Q`): three-part test names, one Act and no logic, helpers over shared setup, `FakeTimeProvider` (2 ms instead of real waits), awaited async assertions (xUnit2021), no `async void` tests (xUnit1049), the test cancellation token (xUnit1051), `InternalsVisibleTo`, seeded random data, `WebApplicationFactory` | verified |
| [secure-coding.md](secure-coding.md) | reference | Thirteen practices (`CS-S`): secure randomness, constant-time comparison, PBKDF2 (SYSLIB0060 on .NET 10), `BinaryFormatter` removal, SQL (Structured Query Language) parameters, path and zip-slip checks, XML (Extensible Markup Language) external entities, TLS (Transport Layer Security) defaults, process argument lists, `AesGcm`, `SecureString`, and which security analyzers report what (nine of twelve, all off by default) | verified |
| [performance-strings-and-collections.md](performance-strings-and-collections.md) | reference | Fifteen practices (`CS-P`) measured twice with BenchmarkDotNet: case-insensitive comparison, `StartsWith`, `StringBuilder` (191 MB versus 87 KB), `CompositeFormat`, hex and hashing helpers, one-lookup dictionary updates, `HashSet` and `Queue`, constant arrays; and four rewrites that measured no gain (`Contains(char)`, `Count`/`Any()` on lists, `MinBy`, CA1859) | verified |
| [naming-and-code-style.md](naming-and-code-style.md) | reference | Eleven practices (`CS-N`): capitalization, field prefixes, the `Async` suffix and MVC (Model-View-Controller)'s trimming of it, enum names, file-scoped namespaces and IDE0005, `var`, `is null`, modern syntax, `readonly` fields, why `dotnet_diagnostic` lines did not override some of the template's `:suggestion` options, `string.Empty` | verified |
| [api-and-type-design.md](api-and-type-design.md) | reference | Eleven practices (`CS-D`) from the Framework Design Guidelines: no null collections, collection and array members, properties versus methods, enums and their validation, overload order, private fields (a field-to-property change broke a compiled caller), static classes, marker interfaces, `[Obsolete]` with a diagnostic ID, package validation (`CP0002`) | verified |
| [exceptions-and-errors.md](exceptions-and-errors.md) | reference | Seven practices (`CS-E`): the exception type that names the failure, argument-exception arguments, `catch (Exception)` only at boundaries, custom exceptions without legacy serialization (SYSLIB0051), members that must not throw, logging the exception object, `Debug.Assert` in Debug and Release; which analyzers report each in a default build | verified |
| [async-and-tasks.md](async-and-tasks.md) | reference | Nine practices (`CS-A`): `await` instead of `ContinueWith`, when eliding `await` breaks, disposing registrations on long-lived tokens (15.3–27.5 MB per 100,000 leaked), async initialization that recovers from faults, async lambdas passed as `Action`, `Progress<T>` without a context, synchronous `Task` implementations, `ConfigureAwait` on `await using`, the async analyzers and their defaults | verified |
| [threads-and-synchronization.md](threads-and-synchronization.md) | reference | Thirteen practices (`CS-T`): choosing the primitive by job, immutable snapshots (11.8× the reads of a `lock`), `ReaderWriterLockSlim` versus `lock`, condition waits, counted signals, slim and named types, `SpinLock`, `[ThreadStatic]`, shared collections and `Random`, `Parallel` locals, async gates, rate limiters, once-only flags | verified |

## References
- [C# guide](https://learn.microsoft.com/en-us/dotnet/csharp/) — Microsoft, living. Backs: subtopic scope.
- [Framework design guidelines](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/) — Microsoft, living. Backs: subtopic scope (the API (application programming interface) design catalog).
- [Code analysis in .NET](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/overview) — Microsoft, living. Backs: subtopic scope (the analyzers each practice names).

## Related
- `dotnet/learning-path.md` — where the language and runtime are taught, before these practices.
- `dotnet/tooling/analyzers-and-code-quality.md` — how to turn the named analyzers on and make them fail a build.
- `javascript/best-practices/` — the same kind of catalogs for JavaScript and TypeScript.
