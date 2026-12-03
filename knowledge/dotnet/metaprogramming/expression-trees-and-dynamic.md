---
schema: knowledge-doc/v1
type: concept
topic: dotnet/metaprogramming
status: verified
applies-to: [".NET 10 (runtime 10.0.12), macOS 26.1 arm64", "C# 14", ".NET 10 (runtime 10.0.12) on an Intel Core i7-10750H x64, in the mcr.microsoft.com/dotnet/sdk:10.0.401 linux/amd64 container on Windows 11 (Docker Desktop WSL2 VM), for the timings", "Windows 11 x64 native (Smart App Control off), .NET 10.0.12, same CPU, for the timings (2026-12-03)", "Apple M2, macOS 26.1 arm64, .NET 10.0.15 (SDK 10.0.404), quiet re-run of the rebuilt probe at a one-minute load average below 2, for the timings (2026-12-03)"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [dotnet, csharp, expression-trees, expressionvisitor, lambdaexpression, compile, preferinterpretation, native-aot, isdynamiccodesupported, createdelegate, dynamic, dlr, runtimebinderexception, expandoobject, dynamicobject]
ranked-sources: true
---

# Expression trees and `dynamic` in depth

## Summary
**TL;DR:** An expression tree can be built by hand from strings and types, and the factory methods check types as each node is built ✅[^lab]. Trees are immutable, so changing one means building a copy with an `ExpressionVisitor` ✅[^building] ✅[^translating]. Joining two lambdas' bodies without rebinding their parameters builds a tree that fails at `Compile()` ✅[^lab].

`Compile()` emits IL (intermediate language): it took 13.7–20.3 µs (microseconds) per compilation of a small predicate in the lab, and the resulting delegate ran at the speed of a normal lambda (about 1 ns, a nanosecond) ✅[^lab]. `Compile(preferInterpretation: true)` was 6–25 times cheaper to build and 50–100 times slower to call ✅[^lab]. Native AOT (ahead-of-time compilation), or any app with `DynamicCodeSupport=false`, always interprets ✅[^aot] ✅[^lab]. For a property getter, `MethodInfo.CreateDelegate` was about 100 times cheaper to build than an expression and nearly as fast to call ✅[^lab]. An x64 rerun of a rebuilt probe (an Intel i7-10750H, in a Linux container on Windows) kept these directions with other sizes: `Compile()` took 137–163 µs, `Compile(true)` was 25–57 times cheaper to build and 37–131 times slower to call, and `CreateDelegate` was 112–151 times cheaper to build than the expression getter ✅[^x64]. The same probe run natively on Windows, on the same CPU, kept the directions again, but building was slower there (`Compile()` 170–187 µs) while the first `dynamic` call was faster ✅[^winnative-timed]. Re-run quiet on the M2 itself (runtime 10.0.15), the rebuilt probe kept the directions too: `Compile()` took 50.6–60.8 µs, against 13.7–20.3 µs with the original probe, `Compile(true)` was 12–62 times cheaper to build and 36–44 times slower to call, and `CreateDelegate` was 78–108 times cheaper to build; unlike the first M2 run, its compiled delegate (1.91–2.05 ns) was slower to call than the ordinary lambda (0.80–1.17 ns), as on x64 ✅[^m2quiet].

`dynamic` is `object` at run time with binding deferred to run time ✅[^dynamic-ref]. The first call bound in 301 µs, and later calls through the cached call site took 4–6 ns against 0.33 ns for a static call ✅[^lab] ✅[^dlr]. With the rebuilt probe on a quiet M2, later calls (1.92–1.99 ns) could not be told apart from its static loop (1.93–2.03 ns) ✅[^m2quiet]. Under the trimming and AOT analyzers, `dynamic` warns IL2026 and IL3050 ✅[^lab].
**Use this when:** you build filters or projections from user input for `IQueryable`, combine predicates, generate fast accessors at run time, decide between compiled, interpreted and reflection-based code, port such code to Native AOT, or meet `RuntimeBinderException`.
**Not this doc:** what an expression tree is, how the compiler builds one from a lambda, and the constructs it forbids (CS0834, CS8072) → `dotnet/collections-and-linq/linq.md`; reflection and the trimmer → `dotnet/metaprogramming/reflection-and-attributes.md`; generating code at compile time instead → `dotnet/metaprogramming/source-generators.md`; JIT (just-in-time compiler) tiers and Native AOT publishing → `dotnet/runtime/jit-tiering-and-aot.md`.

## Problem
- A search screen lets users pick a column and value, and the query must stay translatable to SQL (Structured Query Language), so it cannot be a compiled delegate.
- `AndAlso` of two filters compiles to `variable 'q' … referenced from scope '', but it is not defined`.
- A serializer calls `Expression.Compile()` per request, and its CPU (central processing unit) profile is mostly the compiler.
- After a move to Native AOT, code built on `Compile()` runs many times slower.
- `dynamic` code that worked in tests throws `RuntimeBinderException` for `.First()`, or does not compile when given a lambda.

## Mental model
**Analogy:** an expression tree is a recipe card, a compiled delegate is a cook who has learned the recipe by heart, and the interpreter is a cook who reads the card at every step. Learning by heart takes a while but then cooking is fast. Reading the card is instant to start but slow every time. Native AOT has no time to learn, so it always reads the card. `dynamic` is ordering by description ("whatever has a `Name`"): the first order needs a waiter to find a matching dish, and later orders of the same kind are remembered.

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```csharp
var p = Expression.Parameter(typeof(Person), "x");
var member = Expression.Property(p, "City");                         // checked: ArgumentException if missing
var body = Expression.Equal(member, Expression.Constant("Hanoi"));
var filter = Expression.Lambda<Func<Person, bool>>(body, p);          // x => (x.City == "Hanoi")
people.AsQueryable().Where(filter);   // a query provider receives the tree; .Compile() runs it in memory (3 matches here)
```

## How it works
Five kinds of actor take part:
- **Your code**: it builds or receives trees, or uses `dynamic`.
- **The `Expression` factory methods**: they check types at construction.
- **`ExpressionVisitor`**: it copies a tree with changes.
- **The tree compiler and interpreter**: in `System.Linq.Expressions`.
- **The C# runtime binder with the DLR (dynamic language runtime)**: it resolves `dynamic` operations and caches them per call site.

1. **Build leaves first; types are checked on the spot.** Trees are immutable, so each node takes its children as arguments and a tree is built from the leaves up ✅[^building]. In the lab:
   - `Expression.GreaterThan(Constant(1), Constant("a"))` threw `InvalidOperationException: The binary operator GreaterThan is not defined for the types 'System.Int32' and 'System.String'.`
   - `Expression.Property(p, "Nope")` threw `ArgumentException: Instance property 'Nope' is not defined for type 'Person'` ✅[^lab].
2. **Parameters are objects, not names.** Each lambda has its own `ParameterExpression`. The naive `Expression.AndAlso(a.Body, b.Body)` with `a`'s parameter still built a tree, printed as `p => ((p.Age > 30) AndAlso (q.City == "Hanoi"))`. Its `Compile()` threw `InvalidOperationException: variable 'q' of type 'Person' referenced from scope '', but it is not defined` ✅[^lab].
3. **Rewrite with a visitor.** An `ExpressionVisitor` visits each node and builds a modified copy, reusing unchanged nodes ✅[^translating]. A five-line visitor that swaps `q` for `p` produced `p => ((p.Age > 30) AndAlso (p.City == "Hanoi"))`, with 2 matches ✅[^lab]. `Expression.Invoke(b, p)` also worked in memory, but it leaves an `Invoke(q => …, p)` node in the tree for a query provider to handle ✅[^lab].
4. **Captured variables stay variables.** A lambda's expression tree closes over the local variables it references ✅[^execution]. In the lab, `p => p.Age > min` had a right side of type `MemberAccess` on a `Constant` holding the compiler's closure object `<>c__DisplayClass0_0`. A delegate compiled once saw `min` change from 30 to 40 ✅[^lab]. Query providers see the same shape, so a captured variable reaches them as a field of a closure object, not as a literal value.
5. **Compiled versus interpreted.**
   - **The flag is a request.** `preferInterpretation: true` asks for the interpreted form when one is available ✅[^compile-api].
   - **The runtime can decide for you.** `Compile()` emits IL only when `RuntimeFeature.IsDynamicCodeSupported` is true, and otherwise uses the interpreter (`LightCompiler`) ✅[^lambda-src].
   - **Measured cost.** Release build, five rounds, load average 9–10 on a shared 8-core machine, so ranges ✅[^lab]. The x64 column comes from two runs of a probe rebuilt from this description, rounds 2–5, each run started only when the Windows host's mean processor time was below 10% and its processor queue length below 2; Smart App Control on that host blocked locally built .NET code (a probe's apphost `.exe`, and its `.dll` with `UseAppHost=false`), so no native Windows timings were taken then ✅[^x64]. The native Windows column comes from two runs of the same probe on 2026-12-03, built natively after Smart App Control was turned off, alone on the machine and behind the same quiet check ✅[^winnative-timed]. The quiet M2 column comes from two runs of the same rebuilt probe on 2026-12-03 on the lab's M2, on runtime 10.0.15 (10.0.12 in the first column), each started at a one-minute load average below 2 ✅[^m2quiet]. The rebuilt predicate may differ from the macOS one, so compare rows within a column ✅[^x64]:

     | Operation | Cost, M2 (arm64), macOS | Cost, M2 (arm64), macOS, quiet re-run with the rebuilt probe | Cost, x64 (i7-10750H), Linux container on Windows 11, Docker Desktop WSL2 VM | Cost, x64 (same CPU), Windows 11 native (Smart App Control off) |
     |---|---|---|---|---|
     | `Compile()` | 13.7–20.3 µs to build | 50.6–60.8 µs to build | 137–163 µs to build | 170–187 µs to build |
     | `Compile(true)` | 0.8–2.4 µs to build | 1.0–4.2 µs to build | 2.9–5.6 µs to build | 2.9–5.0 µs to build |
     | Call, compiled delegate | 0.95–1.34 ns | 1.91–2.05 ns | 2.3–3.7 ns | 2.2–2.3 ns |
     | Call, interpreted delegate | 63–101 ns | 74–85 ns | 134–307 ns | 107–206 ns |
     | Call, ordinary lambda | 1.28–1.46 ns | 0.80–1.17 ns | 1.35–1.72 ns | 1.24–1.46 ns |

     The first round, still warming up, was slower on most rows (`Compile()` 96.7 µs, interpreted call 158.7 ns) ✅[^lab]; on x64, `Compile()` took 206–216 µs and the interpreted call 228–240 ns in round 1 ✅[^x64], and natively on Windows 175–180 µs and 171–172 ns ✅[^winnative-timed]. On the M2 the compiled delegate was about as fast to call as the ordinary lambda or faster; on x64 it was slower, in the container and natively ✅[^lab] ✅[^x64] ✅[^winnative-timed]. On the quiet M2 re-run, round 1 took 55.2–56.2 µs for `Compile()` and 137.3–137.5 ns for the interpreted call, and the compiled delegate was slower than the ordinary lambda on the M2 too (1.91–2.05 ns against 0.80–1.17 ns), so with the same probe the M2 and x64 agree on that direction ✅[^m2quiet].

     The same probe also changes the platform comparison for `Compile()`: 50.6–60.8 µs on the quiet M2 against 137–163 µs in the container and 170–187 µs natively, so the M2 was 2.3–3.7 times faster, where the first M2 column against the x64 columns would suggest 6.7–13.6 times ✅[^m2quiet] ✅[^x64] ✅[^winnative-timed].

     Native Windows against the Linux container on the same CPU: calls were as fast or faster natively (the interpreted call 107–206 ns against 134–307 ns), while building was slower: `Compile()` 170–187 µs against 137–163 µs in rounds 2–5, and the expression getter 61–75 µs against 44–53 µs (item 7). Only the first round of `Compile()` was faster natively (175–180 µs against 206–216 µs) ✅[^x64] ✅[^winnative-timed].
   - **Telling them apart.** The compiled delegate's `Target` was a `System.Runtime.CompilerServices.Closure`; the interpreted one's was not ✅[^lab]. On x64 the interpreted delegate's `Target` was a `Func<object[], object>` ✅[^x64].
