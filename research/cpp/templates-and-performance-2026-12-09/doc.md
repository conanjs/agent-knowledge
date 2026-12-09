---
schema: deep-dive/v1
topic: cpp/templates-and-performance
status: verified
applies-to: ["C++ Core Guidelines, living (read 2026-12-09)", "Google C++ Style Guide, living (read 2026-12-09; its code targets C++20)", "LLVM Coding Standards and Programmer's Manual, living (read 2026-12-09; LLVM code is C++17)", "clang-tidy docs 24.0.0git (in-progress docs)", "C++11 to C++26 language rules as cppreference describes them", "GCC 9 warnings (2019)"]
last-updated: 2026-12-09
last-verified: 2026-12-09
synthesized-into: []
tags: [cpp, templates, concepts, constexpr, consteval, constinit, inline, copy-elision, containers, performance, core-guidelines, google-style, llvm]
ranked-sources: true
---

# Templates, concepts, `constexpr` and performance in C++: what the guides say

## Summary

**TL;DR:** The C++ Core Guidelines, the Google C++ Style Guide and the LLVM documents agree on the direction. State what a template needs from its arguments (with concepts since C++20). Compute values at compile time with `constexpr` functions rather than template metaprogramming. Keep data in `std::vector` or `std::array` by default. Change code for speed only when a need has been measured. They disagree on how far to go: the Core Guidelines ask for a concept on every template argument and for `auto` to avoid repeating type names, while Google asks for concepts sparingly and for type deduction only when it makes code clearer or safer. LLVM prefers its own `SmallVector` and never uses `unordered_map`. `constexpr` only permits compile-time evaluation, `consteval` requires it for every call, and `constinit` requires a variable to be initialized statically.

**Use this when:** you write or review generic C++ code (templates, concepts, `constexpr`), choose a container, decide whether a piece of code deserves optimization, or need to know which guide states a rule and which tool checks it.

**Depth:** the template, concept and metaprogramming rules of Core Guidelines section T and the matching Google sections; what `constexpr`, `consteval`, `constinit`, `if constexpr` and `inline` mean and guarantee; copy elision and moves as a cost question; the effect of templates and inlining on code size and build time; the performance rules of Core Guidelines section Per and SL.con; the Google and LLVM rules on `auto`, header functions, `#include`, `std::endl`, early exits and containers; the clang-tidy checks and GCC warnings that enforce some of them; and eight misconceptions. No code was run for this doc: the research harness has no C++ runtime, so every performance statement below is the cited source's own, with its conditions, not a measurement made here.

## 1. Mental model

**The problem.** Generic code is one algorithm written once for many types. Two things go wrong with it. A template that does not state its requirements fails deep inside its body when it gets an unsuitable type, so the error is long and hard to read. And the performance folklore around C++ (templates bloat, `inline` speeds up, linked lists insert faster) pushes people to write complicated code without evidence.

**The thesis of the guides.** The Core Guidelines define generic programming as programming with types and algorithms parameterized by types, values and algorithms ✅[^cg]. A concept is a named set of requirements on template arguments. Each concept is a predicate evaluated at compile time, and it becomes part of the interface of the template that uses it as a constraint ✅[^cppref-constraints]. On performance, the Core Guidelines' reason for measuring first (Per.6) is that the field is littered with myth and folklore: modern hardware and optimizers defy naive assumptions, and even experts are regularly surprised ✅[^cg].

**Analogy.** A concept works like the "required skills" list in a job advert. The advert (the template) states what it needs up front, and a candidate (a type) without one of those skills is turned away at the door with a one-line reason. Without the list, the candidate is hired and fails on the first day, deep inside the work: that is the 50-line error of an unconstrained template (example in §4.1). `constexpr` is a permit, not an order. It allows the compiler to compute something while it builds the program but does not require it to (§3.2).

**Scope.** This doc covers templates, concepts, compile-time evaluation, `inline`, copy elision as a cost question, containers, code size and build time, and the guides' general performance rules. It does not cover move semantics and special member functions in depth (subtopic `cpp/resource-management`), parameter passing (`cpp/functions-and-classes`), or the hardware and measurement background, which `knowledge/performance/` already holds (see Related).

## 2. Concept architecture

