---
schema: knowledge-doc/v1
type: concept
topic: dotnet/metaprogramming
status: verified
applies-to: [".NET 10 (runtime 10.0.12), macOS 26.1 arm64", "C# 14"]
last-verified: 2026-12-01
last-updated: 2026-12-02
tags: [dotnet, csharp, expression-trees, expressionvisitor, lambdaexpression, compile, preferinterpretation, native-aot, isdynamiccodesupported, createdelegate, dynamic, dlr, runtimebinderexception, expandoobject, dynamicobject]
ranked-sources: true
---

# Expression trees and `dynamic` in depth

## Summary
**TL;DR:** An expression tree can be built by hand from strings and types, and the factory methods check types as each node is built ✅[^lab]. Trees are immutable, so changing one means building a copy with an `ExpressionVisitor` ✅[^building] ✅[^translating]. Joining two lambdas' bodies without rebinding their parameters builds a tree that fails at `Compile()` ✅[^lab].

`Compile()` emits IL (intermediate language): it took 13.7–20.3 µs (microseconds) per compilation of a small predicate in the lab, and the resulting delegate ran at the speed of a normal lambda (about 1 ns, a nanosecond) ✅[^lab]. `Compile(preferInterpretation: true)` was 6–25 times cheaper to build and 50–100 times slower to call ✅[^lab]. Native AOT (ahead-of-time compilation), or any app with `DynamicCodeSupport=false`, always interprets ✅[^aot] ✅[^lab]. For a property getter, `MethodInfo.CreateDelegate` was about 100 times cheaper to build than an expression and nearly as fast to call ✅[^lab].

`dynamic` is `object` at run time with binding deferred to run time ✅[^dynamic-ref]. The first call bound in 301 µs, and later calls through the cached call site took 4–6 ns against 0.33 ns for a static call ✅[^lab] ✅[^dlr]. Under the trimming and AOT analyzers, `dynamic` warns IL2026 and IL3050 ✅[^lab].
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
   - **Measured cost.** Release build, five rounds, load average 9–10 on a shared 8-core machine, so ranges ✅[^lab]:

     | Operation | Cost |
     |---|---|
     | `Compile()` | 13.7–20.3 µs to build |
     | `Compile(true)` | 0.8–2.4 µs to build |
     | Call, compiled delegate | 0.95–1.34 ns |
     | Call, interpreted delegate | 63–101 ns |
     | Call, ordinary lambda | 1.28–1.46 ns |

     The first round, still warming up, was slower on most rows (`Compile()` 96.7 µs, interpreted call 158.7 ns) ✅[^lab].
   - **Telling them apart.** The compiled delegate's `Target` was a `System.Runtime.CompilerServices.Closure`; the interpreted one's was not ✅[^lab].
6. **Native AOT and `DynamicCodeSupport`.**
   - **Native AOT always interprets.** `System.Linq.Expressions` always uses its interpreted form under Native AOT, which is slower than compiled code ✅[^aot].
   - **You can force the same in a normal app.** The SDK (software development kit) maps the `DynamicCodeSupport` MSBuild property to the `RuntimeFeature.IsDynamicCodeSupported` switch ✅[^sdk-targets]. With `#:property DynamicCodeSupport=false`, the lab printed `IsDynamicCodeSupported=False`, and both `Compile()` and `Compile(false)` returned interpreted delegates ✅[^lab].
   - **What the analyzers flag.** With `IsAotCompatible=true`, `Expression.Property(Expression, string)` raised IL2026: "Creating Expressions requires unreferenced code because the members being referenced by the Expression may be trimmed". Compiling a compiler-built `Expression<Func<int,int>>` raised no warning ✅[^lab].
7. **Faster accessors without trees.** `MethodInfo.CreateDelegate<T>()` creates a typed delegate for a method ✅[^createdelegate], for example a property's getter. Per call, in the lab ✅[^lab]:

   | Getter | Cost per call |
   |---|---|
   | `PropertyInfo.GetValue` | 8.5–9.2 ns |
   | Compiled expression | about 1.9 ns |
   | `CreateDelegate` | 2.5–2.8 ns |
   | Direct lambda | about 1.6 ns |

   Building the getter took 23.8 µs as an expression and 0.24 µs with `CreateDelegate` ✅[^lab].