6. **Native AOT and `DynamicCodeSupport`.**
   - **Native AOT always interprets.** `System.Linq.Expressions` always uses its interpreted form under Native AOT, which is slower than compiled code ✅[^aot].
   - **You can force the same in a normal app.** The SDK (software development kit) maps the `DynamicCodeSupport` MSBuild property to the `RuntimeFeature.IsDynamicCodeSupported` switch ✅[^sdk-targets]. With `#:property DynamicCodeSupport=false`, the lab printed `IsDynamicCodeSupported=False`, and both `Compile()` and `Compile(false)` returned interpreted delegates ✅[^lab].
   - **What the analyzers flag.** With `IsAotCompatible=true`, `Expression.Property(Expression, string)` raised IL2026: "Creating Expressions requires unreferenced code because the members being referenced by the Expression may be trimmed". Compiling a compiler-built `Expression<Func<int,int>>` raised no warning ✅[^lab].
7. **Faster accessors without trees.** `MethodInfo.CreateDelegate<T>()` creates a typed delegate for a method ✅[^createdelegate], for example a property's getter. Per call, in the lab ✅[^lab]:

   | Getter | Cost per call, M2 (arm64), macOS | Cost per call, M2 (arm64), macOS, quiet re-run with the rebuilt probe | Cost per call, x64 (i7-10750H), Linux container on Windows 11, Docker Desktop WSL2 VM | Cost per call, x64 (same CPU), Windows 11 native (Smart App Control off) |
   |---|---|---|---|---|
   | `PropertyInfo.GetValue` | 8.5–9.2 ns | 8.2–45.3 ns | 17.1–27.6 ns | 14.7–42.8 ns |
   | Compiled expression | about 1.9 ns | 2.16–2.23 ns | 1.7–2.0 ns | 1.6–1.9 ns |
   | `CreateDelegate` | 2.5–2.8 ns | 2.17–2.23 ns | 2.6–3.4 ns | 2.6–2.8 ns |
   | Direct lambda | about 1.6 ns | 2.16–2.23 ns | 1.26–1.36 ns | 1.17–1.21 ns |

   Building the getter took 23.8 µs as an expression and 0.24 µs with `CreateDelegate` ✅[^lab]; on x64, 44–53 µs and 0.35–0.39 µs ✅[^x64]; natively on Windows, 61–75 µs and 0.30–0.31 µs ✅[^winnative-timed]; on the quiet M2 re-run with the rebuilt probe, 14.9–17.3 µs and 0.16–0.19 µs, so `CreateDelegate` was 78–108 times cheaper to build, and the three fast getters cost the same per call there (2.16–2.23 ns) ✅[^m2quiet]. `PropertyInfo.GetValue` moved between rounds in both quiet M2 runs: 23.1–24.0 ns in round 2, 44.7–45.3 ns in round 3 and 8.19–8.25 ns in rounds 4 and 5 ✅[^m2quiet].
