---
schema: knowledge-doc/v1
type: reference
topic: cpp/templates-and-performance
status: verified
applies-to: ["C++ Core Guidelines as read on 2026-12-09", "Google C++ Style Guide (targets C++20) as read on 2026-12-09", "LLVM Coding Standards and Programmer's Manual, LLVM 24.0.0git docs as read on 2026-12-09", "clang-tidy check list, Extra Clang Tools 24.0.0git (in progress)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, templates, concepts, constexpr, auto, inline, performance, containers, core-guidelines, google-style, llvm, clang-tidy]
ranked-sources: true
---

# Template, constexpr and performance rules: catalog by guide

## Summary
**TL;DR:** The C++ Core Guidelines open their performance section with "Don't optimize without reason" (Per.1) and "Don't optimize prematurely" (Per.2), and Per.6 adds "Don't make claims about performance without measurements" ✅[^cg]. For containers they say to prefer `vector` by default (SL.con.2) ✅[^cg], and LLVM's Programmer's Manual calls `std::list` "an extremely inefficient class that is rarely useful" ✅[^llvm-pm]. The tables below give each template, `constexpr`, `auto`, `inline` and performance rule with its guide, its id, the verb the guide uses and the guide's own reason.
**Use this when:** you need the exact rule id, its strength ("don't", "prefer", "avoid", "use") and its stated reason before you cite it in a review, or you want the clang-tidy check whose name matches a rule.
**Not this doc:** how concepts and `constexpr` fit together → [generic-code-with-concepts-and-constexpr.md](generic-code-with-concepts-and-constexpr.md); constraining one template step by step → [constrain-a-template-with-a-concept.md](constrain-a-template-with-a-concept.md); measuring and tuning in general → [../../performance/index.md](../../performance/index.md).

## Scope
- **Covered:** the C++ Core Guidelines rules Per.1 to Per.30, SL.con.1 and SL.con.2, the main T (template) rules, F.4, F.5, Con.5 and ES.11; the Google C++ Style Guide rules on type deduction, `constexpr`, functions defined in header files, template metaprogramming, concepts and preincrement; the LLVM Coding Standards rules on `auto`, `inline`, preincrement, `std::endl` and `#include`; the sequential-container advice in the LLVM Programmer's Manual.
- **Whose rule:** a Google or LLVM row is that project's rule for its own code, with its own reason. This doc picks no winner where the guides differ.
- **Rule column:** the rule in the guide's own verb ("don't", "prefer", "avoid", "use"); that verb is the rule's strength.
- **Who the performance rules are for:** the Core Guidelines say the Per rules are "more restrictive and intrusive than what is needed for many (most) applications" and tell readers not to follow them naively in general code ✅[^cg].
- **Check column:** a clang-tidy check that the saved check list names. That list gives only check names, alias redirects and an "Offers fixes" column, so a check is paired with a rule by its name and prefix; what each check flags was not read. clang-tidy describes the prefixes as: `cppcoreguidelines-` "Checks related to C++ Core Guidelines", `llvm-` checks related to the LLVM coding conventions, `performance-` checks that target performance-related issues, `modernize-` "Checks that advocate usage of modern (currently “modern” means “C++11”) language constructs" ✅[^tidy].
- **No figures of our own:** no code was run for this doc. Every number is the source's.
- **Abbreviations:** ABI = application binary interface (the compiled-code contract between separately built parts); ADL = argument-dependent lookup; ODR = One Definition Rule; STL = Standard Template Library; TMP = template metaprogramming; GSL = Guidelines Support Library.

## Catalog

### Performance: C++ Core Guidelines, section Per

| Id | Rule (guide's verb) | Stated reason | Check | Source |
|---|---|---|---|---|
| Per.1 | Don't optimize without reason | With no need for optimization, the main result of the effort is more errors and higher maintenance costs | — | ✅[^cg] |
| Per.2 | Don't optimize prematurely | Elaborately optimized code is usually larger and harder to change than unoptimized code | — | ✅[^cg] |
| Per.3 | Don't optimize something that's not performance critical | Optimizing a non-performance-critical part of a program has no effect on system performance | — | ✅[^cg] |
| Per.4 | Don't assume that complicated code is necessarily faster than simple code | Simple code can be very fast; optimizers sometimes do marvels with simple code | — | ✅[^cg] |
| Per.5 | Don't assume that low-level code is necessarily faster than high-level code | Low-level code sometimes inhibits optimizations | — | ✅[^cg] |
| Per.6 | Don't make claims about performance without measurements | The field is "littered with myth and bogus folklore"; modern hardware and optimizers defy naive assumptions, and even experts are regularly surprised | — | ✅[^cg] |
| Per.7 | Design to enable optimization | The initial design often needs optimizing, and a design that ignores the possibility of later improvement is hard to change | — | ✅[^cg] |
| Per.10 | Rely on the static type system | Type violations, weak types (for example `void*`) and low-level code make the optimizer's job much harder | — | ✅[^cg] |
| Per.11 | Move computation from run time to compile time | Smaller code and less run time; constants avoid data races; errors are caught at compile time | — | ✅[^cg] |
| Per.16 | Use compact data structures | Performance is typically dominated by memory access times | — | ✅[^cg] |
| Per.18 | Space is time | Same sentence as Per.16: performance is typically dominated by memory access times | — | ✅[^cg] |
| Per.19 | Access memory predictably | Performance is very sensitive to cache performance, and cache algorithms favor simple (usually linear) access to adjacent data | — | ✅[^cg] |
| Per.12, Per.13, Per.14, Per.15, Per.17, Per.30 | Eliminate redundant aliases; Eliminate redundant indirections; Minimize the number of allocations and deallocations; Do not allocate on a critical branch; Declare the most used member of a time-critical struct first; Avoid context switches on the critical path | None given: each is a title followed by "???" (a placeholder) | — | ✅[^cg] |

### Containers

| Guide and id | Rule (guide's verb) | Stated reason | Check | Source |
|---|---|---|---|---|
| Core Guidelines SL.con.1 | Prefer using STL `array` or `vector` instead of a C array | C arrays are less safe and have no advantages over `array` and `vector`; `std::array` does not degenerate to a pointer when passed to a function and knows its size; `std::vector` can also change its size and handles memory allocation | `cppcoreguidelines-avoid-c-arrays` (alias of `modernize-avoid-c-arrays`) | ✅[^cg][^tidy-list] |
| Core Guidelines SL.con.2 | Prefer using STL `vector` by default unless you have a reason to use a different container | `vector` and `array` are the only standard containers with the fastest general-purpose access, the fastest default access pattern and the lowest space overhead | — | ✅[^cg] |
| Core Guidelines SL.con.2, exception | If you have a good reason to use another container, use that instead; if you don't need the size to change, use `array` | None beyond the Exceptions paragraph itself, which calls for "a good reason" | — | ✅[^cg] |
| LLVM Programmer's Manual, "Picking the Right Data Structure for a Task" | Choose the category first (sequential, set-like or map-like); only use a map-like container if you need one of its capabilities | The most important thing is the algorithmic properties of how you plan to access the container; map-like containers are the most expensive sort | — | ✅[^llvm-pm] |
| LLVM Programmer's Manual, sequential containers | "Pick the first in this section that will do what you want"; `SmallVector` comes before `<vector>`, `<deque>` and `<list>` in that section | None beyond that opening sentence of the section | — | ✅[^llvm-pm] |
| LLVM Programmer's Manual, `SmallVector` | For a vector that usually holds only a few elements, it is "much better" to use `SmallVector` than `vector` | It avoids relatively expensive malloc/free calls, which dwarf the cost of adding the elements | — | ✅[^llvm-pm] |
| LLVM Programmer's Manual, `SmallVector` | Without a well-motivated number of inlined elements N, it is recommended to use `SmallVector<T>` (N left out) | The default picks a number of inlined elements reasonable for allocation on the stack; a `SmallVector` object is itself large, so they are most useful on the stack | — | ✅[^llvm-pm] |
| LLVM Programmer's Manual, `<vector>` | `SmallVector<T, 0>` is often a better option than `std::vector<T>`; `std::vector` is still useful for more than `UINT32_MAX` elements or when interfacing with code that expects vectors | The advantages the manual lists for `SmallVector` | — | ✅[^llvm-pm] |
| LLVM Programmer's Manual, `<vector>` | Avoid declaring a `std::vector` inside a loop body; declare it outside and call `clear()` each iteration | It saves at least one heap allocation and free per iteration of the loop | — | ✅[^llvm-pm] |
| LLVM Programmer's Manual, `<deque>` | If possible, use `std::vector` or something cheaper | `std::deque` has significantly higher constant factor costs than `std::vector` | — | ✅[^llvm-pm] |
| LLVM Programmer's Manual, `<list>` | `std::list` is "an extremely inefficient class that is rarely useful" | It performs a heap allocation for every element inserted, so it has an extremely high constant factor, particularly for small data types; it supports only bidirectional iteration, not random access | — | ✅[^llvm-pm] |

### Templates: use and concepts (Core Guidelines T.1 to T.26)

| Id | Rule (guide's verb) | Stated reason | Check | Source |
|---|---|---|---|---|
| T.1 | Use templates to raise the level of abstraction of code | Generality, reuse, efficiency; encourages consistent definition of user types | — | ✅[^cg] |
| T.2 | Use templates to express algorithms that apply to many argument types | Generality, less source code, interoperability, reuse | — | ✅[^cg] |
| T.3 | Use templates to express containers and ranges | A container needs an element type; a template argument is general, reusable and type safe | — | ✅[^cg] |
| T.10 | Specify concepts for all template arguments | Correctness and readability; a concept dramatically improves documentation and error handling for the template | — | ✅[^cg] |
| T.11 | Whenever possible use standard concepts | They save the work of inventing concepts, are better thought out than ones made in a hurry, and improve interoperability | — | ✅[^cg] |
| T.12 | Prefer concept names over `auto` for local variables | `auto` is the weakest concept; a concept name conveys more meaning | — | ✅[^cg] |
| T.13 | Prefer the shorthand notation for simple, single-type argument concepts | Readability; direct expression of an idea | — | ✅[^cg] |
| T.20 | Avoid "concepts" without meaningful semantics | Concepts are meant to express semantic notions; a constraint such as "has a `+` operator" cannot be meaningfully specified in isolation | — | ✅[^cg] |
| T.21 | Require a complete set of operations for a concept | Ease of comprehension; improved interoperability; helps implementers and maintainers | — | ✅[^cg] |
| T.22 | Specify axioms for concepts | A useful concept has a semantic meaning; writing it down makes the concept comprehensible and can catch conceptual errors | — | ✅[^cg] |
| T.23 | Differentiate a refined concept from its more general case by adding new use patterns | Otherwise the compiler cannot distinguish them automatically | — | ✅[^cg] |
| T.24 | Use tag classes or traits to differentiate concepts that differ only in semantics | Same syntax with different semantics leads to ambiguity unless the programmer differentiates them | — | ✅[^cg] |
| T.25 | Avoid complementary constraints | Clarity and maintainability; functions with complementary requirements expressed using negation are brittle | — | ✅[^cg] |
| T.26 | Prefer to define concepts in terms of use-patterns rather than simple syntax | The definition is more readable and corresponds directly to what a user has to write; conversions are taken into account | — | ✅[^cg] |

### Templates: interfaces and definitions (Core Guidelines T.40 to T.69)

| Id | Rule (guide's verb) | Stated reason | Check | Source |
|---|---|---|---|---|
| T.40 | Use function objects to pass operations to algorithms | They can carry more information through an interface than a plain pointer to function and, in general, give better performance; the guide notes that the performance argument depends on compiler and optimizer technology | — | ✅[^cg] |
| T.41 | Require only essential properties in a template's concepts | Keep interfaces simple and stable | — | ✅[^cg] |
| T.42 | Use template aliases to simplify notation and hide implementation details | Improved readability; implementation hiding | — | ✅[^cg] |
| T.43 | Prefer `using` over `typedef` for defining aliases | Readability (the new name comes first), generality (`using` works for template aliases), uniformity | `modernize-use-using` | ✅[^cg][^tidy-list] |
| T.44 | Use function templates to deduce class template argument types (where feasible) | Writing the template argument types explicitly can be tedious and unnecessarily verbose | — | ✅[^cg] |
| T.47 | Avoid highly visible unconstrained templates with common names | An unconstrained template argument is a perfect match for anything, so it can be preferred over more specific types that need minor conversions; particularly dangerous with ADL | — | ✅[^cg] |
| T.48 | If your compiler does not support concepts, fake them with `enable_if` | That is the best we can do without direct concept support | — | ✅[^cg] |
| T.49 | Where possible, avoid type-erasure | It adds an extra level of indirection by hiding type information behind a separate compilation boundary | — | ✅[^cg] |
| T.60 | Minimize a template's context dependencies | Eases understanding; minimizes errors from unexpected dependencies; eases tool creation | — | ✅[^cg] |
| T.61 | Do not over-parameterize members | A member that does not depend on a template parameter cannot be used except for a specific template argument; this limits use and typically increases code size | — | ✅[^cg] |
| T.62 | Place non-dependent class template members in a non-templated base class | They can then be used without specifying template arguments and without template instantiation | — | ✅[^cg] |
| T.64 | Use specialization to provide alternative implementations of class templates | A template defines a general interface; specialization provides alternative implementations of it | — | ✅[^cg] |
| T.65 | Use tag dispatch to provide alternative implementations of a function | It selects implementations based on specific properties of an argument type; performance | — | ✅[^cg] |
| T.68 | Use `{}` rather than `()` within templates to avoid ambiguities | `()` is vulnerable to grammar ambiguities | — | ✅[^cg] |
| T.69 | Inside a template, don't make an unqualified non-member function call unless you intend it to be a customization point | Provide only intended flexibility; avoid vulnerability to accidental environmental changes | — | ✅[^cg] |
| T.67 | Use specialization to provide alternative implementations for irregular types | None given: the Reason is "???" (a placeholder) | — | ✅[^cg] |

### Template metaprogramming and concepts as a style choice

| Guide and id | Rule (guide's verb) | Stated reason | Check | Source |
|---|---|---|---|---|
| Core Guidelines T.120 | Use template metaprogramming only when you really need to | It is hard to get right, slows down compilation and is often very hard to maintain; the guide adds that real-world cases exist where it performs better than any alternative short of expert-level assembly code | — | ✅[^cg] |
| Core Guidelines T.121 | Use template metaprogramming primarily to emulate concepts | Where C++20 is not available, concepts have to be emulated with TMP | — | ✅[^cg] |
| Core Guidelines T.122 | Use templates (usually template aliases) to compute types at compile time | TMP is the only directly supported and half-way principled way of generating types at compile time | — | ✅[^cg] |
| Core Guidelines T.123 | Use `constexpr` functions to compute values at compile time | A function is the most obvious and conventional way to express computing a value; often a `constexpr` function implies less compile-time overhead than alternatives | — | ✅[^cg] |
| Core Guidelines T.124 | Prefer to use standard-library TMP facilities | Standard facilities such as `conditional`, `enable_if` and `tuple` are portable and can be assumed to be known | — | ✅[^cg] |
| Core Guidelines T.125 | If you need to go beyond the standard-library TMP facilities, use an existing library | Advanced TMP facilities are not easy to get; write your own "only if you really have to" | — | ✅[^cg] |
| Google guide, "Template Metaprogramming" | Avoid complicated template programming | The techniques are often obscure to anyone but language experts; such code is often unreadable and hard to debug or maintain, and gives extremely poor compile-time error messages | — | ✅[^google] |
| Google guide, "Concepts and Constraints" | Use concepts sparingly; in general use them only where templates would have been used prior to C++20; prefer constraints over template metaprogramming; avoid `std::enable_if` and the `template<Concept T>` syntax, and use `requires(Concept<T>)` instead | Concepts can make code significantly more complex and difficult to understand, and at API boundaries increase code coupling, rigidity and ossification | `modernize-use-constraints` | ✅[^google][^tidy-list] |

### `constexpr`

| Guide and id | Rule (guide's verb) | Stated reason | Check | Source |
|---|---|---|---|---|
| Core Guidelines F.4 | If a function might have to be evaluated at compile time, declare it `constexpr` | `constexpr` is needed to tell the compiler to allow compile-time evaluation | — | ✅[^cg] |
| Core Guidelines F.4, notes | Don't try to make all functions `constexpr`; an API that might eventually depend on high-level run-time configuration or business logic should not be made `constexpr` | Most computation is best done at run time; the dependent `constexpr` functions would have to be refactored or drop `constexpr` | — | ✅[^cg] |
| Core Guidelines Con.5 | Use `constexpr` for values that can be computed at compile time | Better performance, better compile-time checking, guaranteed compile-time evaluation, no possibility of race conditions | — | ✅[^cg] |
| Core Guidelines Per.11, T.123 | See the Performance and Template metaprogramming tables above | — | — | — |
| Google guide, "Use of constexpr, constinit, and consteval" | Use `constexpr` to define true constants or to ensure constant initialization; avoid complexifying function definitions to enable their use with `constexpr`; do not use `constexpr` or `consteval` to force inlining | `constexpr` definitions enable a more robust specification of the constant parts of an interface; marking something `constexpr` prematurely may cause migration problems if it later has to be downgraded | — | ✅[^google] |

### `auto` and type deduction

| Guide and id | Rule (guide's verb) | Stated reason | Check | Source |
|---|---|---|---|---|
| Core Guidelines ES.11 | Use `auto` to avoid redundant repetition of type names; exception: avoid `auto` for initializer lists and where you know exactly which type you want and an initializer might require conversion | Simple repetition is tedious and error-prone; with `auto` the declared name is in a fixed position, which increases readability | `modernize-use-auto` | ✅[^cg][^tidy-list] |
| Google guide, "Type Deduction (including auto)" | Use type deduction only if it makes the code clearer to readers who aren't familiar with the project, or if it makes the code safer; do not use it merely to avoid the inconvenience of writing an explicit type | Code is usually clearer when types are explicit, especially when deduction depends on distant code; readers are not necessarily on your team, so types that feel like clutter to you often inform them | — | ✅[^google] |
| LLVM Coding Standards, "Use auto Type Deduction to Make Code More Readable" | Use `auto` if and only if it makes the code more readable or easier to maintain; don't "almost always" use `auto`; do use it where the type is already obvious from the context, such as `cast<Foo>(...)` | LLVM takes "a more moderate stance" than "almost always auto"; `auto` also works well where the type would have been abstracted away anyway, such as a container's iterator typedef | — | ✅[^llvm-cs] |
| LLVM Coding Standards, "Beware unnecessary copies with auto" | Use `auto &` for values and `auto *` for pointers unless you need to make a copy | The default behavior of `auto` is a copy; in range-based for loops careless copies are expensive | `llvm-qualified-auto` (alias of `readability-qualified-auto`), `performance-for-range-copy` | ✅[^llvm-cs][^tidy-list] |

### `inline` and functions defined in headers

| Guide and id | Rule (guide's verb) | Stated reason | Check | Source |
|---|---|---|---|---|
| Core Guidelines F.5 | If a function is very small and time-critical, declare it `inline` | Some optimizers inline well without hints, "but don't rely on it. Measure!"; specifying `inline` encourages the compiler to do a better job | — | ✅[^cg] |
| Core Guidelines F.5, exception and note | Do not put an inline function in what is meant to be a stable interface unless you are certain it will not change; consider making functions out of line if they are more than three statements and can be declared out of line | An inline function is part of the ABI | — | ✅[^cg] |
| Google guide, "Defining Functions in Header Files" | Only define a function at its public declaration if it is short, "say, 10 lines or fewer"; put longer bodies in the `.cc` file unless they must be in the header for performance or technical reasons | A definition in the public API makes the API harder to skim and exposes implementation details | — | ✅[^google] |
| Google guide, "Defining Functions in Header Files" | A definition in a header file must be ODR-safe: it has the `inline` specifier, or is implicitly inline as a function template or a function defined in a class body when first declared | The One Definition Rule often requires the `inline` keyword for things defined in header files | — | ✅[^google] |
| LLVM Coding Standards, "Don't use inline when defining a function in a class definition" | Don't put the `inline` keyword on a member function defined in a class definition | Such a member function is implicitly inline | `readability-redundant-inline-specifier` | ✅[^llvm-cs][^tidy-list] |

### Small performance habits (LLVM and Google)

| Guide and id | Rule (guide's verb) | Stated reason | Check | Source |
|---|---|---|---|---|
| LLVM Coding Standards, "Prefer Preincrement" | Use preincrementation whenever possible | Preincrement (`++X`) may be no slower than postincrement (`X++`) and could be a lot faster; postincrement makes a copy of the value, which for iterators "can be a huge issue" | — | ✅[^llvm-cs] |
| Google guide, "Preincrement and Predecrement" | Use the prefix form (`++i`) unless you need postfix semantics | The prefix form is generally more readable, is never less efficient, and can be more efficient because it needs no copy of the earlier value | — | ✅[^google] |
| LLVM Coding Standards, "Avoid std::endl" | It's better to use a literal `'\n'` | `std::endl` also flushes the output stream, and most of the time you probably have no reason to flush | `performance-avoid-endl` | ✅[^llvm-cs][^tidy-list] |
| LLVM Coding Standards, "#include as Little as Possible" | Don't `#include` unless you have to, especially in header files; you must still include all of the header files you are using, directly or indirectly | `#include` hurts compile time performance; a pointer or reference to a class does not need the class's header | — | ✅[^llvm-cs] |
| LLVM Coding Standards, "#include <iostream> is Forbidden" | `#include <iostream>` in library files is forbidden | Many common implementations transparently inject a static constructor into every translation unit that includes it | — | ✅[^llvm-cs] |

## Lookup notes
- **"`inline` makes code faster."** No source here says the keyword does that. F.5 limits it to functions that are "very small and time-critical", says not to rely on optimizers inlining without hints, and to measure ✅[^cg]. The Google guide uses `inline` as the marker that makes a header definition ODR-safe, and says a header definition "can lead to more efficient object code" for small functions because the compiler is then able to expand it inline ✅[^google].
- **"`constexpr` means it runs at compile time."** F.4 says `constexpr` does not guarantee compile-time evaluation of a function: it only guarantees the function can be evaluated at compile time for constant-expression arguments when the programmer requires it or the compiler chooses to ✅[^cg]. Per.11 adds that the ideal is not to execute everything at compile time, because complex compile-time computation can seriously increase compile times and complicate debugging ✅[^cg].
- **Concept syntax: two rules.** T.13 prefers the shorthand (`template<sortable T>`, `sortable auto&`) ✅[^cg]; the Google guide says to avoid the `template<Concept T>` syntax and use `requires(Concept<T>)` ✅[^google]. Cite the rule of the guide your project follows.
- **"`std::list` is faster for inserts."** SL.con.2 says that even where a `list` seems more suited, for efficient insertion in the middle, a `vector` will usually still perform better for containers up to a few KB (kilobytes) in size ✅[^cg]. LLVM's manual names what `std::list` gives in exchange for its cost: efficient access to both ends, and inserting or removing an element does not invalidate iterators or pointers to other elements ✅[^llvm-pm].
- **"Optimize first."** Per.1, Per.2 and Per.3 say the opposite, and Per.6 asks for measurements before any claim. Per.6's notes suggest a few simple microbenchmarks to dispel the most obvious myths, and a profiler to find which parts are performance critical ✅[^cg]. Per.3 gives the arithmetic: with 4% of processing time in computation A and 40% in B, a 50% improvement on A is only as impactful as a 5% improvement on B ✅[^cg].
- **`auto`: three rules, not one.** ES.11 recommends `auto` to remove repeated type names; the Google guide allows deduction only when it makes code clearer or safer and not for convenience; LLVM allows it "if and only if" it helps readability or maintenance. Each is in the `auto` table with its own reason, and the sources do not rank them. Cite the rule of the guide your project follows.
- **"Stack array beats `vector`."** SL.con.1 calls comparing a fixed-size array on the stack with a `vector` whose elements are on the free store "bogus", and says that for most code even the difference between stack and free-store allocation doesn't matter, while the convenience and safety of `vector` does ✅[^cg].
- **Check column.** A check name is a pointer, not proof of coverage: read the check's own page before relying on it. The alias pairs (`cppcoreguidelines-avoid-c-arrays` → `modernize-avoid-c-arrays`, `llvm-qualified-auto` → `readability-qualified-auto`) are from the list's "Check aliases" table ✅[^tidy-list].
- **Placeholders.** A "???" in the Core Guidelines marks unfinished text. Besides the Per rules listed above, T.67's Reason is "???", so cite those ids by title only ✅[^cg].

## Takeaways
- Cite a performance rule with its id and the guide's verb: Per.1, Per.2 and Per.6 are "don't" rules about when to optimize, not techniques. [rule-candidate]
- Default to `std::vector` (SL.con.2) or `std::array` (SL.con.1) unless there is a stated reason for another container; a project that follows LLVM's manual reaches for `SmallVector` first.
- Do not treat `inline` and `constexpr` as speed switches: F.5 limits `inline` to very small, time-critical functions and says measure (the Google guide also uses it for ODR safety of header definitions), and F.4 says `constexpr` does not guarantee compile-time evaluation.
- For `auto`, name the guide: ES.11, the Google type-deduction rule and the LLVM rule give different limits.
- Six Per rules (Per.12 to Per.15, Per.17, Per.30) and T.67 have no stated reason yet; do not quote a reason for them.

## Verification status
- Verified: 98 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — isocpp, editors Bjarne Stroustrup and Herb Sutter, living. Rank 1. Backs: Summary, Scope, the Per, SL.con, T, F.4, F.5, Con.5 and ES.11 rows, Lookup notes. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: the Google rows on template metaprogramming, concepts, `constexpr`, type deduction, header definitions and preincrement; Lookup notes. [^google]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living. Rank 1. Backs: the LLVM rows on `auto`, `inline`, preincrement, `std::endl` and `#include`. [^llvm-cs]
- [LLVM Programmer's Manual](https://llvm.org/docs/ProgrammersManual.html) — LLVM Project, living. Rank 1. Backs: Summary, the container rows on `SmallVector`, `std::vector`, `std::deque` and `std::list`, Lookup notes. [^llvm-pm]
- [clang-tidy: Clang-Tidy Checks](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — LLVM Project, living. Rank 1. Backs: every check name in the Check column and the alias pairs. [^tidy-list]
- [Clang-Tidy](https://clang.llvm.org/extra/clang-tidy/) — LLVM Project, living. Rank 1. Backs: Scope, the meaning of the check-name prefixes. [^tidy]

## Related
- [index.md](index.md): templates and performance, the subtopic index
- [../index.md](../index.md): C++ best practices and style guides
- [generic-code-with-concepts-and-constexpr.md](generic-code-with-concepts-and-constexpr.md): the model behind the template and `constexpr` rules
- [constrain-a-template-with-a-concept.md](constrain-a-template-with-a-concept.md): the steps for one constrained template
- [../../performance/index.md](../../performance/index.md): measuring and tuning beyond C++ style rules
- [../style-guides/index.md](../style-guides/index.md): which guide says what, and how the guides relate
- [../functions-and-classes/index.md](../functions-and-classes/index.md): the other F rules around F.4 and F.5
- [../resource-management/index.md](../resource-management/index.md): ownership rules behind SL.con.1's owning-pointer example