8. **`dynamic` is `object` plus a runtime binder.**
   - **No compile-time checking.** Operations on `dynamic` skip compile-time checking ✅[^dynamic-use]. Variables of type `dynamic` compile to `object`, so `dynamic` exists only at compile time ✅[^dynamic-ref].
   - **Results stay `dynamic`.** The result of most dynamic operations is itself `dynamic` ✅[^dynamic-use]. `var sum = n + 1; sum.NoSuchMethod();` compiled, then threw `RuntimeBinderException: 'int' does not contain a definition for 'NoSuchMethod'` ✅[^lab].
   - **Overloads are chosen at run time.** With a `dynamic` argument or receiver, overload resolution happens at run time ✅[^dynamic-use]. `It((dynamic)o)` for `object o = "text"` picked `It(string)`, where the static call picked `It(object)` ✅[^lab].
   - **Errors arrive at run time.** A missing member threw `RuntimeBinderException: 'Person' does not contain a definition for 'Missing'` ✅[^lab].
9. **The DLR caches each call site.** The DLR caches the operand types and the operation at each dynamic call site, so repeated operations dispatch fast ✅[^dlr]. In the lab, the first `dc.Inc()` took 301 µs (it includes loading the binder), and later calls took 4.2–5.6 ns against 0.33 ns statically ✅[^lab].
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
| `Compile()` on every request | 13.7–20.3 µs each in the lab ✅[^lab] | Nothing caches the result: each call compiled the tree again ✅[^lab]; compile once and cache the delegate per shape |
| Combined lambdas share parameter names | Names do not matter; objects do ✅[^lab] | Each lambda owns its `ParameterExpression` objects, and a tree may use only the parameters in its scope ✅[^lab]; rebind with a visitor ✅[^translating] |
| Native AOT build of expression-heavy code | Runs interpreted ✅[^aot]; the lab built no Native AOT app, but the interpreter it measured on the JIT (`Compile(true)`) was 50–100 times slower per call than compiled code ✅[^lab] | No code can be generated at run time there, so `System.Linq.Expressions` interprets ✅[^aot]; prefer source generators or `CreateDelegate` |
| `dynamic` with a lambda argument | CS1977 at compile time ✅[^dyn-errors] ✅[^lab] | A lambda must first become a delegate or expression-tree type, which a dynamically dispatched call cannot supply ✅[^dyn-errors]; cast it to a delegate type first |
| LINQ (Language-Integrated Query) extension method on `dynamic` | `RuntimeBinderException` ✅[^lab] | The runtime binder did not find the extension method ✅[^lab]; call it as a static method, or cast to the static type |
| `dynamic` used in a library meant for AOT | IL2026 and IL3050 warnings ✅[^lab] | "The 'dynamic' feature requires runtime-code generation, which is incompatible with AOT" ✅[^lab]; use interfaces, generics or source generators |

## Trade-offs
| Option | Build cost | Call cost (lab) | AOT |
|---|---|---|---|
| Ordinary code or a source generator | None at run time | About 1.3–1.6 ns | Yes |
| `CreateDelegate` | 0.24 µs | 2.5–2.8 ns | Yes, if the method is not trimmed away |
| Expression `Compile()` | 13.7–20.3 µs (a property getter: 23.8 µs) | About 1–1.9 ns | Interpreted |
| Interpreted expression | 0.8–2.4 µs | 63–101 ns | Yes |
| `PropertyInfo.GetValue` | None | 8.5–9.2 ns | Needs trimming annotations |
| `dynamic` | 301 µs first call | 4.2–5.6 ns | No (IL3050) |

## Takeaways
- Build trees for query providers, not for speed. For speed, cache the compiled delegate per expression shape. [rule-candidate]
- Rebind parameters with an `ExpressionVisitor` when combining lambdas.
- For getters and method calls, try `MethodInfo.CreateDelegate` before expression compilation.
- Expect interpreted trees under Native AOT, and measure with `DynamicCodeSupport=false` before porting.
- Keep `dynamic` at the edges (COM (Component Object Model) interop, dynamic languages, bags of JSON (JavaScript Object Notation)-like data). Do not call extension methods or pass lambdas through it, and avoid it in AOT-compatible libraries. [rule-candidate]

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- `dotnet/lab-setup.md` — the .NET SDK 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, 8 cores). Every behaviour marked with this note ran there on 2026-12-01:
  - `expr.cs`, run with `-c Release` at load averages 9–10
  - `cs1977.cs`, built only
  - `aotdyn.cs`, built with `IsAotCompatible=true`
  - `interp.cs`, with `DynamicCodeSupport=false`

  Outputs are quoted in each section. [^lab]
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