8. **`dynamic` is `object` plus a runtime binder.**
   - **No compile-time checking.** Operations on `dynamic` skip compile-time checking ✅[^dynamic-use]. Variables of type `dynamic` compile to `object`, so `dynamic` exists only at compile time ✅[^dynamic-ref].
   - **Results stay `dynamic`.** The result of most dynamic operations is itself `dynamic` ✅[^dynamic-use]. `var sum = n + 1; sum.NoSuchMethod();` compiled, then threw `RuntimeBinderException: 'int' does not contain a definition for 'NoSuchMethod'` ✅[^lab].
   - **Overloads are chosen at run time.** With a `dynamic` argument or receiver, overload resolution happens at run time ✅[^dynamic-use]. `It((dynamic)o)` for `object o = "text"` picked `It(string)`, where the static call picked `It(object)` ✅[^lab].
   - **Errors arrive at run time.** A missing member threw `RuntimeBinderException: 'Person' does not contain a definition for 'Missing'` ✅[^lab].
9. **The DLR caches each call site.** The DLR caches the operand types and the operation at each dynamic call site, so repeated operations dispatch fast ✅[^dlr]. In the lab, the first `dc.Inc()` took 301 µs (it includes loading the binder), and later calls took 4.2–5.6 ns against 0.33 ns statically ✅[^lab]. The rebuilt x64 probe measured 58–62 ms for the first call and 3.1–3.5 ns for later calls, against 1.45–1.59 ns for its static loop ✅[^x64]; natively on Windows, 34 ms for the first call and 2.4–3.0 ns for later calls, against 1.33–1.36 ns ✅[^winnative-timed]; how the macOS probe timed its first call was not recorded, so the two first-call figures may not measure the same thing. On the quiet M2 re-run, the rebuilt probe measured 18.8–19.8 ms for the first call and 1.92–1.99 ns for later calls, against 1.93–2.03 ns for its static loop, so there the cached `dynamic` call could not be told apart from that loop ✅[^m2quiet]; the rebuilt probe's first call took milliseconds in all three setups (18.8–19.8 ms on the M2, 34 ms natively and 58–62 ms in the container on the i7-10750H), so the original probe's 301 µs is not comparable with them.
10. **What `dynamic` cannot do.**
    - **Lambdas.** A lambda as an argument to a dynamically dispatched call is error CS1977 ✅[^dyn-errors]. The lab's `d.ForEach(x => …)` stopped there ✅[^lab].
    - **Extension methods.** `list.First()` on a `dynamic` `List<int>` threw `RuntimeBinderException: 'System.Collections.Generic.List<int>' does not contain a definition for 'First'`, while `Enumerable.First(list)` worked ✅[^lab].
    - **AOT.** With `IsAotCompatible=true`, a `dynamic` call raised IL2026 ("Using dynamic types might cause types or members to be removed by trimmer") and IL3050 ("The 'dynamic' feature requires runtime-code generation, which is incompatible with AOT") ✅[^lab].
