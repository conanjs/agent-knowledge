---
schema: knowledge-doc/v1
type: reference
topic: dotnet/best-practices
status: verified
applies-to: [".NET 10 (runtime 10.0.12, SDK 10.0.401), macOS 26.1 arm64", "C# 14", "code analysis rules as shipped in SDK 10.0.401 (AnalysisLevel 10.0)", "Microsoft.Extensions.Logging console provider from the ASP.NET Core 10.0.12 shared framework"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [dotnet, csharp, best-practices, exceptions, error-handling, analyzers, logging, debug-assert, serialization]
ranked-sources: true
---

# C# best practices: exceptions and errors

## Summary
**TL;DR:** Seven practices, `CS-E1` to `CS-E7`, for throwing, catching and reporting exceptions, beyond what the exceptions concept doc covers. A default .NET 10 build of a class full of exception mistakes reported only `SYSLIB0051` (a legacy serialization constructor); with `AnalysisMode=All` it also reported CA2201, CA2208, CA1031, CA2219, CA1032, CA1064 and CA1065 ✅[^lab]. In the lab a `GetHashCode` that threw surfaced from inside `Dictionary.Add` ✅[^lab], `LogError(ex.Message)` printed one line while `LogError(ex, …)` printed the type, the inner exception and both stack traces ✅[^lab], and a failed `Debug.Assert` terminated a Debug build with exit code 134 while a Release build never even evaluated its argument ✅[^lab].
**Use this when:** you decide which exception to throw, write a `catch`, define an exception type, implement equality or `ToString`, log a failure, or set up analyzers for error handling.
**Not this doc:** how dispatch works, `throw;` versus `throw ex;`, `when` filters, `finally`, `Try…` methods and their measured cost, throw helpers and `[CallerArgumentExpression]`, predefined versus reserved types, custom-exception naming and constructors, wrapping with an inner exception, unhandled exceptions and stack overflow → `dotnet/errors-and-resources/exceptions.md`; a crash in a `BackgroundService` → `dotnet/app-model/host-configuration-options-and-logging.md`; problem details in ASP.NET Core → `dotnet/app-model/aspnet-core-pipeline.md`; error design across languages (handling an error once, result types) → `error-handling/`.

## Scope
Seven practices, `CS-E1` to `CS-E7`, checked on 2026-12-01 with the .NET 10 SDK (10.0.401, runtime 10.0.12, C# 14) on macOS 26.1 arm64 ✅[^lab]. The analyzer results come from one `dotnet new classlib` project with a sample of each mistake, built once with default settings and once with `-p:AnalysisMode=All`; each rule's default state was read on its rule page. The behaviours come from file-based apps, in Debug and Release where the build matters. No result depends on timing.

How to read the **Applies** column: `always` (the better form is as clear as the other: use it by default). In the **Check** column, `—` means that no analyzer or compiler rule finds the practice.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Reserved exception type | A type the runtime throws itself and code should not, such as `NullReferenceException` | A fire alarm that only the building may trigger |
| Boundary | The place where a unit of work starts and its failure can be handled: a request, a message, a job iteration, `Main` | The front desk that hears every complaint |
| Unexpected location | A member callers assume never throws: `GetHashCode`, `Equals`, `ToString`, operators, `Dispose` | A light switch that sometimes gives an electric shock |
| Assertion | A check of an assumption that is true unless the program has a bug | "This drawer is never empty" written on the drawer |

Already covered elsewhere, not repeated here: the rules in `dotnet/errors-and-resources/exceptions.md` (rethrow, filters, `finally`, `Try…` methods, throw helpers, predefined and reserved types, custom-exception constructors, wrapping); the `BackgroundService` crash behaviour in `dotnet/app-model/host-configuration-options-and-logging.md`.

## Catalog
| Id | Situation in the code | Practice | Applies | Check | Evidence |
|---|---|---|---|---|---|
| `CS-E1` | `throw new Exception("…")`, `ApplicationException`, `NullReferenceException` thrown by hand | Throw the most specific type that names the failure; never the general or runtime-reserved ones | always | `CA2201`, off by default | With `AnalysisMode=All`, CA2201 reported all three; the default build none ✅[^lab] |
| `CS-E2` | `new ArgumentException(nameof(x), "message")`, `paramName` that is not a parameter | Message first, `nameof(parameter)` second, or a throw helper | always | `CA2208`, an IDE (integrated development environment) suggestion by default | CA2208 reported both swapped calls under `AnalysisMode=All` ✅[^lab] |
| `CS-E3` | `catch (Exception)` in the middle of a call chain, returning a default value | Catch `Exception` only at a boundary that owns the unit of work; log once there and let cancellation through | always | `CA1031`, off by default | CA1031 reported the swallowing method ✅[^lab] |
| `CS-E4` | A custom exception with `[Serializable]`, a `(SerializationInfo, StreamingContext)` constructor, or `internal` | Drop the serialization constructor on .NET 8 and later; make exception types that escape the assembly public, with the standard constructors | always | `SYSLIB0051` (warning), `CA1032`, `CA1064` (off) | The default build reported only SYSLIB0051 ✅[^lab] |
| `CS-E5` | `GetHashCode`, `Equals`, `ToString`, an equality operator, an implicit conversion or `Dispose` that can throw | Make them total: return a value for every input; validate when the object is built | always | `CA1065`, off by default | A throwing `GetHashCode` surfaced from `Dictionary.Add`; a throwing `ToString` from interpolation and `string.Join` ✅[^lab] |
| `CS-E6` | `logger.LogError(ex.Message)` or `$"…{ex}"` in a log call | Pass the exception object as the `exception` argument of the log call | always | — | The message-only call printed 1 line; the exception overload printed type, inner exception and stacks ✅[^lab] |
| `CS-E7` | `Debug.Assert(SaveChanges() > 0)`; asserts used to validate input | `Debug.Assert` only for side-effect-free checks of internal invariants; exceptions for everything callers can cause | always | — | Release: the argument was evaluated 0 times; Debug: a failed assert ended the process, exit code 134 ✅[^lab] |

## Lookup notes
### `CS-E1` The exception type names the failure
**Seen in code as:** `throw new Exception("Order not found")`, `throw new ApplicationException(…)`, `throw new NullReferenceException()`.
**Prefer:**

| What went wrong | Throw | Helper on .NET 10 |
|---|---|---|
| A required argument is null | `ArgumentNullException` | `ArgumentNullException.ThrowIfNull(x)` |
| A string argument is empty or blank | `ArgumentException` (`ArgumentNullException` when it is null) | `ArgumentException.ThrowIfNullOrEmpty(s)`, `ThrowIfNullOrWhiteSpace(s)` |
| A number argument is out of range | `ArgumentOutOfRangeException` | `ArgumentOutOfRangeException.ThrowIfNegative(n)`, `ThrowIfZero`, `ThrowIfGreaterThan(n, max)` |
| The object is in the wrong state for the call | `InvalidOperationException` | — |
| The object was disposed | `ObjectDisposedException` | `ObjectDisposedException.ThrowIf(_disposed, this)` |
| The operation is not supported by design (read-only collection) | `NotSupportedException` | — |
| The code is not written yet | `NotImplementedException`, never shipped | — |
| A domain rule failed and callers handle it specially | A custom exception (`CS-E4`) | — |

**Why:** CA2201 flags types that are too general to tell the caller what happened, such as `Exception`, `SystemException` and `ApplicationException`, and types reserved for the runtime, such as `NullReferenceException` ✅[^ca2201]. The predefined types and the reserved list are explained in `dotnet/errors-and-resources/exceptions.md`, How it works 9.
**Evidence:** the lab class threw `Exception`, `NullReferenceException` and `ApplicationException`; under `AnalysisMode=All` CA2201 reported "Exception type System.Exception is not sufficiently specific", "…System.NullReferenceException is reserved by the runtime" and the same for `ApplicationException`; the default build reported none. Every helper in the table compiled and ran on .NET 10.0.12: `ThrowIfNullOrEmpty` and `ThrowIfNullOrWhiteSpace` threw `ArgumentNullException` for `null` and `ArgumentException` for `""`, and `ThrowIfNegative(n)` produced the message "n ('-1') must be a non-negative value. (Parameter 'n')" ✅[^lab].
**Exceptions:** none for shipped code.
**Check it:** `CA2201` is not enabled by default in .NET 10 ✅[^ca2201]; add `dotnet_diagnostic.CA2201.severity = warning`.

### `CS-E2` Argument exceptions get the message and the parameter name in the right order
**Seen in code as:** `throw new ArgumentException(nameof(name), "Name must not be empty.")` (swapped), `new ArgumentOutOfRangeException("length", …)` where `length` is not a parameter.
**Prefer:**
```csharp
ArgumentException.ThrowIfNullOrEmpty(name);                                   // name filled in for you
throw new ArgumentException("Name must not be longer than 10 characters.", nameof(name));
```
**Why:** the constructors disagree on order: `ArgumentException(message, paramName)` takes the message first ✅[^argex-ctor], `ArgumentOutOfRangeException(paramName, message)` the name first ✅[^aoore-ctor]. CA2208 expects every argument exception thrown from a method with parameters to receive a `paramName` that matches one of them ✅[^ca2208].
**Evidence:** CA2208 reported "passes parameter name 'name' as the message argument" and "passes 'length' as the paramName argument" for the two lab calls under `AnalysisMode=All` ✅[^lab].
**Exceptions:** none.
**Check it:** `CA2208` is enabled as a suggestion in .NET 10 ✅[^ca2208], so it shows in the IDE only; set its severity to `warning` for builds.

### `CS-E3` `catch (Exception)` lives at a boundary
**Seen in code as:** `try { return Parse(x); } catch (Exception) { return -1; }` deep inside a library or service layer.
**Prefer:**
```csharp
// Boundary: one queue message is one unit of work.
try { await HandleAsync(message, ct); }
catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)   // a timeout's OCE is a failure too
{
    _log.LogError(ex, "Message {MessageId} failed", message.Id);
    await DeadLetterAsync(message, ct);
}
```
**Avoid:** a general `catch` that hides the error from the caller and returns a made-up value.
**Why:** a general `catch` handles failures it cannot understand, which hides bugs; CA1031 flags it and suggests catching a specific type or rethrowing ✅[^ca1031]. At a boundary the code can do the one thing that is always right: record the failure and fail or retry that unit of work. Handling an error once instead of at every layer is the subject of `error-handling/handle-errors-once.md`.
**Evidence:** CA1031 reported "Modify 'Swallow' to catch a more specific allowed exception type, or rethrow the exception" under `AnalysisMode=All`; the default build did not ✅[^lab].
**Exceptions:** plug-in and callback hosts that must survive any failure of foreign code, with logging.
**Check it:** `CA1031` is not enabled by default in .NET 10 ✅[^ca1031]; enable it and suppress it, with a reason, at real boundaries.

### `CS-E4` Custom exceptions drop legacy serialization
**Seen in code as:** a custom exception copied from an old template, with `[Serializable]` and `protected X(SerializationInfo info, StreamingContext context) : base(info, context)`, or an `internal` exception type thrown out of a public API (application programming interface).
**Prefer:**
```csharp
public sealed class OrderRejectedException : Exception
{
    public OrderRejectedException() { }
    public OrderRejectedException(string message) : base(message) { }
    public OrderRejectedException(string message, Exception inner) : base(message, inner) { }
}
```
**Why:** the legacy serialization support APIs are obsolete from .NET 8, and calling them produces warning SYSLIB0051 ✅[^syslib0051]. An exception that crosses an API boundary should be public, so callers can catch it by type ✅[^ca1064], and should have the standard constructors ✅[^ca1032].
**Evidence:** for a custom exception with `[Serializable]` and a constructor calling `base(info, context)`, the default build reported only `SYSLIB0051` (on the base call); `AnalysisMode=All` added CA1032 for the missing constructors, and CA1064 for an `internal` exception type ✅[^lab].
**Exceptions:** code that still targets .NET Framework and really serializes exceptions across application domains; and `internal` exception types that are always caught inside the assembly, where CA1064 may be suppressed ✅[^ca1064].
**Check it:** SYSLIB0051 appears in a default build; enable `CA1032` and `CA1064`, both off by default in .NET 10 ✅[^ca1032] ✅[^ca1064].

### `CS-E5` Equality, hashing and `ToString` never throw
**Seen in code as:** `GetHashCode` that throws for an "invalid" state, `ToString() => throw new NotImplementedException()`, an `==` operator that dereferences a null argument, a `Dispose` that throws when called twice.
**Prefer:** validate in the constructor so every instance is valid, and make these members return a value for every instance: `ToString` returns a short description, `Equals(null)` returns `false`, a second `Dispose` does nothing.
**Why:** callers, collections, string formatting and debuggers call these members without expecting exceptions; CA1065 lists the members that should not raise them, among them equality operators and implicit cast operators, not operators in general ✅[^ca1065].
**Evidence:** a key whose `GetHashCode` threw made `Dictionary<Key,int>.Add` fail with `InvalidOperationException` thrown from `Key.GetHashCode`; a `ToString` that threw made both `$"key is {k}"` and `string.Join(",", list)` fail with `NotImplementedException`; CA1065 reported both members under `AnalysisMode=All` ✅[^lab]. The related rule for `finally` blocks (CA2219) also fired; why a throw in `finally` loses the original exception is in the exceptions doc.
**Exceptions:** none.
**Check it:** `CA1065` is not enabled by default in .NET 10 ✅[^ca1065]; `CA2219` is a suggestion ✅[^ca2219].

### `CS-E6` The log call carries the exception object
**Seen in code as:** `_log.LogError(ex.Message)`, `_log.LogError($"Failed: {ex}")`, `Console.WriteLine(ex.Message)` in a service.
**Prefer:**
```csharp
catch (Exception ex)
{
    _log.LogError(ex, "Loading order {OrderId} failed", orderId);
    throw;
}
```
**Why:** the logger methods have overloads that take the exception as a separate parameter, and providers decide how to write it ✅[^logging]. A message string from `ex.Message` has no type, no stack trace and no inner exception. Interpolating `ex` is a different failure: `Exception.ToString` includes the class name, the message, the inner exception and the stack trace ✅[^ex-tostring], so the text is complete, but the provider no longer receives the exception as a separate value, and every message differs, which defeats the constant message template that `dotnet/app-model/host-configuration-options-and-logging.md` asks for.
**Evidence:** an `InvalidOperationException` wrapping a `FormatException`, logged through the simple console provider: `LogError(ex.Message)` printed one line, "Order 42 could not be loaded."; `LogError(ex, "Loading order {OrderId} failed", 42)` printed the message, `System.InvalidOperationException`, the inner `System.FormatException` and both stack traces with file and line numbers ✅[^lab].
**Exceptions:** expected, handled outcomes that are not errors, which should not be logged as exceptions at all.
**Check it:** search log calls for `.Message` and for `{ex}` inside a template.

### `CS-E7` `Debug.Assert` checks internal invariants only
**Seen in code as:** `Debug.Assert(repository.Save(order))`, `Debug.Assert(input != null)` on a public method.
**Prefer:**
```csharp
public void Apply(Order order)
{
    ArgumentNullException.ThrowIfNull(order);           // callers can cause this: always checked
    var total = Sum(order.Lines);
    Debug.Assert(total >= 0, "Sum of non-negative lines cannot be negative");   // a bug if false
}
```
**Why:** `Debug` methods carry `[Conditional("DEBUG")]`, so compilers drop calls to them, arguments included, unless `DEBUG` is defined ✅[^debug]; a Release build therefore neither checks the condition nor runs any side effect inside it.
**Evidence:** `Debug.Assert(Check(), …)` evaluated `Check()` once in a Debug build and 0 times in a Release build. `Debug.Assert(false, "invariant broken")` printed "Process terminated. Assertion failed. invariant broken" with a stack trace and ended the Debug process with exit code 134; the Release build printed the next line and exited with 0 ✅[^lab].
**Exceptions:** none: input that callers control is validated with exceptions in every build.
**Check it:** search `Debug.Assert(` for calls with side effects or for checks of public input.

## Takeaways
- Name the failure with a specific exception type, and turn on CA2201, CA2208, CA1031, CA1065, CA1032 and CA1064: a default .NET 10 build reports none of them ✅[^lab]. [rule-candidate]
- Catch `Exception` only at the boundary of a unit of work, log it once with the exception object, and let through only the cancellation of that unit's own token. [rule-candidate]
- Delete legacy serialization constructors from custom exceptions on .NET 8 and later (SYSLIB0051).
- Keep `GetHashCode`, `Equals`, `ToString`, equality operators, implicit conversions and `Dispose` free of exceptions; arithmetic and explicit conversions may still throw. [rule-candidate]
- Use `Debug.Assert` only for side-effect-free invariants: calls are compiled out unless `DEBUG` is defined, as in the default Release configuration ✅[^debug], and in the lab's Debug build on macOS a failed assert ended the process with exit code 134 ✅[^lab].

## Verification status
- Verified: 42 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- `dotnet/lab-setup.md` — the .NET SDK 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, Apple M2, 8 cores) where every behaviour marked with this note ran on 2026-12-01: a `dotnet new classlib` project with one sample per mistake (default build and `-p:AnalysisMode=All`), and the file-based apps `logging.cs` (web SDK, simple console logger) and `unexpected.cs` (Debug and Release); outputs are quoted in each note. [^lab]
- [Exception.ToString Method](https://learn.microsoft.com/en-us/dotnet/api/system.exception.tostring) — Microsoft, living. Rank 1. Backs: the default `ToString` includes the class name, message, inner exception and stack trace. [^ex-tostring]
- [CA2201: Do not raise reserved exception types](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2201) — Microsoft, living. Rank 1. Backs: general and reserved types; not enabled by default in .NET 10. [^ca2201]
- [CA2208: Instantiate argument exceptions correctly](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2208) — Microsoft, living. Rank 1. Backs: message and `paramName` checks; a suggestion by default in .NET 10. [^ca2208]
- [ArgumentException Constructor](https://learn.microsoft.com/en-us/dotnet/api/system.argumentexception.-ctor) — Microsoft, living. Rank 1. Backs: `(message, paramName)` order. [^argex-ctor]
- [ArgumentOutOfRangeException Constructor](https://learn.microsoft.com/en-us/dotnet/api/system.argumentoutofrangeexception.-ctor) — Microsoft, living. Rank 1. Backs: `(paramName, message)` order. [^aoore-ctor]
- [CA1031: Do not catch general exception types](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1031) — Microsoft, living. Rank 1. Backs: the rule and its fix; not enabled by default in .NET 10. [^ca1031]
- [SYSLIB0051: Legacy serialization support APIs are obsolete](https://learn.microsoft.com/en-us/dotnet/fundamentals/syslib-diagnostics/syslib0051) — Microsoft, living. Rank 1. Backs: obsolete from .NET 8; warning SYSLIB0051. [^syslib0051]
- [CA1032: Implement standard exception constructors](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1032) — Microsoft, living. Rank 1. Backs: the standard constructors; not enabled by default in .NET 10. [^ca1032]
- [CA1064: Exceptions should be public](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1064) — Microsoft, living. Rank 1. Backs: public exception types; not enabled by default in .NET 10. [^ca1064]
- [CA1065: Do not raise exceptions in unexpected locations](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1065) — Microsoft, living. Rank 1. Backs: the members that should not throw; not enabled by default in .NET 10. [^ca1065]
- [CA2219: Do not raise exceptions in exception clauses](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2219) — Microsoft, living. Rank 1. Backs: a suggestion by default in .NET 10. [^ca2219]
- [Logging in C#](https://learn.microsoft.com/en-us/dotnet/core/extensions/logging/overview) — Microsoft, living. Rank 1. Backs: logger overloads that take an exception; exception logging is provider-specific. [^logging]
- [Debug Class](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.debug) — Microsoft, living. Rank 1. Backs: `ConditionalAttribute` on `Debug` methods; calls ignored unless `DEBUG` is defined. [^debug]

## Related
- `dotnet/errors-and-resources/exceptions.md` — the mechanism of throwing and catching.
- `dotnet/app-model/host-configuration-options-and-logging.md` — logging templates and `BackgroundService` failures.
- `dotnet/tooling/analyzers-and-code-quality.md` — enabling rules and severities.
- `error-handling/handle-errors-once.md` and `error-handling/result-type.md` — error design across languages.
- `dotnet/best-practices/api-and-type-design.md` — the rest of the public API surface.
