---
schema: knowledge-doc/v1
type: how-to
topic: cpp/templates-and-performance
status: verified
applies-to: ["C++20 and later (concepts)", "C++ Core Guidelines, edition dated Jun 14, 2026", "Google C++ Style Guide as read on 2026-12-09 (targets C++20)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, templates, concepts, constraints, requires, static_assert, core-guidelines, google-style-guide]
ranked-sources: true
---

# Constrain a template with a concept

## Summary
**TL;DR:** A concept is a named set of requirements on a template argument, checked at compile time ✅[^cppref-constraints]. The C++ Core Guidelines say to specify a concept for every template argument (T.10), to take it from the standard library whenever possible (T.11), and, when one must be defined, to give it meaningful semantics and a complete set of operations (T.20, T.21) ✅[^cg]. The Google C++ Style Guide is more restrictive for Google's own code: "Use concepts sparingly." ✅[^google]
**Use this when:** you are writing or reviewing a function template or class template and must decide what to require of its type arguments, which notation to use, and how to check that a type meets the requirement.
**Not this doc:** how concepts and `constexpr` work as a mechanism → [generic-code-with-concepts-and-constexpr.md](generic-code-with-concepts-and-constexpr.md); the full table of template, `constexpr` and performance rules → [template-constexpr-and-performance-rules.md](template-constexpr-and-performance-rules.md).

## Goal & prerequisites
**End state:** every template argument of the template carries a stated requirement (or a recorded reason for having none), the requirement is a standard-library concept where one exists, and a `static_assert` shows that the types meant to satisfy it do.

**Prerequisites:**
- A compiler and build in C++20 or later: the Core Guidelines call concepts "a C++20 facility for specifying requirements for template arguments", and their concept rules assume concept support ✅[^cg].
- The project's style guide. The two guides read here differ on how freely to use concepts, and neither is the universal answer. Google's guide states Google's own rules and says that code should currently target C++20 ✅[^google].
- Plain-English picture: a concept is a job advert for a type. It lists what an applicant must be able to do, and the compiler turns away a type that cannot, before it starts work inside the template. Each concept is a predicate evaluated at compile time, and it becomes part of the interface of the template that uses it ✅[^cppref-constraints].

**Abbreviations:** GSL = Guidelines Support Library (the support library the Core Guidelines refer to). STL = Standard Template Library.

## Steps
Each step names the guide and rule id, and keeps the guide's own verb ("use", "prefer", "avoid", "should").

1. **Decide whether a template is warranted at all.**
   - Core Guidelines: use templates to raise the level of abstraction of code (T.1; reason given: generality, reuse, efficiency), to express algorithms that apply to many argument types (T.2), and to express containers and ranges (T.3) ✅[^cg].
   - T.2 adds a limit: "Don’t use a template unless you have a realistic need for more than one template argument type." It follows with "Don’t overabstract." ✅[^cg]
   - Google's own rule: "Avoid complicated template programming." Its stated reasons: code that uses templates in complicated ways is often unreadable and hard to debug or maintain, and template metaprogramming often leads to extremely poor compile-time error messages ✅[^google].
   - Google's own rule for concepts: in general, concepts and constraints "should only be used in cases where templates would have been used prior to C++20" ✅[^google].
2. **State the requirement on each template argument as a concept.**
   - Core Guidelines T.10: "Specify concepts for all template arguments". Reason: "Correctness and readability."; the assumed meaning of a template argument is fundamental to the template's interface, and a concept "dramatically improves documentation and error handling for the template" ✅[^cg].
   - T.10's note: plain `typename` (or `auto`) is the least constraining concept, and should be used only rarely, when nothing more than "it's a type" can be assumed ✅[^cg].
   - Google's rule points the other way for Google's code: prefer to leave code as an ordinary template unless you can demonstrate that concepts or constraints give a significant improvement for that particular case, such as in the error messages for a deeply nested or non-obvious requirement ✅[^google]. The saved pages do not arbitrate between the two; follow the guide your project has adopted.
3. **Prefer a standard-library concept.**
   - Core Guidelines T.11: "Whenever possible use standard concepts". Reason: standard concepts (as provided by the GSL and the ISO standard itself) save the work of thinking up your own, are better thought out than what can be managed in a hurry, and improve interoperability ✅[^cg].
   - T.11's note: unless you are creating a new generic library, most of the concepts you need will already be defined by the standard library ✅[^cg].
   - Google agrees on this point: predefined concepts in the standard library "should be preferred to type traits, when equivalent ones exist" (its example: `std::integral` where `std::is_integral_v` would have been used before C++20) ✅[^google].
   - Google also says not to manually re-implement any existing concepts or traits: use `requires(std::default_initializable<T>)` instead of `requires(requires { T v; })` ✅[^google].
4. **Only when no standard concept fits, define one that means something.**
   - Core Guidelines T.20: avoid "concepts" without meaningful semantics. Concepts are meant to express semantic notions such as "a number", "a range" of elements and "totally ordered"; simple constraints such as "has a + operator" should be used only as building blocks for meaningful concepts, rather than in user code ✅[^cg].
   - T.20's example of the risk: a one-operation `Addable` concept accepts two strings, so calling `algo` on the strings `"7"` and `"9"` yields `"79"` ✅[^cg]. Its note: concepts with multiple operations have a far lower chance of accidentally matching a type than a single-operation concept ✅[^cg].
   - T.21: require a complete set of operations for a concept. The guideline's examples of complete sets: Arithmetic is `+`, `-`, `*`, `/`, `+=`, `-=`, `*=`, `/=`; Comparable is `<`, `>`, `<=`, `>=`, `==`, `!=` ✅[^cg].
   - T.22: specify axioms for concepts. C++ does not support axioms, so the guideline writes them as comments ✅[^cg].
   - T.26: prefer to define concepts in terms of use-patterns (a `requires` expression that lists the expressions a user writes, such as `{ a == b } -> std::convertible_to<bool>;`) rather than by combining helper traits such as `has_equal<T> && has_not_equal<T>`. Reason: the definition is more readable, conversions are taken into account, and you do not have to remember the names of all the type traits ✅[^cg].
   - Google's rules for a new concept, for Google's code: new concept declarations "should be rare", and only defined internally within a library, so that they are not exposed at API (application programming interface) boundaries ✅[^google].
   - Google: do not define concepts that duplicate the function body, or that impose requirements that would be insignificant or obvious from reading the body or the resulting error messages ✅[^google].
   - Google: "Concepts should be statically verifiable by the compiler." Requirements that are unenforced at compile time should instead be imposed through comments, assertions or tests ✅[^google].
5. **Require neither too little nor too much.**
   - Core Guidelines T.1's note: a template that requires exactly the operations of a single implementation of a single algorithm (just `+=` rather than also `=` and `+`) has overconstrained maintainers; the aim is to minimize requirements, but the absolutely minimal requirements of an implementation are rarely a meaningful concept ✅[^cg].
   - T.41: require only essential properties in a template's concepts. Reason: "Keep interfaces simple and stable." Its example leaves a debug-output requirement out of a `sort` template's constraints; the cost is that checking of the non-essential property is delayed until instantiation time. "We consider this a worthwhile tradeoff." ✅[^cg]
   - T.23: differentiate a refined concept from its more general case by adding new use patterns. Reason: otherwise the compiler cannot distinguish them automatically ✅[^cg].
   - T.25: avoid complementary constraints (a pair of overloads requiring `C<T>` and `!C<T>`). Reason: clarity and maintainability; functions with complementary requirements expressed using negation are brittle ✅[^cg]. The guideline's replacement is one unconstrained general template plus one constrained with `requires C<T>`; the compiler will choose the unconstrained one only when `C<T>` is unsatisfied ✅[^cg].
6. **Pick the notation.**
   - Core Guidelines T.13: prefer the shorthand notation for simple, single-type argument concepts. Reason: readability and direct expression of an idea. Its example rates three spellings: `template<typename T> requires sortable<T>` is "Correct but verbose", `template<sortable T>` is "Better", and `void sort(sortable auto&);` is "Best" ✅[^cg].
   - Google's rule for Google's code is different: avoid the `template<Concept T>` syntax; instead, use the `requires(Concept<T>)` syntax ✅[^google].
   - Google also says to prefer constraints over template metaprogramming, and to avoid legacy constructs such as `std::enable_if<Condition>` ✅[^google].
7. **Name the concept on local variables too, where the Core Guidelines apply.** T.12: prefer concept names over `auto` for local variables. Reason: `auto` is the weakest concept, and concept names convey more meaning than just `auto`. The guideline's example marks `auto& x = v.front();` as bad and `String auto& s = v.front();` as good ✅[^cg].

The result, in one file. **Illustrative, not run.** The syntax forms are the ones shown on the saved pages; the names `Number`, `twice`, `half` and `Price` are invented here.

```cpp
#include <concepts>

// Step 4: a concept with several operations (the shape of T.20's Number example).
// The operators +, -, * and / are assumed to follow the usual mathematical rules.
template<typename T>
concept Number = requires(T a, T b) { a + b; a - b; a * b; a / b; };

// Step 6, Core Guidelines T.13: shorthand for a simple, single-type concept.
auto twice(Number auto x) { return x + x; }

// Step 3 and step 6, Google's form: a standard concept in a requires clause.
template<typename T>
    requires(std::integral<T>)
T half(T x) { return x / 2; }

// Verify, Core Guidelines T.150: let the compiler check the intended match.
struct Price { int cents; };
static_assert(std::copyable<Price>);
static_assert(Number<int>);
```

## Verify
No compiler was run for this doc. The checks below are the ones the saved pages state; the expected results are theirs.

| Check | How | Expected result |
|---|---|---|
| A class that is meant to match a concept does match it | Core Guidelines T.150: check that a class matches a concept using `static_assert`, somewhere in the code (possibly in an implementation file), for example `static_assert(Default_constructible<X>);` then build as usual ✅[^cg] | Each `static_assert` whose condition holds compiles without a diagnostic. One that fails is a compile error at that line; T.150's example marks both failing lines, `// error: X has no default constructor` and `// error: we forgot to define X's move constructor` ✅[^cg] |
| The check is in place early | Add the `static_assert` next to the class, before users instantiate templates with it | T.150's stated reason: "If you intend for a class to match a concept, verifying that early saves users’ pain." ✅[^cg] |
| No template argument is left unconstrained by accident | Review against T.10's enforcement line: "Flag template type arguments without concepts" ✅[^cg] | Every `typename` or `auto` left bare is one of the rare "it's a type" cases of step 2 |
| No single-operation concept is used directly | Review against T.20's enforcement line: flag single-operation concepts when used outside the definition of other concepts ✅[^cg] | Single-operation concepts appear only as building blocks |
| No complementary pair exists | Review against T.25's enforcement line: flag pairs of functions with `C<T>` and `!C<T>` constraints ✅[^cg] | No such pair |
| Under Google's guide: every concept is enforced | Google: do not define concepts that are not enforced by the compiler ✅[^google] | Each requirement is one the compiler checks; the rest live in comments, assertions or tests |

A limit to keep in mind: T.150's own Enforcement entry reads "Not feasible.", so the guideline offers no tool check that the `static_assert` lines exist ✅[^cg].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A wrong argument type produces a long, unreadable error from deep inside the template | The template is unconstrained, so the failure surfaces in its implementation. cppreference's illustration: sorting a `std::list` without concepts gives an invalid-operands error from inside the library followed by "50 lines of output"; with concepts, an error naming the call plus a note that the iterator concept was not satisfied ✅[^cppref-constraints] | Constrain the argument (step 2). Google lists this as a benefit of concepts: they let the compiler generate much better error messages when templates are involved ✅[^google] |
| The template is constrained, yet a use still fails late, at instantiation | The implementation uses an operation that the concept does not guarantee; T.41 says we then "might get a late compile-time error" ✅[^cg] | If the property is essential, add it to the concept. If it is not (debug output, for example), T.41 accepts the late check as a worthwhile tradeoff (step 5) |
| A call to an overloaded constrained function is ambiguous | The two concepts require the same syntax. T.24: two concepts requiring the same syntax but having different semantics lead to ambiguity unless the programmer differentiates them ✅[^cg] | T.24: use tag classes or traits to differentiate concepts that differ only in semantics ✅[^cg] |
| The refined overload is not chosen over the general one; the call is ambiguous | The refined concept restates the general one's requirements instead of naming it. In cppreference's example a concept written as `requires(T t) { --t; *t; }` is ambiguous against `Decrementable`, while one written as `Decrementable<T> && requires(T t) { *t; }` is more constrained and is selected ✅[^cppref-constraints] | Build the refined concept from the general one and add the new use pattern (T.23, step 5). T.23 notes that two concepts with exactly the same requirements are logically equivalent, with no refinement ✅[^cg] |
| An unconstrained function template with a common name wins over a more specific function | T.47: an unconstrained template argument is a perfect match for anything, so such a template can be preferred over more specific types that require minor conversions ✅[^cg] | T.47: avoid highly visible unconstrained templates with common names ✅[^cg] |
| The set of overloads with `C<T>` and `!C<T>` keeps growing and breaking | Complementary constraints. T.25: for two or more requirements the number of definitions needed can go up exponentially (2, 4, 8, 16, …) ✅[^cg] | One general template plus constrained ones. If there is no sensible unconstrained version, T.25 says to delete it: `template<typename T> void f() = delete;` ✅[^cg] |
| A type that should not be accepted is accepted | A single-operation concept matched by accident, as `Addable` matches strings in T.20 ✅[^cg] | Define the concept with its full set of operations (T.20, T.21, step 4) |
| A reasonable type is rejected, or users must add operators only to satisfy the template | Over-constraint: the concept lists every operation one implementation happens to use. T.41: if every operation used must be listed among the requirements, the interface becomes unstable, because each change to debug facilities, usage data gathering, testing support or error reporting changes the template's definition ✅[^cg] | Require only essential properties (T.41) |
| A concept in a public header makes later change hard | Google's stated cost, for Google's code: concepts, especially at API boundaries, increase code coupling, rigidity and ossification ✅[^google] | Under Google's guide, keep new concepts internal to the library (step 4) |
| A draft concept keeps changing as new uses appear | T.22's exception: an incomplete concept, or one without well-specified semantics, can still be useful, but "it should not be assumed to be stable" ✅[^cg] | Treat it as provisional and do not publish it as a stable interface |
| Reviewers read a constrained parameter as a class type | Google's stated cost: concept syntax can be confusing to readers, as concepts appear similar to class types at their usage sites ✅[^google] | Under Google's guide, use the `requires(Concept<T>)` form (step 6); under the Core Guidelines the shorthand stays the preferred form (T.13) |

## Takeaways
- Before adding a template, check for a realistic need for more than one argument type (Core Guidelines T.2). [rule-candidate]
- Under the Core Guidelines, every template argument gets a concept, a standard one whenever possible (T.10, T.11). [rule-candidate]
- A concept you define needs meaning and a complete set of operations; a single-operation concept is a building block only (T.20, T.21). [rule-candidate]
- Check each intended type-to-concept match with a `static_assert` (T.150). [rule-candidate]
- Avoid a `C<T>` and `!C<T>` pair of overloads; write one general template plus a constrained one (T.25). [rule-candidate]
- The guides disagree on two points and the sources pick no winner: how freely to use concepts (T.10 against Google's "sparingly") and which notation to write (T.13's shorthand against Google's `requires(Concept<T>)`). Follow the guide your project adopted.

## Verification status
- Verified: 59 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, living (edition dated Jun 14, 2026). Rank 1. Backs: Summary; Goal & prerequisites; Steps 1–7 (T.1, T.2, T.3, T.10, T.11, T.12, T.13, T.20, T.21, T.22, T.23, T.25, T.26, T.41); Verify (T.150 and the Enforcement lines of T.10, T.20, T.25); Troubleshooting (T.20, T.22, T.23, T.24, T.25, T.41, T.47). [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living (its own statement of Google's style). Rank 1. Backs: Summary; Goal & prerequisites; Steps 1–4 and 6 (the "Template Metaprogramming" and "Concepts and Constraints" sections); Verify; Troubleshooting. [^google]
- [Constraints and concepts (since C++20)](https://en.cppreference.com/w/cpp/language/constraints) — cppreference.com (community wiki), living. Rank 5. Backs: Summary; Goal & prerequisites; Troubleshooting (error-message illustration, the ambiguous-overload example). [^cppref-constraints]
- `research/cpp/sources-2026-12-09/` — the saved page texts (`cache/`) every claim was checked against (local artifact, not a fact source).

## Related
- [generic-code-with-concepts-and-constexpr.md](generic-code-with-concepts-and-constexpr.md) — the model: how concepts and `constexpr` work.
- [template-constexpr-and-performance-rules.md](template-constexpr-and-performance-rules.md) — the catalog of template, `constexpr` and performance rules.
- [Templates and performance](index.md) and [C++ best practices and style guides](../index.md).
- [Style guides](../style-guides/index.md) — where the Core Guidelines and the Google guide stand and how they differ.
- [Functions and classes](../functions-and-classes/index.md) — interface rules that a constrained template's signature also follows.