11. **Dynamic objects you can write.** `ExpandoObject` lets members be added and removed at run time ✅[^expando], and it implements `IDictionary<string, object>` ✅[^expando]. The lab read its keys `Id,Hello` and called a stored `Func<string>` as `exp.Hello()` ✅[^lab]. `DynamicObject` is a base class whose overrides decide dynamic behavior ✅[^dynamicobject]. A `TryGetMember` override returned `null` for unknown members instead of throwing ✅[^lab].

## Worked example
A product search lets the user combine "minimum age" with "city" into one tree for a query provider. The lab checked the combined tree in memory; whether a given database provider translates it must be tested with that provider:

| Step | Code | Result in the lab ✅[^lab] |
|---|---|---|
| 1 | `a = p => p.Age > 30`, `b = q => q.City == "Hanoi"` | Two separate lambdas, two parameter objects |
| 2 | `Expression.Lambda(Expression.AndAlso(a.Body, b.Body), a.Parameters)` | Builds; `Compile()` throws "variable 'q' … not defined" |
| 3 | `new Rebind(b.Parameters[0], a.Parameters[0]).Visit(b.Body)` | `p => ((p.Age > 30) AndAlso (p.City == "Hanoi"))` |
| 4 | `.Compile()` on the combined tree, run over 4 people | 2 matches (Ann 31, Dan 38) |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `Compile()` on every request | 13.7–20.3 µs each in the lab ✅[^lab], 137–163 µs in the rebuilt x64 probe in a Linux container ✅[^x64], 170–187 µs natively on Windows ✅[^winnative-timed], 50.6–60.8 µs with the rebuilt probe on the quiet M2 ✅[^m2quiet] | Nothing caches the result: each call compiled the tree again ✅[^lab]; compile once and cache the delegate per shape |
| Combined lambdas share parameter names | Names do not matter; objects do ✅[^lab] | Each lambda owns its `ParameterExpression` objects, and a tree may use only the parameters in its scope ✅[^lab]; rebind with a visitor ✅[^translating] |
| Native AOT build of expression-heavy code | Runs interpreted ✅[^aot]; the lab built no Native AOT app, but the interpreter it measured on the JIT (`Compile(true)`) was 50–100 times slower per call than compiled code ✅[^lab], 37–131 times on x64 in a Linux container ✅[^x64], 46–94 times natively on Windows ✅[^winnative-timed], 36–44 times with the rebuilt probe on the quiet M2 ✅[^m2quiet] | No code can be generated at run time there, so `System.Linq.Expressions` interprets ✅[^aot]; prefer source generators or `CreateDelegate` |
| `dynamic` with a lambda argument | CS1977 at compile time ✅[^dyn-errors] ✅[^lab] | A lambda must first become a delegate or expression-tree type, which a dynamically dispatched call cannot supply ✅[^dyn-errors]; cast it to a delegate type first |
| LINQ (Language-Integrated Query) extension method on `dynamic` | `RuntimeBinderException` ✅[^lab] | The runtime binder did not find the extension method ✅[^lab]; call it as a static method, or cast to the static type |
| `dynamic` used in a library meant for AOT | IL2026 and IL3050 warnings ✅[^lab] | "The 'dynamic' feature requires runtime-code generation, which is incompatible with AOT" ✅[^lab]; use interfaces, generics or source generators |