| Part | What it is | How it relates to the others |
|---|---|---|
| Template | Class templates, function templates (including generic lambdas) and other templated functions may carry a constraint, which states the requirements on template arguments and can be used to select the most appropriate overloads and specializations ✅[^cppref-constraints] | The thing that concepts constrain and that gets instantiated, once for each set of template arguments (§3.3) |
| Constraint, requires clause, requires expression | A constraint is a sequence of logical operations and operands that specifies requirements on template arguments; it appears inside requires expressions or as the body of a concept. The keyword `requires` introduces a requires clause, which specifies constraints on template arguments or on a function declaration, and a requires expression yields a `bool` prvalue that describes constraints ✅[^cppref-constraints] | Constraints are the building blocks of a concept (§1); the clause attaches them to a template |
| Template metaprogramming (TMP) | Techniques that exploit the fact that template instantiation is Turing complete to perform arbitrary compile-time computation in the type domain ✅[^google] | The older way to compute at compile time; for a value, the Core Guidelines name a `constexpr` function as the alternative (T.120, §5.1) |
| `constexpr` (C++11), `consteval` and `constinit` (C++20) | `constexpr` declares that it is possible to evaluate the value of the entity at compile time, so it can be used where only compile-time constant expressions are allowed, given suitable function arguments. `consteval` makes a function an immediate function: every call to it must be in a constant evaluation. `constinit` asserts that a variable has static initialization, that is, zero initialization and constant initialization ✅[^cppref-constexpr] | `constexpr` is the permit (§3.2); `consteval` and `constinit` are the order, for a function or for a variable's initialization. A `constinit` variable need not itself be constant (Google, §5.2) |
| `if constexpr` | The condition must be a constant expression; when it is false the first substatement is a discarded statement, otherwise the second one (if present) is ✅[^draft-if] | Compile-time branching inside a template |
| `inline` | An inline function or variable may have more than one definition in a program, one per translation unit, provided the definitions are identical; so it can be defined in a header included in several source files ✅[^cppref-inline] | A linkage rule, not a speed setting (§3.4, §6.2) |
| Copy elision | When certain criteria are met, creating a class object from a source object of the same type can be omitted, even if the constructor or destructor has side effects ✅[^cppref-elision] | Makes return by value cheap (§3.5) |

## 3. How it works

### 3.1 Checking a constrained template

A constraint is checked when the template is used. Violations are detected at compile time, early in template instantiation, which leads to error messages that are easy to follow ✅[^cppref-constraints]. §4.1 shows the two error messages side by side, with and without concepts.

### 3.2 When a `constexpr` function runs at compile time

1. **Declaring `constexpr` gives permission.** Per Core Guidelines F.4, `constexpr` does not guarantee compile-time evaluation. It only guarantees that the function can be evaluated at compile time for constant-expression arguments if the programmer requires it or the compiler decides to do so to optimize ✅[^cg].
2. **The context decides.** A `constexpr` variable requires it. In Con.5's example, `constexpr double z = f(2);` is an error unless `f(2)` can be evaluated at compile time, while `const double y = f(2);` allows run-time evaluation ✅[^cg].
3. **The result is the same either way.** A call to a `constexpr` function gives the same result as a call to an equivalent non-`constexpr` function, with two exceptions: the call can appear in a constant expression, and copy elision is not performed in a constant expression ✅[^cppref-constexpr].
4. **`consteval` and `constinit` remove the choice**, for a function and for a variable's initialization respectively (§2).

### 3.3 Instantiation, code size and build time

- In a class template, non-virtual member functions are instantiated only if they are used, but virtual functions are instantiated every time. The Core Guidelines say this can bloat code size ✅[^cg].
- Abseil's Performance Hints say that templated code can be duplicated for every combination of template arguments when it is instantiated, and list what large code costs: longer compile and link times, bloated binaries, more memory use, more instruction-cache pressure, and sometimes negative effects on structures such as branch predictors. They add that this matters most for low-level library code used in many places, and for templated code instantiated for many types ✅[^abseil-hints].
- Template metaprogramming also slows compilation (T.120, §5.1). §4.6 and §6.1 show how projects reduced the number of instantiations and the code in each.

### 3.4 What `inline` does

`inline` lets a function be defined in a header: one identical definition per translation unit is allowed (§2). If an inline function or variable with external linkage is defined differently in different translation units, the program is ill-formed, and no diagnostic is required ✅[^cppref-inline]. A member function defined inside its class definition is implicitly inline, so LLVM says not to add the keyword in that case ✅[^llvm-cs]. Whether the compiler actually substitutes a function's body at a call site is a separate decision (§6.2).

### 3.5 Copies, moves and copy elision

1. **Named return value optimization (NRVO) is permitted, not required.** In a return statement whose operand is the name of a non-volatile object with automatic storage duration (not a function or handler parameter), in a function with a class return type, the copy can be omitted by constructing the object directly into the call's result object ✅[^cppref-elision].
2. **Since C++17, initializing from a prvalue copies nothing.** A prvalue is not materialized until needed, and is then constructed directly into the storage of its final destination, so the type need not even have an accessible copy or move constructor. cppreference notes that the standard does not formally call this copy elision, because nothing is elided ✅[^cppref-elision].
3. **Where elision may not happen.** Some compilers do not perform copy elision in every situation where it is allowed (for example in debug mode), so programs that rely on the side effects of copy or move constructors and destructors are not portable. If copy elision cannot be performed in a return statement but its conditions are met, the compiler attempts to use the move constructor even though the operand is an lvalue (since C++23 the operand is treated as an rvalue) ✅[^cppref-elision].
4. **`std::move` moves nothing by itself.** It is a cast to an rvalue reference; the move constructor or move assignment that receives that reference does the work ✅[^abseil-77].

### 3.6 Why containers differ in speed

