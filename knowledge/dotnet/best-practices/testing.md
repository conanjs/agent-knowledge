---
schema: knowledge-doc/v1
type: reference
topic: dotnet/best-practices
status: verified
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12), macOS 26.1 arm64", "the same SDK and runtime on x64: Linux container on Windows 11 (runs) and the Windows 11 host (builds only)", "Windows 11 x64 native (Smart App Control off): builds and runs, same SDK and runtime", "C# 14", "xunit.v3 4.0.3 with its bundled analyzers", "Microsoft.Extensions.TimeProvider.Testing 10.11.1"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [dotnet, csharp, best-practices, testing, unit-tests, xunit, faketimeprovider, timeprovider, analyzers, internalsvisibleto, integration-tests]
ranked-sources: true
---

# C# best practices: testing

## Summary
**TL;DR:** Ten practices, `CS-Q1` to `CS-Q10`, for writing .NET tests, from Microsoft's unit-testing best practices and the xUnit.net v3 analyzers, checked in an xUnit v3 project. Fake time made a 30-second expiry test run in 2 ms, where a real 1-second sleep cost 1,002 ms ✅[^lab]. Two async mistakes stop the build in xUnit v3: an `Assert.ThrowsAsync` that is not awaited (xUnit2021) and an `async void` test (xUnit1049); with xUnit2021 suppressed, the un-awaited assertion passed a test that its awaited twin failed ✅[^lab]. The `<InternalsVisibleTo Include="Tests" />` project item was the difference between a test of an `internal` class compiling and CS0122 ✅[^lab].
**Use this when:** you write or review unit tests, test code that depends on the clock, test async code, decide how a test project reaches internal code, or test ASP.NET Core endpoints.
**Not this doc:** test frameworks, VSTest versus Microsoft.Testing.Platform, test-class lifetimes, data-driven attributes, exit codes, coverage and fakes versus mocks → `dotnet/tooling/testing.md`; how `TimeProvider` works → `dotnet/fundamentals/dates-times-and-time-zones.md`; characterization tests and proving coverage across languages → `testing/`.