## Trade-offs
The build and call costs come from the M2 lab; the last two columns come from the rebuilt x64 probe, in a Linux container ✅[^x64] and natively on Windows ✅[^winnative-timed]. The column before them comes from the same rebuilt probe on the M2, re-run quiet on runtime 10.0.15 ✅[^m2quiet].

| Option | Build cost | Call cost (lab) | AOT | Build and call cost, M2 (arm64), macOS, quiet re-run with the rebuilt probe | Build and call cost, x64 (i7-10750H), Linux container on Windows 11, Docker Desktop WSL2 VM | Build and call cost, x64 (same CPU), Windows 11 native (Smart App Control off) |
|---|---|---|---|---|---|---|
| Ordinary code or a source generator | None at run time | About 1.3–1.6 ns | Yes | None; about 0.8–2.2 ns | None; about 1.3–1.7 ns | None; about 1.2–1.5 ns |
| `CreateDelegate` | 0.24 µs | 2.5–2.8 ns | Yes, if the method is not trimmed away | 0.16–0.19 µs; 2.17–2.23 ns | 0.35–0.39 µs; 2.6–3.4 ns | 0.30–0.31 µs; 2.6–2.8 ns |
| Expression `Compile()` | 13.7–20.3 µs (a property getter: 23.8 µs) | About 1–1.9 ns | Interpreted | 50.6–60.8 µs (a property getter: 14.9–17.3 µs); 1.9–2.2 ns | 137–163 µs (a property getter: 44–53 µs); 1.7–3.7 ns | 170–187 µs (a property getter: 61–75 µs); 1.6–2.3 ns |
| Interpreted expression | 0.8–2.4 µs | 63–101 ns | Yes | 1.0–4.2 µs; 74–85 ns | 2.9–5.6 µs; 134–307 ns | 2.9–5.0 µs; 107–206 ns |
| `PropertyInfo.GetValue` | None | 8.5–9.2 ns | Needs trimming annotations | None; 8.2–45.3 ns | None; 17.1–27.6 ns | None; 14.7–42.8 ns |
| `dynamic` | 301 µs first call | 4.2–5.6 ns | No (IL3050) | 18.8–19.8 ms first call; 1.92–1.99 ns | 58–62 ms first call; 3.1–3.5 ns | 34 ms first call; 2.4–3.0 ns |