- Core Guidelines SL.con.2: `vector` and `array` are the only standard containers with the fastest general-purpose access (random access, vectorization-friendly), the fastest default access pattern (prefetcher-friendly) and the lowest space overhead (a contiguous layout with zero per-element overhead, which is cache-friendly) ✅[^cg].
- `std::list` performs a heap allocation for every element inserted, which gives it an extremely high constant factor, particularly for small data types (LLVM Programmer's Manual) ✅[^llvm-pm].
- Core Guidelines Per.19 (access memory predictably): performance is very sensitive to cache performance, and cache algorithms favour simple (usually linear) access to adjacent data. Its example sums `matrix[r][c]` with the row loop outside as "good" and with the column loop outside as "bad" ✅[^cg]. The hardware side is in `knowledge/performance/hardware/memory-hierarchy-and-caches.md`.

## 4. Worked examples

### 4.1 Constraining a template with a concept

cppreference's example defines a concept and constrains a function with it:

```cpp
template<typename T>
concept Hashable = requires(T a)
{
    { std::hash<T>{}(a) } -> std::convertible_to<std::size_t>;
};

struct meow {};

template<Hashable T>
void f(T) {}

f("abc"s);    // OK, std::string satisfies Hashable
// f(meow{}); // Error: meow does not satisfy Hashable
```

`f("abc"s)` compiles because `std::string` satisfies `Hashable`, and `f(meow{})` is an error because `meow` does not. The same page lists three other ways to write the constraint: `template<typename T> requires Hashable<T> void f(T)`, a trailing `void f(T) requires Hashable<T>`, and `void f(Hashable auto)` ✅[^cppref-constraints]. Google's guide prefers the `requires` form and avoids `template<Concept T>` (§5.2).

The gain shows in the error message. cppreference gives a typical diagnostic for `std::sort` called on `std::list<int>` iterators. Without concepts, it is "invalid operands to binary expression" followed by about 50 lines of output. With concepts, it reads "cannot call std::sort with std::_List_iterator<int>" plus a note that the concept `RandomAccessIterator` was not satisfied ✅[^cppref-constraints].

### 4.2 The same `constexpr` function at compile time and at run time

From Core Guidelines F.4, with `constexpr int min(int x, int y)` and a run-time `int v`:

```cpp
int m1 = min(-1, 2);            // probably compile-time evaluation
constexpr int m2 = min(-1, 2);  // compile-time evaluation
int m3 = min(-1, v);            // run-time evaluation
constexpr int m4 = min(-1, v);  // error: cannot evaluate at compile time
```

The comments are the Guidelines' own: only the `constexpr` variable makes compile-time evaluation certain, and it fails to compile when an argument is a run-time value ✅[^cg]. cppreference shows the same split with a `factorial` function. `constN<factorial(4)>` uses the result as a template argument, so it is computed at compile time, while `factorial(k)` with `volatile int k = 8` is computed at run time. The program prints `4! = 24` and `8! = 40320` ✅[^cppref-constexpr].

Per.11 shows what moves to compile time: `static double s2 = square(2);` is old-style dynamic initialization, and `constexpr double s3 {ntimes(2, 3)};` is modern compile-time initialization ✅[^cg].

### 4.3 `auto` that copies, and `auto` that avoids a copy

- Core Guidelines ES.11: `auto z1 = v[3];` makes a copy of the `DataRecord`, while `auto& z2 = v[3];` avoids it ✅[^cg].
- Abseil tip #232 shows the reverse. `for (const std::pair<std::string, DogBreed>& name_and_breed : dog_breeds_by_name)` copy-constructs each element: a map's `value_type` is `std::pair<const Key, Value>`, and the implicit conversion between the two pair types copies the pair even though the loop variable is a reference. Writing `for (const auto& [name, breed] : dog_breeds_by_name)` avoids it ✅[^abseil-232].

### 4.4 Return by value, and copies that tools flag

- Abseil tip #77 counts names. `std::vector<int> GetSomeInts()` builds `ret` and returns it, and `std::vector<int> foo = GetSomeInts();` is "just a move": either `ret` or `foo` holds the data, never both at once ✅[^abseil-77].
- clang-tidy `performance-move-const-arg`: `return std::move(s);` on a `const string s` warns that the move has no effect, and so does `return std::move(x);` on an `int`; `f(std::move(s))` where `f` takes `const string&` warns that no move will actually happen ✅[^tidy-move].

### 4.5 Estimate before optimizing

Abseil's Performance Hints estimate the time to quicksort a billion 4-byte numbers. Memory transfer comes to about 7.5 s: about 30 passes of about 0.25 s each, at an assumed 16 GB/s per core. Branch mispredictions are assumed to be half of about 30 billion comparisons, so 15 billion at 5 ns each, which makes 75 s. The total estimate is about 82.5 s ✅[^abseil-hints]. These are estimates from assumed costs, not measurements. Per.3 gives the matching arithmetic for choosing what to optimize, in §5.1.

### 4.6 Cutting instantiations, inlining and build time

- Abseil's Performance Hints report a large routine templated on a `bool` that was changed to take the `bool` as an ordinary argument, because a run-time check was enough. This cut the number of instantiations of that routine from 287 to 143. The same page reports that reducing inlining in TensorFlow shrank its symbols in a typical binary by 12.2%, from 8814545 to 7740233 bytes ✅[^abseil-hints].
- Microsoft's C++ team reports a type-list helper that instantiated O(N²) template specializations; after a rewrite it instantiated O(N), which cut the memory used to compile one expensive file in the compiler's code base by half. The same post says MSVC's `std::tuple` takes O(n²) work to instantiate for n template arguments, and that declaring a helper's return type explicitly, so that the tuple was not instantiated, cut 0.9 s of compile time where a tuple of 85 template arguments was used ✅[^msvc-tmp].

## 5. Reference & invariants

### 5.1 C++ Core Guidelines

The Guidelines phrase rules as imperatives ("Use", "Don't", "Prefer", "Avoid"), each with a stated reason and an enforcement note.

| Rule | What it says | Reason / enforcement as stated |
|---|---|---|
| T.1 | Use templates to raise the level of abstraction of code. A note says that requiring exactly the operations one implementation uses (just `+=` rather than also `=` and `+`) overconstrains maintainers: the aim is to minimize requirements, but the absolutely minimal requirements of an implementation are rarely a meaningful concept | Generality, reuse, efficiency, and consistent definition of user types ✅[^cg] |
| T.10, T.11, T.20 | Specify concepts for all template arguments; plain `typename` (or `auto`) should be used only rarely, when nothing more than "it's a type" can be assumed. Whenever possible use standard concepts. Avoid "concepts" without meaningful semantics: simple constraints such as "has a + operator" should be used only as building blocks for meaningful concepts, not in user code | A concept dramatically improves documentation and error handling; standard concepts are better thought out than ones made in a hurry and improve interoperability. Enforcement for T.10: flag template type arguments without concepts ✅[^cg] |
| T.61, T.80, T.84 | Do not over-parameterize members; do not naively templatize a class hierarchy; use a non-template core implementation to provide an ABI-stable interface | A member that does not depend on a template parameter typically increases code size; templating a hierarchy with many functions, especially virtual ones, can lead to code bloat; T.84 improves stability and avoids code bloat ✅[^cg] |
| T.120, T.123 | Use template metaprogramming only when you really need to: instead use concepts, and if the result is a value rather than a type, use a `constexpr` function. Use `constexpr` functions to compute values at compile time | TMP is hard to get right, slows down compilation and is often very hard to maintain, though in real-world cases it gives better performance than any alternative short of expert-level assembly code. A `constexpr` function often implies less compile-time overhead than the alternatives. Enforcement for T.123: flag template metaprograms yielding a value ✅[^cg] |
| F.4, Con.5 | If a function might have to be evaluated at compile time, declare it `constexpr`, but don't try to make all functions `constexpr`: most computation is best done at run time, and an API that might come to depend on run-time configuration or business logic should not be `constexpr`. Use `constexpr` for values that can be computed at compile time | Con.5: better performance, better compile-time checking, guaranteed compile-time evaluation, no possibility of race conditions. Enforcement: for F.4 "impossible and unnecessary", since the compiler errors when a non-`constexpr` function is called where a constant is required; for Con.5, flag `const` definitions with constant-expression initializers ✅[^cg] |
| F.5 | If a function is very small and time-critical, declare it `inline`. Exception: do not put an inline function in what is meant to be a stable interface unless you are certain it will not change, because an inline function is part of the ABI. Note: consider making functions out of line if they are more than three statements | Some optimizers are good at inlining without hints, "but don't rely on it. Measure!"; specifying `inline` encourages the compiler to do a better job ✅[^cg] |
| ES.11 | Use `auto` to avoid redundant repetition of type names. Exception: avoid `auto` for initializer lists and where you know exactly which type you want and an initializer might require conversion. Note: as of C++20, use concepts to be more specific about the deduced type | Repetition is tedious and error-prone; with `auto` the declared name sits in a fixed position, which helps readability ✅[^cg] |
| F.48, ES.56 | Don't `return std::move(local)`: returning a local variable implicitly moves it anyway. Never write `std::move()` on a `const` object, because it is silently transformed into a copy | Enforcement (ES.56): flag `std::move(x)` where `x` is an rvalue or would already be treated as one, including `return std::move(local_variable);` ✅[^cg]. Why the move hurts is an open conflict (§6.6) |
| Per.1, Per.2, Per.3 | Don't optimize without reason; don't optimize prematurely; don't optimize something that's not performance critical. Per.3's arithmetic: with 4% of the time in computation A and 40% in B, a 50% improvement on A has only the effect of a 5% improvement on B | Without a need, the main result is more errors and higher maintenance costs; elaborately optimized code is usually larger and harder to change; optimizing a non-critical part has no effect on system performance ✅[^cg] |
| Per.4, Per.5, Per.6 | Don't assume that complicated code is faster than simple code, or low-level code faster than high-level code; don't make claims about performance without measurements | Optimizers sometimes do marvels with simple and with high-level code, and low-level code sometimes inhibits optimizations. A few simple microbenchmarks (Unix `time` or `<chrono>`) can dispel the most obvious myths, and a profiler can tell which parts are performance critical ✅[^cg] |
| Per.7, Per.10 | Design to enable optimization; rely on the static type system | We often need to optimize the initial design, and a design that ignores later improvement is hard to change; a call to `qsort` throws away information such as the element type and deprives the compiler of information needed for optimization. Type violations, weak types (`void*`) and low-level code make the optimizer's job much harder ✅[^cg] |
| Per.11 | Move computation from run time to compile time | To decrease code size and run time, to avoid data races by using constants, and to catch errors at compile time. Enforcement: look for simple functions that might be `constexpr`, functions called with all constant-expression arguments, and macros that could be `constexpr` ✅[^cg] |
| SL.con.1, SL.con.2 | Prefer `std::array` or `std::vector` over a C array. Prefer `std::vector` by default unless you have a reason to use a different container, and `array` if the size never changes. Exception: for a dictionary-style lookup that must guarantee O(K) or O(log N), when the container will be larger than a few KB and inserts are frequent enough that maintaining a sorted vector is infeasible, use `unordered_map` or `map` | C arrays are less safe and have no advantages over `array` and `vector`. Even where `map` (O(log N) lookup) or `list` (insertion in the middle) seem better suited, a vector will usually still perform better for containers up to a few KB in size. Enforcement: flag a vector whose size never changes after construction, and use an array instead ✅[^cg] |
| SL.io.50 | Avoid `endl` | As most commonly used it simply slows output down with redundant flushes, which can be significant compared with printf-style output; for `cin`/`cout` interaction, flushing is done automatically ✅[^cg] |

### 5.2 Google C++ Style Guide

| Section | Rule (Google's wording strength kept) and stated reason |
|---|---|
| Use of constexpr, constinit, and consteval | Use `constexpr` to define true constants or to ensure constant initialization; use `constinit` to ensure constant initialization for non-constant variables. `consteval` may be used for code that must not be invoked at run time. Avoid complicating function definitions to enable their use with `constexpr`, and do not use `constexpr` or `consteval` to force inlining. Stated cost: prematurely marking something `constexpr` may cause migration problems if it later has to be downgraded ✅[^google] |
| Type Deduction (including auto) | Use type deduction only if it makes the code clearer to readers who aren't familiar with the project, or if it makes the code safer; do not use it merely to avoid the inconvenience of writing an explicit type. Stated trade-off: deduction can avoid unintended copies or type conversions, but programmers have to understand when it will or won't produce a reference type, or they get copies they did not mean ✅[^google] |
| Template Metaprogramming | Avoid complicated template programming. It is best used in a small number of low-level components; with recursive template instantiations, type lists, metafunctions, expression templates, SFINAE or the `sizeof` trick, "there's a good chance you've gone too far"; when used, hide it as an implementation detail whenever possible. Stated cost: it often leads to extremely poor compile-time error messages ✅[^google] |
| Concepts and Constraints | Use concepts sparingly, only where templates would have been used before C++20; avoid introducing new concepts in headers unless the headers are marked internal to the library; do not define concepts the compiler does not enforce; prefer constraints over template metaprogramming; avoid the `template<Concept T>` syntax and use `requires(Concept<T>)`. Prefer standard-library concepts to type traits (`std::integral` rather than `std::is_integral_v`) and avoid `std::enable_if`. Stated benefit: much better error messages when templates are involved ✅[^google] |
| Defining Functions in Header Files | Only define a function at its public declaration if it is short, say 10 lines or fewer; once a definition is in a header it must be ODR-safe, through the `inline` specifier or by being a function template or defined in a class body when first declared. Stated benefit: definitions in headers can give more efficient object code for small functions through inline expansion ✅[^google] |

### 5.3 LLVM Coding Standards and Programmer's Manual

| Rule | What it says and why |
|---|---|
| `auto` | Use `auto` if and only if it makes the code more readable or easier to maintain; don't "almost always" use it, but do use it where the type is already obvious, as with `cast<Foo>(...)`. Its default behaviour is a copy and careless copies in range-based for loops are expensive, so use `auto &` for values and `auto *` for pointers unless you need a copy ✅[^llvm-cs] |
| `#include` | `#include` hurts compile-time performance, so don't include unless you have to, especially in header files; a pointer or reference to a class does not need its header. But you must include all the headers you use, directly or indirectly. `#include <iostream>` is forbidden in library files, because many common implementations inject a static constructor into every translation unit that includes it ✅[^llvm-cs] |
| `std::endl` and early exits | `std::endl` also flushes the stream; most of the time there is no reason to flush, so use a literal `'\n'`. Use early exits and `continue` to reduce indentation: a nested loop body is fine for very, very small loops, but past 10–15 lines it is hard to read at a glance ✅[^llvm-cs] |
| Picking a container | Choose by the algorithmic properties of how you plan to access the container; map-like containers are the most expensive sort, so use them only when you need their capabilities. Constant factors and cache behaviour can be a big deal: for a vector that usually holds a few elements, `SmallVector` avoids malloc/free calls that dwarf the cost of adding the elements. `SmallVector<Type, 0>` is preferred over `std::vector<Type>`; `std::vector` is still useful above `UINT32_MAX` elements or when interfacing with code that expects vectors. Declaring a vector outside a loop and clearing it each iteration saves at least one heap allocation and free per iteration ✅[^llvm-pm] |
| `deque`, `list`, `map`, `unordered_map` | `std::deque` has significantly higher constant-factor costs than `std::vector`; `std::list` is "an extremely inefficient class that is rarely useful"; `std::map` is most useful for very large keys or values, sorted iteration, or stable iterators; "We never use containers like unordered_map", because each insertion requires a malloc ✅[^llvm-pm] |

### 5.4 Tools that enforce some of these rules

| Tool | What it flags, and its documented limits |
|---|---|
| clang-tidy `performance-unnecessary-copy-initialization` | Local variables copy-constructed from a non-trivially-copyable type where a const reference would suffice; applied only when the variable is const or used only as const. It does no lifetime analysis and may suggest a const reference that could dangle ✅[^tidy-copy] |
| clang-tidy `performance-move-const-arg` | `std::move()` called with a constant argument, with an argument of a trivially-copyable type, or whose result is passed as a const reference argument; in all three cases it suggests removing the `std::move()` ✅[^tidy-move] |
| GCC 9 `-Wpessimizing-move` (enabled by `-Wall`) and `-Wredundant-move` (enabled by `-Wextra`) | A `std::move` of a local in a return statement that prevents copy elision, or one that is merely redundant; the post recommends enabling these warnings ✅[^redhat-move] |

The C++ capacity-hint and copy-per-iteration patterns, with their clang-tidy checks, are already catalogued in `knowledge/performance/code-review/problem-classes-language-runtimes.md`.

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "templates always bloat code"

- **What is wrong:** the sources tie bloat to specific patterns, not to templates as such. Code can be duplicated for each combination of template arguments (§3.3), virtual functions in a class template are instantiated every time (§3.3), and large work that does not depend on the template parameter is repeated in every instantiation. For that last case, the Core Guidelines say to factor the non-dependent work out into a common non-template function, for a potentially big reduction in code size ✅[^cg].
- **What holds instead:** the number of instantiations and their size are under the author's control. T.61, T.80 and T.84 are the rules (§5.1), and §4.6 shows reductions from 287 to 143 instantiations and from O(N²) to O(N).
- **Harm of acting on the belief:** swapping templates for type-erased code such as `qsort` throws away type information and deprives the compiler of information needed for optimization (Per.7, §5.1). Ignoring code size has its own costs: compile and link time, binary size and instruction-cache pressure (§3.3).
- **Do instead:** use templates (T.1), keep non-dependent code out of them, and count instantiations when binary size or build time matters.

### 6.2 Misconception: "`inline` makes code faster"

- **What is wrong:** the keyword does not decide inlining. Inline substitution is unobservable in the standard's semantics, so compilers are free to inline functions not marked `inline` and to call functions marked `inline`. Since C++98 the keyword has come to mean "multiple definitions are permitted" rather than "inlining is preferred". Where substitution does happen, it may result in a larger executable, because the function's code is repeated ✅[^cppref-inline].
- **What holds instead:** the Core Guidelines say that specifying `inline` encourages the compiler to do a better job, but limit F.5 to very small, time-critical functions and tell you to measure (§5.1). Google says not to use `constexpr` or `consteval` to force inlining (§5.2).
- **Harm:** Abseil's Performance Hints say inlining can increase code size without a corresponding performance payoff, and in some cases even cause a performance loss through increased instruction-cache pressure ✅[^abseil-hints]. An inline function in a stable interface also becomes part of the ABI (F.5, §5.1).
- **Do instead:** use `inline` for its linkage meaning (header definitions, §3.4), and judge inlining by measurement.

### 6.3 Misconception: "`std::list` is faster for inserts"

- **What is wrong:** O(1) insertion says nothing about the constant factor. The Core Guidelines say that even where a `list` seems better suited for insertion in the middle, a `vector` will usually still perform better for containers up to a few KB in size (SL.con.2, §5.1). The LLVM manual calls `std::list` extremely inefficient because of its heap allocation per element (§3.6).
- **Harm:** Abseil's Performance Hints say that data structures allocating a separate object per stored element (they name `std::map` and `std::unordered_map`) lose to chunked or flat ones such as `std::vector`, which tend to have much better cache behaviour and less allocator overhead ✅[^abseil-hints].
- **When the list holds:** `std::list` gives efficient access to both ends, and inserting or removing an element does not invalidate iterators or pointers to other elements ✅[^llvm-pm]. The Core Guidelines' "few KB" bound is a condition the LLVM manual does not state; past it, SL.con.2's exception allows `map` or `unordered_map` for large, insert-heavy dictionaries (§5.1).
- **Do instead:** use `std::vector` by default (SL.con.2) and switch only with a reason, such as iterator stability or a measurement.

### 6.4 Misconception: "`constexpr` means the call is evaluated at compile time"

- **What is wrong:** `constexpr` does not guarantee compile-time evaluation (F.4, §3.2). In the Guidelines' own example, `int m1 = min(-1, 2);` is only "probably" compile-time (§4.2).
- **What holds instead:** evaluation is certain only where the context requires a constant: a `constexpr` variable, a template argument (§4.2), a call to a `consteval` function, or a `constinit` variable's initialization (§2).
- **Harm:** the computation can stay at run time. Con.5's example `const double y = f(2);` is "possible run-time evaluation" (§3.2), and Con.5 lists guaranteed compile-time evaluation and no possibility of race conditions among the reasons to write `constexpr` instead (§5.1).
- **Do instead:** when compile time matters, put `constexpr` on the variable, or use `consteval` or `constinit`.
- **The opposite trade-off:** the Core Guidelines warn that complex compile-time computation can seriously increase compile times and complicate debugging, and can even (rarely) slow code down by making the instruction cache less effective ✅[^cg].

### 6.5 Misconception: "optimize hot-looking code first"

- **What is wrong:** looking hot is not a measurement. Per.6 says even experts are regularly surprised (§1), Per.4's word-at-a-time rewrite of a byte loop is labelled "intended to be faster, but is often slower", and the Per.7 note says it is never premature to consider what makes a design amenable to improvement, which is a design concern rather than early tuning ✅[^cg]. Per.3 shows that work outside the critical part has no effect (§5.1).
- **Harm:** Per.1 says optimization without need mainly produces more errors and higher maintenance costs, and Per.2 says elaborately optimized code is usually larger and harder to change (§5.1).
- **Do instead:** profile or microbenchmark first (Per.6; `knowledge/performance/measurement/`), and design interfaces that allow later optimization (Per.7).
- **The other side (Rank 4, and when it holds):** Abseil's Performance Hints (Jeff Dean and Sanjay Ghemawat) call "write it as simply as possible and deal with performance later when we can profile" often wrong: if you disregard all performance concerns in a large system, you end up with a flat profile with no obvious hotspots, because performance is lost all over the place. They suggest choosing the faster alternative while writing code when it does not significantly affect readability or complexity ✅[^abseil-hints]. This does not override the Rank 1 rules. It applies only to choices that cost no readability, which Per.2 and Per.4 do not forbid, and it agrees with the Per.7 note.

### 6.6 `return std::move(local)`: why it hurts

- ⚖️ open conflict. Core Guidelines F.48 says an explicit `std::move` on a returned local is always a pessimization, because it prevents return value optimization ✅[^cg]. The same Guidelines' ES.56 says it can be detrimental because on some compilers it interferes with RVO ✅[^cg]. Both are Rank 1 in the same document, no other Rank 1 source here settles "always" against "some compilers", and both agree on the rule itself (§5.1).
- **Background that takes no side:** NRVO's condition is that the return operand is the *name* of a local object (§3.5). Red Hat's GCC 9 post explains that `std::move` breaks that condition, because `std::move` returns a reference and the compiler cannot in general know what object it refers to; GCC 9 then warns with `-Wpessimizing-move` ✅[^redhat-move].
- **When an explicit move makes sense (Rank 4):** the same post says returning `std::move(expr)` can make sense, for example when the function returns an object whose type is a class derived from the function's return type ✅[^redhat-move].
- **Wrong statement in the same post (Rank 4, loses to Rank 3):** it says that C++17 makes copy elision mandatory in certain situations and that "this is what we call Named Return Value Optimization" ✅[^redhat-move]. cppreference says NRVO stays permitted, not required, and that what C++17 made mandatory is the unnamed case, initializing from a prvalue of the same type (§3.5).

### 6.7 `auto` and hidden copies

The three guides take three positions: the Core Guidelines (ES.11) use `auto` to avoid repeating type names, Google allows type deduction only where it makes code clearer or safer, and LLVM uses `auto` if and only if it makes code more readable or easier to maintain (§5). All three warn about the same trap: `auto` deduces a value, so it copies unless written `auto&` (§4.3, §5). Abseil tip #232 adds that `auto` may hide constness, whether a type is a pointer, and whether a copy is being made ✅[^abseil-232]. It also shows the opposite case, where `auto` avoids a hidden copy (§4.3).

### 6.8 Concepts everywhere or sparingly: the guides differ

- The Core Guidelines (T.10) want a concept on every template argument and flag templates without one (§5.1). Google wants new concept declarations to be rare and defined only internally within a library, not exposed at API boundaries, and states the cost: concepts, especially at API boundaries, increase code coupling, rigidity and ossification ✅[^google].
- An unconstrained template has a cost too. Core Guidelines T.47 says an unconstrained template argument is a perfect match for anything, so such a template can be preferred over more specific types that require minor conversions, which is particularly annoying or dangerous when argument-dependent lookup is used ✅[^cg].
- Two smaller differences: the Core Guidelines' T.10 example uses `template<input_iterator Iter, ...>`, the syntax Google avoids (§5.2); and the Core Guidelines suggest moving functions out of line past three statements (F.5) where Google allows public header definitions up to about 10 lines (§5.2).

Each guide states the rule for its own code base, so these are differences between the guides, not conflicting facts.

## References

- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (eds.), living. Rank 1. Backs: §1, §3.2–3.6, §4.2, §4.3, §5.1, §6 (what the Guidelines state). [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: §2, §5.2, §6.8 (what Google's guide states). [^google]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living. Rank 1. Backs: §3.4, §5.3. [^llvm-cs]
- [LLVM Programmer's Manual](https://llvm.org/docs/ProgrammersManual.html) — LLVM Project, living. Rank 1. Backs: §3.6, §5.3, §6.3 (LLVM's container guidance). [^llvm-pm]
- [clang-tidy: performance-unnecessary-copy-initialization](https://clang.llvm.org/extra/clang-tidy/checks/performance/unnecessary-copy-initialization.html) — LLVM Project, living (24.0.0git docs). Rank 1. Backs: §5.4. [^tidy-copy]
- [clang-tidy: performance-move-const-arg](https://clang.llvm.org/extra/clang-tidy/checks/performance/move-const-arg.html) — LLVM Project, living (24.0.0git docs). Rank 1. Backs: §4.4, §5.4. [^tidy-move]
- [constexpr specifier](https://en.cppreference.com/w/cpp/language/constexpr) — cppreference, living. Rank 3. Backs: §2, §3.2, §4.2. [^cppref-constexpr]
- [Constraints and concepts](https://en.cppreference.com/w/cpp/language/constraints) — cppreference, living. Rank 3. Backs: §1, §2, §3.1, §4.1. [^cppref-constraints]
- [Copy elision](https://en.cppreference.com/w/cpp/language/copy_elision) — cppreference, living. Rank 3. Backs: §2, §3.5. [^cppref-elision]
- [inline specifier](https://en.cppreference.com/w/cpp/language/inline) — cppreference, living. Rank 3. Backs: §2, §3.4, §6.2. [^cppref-inline]
- [[stmt.if] The if statement, C++ working draft](https://eel.is/c++draft/stmt.if) — eel.is HTML rendering of the ISO C++ working draft, living. Rank 3. Backs: §2 (`if constexpr`). [^draft-if]
- [Tip of the Week #77: Temporaries, Moves, and Copies](https://abseil.io/tips/77) — Abseil (Google), 2014, updated 2017. Rank 4. Backs: §3.5, §4.4. [^abseil-77]
- [Tip of the Week #232: When to Use auto for Variable Declarations](https://abseil.io/tips/232) — Abseil (Google), 2024. Rank 4. Backs: §4.3, §6.7. [^abseil-232]
- [Performance Hints](https://abseil.io/fast/hints) — Jeff Dean and Sanjay Ghemawat, Abseil (Google), 2023, updated 2025. Rank 4. Backs: §3.3, §4.5, §4.6, §6.2, §6.3, §6.5. [^abseil-hints]
- [Understanding when not to std::move in C++](https://developers.redhat.com/blog/2019/04/12/understanding-when-not-to-stdmove-in-c) — Marek Polacek, Red Hat Developer, 2019. Rank 4. Backs: §5.4, §6.6. [^redhat-move]
- [Build Throughput Series: More Efficient Template Metaprogramming](https://devblogs.microsoft.com/cppblog/build-throughput-series-more-efficient-template-metaprogramming/) — Xiang Fan, Microsoft C++ Team Blog, 2021. Rank 4. Backs: §4.6. [^msvc-tmp]

## Related

- [C++ best practices and style guides](../index.md): the topic, with the sibling subtopics `resource-management/` (move semantics and special members) and `functions-and-classes/` (parameter passing).
- [Memory hierarchy and caches](../../performance/hardware/memory-hierarchy-and-caches.md): why linear access and contiguous containers are fast (Per.19, SL.con.2).
- [Branch prediction](../../performance/hardware/branch-prediction.md): the misprediction cost used in the quicksort estimate.
- [Benchmarking methodology](../../performance/measurement/benchmarking-methodology.md) and [Profiling and flame graphs](../../performance/measurement/profiling-and-flame-graphs.md): how to measure before optimizing (Per.6).
- [Optimization playbook](../../performance/optimization/optimization-playbook.md): techniques by bottleneck once a measurement points to one.
- [Data structure operation costs](../../algorithms/data-structures/data-structure-catalog.md): asymptotic costs behind container choice.
- [Performance problem classes: language runtimes](../../performance/code-review/problem-classes-language-runtimes.md): C++ `copy-per-iteration` and `missing-capacity-hint` with their clang-tidy checks.
- [Rust generics and traits](../../rust/traits-and-generics/generics-and-traits.md) and [Rust zero-cost abstractions](../../rust/performance/zero-cost-abstractions-and-optimization.md): monomorphization and code size in another language, for comparison.
