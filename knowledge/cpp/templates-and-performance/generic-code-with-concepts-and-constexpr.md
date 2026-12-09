---
schema: knowledge-doc/v1
type: concept
topic: cpp/templates-and-performance
status: verified
applies-to: ["C++ Core Guidelines, edition dated Jun 14, 2026", "Google C++ Style Guide targeting C++20, as read on 2026-12-09", "cppreference constexpr and constraints pages, as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, templates, generic-programming, concepts, constraints, constexpr, template-metaprogramming, core-guidelines, google-style]
ranked-sources: true
---

# Generic and compile-time C++: templates, concepts and constexpr

## Summary
**TL;DR:** The C++ Core Guidelines want a template to express an algorithm or container over many types, a concept to state what the template needs from each argument (T.10), and a `constexpr` function, not template metaprogramming, to compute a value at compile time (T.123) ✅[^cg]. `constexpr` allows compile-time evaluation and does not guarantee it (F.4) ✅[^cg]. The Google C++ Style Guide is more cautious for its own code: "Use concepts sparingly" and "Avoid complicated template programming" ✅[^google].
**Use this when:** you design a template's interface, decide whether a concept or a `constexpr` is worth adding, review generic code, or need to tell what each guide really says from the folklore around templates.
**Not this doc:** the rule-by-rule catalog, with the performance rules → [template-constexpr-and-performance-rules.md](template-constexpr-and-performance-rules.md); the steps to add a concept to one template → [constrain-a-template-with-a-concept.md](constrain-a-template-with-a-concept.md).

## Problem
A template written as `template<typename T>` says nothing about what `T` must be able to do. The Core Guidelines describe the result: template programming has suffered from a weak distinction between a template's interface and its implementation, and before concepts that distinction had no direct language support ✅[^cg]. The reader pays in error messages: Google's guide says template metaprogramming often leads to extremely poor compile-time error messages, because the complicated implementation details become visible when the user does something wrong ✅[^google]. cppreference describes what constraints change: violations are detected at compile time, early in template instantiation, which leads to error messages that are easy to follow ✅[^cppref-constraints].

Three beliefs then steer people wrong, and the Edge cases table below sets each against the sources:
- "Templates always bloat the code."
- "`constexpr` means the call runs at compile time."
- "The more constraints a template has, the better."

## Mental model
**Analogy:** a template is a job advert for "anyone". A concept is the requirements line in that advert ("must hold a driving licence"): an applicant who does not qualify is turned away at the door with a clear reason, not halfway through the first shift. `constexpr` is a permission slip, not an order: it says the work may be done before opening time when someone needs the result that early; otherwise it is done during the day as usual.

In the guides' own words: concepts are requirements on template arguments presented as compile-time predicates, standardized in C++20 ✅[^cg], and `constexpr` "does not guarantee compile-time evaluation" ✅[^cg].

**Artifact** (illustrative, not run):
```cpp
#include <concepts>

template<std::integral T>            // the requirements line: T must be an integer type
constexpr T twice(T v) { return v + v; }

constexpr int a = twice(21);         // a constexpr variable requires compile-time evaluation
int b = twice(read_input());         // read_input() is a run-time value: evaluated at run time
// twice(1.5);                       // rejected: double does not satisfy std::integral
```

## How it works
The abbreviations used below: TMP = template metaprogramming; SFINAE = "substitution failure is not an error", the older overload-selection technique behind `std::enable_if`; ABI = application binary interface; AST = abstract syntax tree; STL = Standard Template Library.

### 1. Templates raise the level of abstraction (Core Guidelines T.1 to T.3)
1. **T.1, "Use templates to raise the level of abstraction of code".** The stated reason is "Generality. Reuse. Efficiency. Encourages consistent definition of user types." ✅[^cg]
2. **T.2, "Use templates to express algorithms that apply to many argument types".** The reason is generality, minimizing the amount of source code, interoperability and reuse; the guideline calls this the foundation of the STL, where a single `find` works with any kind of input range ✅[^cg]. Its note sets the limit: do not use a template unless you have a realistic need for more than one template argument type, and "Don’t overabstract" ✅[^cg].
3. **T.3, "Use templates to express containers and ranges".** A container needs an element type, and passing it as a template argument is general, reusable and type safe ✅[^cg]. The bad alternative shown is a `void*` container with casts, which hides the structure of the program from the type system and the optimizer ✅[^cg]. The stated exception: for an ABI-stable interface you might have to provide a base implementation and express the type-safe template in terms of it ✅[^cg].

### 2. Concepts state what a template needs (T.10, T.11, T.20 to T.26, T.41)
1. **T.10, "Specify concepts for all template arguments".** The reason is correctness and readability: the assumed meaning of a template argument is fundamental to the template's interface, and a concept "dramatically improves documentation and error handling for the template" ✅[^cg]. Plain `typename` (or `auto`) is the least constraining concept and should be used only rarely, when nothing more than “it’s a type” can be assumed ✅[^cg]. Enforcement: flag template type arguments without concepts ✅[^cg].
2. **T.11, "Whenever possible use standard concepts".** Standard concepts save the work of thinking up your own, are better thought out than what can be done in a hurry, and improve interoperability; unless you are creating a new generic library, most of the concepts you need are already defined by the standard library ✅[^cg].
3. **T.20, "Avoid “concepts” without meaningful semantics".** Concepts are meant to express semantic notions such as "a number" or "a range"; simple constraints such as "has a `+` operator" should be used only as building blocks for meaningful concepts, rather than in user code ✅[^cg]. A concept with several operations has a far lower chance of accidentally matching a type than a single-operation concept ✅[^cg].
4. **T.21, "Require a complete set of operations for a concept".** Reasons: ease of comprehension, improved interoperability, help for implementers and maintainers ✅[^cg]. T.1 gives the same point from the template's side: the aim is to minimize requirements on template arguments, but the absolutely minimal requirements of one implementation are rarely a meaningful concept ✅[^cg].
5. **T.22, "Specify axioms for concepts".** A meaningful concept has a semantic meaning, and expressing it informally, semi-formally or formally makes the concept comprehensible and can catch conceptual errors ✅[^cg].
6. **T.23 and T.24.** A refined concept is told apart from its general case by adding new use patterns, because otherwise the compiler cannot distinguish them automatically; two concepts with exactly the same requirements are logically equivalent ✅[^cg]. For concepts that differ only in semantics, T.24 says to use tag classes or traits ✅[^cg].
7. **T.25, "Avoid complementary constraints".** Reason: clarity and maintainability; functions with complementary requirements expressed using negation are brittle ✅[^cg].
8. **T.26, "Prefer to define concepts in terms of use-patterns rather than simple syntax".** The definition is more readable, corresponds directly to what a user has to write, and takes conversions into account ✅[^cg].
9. **T.41, "Require only essential properties in a template’s concepts".** Reason: keep interfaces simple and stable. A property that is not essential, such as the debug output in the guideline's `sort` example, is left out of the concept and so checked only at instantiation time, which the guideline calls "a worthwhile tradeoff" ✅[^cg].

### 3. Keep metaprogramming rare; compute values with constexpr functions (T.120 to T.124)
1. The Guidelines define metaprogramming as programming where at least one input or one result is a type ✅[^cg].
2. **T.120, "Use template metaprogramming only when you really need to".** TMP "is hard to get right, slows down compilation, and is often very hard to maintain"; the same rule grants that there are real-world examples where it performs better than any alternative short of expert-level assembly code ✅[^cg]. It lists `enable_if` as a bad example with the advice to use concepts instead, and gives the alternative: if the result is a value rather than a type, use a `constexpr` function ✅[^cg].
3. **T.121, "Use template metaprogramming primarily to emulate concepts".** This is for code where C++20 is not available; the guideline notes such code is much simpler using concepts ✅[^cg].
4. **T.122, "Use templates (usually template aliases) to compute types at compile time".** The reason given: TMP is the only directly supported and half-way principled way of generating types at compile time ✅[^cg].
5. **T.123, "Use constexpr functions to compute values at compile time".** A function is the most obvious and conventional way to express computing a value, and a `constexpr` function often implies less compile-time overhead than the alternatives; enforcement is to flag template metaprograms that yield a value ✅[^cg].
6. **T.124, "Prefer to use standard-library TMP facilities".** Facilities such as `conditional`, `enable_if` and `tuple` are portable and can be assumed to be known ✅[^cg].

### 4. What constexpr promises (F.4, Per.11)
1. **F.4, "If a function might have to be evaluated at compile time, declare it constexpr".** The reason: `constexpr` is needed to tell the compiler to allow compile-time evaluation ✅[^cg].
2. The promise is limited: the function can be evaluated at compile time for constant-expression arguments if the programmer requires it or the compiler decides to do so to optimize ✅[^cg].
3. F.4 also says "Don’t try to make all functions constexpr. Most computation is best done at run time." An API that might eventually depend on high-level run-time configuration or business logic should not be made `constexpr` ✅[^cg].
4. F.4's enforcement is "Impossible and unnecessary": the compiler gives an error when a non-`constexpr` function is called where a constant is required ✅[^cg].
5. **Per.11, "Move computation from run time to compile time".** Reasons: to decrease code size and run time, to avoid data races by using constants, and to catch errors at compile time ✅[^cg].

### 5. The Google C++ Style Guide's rules (Google's own, for code targeting C++20)
Google's guide says its code should currently target C++20 ✅[^google].
1. **Template metaprogramming: "Avoid complicated template programming."** Google lists as pros that it allows extremely flexible interfaces that are type safe and high performance, and as cons that the techniques are often obscure to anyone but language experts and that it makes the job of refactoring tools harder ✅[^google]. Its decision: TMP is best used in a small number of low-level components where the extra maintenance burden is spread over a large number of uses ✅[^google]. If you use recursive template instantiations, type lists, metafunctions, expression templates or SFINAE, "there’s a good chance you’ve gone too far" ✅[^google]. When TMP is used, it should be hidden as an implementation detail whenever possible so that user-facing headers are readable ✅[^google].
2. **Concepts and constraints: "Use concepts sparingly."** In general they should only be used where templates would have been used prior to C++20; avoid introducing new concepts in headers unless the headers are marked internal to the library; prefer constraints over template metaprogramming ✅[^google]. Predefined standard-library concepts should be preferred to type traits when equivalent ones exist, and existing concepts or traits are not to be re-implemented by hand ✅[^google]. New concept declarations "should be rare" and defined only internally within a library, not exposed at API boundaries ✅[^google]. Google's default is to leave code as an ordinary template unless you can demonstrate that concepts or constraints give a significant improvement for that case ✅[^google].
3. **constexpr: "Use constexpr to define true constants or to ensure constant initialization."** Google's stated con: marking something `constexpr` prematurely may cause migration problems if it later has to be downgraded ✅[^google]. Its decision: avoid complexifying function definitions to enable their use with `constexpr`, and "Do not use constexpr or consteval to force inlining" ✅[^google].

## Worked example
Both runs below are the Core Guidelines' own examples, with their values.

**Run 1: one `constexpr` function, four calls (F.4).**
```cpp
constexpr int min(int x, int y) { return x < y ? x : y; }

void test(int v)
{
    int m1 = min(-1, 2);            // probably compile-time evaluation
    constexpr int m2 = min(-1, 2);  // compile-time evaluation
    int m3 = min(-1, v);            // run-time evaluation
    constexpr int m4 = min(-1, v);  // error: cannot evaluate at compile time
}
```
The comments are the guideline's ✅[^cg]. Reading them in order: `m1` has constant arguments but nothing requires a constant, so the compiler may or may not evaluate early; `m2` requires a constant, so evaluation happens at compile time; `m3` has a run-time argument `v`, so it runs at run time; `m4` requires a constant from a run-time argument and does not compile.

**Run 2: a one-operation concept accepts the wrong type (T.20).**
1. `Addable` requires only `a + b`. A function `algo` constrained by it returns `a + b`.
2. Called with the integers 7 and 9, `algo` returns 16.
3. Called with the strings "7" and "9", it returns "79": `string` has a `+` too, so the concept accepts it ✅[^cg]. The guideline's comment: "Maybe the concatenation was expected. More likely, it was an accident." ✅[^cg]
4. Replace `Addable` with `Number`, which requires `+`, `-`, `*` and `/`. The integer call still returns 16; the string call is now an error, because `string` is not a `Number` ✅[^cg].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "Templates always bloat the code" | The Guidelines do not say this. T.1 lists efficiency among the reasons to use templates ✅[^cg]. They name specific causes of bloat: in a class template, non-virtual functions are instantiated only if used but virtual functions every time (T.5 note), and templating a class hierarchy with many functions, especially virtual ones, can lead to code bloat (T.80) ✅[^cg] | Bloat comes from code generated per instantiation that nobody calls or that does not depend on the argument. T.84's cure is a non-template core with a thin typed wrapper, so that there is only one copy of the shared operations; its stated reasons are to improve stability of code and avoid code bloat ✅[^cg] |
| "`constexpr` means the call runs at compile time" | False for a function: see Run 1 (`m1` "probably", `m3` at run time) | F.4: `constexpr` "does not guarantee compile-time evaluation" ✅[^cg]. cppreference words the specifier as declaring that it is possible to evaluate the value at compile time ✅[^cppref-constexpr] |
| A `constexpr` variable | Until C++26 the full-expression of its initialization must be a constant expression (since C++26 the page says it must be constant-initializable), and the specifier on an object declaration implies `const` ✅[^cppref-constexpr] | This is why `m2` forces compile-time evaluation and `m4` is an error in Run 1 |
| "More constraints are always better" | Not per either guide. T.41 keeps non-essential properties out of the concept to keep the interface simple and stable ✅[^cg]. T.1's bad example requires exactly the operators one implementation uses and so overconstrains implementers ✅[^cg]. Google says not to define concepts that duplicate the function body or impose requirements that are obvious from reading the body ✅[^google] | A constraint is part of the interface: every extra one is something users must satisfy and maintainers must keep true |
| Constraining with the fewest operators possible | Also not the aim: single-operation concepts match types by accident (Run 2) | T.20 and T.21 above; the Guidelines want a complete, meaningful set of operations |
| Two overloads with different constraints | The more constrained one is selected, but only when one constraint can be proven to imply the other from identical atomic constraints; expressions are not analyzed for equivalence, so `N > 0` does not subsume `N >= 0` ✅[^cppref-constraints] | T.23: the compiler can determine refinement based on the sets of required operations ✅[^cg] |
| No C++20 compiler | T.121: emulate concepts with TMP; T.48: fake them with `enable_if`, "the best we can do without direct concept support" ✅[^cg] | Concepts were standardized in C++20 |
| A function that may later need run-time data | F.4 says such an API should not be made `constexpr` | Functions that depended on it would have to be refactored or drop `constexpr` ✅[^cg]; Google names the same risk as a migration problem (How it works 5.3) |
| Semantic requirements (for example, "addition is commutative") | The two guides differ (⚖️ open conflict, rank 1 versus rank 1). The Guidelines want concepts to carry semantics and axioms (T.20, T.22) ✅[^cg]. Google: "Do not use any concept whose primary benefits would come from a semantic (or otherwise unenforced) constraint"; requirements unenforced at compile time should be imposed via comments, assertions or tests ✅[^google] | Google's reason is that concepts should be statically verifiable by the compiler ✅[^google]; the Guidelines' reason is that the ability to specify meaningful semantics is a defining characteristic of a true concept, as opposed to a syntactic constraint ✅[^cg]. Neither source rules on the other |

## Trade-offs
The first three rows are where the two guides differ (⚖️ open conflict: Core Guidelines rank 1 versus Google C++ Style Guide rank 1). Each cell reports that guide's own stated reason; the sources pick no winner between them, and Google's rules are rules for Google's codebase.

| Option | Gains | Costs |
|---|---|---|
| A concept on every template argument (Core Guidelines T.10) | Correctness and readability; better documentation and error handling for the template ✅[^cg] | The costs Google lists for concepts: at API boundaries they increase code coupling, rigidity and ossification, and they can replicate logic from the function body ✅[^google] |
| Concepts only where a pre-C++20 template would have been used, new ones rare and internal (Google) | Google lists the costs above as cons and then limits where concepts are used; it still credits concepts with much better error messages and less boilerplate for compile-time constraints ✅[^google] | Arguments left as plain `typename`, which the Guidelines call the least constraining concept, to be used only rarely (T.10) |
| Syntax: `template<Concept T>` or `requires(Concept<T>)` | The Guidelines call the `template<input_iterator Iter>` form equivalent and more succinct (T.10), and T.13 prefers the shorthand notation for simple, single-type argument concepts, for readability ✅[^cg] | Google says to avoid the `template<Concept T>` syntax and use `requires(Concept<T>)`; among its cons, concepts appear similar to class types at their usage sites, which can confuse readers ✅[^google] |
| Template metaprogramming | Flexible, type-safe, high-performance interfaces; Google names `std::tuple` and `std::function` as impossible without it ✅[^google] | Hard to get right, slower compilation, hard to maintain (T.120, above); poor error messages and harder large-scale refactoring (Google, above) |
| A `constexpr` function instead of a value-computing metaprogram | The obvious way to compute a value (T.123); smaller code and run time, no data race on a constant (Per.11) | Google: current restrictions on what is allowed in `constexpr` functions and constructors may invite obscure workarounds ✅[^google] |

## Takeaways
- Use a template when you have a realistic need for more than one argument type, and state what each argument must provide with a concept, a standard one where it exists (T.2, T.10, T.11; Google also prefers standard concepts to hand-written ones). [rule-candidate]
- Constrain with a meaningful set of operations: not a single operator (T.20), and not every incidental operation the body happens to use (T.41).
- Compute values at compile time with `constexpr` functions and keep template metaprogramming for the cases that really need it (T.120, T.123). [rule-candidate]
- Read `constexpr` on a function as "may be evaluated at compile time"; only a context that requires a constant, such as a `constexpr` variable, forces it (F.4).
- Before citing a rule about concepts, name the guide: the Core Guidelines say to constrain every template argument (plain `typename` only rarely, T.10), Google says to use concepts sparingly, and each gives its own reason.

## Verification status
- Verified: 79 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, living (edition dated Jun 14, 2026). Rank 1. Backs: Summary; Problem; Mental model; How it works 1–4; Worked example; Edge cases; Trade-offs (rules T.1–T.3, T.5, T.10, T.11, T.13, T.20–T.26, T.41, T.48, T.80, T.84, T.120–T.124, F.4, Per.11). [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Summary; Problem; How it works 5; Edge cases; Trade-offs (sections "Template Metaprogramming", "Concepts and Constraints", "Use of constexpr, constinit, and consteval", "C++ Version"). [^google]
- [constexpr specifier (since C++11)](https://en.cppreference.com/w/cpp/language/constexpr) — cppreference.com (community wiki), living. Rank 5. Backs: Edge cases, what the specifier declares and what a constexpr variable requires. [^cppref-constexpr]
- [Constraints and concepts (since C++20)](https://en.cppreference.com/w/cpp/language/constraints) — cppreference.com (community wiki), living. Rank 5. Backs: Problem, error messages; Edge cases, subsumption. [^cppref-constraints]
- `research/cpp/sources-2026-12-09/cache/` — the saved page texts every claim was checked against (local artifact).

## Related
- [template-constexpr-and-performance-rules.md](template-constexpr-and-performance-rules.md) — the catalog of template, `constexpr` and performance rules.
- [constrain-a-template-with-a-concept.md](constrain-a-template-with-a-concept.md) — the steps for one template.
- [Templates and performance](index.md) and [C++ best practices and style guides](../index.md).
- [Style guides](../style-guides/index.md) — how the Core Guidelines and the Google guide differ in purpose.
- [Functions and classes](../functions-and-classes/index.md) — the other F rules on function declarations.
- [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — compile-time checks next to run-time ones.