## Scope
Ten practices, `CS-Q1` to `CS-Q10`, run on 2026-12-01 with the .NET 10 SDK (10.0.401, runtime 10.0.12, C# 14) on macOS 26.1 arm64 ✅[^lab]. The lab used a class library with `public` and `internal` code and an xUnit.net v3 4.0.3 test project (an executable started with `dotnet run`) that references `Microsoft.Extensions.TimeProvider.Testing` 10.11.1; packages were restored into a lab `NUGET_PACKAGES` folder. Build diagnostics come from the analyzers that the `xunit.v3` package brings; their default severities were read on xunit.net. On 2026-12-02 the lab was rebuilt from this description and run again on x64, in a Linux container with the same SDK and runtime, with the same results for `CS-Q4` to `CS-Q9` ✅[^x64]; built natively on the Windows 11 host, it gave the same build diagnostics, but the tests could not run there (References) ✅[^x64]. With Smart App Control turned off later that day, the same host ran them natively: the four builds printed the same diagnostics, and `dotnet run -- -diagnostics`, the `Tests.exe` app host and `dotnet Tests.dll` each reported `Total: 8, Errors: 0, Failed: 1` with the same failing test and exit code 1, in `xUnit.net v3 In-Process Runner v4.0.3+384aa7f0b4 (64-bit .NET 10.0.12)`; the seeded `Random` test passed, so the values matched on Windows too ✅[^winnative]. `CS-Q10` rests on Microsoft's documentation only: it was not run here.

How to read the **Applies** column: `always` (the better form is as clear as the other: use it by default). In the **Check** column, `—` means that no analyzer or compiler rule finds the practice.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Arrange, Act, Assert (AAA) | A test's three parts: set up, do the one thing under test, check the result | Set the table, serve one dish, taste it |
| Seam | A place where a test can replace a dependency, such as the clock | A plug socket instead of wiring the lamp into the wall |
| Fake time | A clock the test moves forward by hand | A film you fast-forward instead of watching in real time |
| Friend assembly | An assembly allowed to see another assembly's `internal` members | A guest list that lets one named visitor backstage |

Already covered elsewhere, not repeated here: `[Theory]`/`[InlineData]` and `[DataRow]`, test-class lifetimes, order-independence and naming fakes (`dotnet/tooling/testing.md`).

## Catalog
| Id | Situation in the code | Practice | Applies | Check | Evidence |
|---|---|---|---|---|---|
| `CS-Q1` | `Test1()`, `TestDiscount()` | Name tests `Method_Scenario_ExpectedBehavior` | always | `CA1707` stays off in test projects | Microsoft's three-part names ✅[^ms-bp]; CA1707 (underscores) is off by default ✅[^ca1707] |
| `CS-Q2` | Several calls and assertions mixed, or `if`/`for` inside a test | Arrange, one Act, Assert; parameters instead of loops | always | — | One Act per test; no logic in tests ✅[^ms-bp] |
| `CS-Q3` | A shared constructor or `[SetUp]` that builds what only some tests need | Build objects in the test or through a helper | always | — | Prefer helpers when setups differ ✅[^ms-bp] |
| `CS-Q4` | `DateTime.Now` in code, `Thread.Sleep` or `Task.Delay` in tests | Inject `TimeProvider`; advance a `FakeTimeProvider` | always | — | 30 s of idle time tested in 2 ms; a real 1 s sleep cost 1,002 ms ✅[^lab] |
| `CS-Q5` | `Assert.ThrowsAsync<…>(…);` without `await` | `await Assert.ThrowsAsync<…>(…)` | always | `xUnit2021`, error | With the rule suppressed, the un-awaited test passed and the awaited one failed ✅[^lab] |
| `CS-Q6` | `public async void SomeTest()` | `async Task` (or `ValueTask`) | always | `xUnit1049`, error | The build failed with xUnit1049 ✅[^lab] |
| `CS-Q7` | `await Task.Delay(…)` or a client call in a test without a token | Pass `TestContext.Current.CancellationToken` | always | `xUnit1051`, warning | The build warned on `Task.Delay(10)` ✅[^lab] |
| `CS-Q8` | Reflection into private members, or members made `public` for tests | Test through public behaviour; `<InternalsVisibleTo Include="Tests" />` for `internal` code | always | the compiler (CS0122) | Without the item: CS0122; with it: the test passed ✅[^lab] |
| `CS-Q9` | `new Random()` or `Random.Shared` producing test data | Seed the generator and print the seed in the failure message | always | — | The same seed gave the same sequence ✅[^lab] |
| `CS-Q10` | Tests that mock `HttpContext` to test endpoints | `WebApplicationFactory<TEntryPoint>` plus `ConfigureTestServices` | always | — | The factory creates an in-memory `TestServer` ✅[^aspnet-it] |

## Lookup notes
### `CS-Q1` A test's name states method, scenario and expectation
**Seen in code as:** `Test1`, `DiscountWorks`, `ShouldBeTrue`.
**Prefer:** `Discount_TotalOf100_Is10`, `IsExpired_IdleFor30Seconds_ReturnsTrue`.
**Why:** Microsoft's unit-testing guidance builds a test name from three parts: the method under test, the scenario, and the expected behaviour ✅[^ms-bp].
**Evidence:** the lab's test names follow this form; xUnit.net printed them in its results (for example `AsyncAssertionTests.LoadAsync_ValidId_ThrowsAsync_Awaited [FAIL]`) ✅[^lab].
**Exceptions:** a team convention that reads as well, applied consistently.
**Check it:** keep `CA1707` ("Identifiers should not contain underscores"), off by default in .NET 10 ✅[^ca1707], off for test projects if other projects turn it on.

### `CS-Q2` One Act per test, and no logic in the test
**Seen in code as:** a test that calls the method, asserts, calls it again and asserts; `for` loops or `if` statements that pick expected values.
**Prefer:** Arrange, Act, Assert with a single Act; a parameterized test (`[Theory]` with `[InlineData]` in xUnit.net, see `dotnet/tooling/testing.md`) instead of a loop; named constants instead of magic strings.
**Why:** the guidance recommends one Act per test, separate tests or parameterized tests for several Acts, and no manual string building, conditions or loops in tests, because logic in a test can itself be wrong ✅[^ms-bp].
**Exceptions:** end-to-end scenario tests whose purpose is a sequence of steps.
**Check it:** read each test body for more than one call to the method under test.

### `CS-Q3` Setup that differs per test lives in the test
**Seen in code as:** a test-class constructor that builds a customer, an order and three services, of which each test uses one.
**Prefer:** `var order = OrderBuilder.WithTotal(100).Build();` inside the test, or a small helper method called by the tests that need it.
**Why:** creating objects in each test or through a helper keeps each test's setup visible, and the guidance prefers it over `Setup`/`Teardown` when tests have different needs ✅[^ms-bp].
**Exceptions:** expensive shared resources (a database container), which belong in a fixture (`dotnet/tooling/testing.md`).
**Check it:** delete a constructor line and count how many tests still need it.

### `CS-Q4` Time is a dependency, and tests move it by hand
**Seen in code as:** `DateTime.Now` or `DateTimeOffset.UtcNow` inside business code; `Thread.Sleep(30_000)` or `await Task.Delay(…)` in a test "to let the timeout pass".
**Prefer:**
```csharp
public sealed class Session(TimeProvider time, TimeSpan idleLimit) { … time.GetUtcNow() … }

var time = new FakeTimeProvider();
var session = new Session(time, TimeSpan.FromSeconds(30));
time.Advance(TimeSpan.FromSeconds(30));
Assert.True(session.IsExpired);
```
**Why:** a unit test needs full control of the system under test, which static references such as `DateTime.Now` take away; the guidance calls for a seam ✅[^ms-bp]. `FakeTimeProvider` is a synthetic time provider for deterministic tests ✅[^fake-time]. How `TimeProvider` works is in `dotnet/fundamentals/dates-times-and-time-zones.md`.
**Evidence:** the fake-time test of a 30-second idle limit (29 s: not expired; 30 s: expired) took 2 ms of wall-clock time; the same check with `TimeProvider.System`, a 1-second limit and `Thread.Sleep(1000)` took 1,002 ms ✅[^lab]. The x64 re-run, on a machine shared with other jobs, reported 9 ms and 1,042 ms for the same two tests ✅[^x64]. A sleep is either slow, as here, or too short on a busy machine. A new `FakeTimeProvider` starts at midnight on 1 January 2000 and does not move unless the test advances it ✅[^fake-ctor]; the x64 run printed `2000-01-01T00:00:00.0000000+00:00` ✅[^x64], so a test that needs a particular date passes it to the constructor.
**Exceptions:** integration tests that must observe real timers.
**Check it:** search production code for `DateTime.Now`, `DateTime.UtcNow` and `Stopwatch`, and tests for `Thread.Sleep` and `Task.Delay`.

### `CS-Q5` Async assertions are awaited
**Seen in code as:** `Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => LoadAsync(-1));` with no `await`, in a test that is not `async`.
**Prefer:** `await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => LoadAsync(-1));` in an `async Task` test.
**Why:** xUnit2021, "Async assertions should be awaited", is an error in xUnit.net's analyzers ✅[^xunit2021]; an assertion that returns a task fails only when someone awaits it.
**Evidence:** the un-awaited form failed the build: `error xUnit2021: Assert.ThrowsAsync is async. The resulting task should be awaited`. With the rule suppressed for that line, the run reported 7 tests and 1 failure: the awaited assertion against a call that does not throw failed with "Assert.Throws() Failure: No exception was thrown", while the identical un-awaited assertion passed ✅[^lab]. The x64 runs gave the same error in the Linux container and on the Windows host; its full text ends `(or stored for later awaiting).` With the rule suppressed, the container run reported 8 tests and 1 failure, the same awaited assertion, with the same message ✅[^x64].
**Exceptions:** none; never suppress xUnit2021.
**Check it:** xUnit2021 is on by default with the `xunit.v3` package ✅[^xunit2021]; other frameworks need a review for un-awaited async assertions.

### `CS-Q6` Async tests return a task
**Seen in code as:** `[Fact] public async void Loads() { … }`.
**Prefer:** `[Fact] public async Task Loads() { … }`.
**Why:** support for `async void` tests was removed from xUnit.net v3; xUnit1049 is an error ✅[^xunit1049]. Why `async void` cannot be awaited is in `dotnet/async/tasks-and-async-await.md`.
**Evidence:** the build failed with `error xUnit1049: Support for 'async void' unit tests has been removed from xUnit.net v3. Convert the test to 'async Task' or 'async ValueTask' instead.` ✅[^lab], with the same text in both x64 builds ✅[^x64].
**Exceptions:** none.
**Check it:** xUnit1049 is on by default with `xunit.v3` ✅[^xunit1049].

### `CS-Q7` Tests pass their cancellation token on
**Seen in code as:** `await Task.Delay(100);`, `await client.GetAsync(url);` inside an xUnit v3 test.
**Prefer:** `await client.GetAsync(url, TestContext.Current.CancellationToken);`.
**Why:** xUnit1051 asks that calls to methods accepting a `CancellationToken` use `TestContext.Current.CancellationToken`, so a canceled test run can stop the test ✅[^xunit1051].
**Evidence:** `await Task.Delay(10);` in a test produced `warning xUnit1051: Calls to methods which accept CancellationToken should use TestContext.Current.CancellationToken to allow test cancellation` ✅[^lab]; both x64 builds printed the same warning, whose full text goes on `to be more responsive.` ✅[^x64].
**Exceptions:** none.
**Check it:** xUnit1051 is a warning by default ✅[^xunit1051]; raise it to an error if runs are often canceled in CI (continuous integration).

### `CS-Q8` Tests reach internals through a friend assembly, never through reflection
**Seen in code as:** `typeof(PriceRules).GetMethod("Discount", BindingFlags.NonPublic | …).Invoke(…)`; `internal` changed to `public` "for tests".
**Prefer:** tests of the public behaviour first; for `internal` helpers worth testing directly, in the library's project file:
```xml
<ItemGroup>
  <InternalsVisibleTo Include="Tests" />
</ItemGroup>
```
**Why:** private methods are implementation details that public methods exercise ✅[^ms-bp]. The `InternalsVisibleTo` item generates the `InternalsVisibleToAttribute` for the named friend assembly ✅[^ivt-item].
**Evidence:** a test calling `internal static PriceRules.Discount` passed with the item; building with the item switched off failed with `error CS0122: 'PriceRules' is inaccessible due to its protection level` ✅[^lab]. The x64 builds failed with the same error, and the container run passed the test with the item ✅[^x64].
**Exceptions:** none for reflection into private members in unit tests. When the library is strong-named, the test assembly must be strong-named too, and the friend name must include its full public key ✅[^friend].
**Check it:** search tests for `BindingFlags.NonPublic`.

### `CS-Q9` Random test data is reproducible
**Seen in code as:** `var input = new Random().Next();` or `Random.Shared` creating inputs, so a failure cannot be repeated.
**Prefer:**
```csharp
int seed = Environment.TickCount;                  // or a fixed value
var rng = new Random(seed);
Assert.True(Check(rng.Next()), $"failed with seed {seed}");
```
**Why:** a `Random` created with the same seed produced the same sequence in the lab (Evidence), so a printed seed replays a failing input on the same .NET version; Microsoft notes that a seeded `Random` may produce a different sequence on a different version of .NET ✅[^random-seed].
**Evidence:** two instances of `new Random(42)` produced the same values, 1434747710 and 302596119 ✅[^lab], and the same two values on x64 (Linux, runtime 10.0.12) ✅[^x64].
**Exceptions:** property-based testing libraries that manage seeds for you.
**Check it:** search tests for `new Random()` without an argument and for `Random.Shared`.

### `CS-Q10` Endpoints are tested in memory with `WebApplicationFactory`
**Seen in code as:** tests that build a `DefaultHttpContext` by hand and call a controller method; tests that start the real app on a port.
**Prefer:**
```csharp
await using var factory = new WebApplicationFactory<Program>()
    .WithWebHostBuilder(b => b.ConfigureTestServices(s => s.AddSingleton<IClock, FixedClock>()));
using var client = factory.CreateClient();
var response = await client.GetAsync("/orders/7", TestContext.Current.CancellationToken);
```
**Why:** `WebApplicationFactory<TEntryPoint>` (package `Microsoft.AspNetCore.Mvc.Testing`) creates a `TestServer` for integration tests, and `ConfigureTestServices` overrides services for a test ✅[^aspnet-it]. From .NET 10 a source generator declares `public partial class Program` for apps with top-level statements, so the test project can name `Program` without the hand-written declaration earlier versions needed ✅[^aspnetcore10]. The request then runs through the real middleware pipeline (`dotnet/app-model/aspnet-core-pipeline.md`).
**Evidence:** documentation only; this lab did not run an ASP.NET Core integration test.
**Exceptions:** pure functions behind the endpoint, which plain unit tests cover faster; and system tests of what `TestServer` replaces (Kestrel, sockets, TLS (Transport Layer Security), proxies), which need the real server.
**Check it:** search tests for `new DefaultHttpContext()`.

## Takeaways
- In unit tests of time-dependent code, inject `TimeProvider` and advance `FakeTimeProvider` instead of waiting with `Thread.Sleep` or `Task.Delay` ✅[^lab]; integration tests that must observe real timers are the exception. [rule-candidate]
- Await every async assertion and return `Task` from async tests; xUnit.net v3 makes both build errors, other frameworks may not ✅[^lab]. [rule-candidate]
- Give every test one Act, no logic and a three-part name ✅[^ms-bp].
- Reach `internal` code with the `InternalsVisibleTo` project item, never with reflection into private members. [rule-candidate]
- Seed random test data and print the seed with the failure.

## Verification status
- Verified: 54 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64) where every behaviour marked with this note ran on 2026-12-01: an `App` class library (`public` and `internal` code, `InternalsVisibleTo` item switchable with `-p:NoIvt=true`) and an xUnit.net v3 4.0.3 `Tests` executable with `Microsoft.Extensions.TimeProvider.Testing` 10.11.1, built with `dotnet build` and run with `dotnet run -- -diagnostics`; the seeded-`Random` output comes from the secure-coding probe of the same day. [^lab]
- `dotnet/lab-setup.md` (Step 13's container method), x64 re-run on 2026-12-02 — the lab rebuilt from the entry above (an `App` library with `Session`, `internal static PriceRules.Discount` and `Loader.LoadAsync`, and a `Tests` project with xunit.v3 4.0.3 and `Microsoft.Extensions.TimeProvider.Testing` 10.11.1 restored from nuget.org into a lab folder; variants switched with `-p:ExtraConstants=UNAWAITED_UNSUPPRESSED`, `-p:ExtraConstants=ASYNC_VOID` and `-p:NoIvt=true`), plus a file-based app `faketime.cs` that printed the default start time. Runs: in `mcr.microsoft.com/dotnet/sdk:10.0.401` (SDK 10.0.401, runtime 10.0.12, Ubuntu 24.04.5, linux/amd64), x64, Linux container on Windows 11 Pro 10.0.26300 (Docker Desktop 29.9.2) on an Intel Core i7-10750H, where the macOS lab ran arm64: four builds, then `dotnet run -- -diagnostics` (`xUnit.net v3 In-Process Runner v4.0.3+384aa7f0b4 (64-bit .NET 10.0.12)`, `Total: 8, Errors: 0, Failed: 1`, exit code 1) and `-xml` for the per-test times (`IsExpired_IdleFor30Seconds_ReturnsTrue` 0.009 s, `IsExpired_RealClockIdleFor1Second_ReturnsTrue` 1.042 s, on a machine shared with other jobs). On the Windows 11 host (x64, SDK 10.0.401 under `%LOCALAPPDATA%\Microsoft\dotnet`), the four builds printed the same diagnostics, but Smart App Control blocked every run: `dotnet run` could not start `Tests.exe` ("An Application Control policy has blocked this file") and `dotnet Tests.dll` failed with `FileLoadException` 0x800711C7. [^x64]
- `dotnet/lab-setup.md` Windows section (Steps 20–22), native rerun on 2026-12-02 to 2026-12-03 (around midnight, UTC+7): the Windows 11 host of the entry above after Smart App Control was turned off, labelled "Windows 11 x64 native (Smart App Control off)"; the same `App` and `Tests` sources, packages restored from nuget.org into a lab folder; the four builds, then `dotnet run --no-build -- -diagnostics`, `Tests.exe -xml` and `dotnet Tests.dll`. Other jobs shared the machine, so the per-test times it printed are not quoted. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-native/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-native/README.md). [^winnative]
- [FakeTimeProvider constructors](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.time.testing.faketimeprovider.-ctor) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-Q4` (a new provider starts at midnight, January 1st 2000, and does not advance by itself). [^fake-ctor]
- [Unit testing best practices for .NET](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-best-practices) — Microsoft, living. Rank 1. Backs: three-part names; Arrange, Act, Assert; one Act; no logic; helpers over setup; private methods through public ones; seams for static references such as `DateTime.Now`. [^ms-bp]
- [FakeTimeProvider Class](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.time.testing.faketimeprovider) — Microsoft, living. Rank 1. Backs: a synthetic time provider for deterministic tests. [^fake-time]
- [Random Class](https://learn.microsoft.com/en-us/dotnet/api/system.random) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-Q9` (the same seed may give a different sequence on a different .NET version). [^random-seed]
- [MSBuild reference for .NET SDK projects: InternalsVisibleTo](https://learn.microsoft.com/en-us/dotnet/core/project-sdk/msbuild-props#internalsvisibleto) — Microsoft, living. Rank 1. Backs: the item generates `InternalsVisibleToAttribute`. [^ivt-item]
- [Friend assemblies](https://learn.microsoft.com/en-us/dotnet/standard/assembly/friend) — Microsoft, living. Rank 1. Backs: a strong-named assembly's friend must be strong-named and named with its full public key. [^friend]
- [What's new in ASP.NET Core in .NET 10](https://learn.microsoft.com/en-us/aspnet/core/release-notes/aspnetcore-10.0) — Microsoft, 2025. Rank 1. Backs: the source generator for `public partial class Program`. [^aspnetcore10]
- [Integration tests in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/test/integration-tests) — Microsoft, living. Rank 1. Backs: `WebApplicationFactory<TEntryPoint>` creates a `TestServer`; `ConfigureTestServices` overrides services. [^aspnet-it]
- [CA1707: Identifiers should not contain underscores](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1707) — Microsoft, living. Rank 1. Backs: not enabled by default in .NET 10. [^ca1707]
- [xUnit2021: Async assertions should be awaited](https://xunit.net/xunit.analyzers/rules/xUnit2021) — xUnit.net, living. Rank 1. Backs: the rule; severity error. [^xunit2021]
- [xUnit1049: Do not use 'async void' for test methods](https://xunit.net/xunit.analyzers/rules/xUnit1049) — xUnit.net, living. Rank 1. Backs: the rule; severity error; removed support in v3. [^xunit1049]
- [xUnit1051: Calls to methods which accept CancellationToken should use TestContext.Current.CancellationToken](https://xunit.net/xunit.analyzers/rules/xUnit1051) — xUnit.net, living. Rank 1. Backs: the rule; severity warning. [^xunit1051]

## Related
- `dotnet/tooling/testing.md` — frameworks, platforms, data-driven tests and fixtures.
- `dotnet/fundamentals/dates-times-and-time-zones.md` — `TimeProvider` and clocks.
- `dotnet/best-practices/async-and-tasks.md` — async code the tests exercise.
- `testing/` — characterization tests and proving coverage across languages.