## Takeaways
- Build trees for query providers, not for speed. For speed, cache the compiled delegate per expression shape. [rule-candidate]
- Rebind parameters with an `ExpressionVisitor` when combining lambdas.
- For getters and method calls, try `MethodInfo.CreateDelegate` before expression compilation.
- Expect interpreted trees under Native AOT, and measure with `DynamicCodeSupport=false` before porting.
- Keep `dynamic` at the edges (COM (Component Object Model) interop, dynamic languages, bags of JSON (JavaScript Object Notation)-like data). Do not call extension methods or pass lambdas through it, and avoid it in AOT-compatible libraries. [rule-candidate]

## Verification status
- Verified: 104 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, 8 cores). Every behaviour marked with this note ran there on 2026-12-01:
  - `expr.cs`, run with `-c Release` at load averages 9–10
  - `cs1977.cs`, built only
  - `aotdyn.cs`, built with `IsAotCompatible=true`
  - `interp.cs`, with `DynamicCodeSupport=false`

  Outputs are quoted in each section. [^lab]
- `dotnet/lab-setup.md` Step 13 method — x64 re-run of the timings on 2026-12-02 on an Intel Core i7-10750H laptop (6 cores and 12 threads) on AC power, Windows 11 Pro build 26300, power plan "Performance". Smart App Control blocked the locally built probe natively there, both its apphost `.exe` and, with `UseAppHost=false`, its `.dll` (`FileLoadException`, 0x800711C7), so native Windows timings were not taken. The macOS `expr.cs` was not kept, so its timing part was rebuilt from this doc: the predicate `p => p.Age > 30 && p.City == "Hanoi"` compiled 2,000 times per round each way; 20,000,000 calls per round for compiled delegates, lambdas and getters, 1,000,000 for the interpreted delegate, 5,000,000 for `PropertyInfo.GetValue`; the `Age` getter built 1,000 times as an expression and 100,000 times with `CreateDelegate`; the first `dc.Inc()` timed once before the rounds, then 20,000,000 `dc.Inc()` statements against a static `Inc()` loop whose receiver lives in a closure. Five rounds; the ranges quote rounds 2–5 of two runs, in the `mcr.microsoft.com/dotnet/sdk:10.0.401` linux/amd64 container (.NET 10.0.12, Ubuntu 24.04.5, Release) in Docker Desktop 29.9.2's WSL2 VM (12 virtual CPUs), with `--network none`. Each run started only when the host's mean `\Processor(_Total)\% Processor Time` was below 10% and its mean `\System\Processor Queue Length` below 2 over 10 one-second `Get-Counter` samples (6.5% and 8.5%, queue 0). Two follow-up pairs of runs, with and without `DOTNET_EnableWriteXorExecute=0`, measured `Compile()` at 126–156 µs and 133–161 µs, so that switch does not explain the x64 `Compile()` cost. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-timing/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-timing/README.md) (`results/phase2-20261202-182817/` and `results/phase2-20261202-190530/` in its `out.tar.gz`). [^x64]
- `dotnet/lab-setup.md` Windows section (Steps 20–22), native timing pass on 2026-12-03, 02:20–02:50 UTC+7, run alone on the machine: the same laptop on AC power, Windows 11 Pro build 26300, power plan "Performance", Smart App Control off, labelled "Windows 11 x64 native (Smart App Control off)"; SDK 10.0.401, runtime 10.0.12. The same `expr.cs`, built natively with `dotnet build -c Release`, ran as `dotnet expr.dll` twice, each after the same quiet check (8.7% and 7.6%, queue 0.3 and 0.1), with no `DOTNET_*` variable set; the ranges quote rounds 2–5 of the two runs, and round 1 and the first `dynamic` call separately. The compiled delegate's `Target` was again a `Closure` and the interpreted one's a `Func<object[], object>`. Superseded: a first native pass at 00:45–01:23 the same night, whose runs inherited empty `DOTNET_*` variables from a driver bug, gave `Compile()` 167–191 µs, the expression getter 61–80 µs, `PropertyInfo.GetValue` 14.3–25.5 ns, the interpreted call 103–201 ns (round 1: 215–233 ns) and a first `dynamic` call of 35–43 ms; its directions match this pass. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-timing/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-timing/README.md) (`results/phase2-native-20261203-022036/` in its `out.tar.gz`; the console log is `out/wave-b-rerun.txt` in [`research/dotnet/windows-lab-2026-12-02/dotnet-native/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-native/README.md)). [^winnative-timed]
- `research/dotnet/m2-timing-2026-12-03/` — quiet M2 timing pass on 2026-12-03, `expr` at 21:18–21:20 UTC+7, run alone on the machine with OrbStack and every container stopped: the lab's Apple M2 (8 cores, 16 GiB), macOS 26.1 (25B78), on AC power, labelled "quiet re-run with the rebuilt probe"; SDK 10.0.404, runtime 10.0.15 (Homebrew `dotnet@10`), Arm64. The `expr.cs` of the x64 and native Windows entries above (source in `research/dotnet/windows-lab-2026-12-02/dotnet-timing/probes/expr/`; the original macOS `expr.cs` was not kept), built with `dotnet build -c Release`, ran as `dotnet expr.dll` twice, with no runtime switch set by the driver: `run-mac.sh` exports `PATH` (Homebrew's `dotnet@10` first), `DOTNET_ROOT`, `DOTNET_CLI_TELEMETRY_OPTOUT=1`, `LOAD_LIMIT` (2.0) and `LOAD_WAIT` (1,800 s), and no other `DOTNET_*` variable; `pingpong` and `expr` do not print their environment, so no output confirms that none was inherited from the shell. Each run started only once the one-minute load average was below 2 (`quiet.sh`, `LOAD_LIMIT=2.0`): both gates were reached, at loads 1.95 and 1.80. The ranges quote rounds 2–5 of the two runs, and round 1 and the first `dynamic` call (18,844 µs and 19,767 µs) separately. The compiled delegate's `Target` was a `Closure` and the interpreted one's a `Func<object[], object>`, as on x64. [^m2quiet]
- [Build expression trees](https://learn.microsoft.com/en-us/dotnet/csharp/advanced-topics/expression-trees/expression-trees-building) — Microsoft, living. Rank 1. Backs: trees are immutable and built from the leaves up. [^building]
- [Translate expression trees](https://learn.microsoft.com/en-us/dotnet/csharp/advanced-topics/expression-trees/expression-trees-translating) — Microsoft, living. Rank 1. Backs: `ExpressionVisitor` builds a modified copy and reuses nodes. [^translating]
- [Execute expression trees](https://learn.microsoft.com/en-us/dotnet/csharp/advanced-topics/expression-trees/expression-trees-execution) — Microsoft, living. Rank 1. Backs: lambda expressions create closures over referenced locals. [^execution]
- [LambdaExpression.Compile Method](https://learn.microsoft.com/en-us/dotnet/api/system.linq.expressions.lambdaexpression.compile) — Microsoft, living. Rank 1. Backs: `preferInterpretation`. [^compile-api]
- [LambdaExpression.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Linq.Expressions/src/System/Linq/Expressions/LambdaExpression.cs) — .NET runtime team, 2025. Rank 1. Backs: `CanCompileToIL => RuntimeFeature.IsDynamicCodeSupported` and the interpreter fallback. [^lambda-src]
- [Microsoft.NET.Sdk.targets, release/10.0.1xx](https://github.com/dotnet/sdk/blob/release/10.0.1xx/src/Tasks/Microsoft.NET.Build.Tasks/targets/Microsoft.NET.Sdk.targets) — .NET SDK team, 2025. Rank 1. Backs: `DynamicCodeSupport` sets the `IsDynamicCodeSupported` runtime option. [^sdk-targets]
- [Native AOT deployment](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/) — Microsoft, living. Rank 1. Backs: `System.Linq.Expressions` always interpreted under Native AOT. [^aot]
- [MethodInfo.CreateDelegate Method](https://learn.microsoft.com/en-us/dotnet/api/system.reflection.methodinfo.createdelegate) — Microsoft, living. Rank 1. Backs: creates a typed delegate from a method. [^createdelegate]
- [Using type dynamic](https://learn.microsoft.com/en-us/dotnet/csharp/advanced-topics/interop/using-type-dynamic) — Microsoft, living. Rank 1. Backs: no static checking; results are `dynamic`; overload resolution at run time. [^dynamic-use]
- [Built-in reference types: dynamic](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/reference-types) — Microsoft, living. Rank 1. Backs: `dynamic` compiles to `object` and exists only at compile time. [^dynamic-ref]
- [Dynamic Language Runtime overview](https://learn.microsoft.com/en-us/dotnet/framework/reflection-and-codedom/dynamic-language-runtime-overview) — Microsoft, living. Rank 1. Backs: call-site caching. [^dlr]
- [Resolve errors and warnings for dynamic binding](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/compiler-messages/dynamic-type-and-binding-errors) — Microsoft, living. Rank 1. Backs: CS1977 and the cast-first fix. [^dyn-errors]
- [ExpandoObject Class](https://learn.microsoft.com/en-us/dotnet/api/system.dynamic.expandoobject) — Microsoft, living. Rank 1. Backs: members added and removed at run time; `IDictionary<string, object>`. [^expando]
- [DynamicObject Class](https://learn.microsoft.com/en-us/dotnet/api/system.dynamic.dynamicobject) — Microsoft, living. Rank 1. Backs: base class for dynamic behavior. [^dynamicobject]

## Related
- `dotnet/collections-and-linq/linq.md` — expression trees from lambdas, `IQueryable` and a toy provider.
- `dotnet/metaprogramming/reflection-and-attributes.md` — `PropertyInfo`, `MethodInfo` and trimming annotations.
- `dotnet/metaprogramming/source-generators.md` — compile-time code generation, the AOT-friendly alternative.
- `dotnet/runtime/jit-tiering-and-aot.md` — Native AOT and `IsDynamicCodeSupported`.
