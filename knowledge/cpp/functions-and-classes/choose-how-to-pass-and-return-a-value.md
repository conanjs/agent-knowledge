---
schema: knowledge-doc/v1
type: how-to
topic: cpp/functions-and-classes
status: verified
applies-to: ["C++ Core Guidelines, Google C++ Style Guide, Abseil tips 77, 117 and 176, clang-tidy and GCC documentation, all as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, parameter-passing, return-values, output-parameters, const-reference, rvalue-reference, std-move, std-forward, copy-elision, clang-tidy]
ranked-sources: true
---

# Choose how to pass and return a value in C++

## Summary
**TL;DR:** Decide first which way the data flows: in, in-out, out, consumed ("will-move-from") or forwarded. The C++ Core Guidelines then give one conventional form per direction (rules F.16 to F.21): by value or `const&` for in, non-const `&` for in-out, `X&&` plus `std::move` for consumed, `TP&&` plus `std::forward` for forwarded, and a return value for out ✅[^cg]. Google's guide and Abseil's tips reach the same default for outputs, "prefer return values", with their own wording and caveats ✅[^google] ✅[^tip176].
**Use this when:** you write or review one function signature and must pick the type of one parameter or of the result, or someone proposes `const&` everywhere, an output parameter "for speed", or `return std::move(x)`.
**Not this doc:** what a function promises its callers (preconditions, invariants) → [interfaces-and-invariants.md](interfaces-and-invariants.md); the wider catalog of function and class rules → [function-and-class-rules.md](function-and-class-rules.md); smart-pointer parameters (`unique_ptr`, `shared_ptr`) → [resource management](../resource-management/index.md).

## Goal & prerequisites
**End state:** every parameter and the result of the function has one of the conventional forms below, chosen from its direction, and the static checks in Verify report nothing for it.

**Terms used in the steps** ("in", "in-out", "out", "will-move-from" and "forward" are the Core Guidelines' own names in F.16 to F.21 ✅[^cg]; "consume" is this doc's short label for "will-move-from"):

| Direction | Plain meaning | Everyday picture |
|---|---|---|
| in | The function only reads the argument | Lending a book to be read |
| in-out | The function reads and changes the caller's object | Handing over a form to be filled in and handed back |
| out | The function produces a new value | Getting a receipt |
| consume ("will-move-from") | The function takes the argument's contents; the caller's object is left moved-from | Giving the book away |
| forward | The function passes the argument on to other code unchanged | A courier who never opens the parcel |

```cpp
// Illustrative, not run. One declaration per direction.
int  area(Size s);                           // in, cheap to copy: by value (F.16)
void log(const std::string& line);           // in, not cheap to copy: const& (F.16)
void normalize(Record& r);                   // in-out: non-const & (F.17)
void store(std::vector<int>&& v);            // consume: std::move(v) in the body (F.18)
template <class T> void relay(T&& t);        // forward: std::forward<T>(t) in the body (F.19)
ParseResult parse(const std::string& text);  // out: return by value, several results in a struct (F.20, F.21)
void draw(const Style* style_or_null);       // "no argument" is valid: pointer (F.60)
```

**Prerequisites:**
- The signature of one function, and knowledge of what its body does with each argument (reads it, changes it, keeps a copy, moves from it, passes it on).
- `clang-tidy` for the Verify checks; GCC for the two warning flags named there.
- The starting rule, F.15: "Prefer simple and conventional ways of passing information", because unusual and clever techniques cause surprises, slow understanding by other programmers and encourage bugs ✅[^cg]. F.15 holds two summary tables, "Normal parameter passing" and "Advanced parameter passing", and says to use the advanced techniques "only after demonstrating need", with that need documented in a comment ✅[^cg].

**Out of scope here:** F.15's exception sends shared ownership through `shared_ptr` to rules R.34, R.35 and R.36 instead of F.16 to F.21 ✅[^cg]; see [resource management](../resource-management/index.md).

## Steps
Steps 1 to 9 are the C++ Core Guidelines' rules, each with its rule id. Steps 10 and 11 are the advice of Google's style guide and of Abseil's tips, kept as those projects' advice.

1. **Classify the parameter or result.** Name its direction: in, in-out, out, consume or forward (table above). Go to the step for that direction. F.15's tables summarize the advice of F.16 to F.21 ✅[^cg].
2. **In: pass by value if the type is cheap to copy, otherwise by `const&`** (F.16). Both forms tell the caller that the function will not modify the argument, and both allow initialization by rvalues ✅[^cg]. "Cheap to copy" depends on the machine architecture, but "two or three words (doubles, pointers, references) are usually best passed by value" ✅[^cg]. For small objects (up to two or three words) by value is also faster than by reference, because access needs no extra indirection ✅[^cg]. F.16's enforcement gives sizes: warn when a by-value parameter is larger than `4 * sizeof(void*)`, and warn when a `const&` parameter is `2 * sizeof(void*)` or smaller ✅[^cg].
3. **In, and the function keeps the value: stay with step 2 unless you really need to optimize for rvalues** (F.16, "advanced uses (only)"). If the function keeps a locally modifiable copy only for its own local use, taking it by value is fine ✅[^cg]. If it keeps a copy to pass to another destination, F.16 says to add, next to the `const&` overload for lvalues, an overload taking `&&` for rvalues that `std::move`s the parameter to its destination ✅[^cg]. F.16 also says to avoid "esoteric techniques" such as passing arguments as `T&&` "for efficiency" ✅[^cg].
4. **In-out: pass by reference to non-const** (F.17). Reason: this makes it clear to callers that the object is assumed to be modified ✅[^cg]. F.17 notes that a `T&` can carry information in as well as out, and that this "can in itself be a problem and a source of errors" ✅[^cg]; if the function only writes, use step 7.
5. **Consume: pass by `X&&` and `std::move` the parameter** (F.18). Reason: it is efficient and eliminates bugs at the call site, because `X&&` binds to rvalues, so passing an lvalue requires an explicit `std::move` at the call site ✅[^cg]. Exception in F.18: unique owner types that are move-only and cheap to move, such as `unique_ptr`, can also be passed by value, which is simpler to write and costs one extra cheap move ✅[^cg].
6. **Forward: pass by `TP&&` and only `std::forward` the parameter** (F.19), where `TP` is a template type parameter. F.19 limits this to one case, "and only that case": the object is passed onward to other code and not directly used by this function ✅[^cg]. Such a parameter "should essentially always be passed onward via `std::forward`" in the body ✅[^cg].
7. **Out: return the value; do not use an output parameter** (F.20, "prefer return values to output parameters"). Reason: a return value is self-documenting, whereas an `&` could be either in-out or out-only and is liable to be misused ✅[^cg]. F.20 says this includes large objects like standard containers, which use implicit move operations ✅[^cg]. F.20's three exceptions ✅[^cg]:
   - a non-concrete type, such as a type in an inheritance hierarchy: return the object by `unique_ptr` or `shared_ptr`;
   - a type that is expensive to move (F.20's example is `array<BigTrivial>`): consider allocating it on the free store and returning a handle, or passing a reference to a non-const target object to fill;
   - reusing an object that carries capacity (`std::string`, `std::vector`) across calls in an inner loop: treat it as an in/out parameter and pass by reference.
8. **Several results: return a struct** (F.21, "prefer returning a struct"). F.21 says to prefer a named struct if possible, and that otherwise a tuple is useful in variadic templates ✅[^cg]. It limits the "overly generic" `pair` and `tuple` to values that represent independent entities rather than an abstraction ✅[^cg], and names `optional<T>` or `expected<T, error_code>` as another option in place of `pair<T, bool>` or `pair<T, error_code>` ✅[^cg].
9. **Pointer or reference, and what to return.**
   - **Nullable argument:** F.60 says to prefer `T*` over `T&` when "no argument" is a valid option. A pointer can be a `nullptr` and a reference cannot; when "no object" is not needed, a reference is notationally simpler and might yield better code ✅[^cg]. F.16 lists the choices for an optional value: a pointer, `std::optional`, or a special value that denotes "no value" ✅[^cg].
   - **Plain pointer means one object:** F.22, "Use `T*` or `owner<T*>` to designate a single object" ✅[^cg]. A function that does not manipulate lifetime should take raw pointers or references instead of smart pointers (F.7) ✅[^cg]; details in [resource management](../resource-management/index.md).
   - **Return a `T*` to indicate a position (only)** (F.42); returning a `T*` to transfer ownership is a misuse ✅[^cg].
   - **Never (directly or indirectly) return a pointer or a reference to a local object** (F.43). Reason: to avoid the crashes and data corruption that can result from the use of such a dangling pointer ✅[^cg]. The rule applies only to non-static local variables ✅[^cg].
   - **Return a `T&`** when a copy is undesirable and "returning no object" isn't needed (F.44) ✅[^cg].
   - **Don't return a `T&&`** (F.45): "It’s asking to return a reference to a destroyed temporary object" ✅[^cg].
   - **Don't return `std::move(local)`** (F.48): returning a local variable implicitly moves it anyway, and an explicit `std::move` "is always a pessimization", because it prevents return value optimization (RVO), which can eliminate the move completely ✅[^cg].
   - **Fixed return types:** `int` is the return type for `main()` (F.46), and assignment operators return `T&` (F.47) ✅[^cg]. F.49 adds: don't return `const T`, because it adds no value and interferes with move semantics ✅[^cg].
10. **In a codebase that follows Google's C++ Style Guide, apply its "Inputs and Outputs" section.** It is Google's rule set, in Google's words:
    - Prefer return values over output parameters: "they improve readability, and often provide the same or better performance" ✅[^google]. Prefer to return by value or, failing that, by reference; avoid returning a raw pointer unless it can be null ✅[^google].
    - Non-optional input parameters "should usually be values or `const` references"; non-optional output and input/output parameters "should usually be references (which cannot be null)" ✅[^google].
    - Optional parameters: generally `std::optional` for optional by-value inputs, a `const` pointer where the non-optional form would have used a reference, and non-const pointers for optional outputs and optional input/output parameters ✅[^google].
    - Ordering: put all input-only parameters before any output parameters, also when adding a new parameter. The guide says this "is not a hard-and-fast rule" ✅[^google].
    - Lifetime: avoid defining functions that require a reference parameter to outlive the call, because reference parameters can in some cases bind to temporaries, which leads to lifetime bugs ✅[^google].
11. **Weigh Abseil's tips where they apply.** They are Abseil's advice to its readers:
    - Tip 176 recommends: prefer return values to output parameters whenever possible, use a struct to return multiple values, and use generic wrappers like `std::optional` for a missing return value ✅[^tip176]. Its caveats: the approach does not work for in-out parameters, it does not let the caller easily customize the creation of the returned objects (for example allocating protos on an arena), and performance can differ either way depending on the situation ✅[^tip176].
    - Tip 117 describes passing by value and moving (`explicit Widget(std::string name) : name_(std::move(name)) {}`) for a parameter that has to be copied: with a temporary argument the copy is elided and the string is only moved once ✅[^tip117]. That holds in practice: the tip notes that the compiler is, strictly speaking, not required to perform copy elision, but that it is extremely unlikely you will ever encounter a compiler that does not do it ✅[^tip117]. The technique applies only to parameters that need to be copied ✅[^tip117]. The tip keeps the default: passing by const reference is simpler and safer, "so it’s still a good default choice" ✅[^tip117].
    - Tip 77 gives the counting rule behind both: two names for the same data is a copy, fewer than two is no copy, so returning a local by value is a move and not a copy ✅[^tip77].

## Verify
Run the checks on the file that holds the function. `clang-tidy` picks checks with `-checks=`, a comma-separated list of globs, where `-*` disables all default checks ✅[^tidy].

| Check | Command | Expected result |
|---|---|---|
| Step 2: no expensive-to-copy type is passed by value where a `const&` would do | `clang-tidy file.cpp -checks=-*,performance-unnecessary-value-param --` | No warning from the check. It flags value parameters of expensive-to-copy types that are copied for each invocation when a const reference would suffice ✅[^tidy-uvp] |
| Step 5: every `X&&` parameter is moved | `clang-tidy file.cpp -checks=-*,cppcoreguidelines-rvalue-reference-param-not-moved --` | No warning. The check warns when an rvalue reference parameter is never moved within the function body, and its page says it implements F.18 ✅[^tidy-rvalue] |
| Step 6: every forwarding reference is forwarded | `clang-tidy file.cpp -checks=-*,cppcoreguidelines-missing-std-forward --` | No warning. The check warns when a forwarding reference parameter is not forwarded inside the function body, and its page says it implements F.19 ✅[^tidy-forward] |
| Steps 5 and 11: nothing is used after it was moved from | `clang-tidy file.cpp -checks=-*,bugprone-use-after-move --` | No warning. Abseil's tip 77 names this check for use-after-move and adds that static analysis will not ever catch all cases ✅[^tip77] |
| Step 9: no `return std::move(local)` | Compile with GCC and `-Wall -Wextra` | No `-Wpessimizing-move` or `-Wredundant-move` warning. GCC lists the first under `-Wall` and the second under `-Wextra` ✅[^gcc] |
| Step 9: no pointer or reference to a local is returned | Compile with GCC, without `-Wno-return-local-addr` | No warning about returning a pointer or reference to a variable that goes out of scope after the function returns ✅[^gcc]. The Core Guidelines say compilers tend to catch returned references to locals and could in many cases catch returned pointers to locals ✅[^cg] |

The clang-tidy check list also holds these related names: `modernize-pass-by-value`, `performance-move-const-arg`, `readability-non-const-parameter`, `readability-const-return-type`, `bugprone-return-const-ref-from-parameter`, and `misc-unconventional-assign-operator` with its alias `cppcoreguidelines-c-copy-assignment-signature` ✅[^tidy-list]. The saved list page gives only each name and whether it offers fixes, so read a check's own page before relying on it.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A reviewer asks for `const&` on every parameter ("pass everything by `const&`") | The habit ignores cheap types. F.16 marks `void f4(const int& x)` as "bad: overhead on access" and `void f3(int x)` as "OK: Unbeatable" ✅[^cg] | Apply step 2: by value for cheap types, `const&` for the rest. `const&` stays the default for types that are not cheap: F.16 marks `void f2(string s)` as "bad: potentially expensive" ✅[^cg] |
| A constructor or setter takes `const std::string&` and then copies it into a member; someone proposes by value plus `std::move` | Abseil's tip 117: when the parameter has to be copied, passing by value can sometimes be much more efficient, because a temporary argument is not copied at all ✅[^tip117]. The same tip warns that it can degrade performance: for a copy assignment such as a `set_name()` method, the pass-by-reference version can sometimes avoid a memory allocation by reusing the member's existing buffer ✅[^tip117] | Keep `const&` as the default and switch only with evidence; the tip's advice is "when in doubt, measure" ✅[^tip117]. The Core Guidelines' form for this case is the `const&` plus `&&` overload pair of step 3 |
| Someone keeps an output parameter because "output parameters are faster than return values" | The claim is not what the sources say in general. Google's guide: return values often provide the same or better performance ✅[^google]. Abseil's tip 176: returning values "might be more efficient than you think" thanks to (N)RVO (return value optimization, named or not), and might even beat output parameters because the optimizer does not have to worry about aliasing ✅[^tip176] | Return by value (step 7). Keep the output parameter in the cases the sources name: a type that is expensive to move, or reuse of capacity in an inner loop (F.20's exceptions, step 7) ✅[^cg]. Tip 176 adds that returning values can be less efficient if it leads to repeated allocation in a loop, and that an out parameter lets the caller customize how the result is created, for example on an arena ✅[^tip176] |
| A caller cannot tell from `bool Extract(Doodad d, FooSpec* foo, BarSpec* bar)` whether the pointers may be null or what happens to existing data | Tip 176: such questions cannot be answered from the signature alone, and the compiler cannot enforce the contracts ✅[^tip176] | Return a struct, wrapped in `std::optional` when the result can be missing (steps 8 and 11) |
| A function returns `std::tuple` or `std::pair` and call sites read `.first` and `.second` | The guides differ in strength. Core Guidelines F.21: prefer a named struct if possible; a tuple is useful in variadic templates ✅[^cg]. Abseil's tip 176: "Resist the temptation to use `std::pair` or `std::tuple` for this purpose" ✅[^tip176] | Both sides prefer a named struct for ordinary functions; follow the guide your project uses for the remaining cases |
| `return std::move(result);` was added "to avoid a copy" | F.48: the local is moved implicitly anyway, and the explicit `std::move` prevents RVO ✅[^cg] | Write `return result;` |
| A parameter is declared `T&&` "for efficiency" on a plain input | F.16: "Most rumors about performance advantages from passing by `&&` are false or brittle" ✅[^cg] | Use step 2; use `&&` only for a consumed parameter (step 5) or a forwarded one (step 6) |
| A crash or garbage value after using a returned pointer or reference | The function returned the address of a non-static local, which no longer exists after the return (F.43) ✅[^cg]. F.43 notes that the address can also leak through a `T&` out-parameter, as a member of a returned object, or as an element of a returned array ✅[^cg] | Return by value (step 7), or return a pointer or reference only to an object that outlives the call (step 9) |
| An object is read after `std::move(obj)` and holds unexpected data | Tip 77: for most standard library types a moved-from value is left in a "valid but unspecified state" ✅[^tip77] | Only re-assign the object or let it go out of scope; run `bugprone-use-after-move` (Verify) |

## Takeaways
- Name the direction of every parameter (in, in-out, out, consume, forward) before picking its type. [rule-candidate]
- In parameters: by value when cheap to copy (about two or three words), otherwise `const&`. [rule-candidate]
- Outputs are return values; several outputs are a named struct. Keep an output parameter for a type that is expensive to move, to reuse capacity in an inner loop, or when the caller must control how the result is allocated. [rule-candidate]
- Use `X&&` only to consume and `TP&&` only to forward; never as a general speed-up for inputs. [rule-candidate]
- Never return a pointer or reference to a non-static local, never return `T&&`, and never write `return std::move(local)`. [rule-candidate]
- A performance argument for an unusual signature needs a measurement: the Core Guidelines (F.15) and Abseil's tips 117 and 176 ask for evidence before optimizing.

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 1–9; Verify (F.43 enforcement); Troubleshooting (F.16, F.20, F.21, F.43, F.48). [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Summary; Step 10; Troubleshooting (output parameters). [^google]
- [Clang-Tidy](https://clang.llvm.org/extra/clang-tidy/) — The Clang Team, living. Rank 1. Backs: Verify (the `-checks=` option). [^tidy]
- [Clang-Tidy Checks](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — The Clang Team, living. Rank 1. Backs: Verify (check names and the alias). [^tidy-list]
- [performance-unnecessary-value-param](https://clang.llvm.org/extra/clang-tidy/checks/performance/unnecessary-value-param.html) — The Clang Team, living. Rank 1. Backs: Verify row 1. [^tidy-uvp]
- [cppcoreguidelines-rvalue-reference-param-not-moved](https://clang.llvm.org/extra/clang-tidy/checks/cppcoreguidelines/rvalue-reference-param-not-moved.html) — The Clang Team, living. Rank 1. Backs: Verify row 2. [^tidy-rvalue]
- [cppcoreguidelines-missing-std-forward](https://clang.llvm.org/extra/clang-tidy/checks/cppcoreguidelines/missing-std-forward.html) — The Clang Team, living. Rank 1. Backs: Verify row 3. [^tidy-forward]
- [Options to Request or Suppress Warnings](https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html) — GCC, Free Software Foundation, living. Rank 1. Backs: Verify rows 5–6. [^gcc]
- [Tip of the Week #176: Prefer Return Values to Output Parameters](https://abseil.io/tips/176) — Abseil (Etienne Dechamps), 2020. Rank 4. Backs: Summary; Step 11; Troubleshooting. [^tip176]
- [Tip of the Week #117: Copy Elision and Pass-by-value](https://abseil.io/tips/117) — Abseil (Geoff Romer), 2016. Rank 4. Backs: Step 11; Troubleshooting (pass by value and move). [^tip117]
- [Tip of the Week #77: Temporaries, Moves, and Copies](https://abseil.io/tips/77) — Abseil (Titus Winters), 2014, updated 2017. Rank 4. Backs: Step 11; Verify (use-after-move); Troubleshooting (moved-from state). [^tip77]
- `research/cpp/sources-2026-12-09/` — the saved page texts the claims were checked against (`cache/`, and `extra/choose-how-to-pass-and-return-a-value/cache/` for the three clang-tidy check pages).

## Related
- [Functions and classes](index.md) and [C++ best practices and style guides](../index.md).
- [interfaces-and-invariants.md](interfaces-and-invariants.md) — what a signature promises: preconditions, postconditions, invariants.
- [function-and-class-rules.md](function-and-class-rules.md) — the catalog of function and class rules around these.
- [Resource management](../resource-management/index.md) — smart-pointer parameters (R.30 to R.36), ownership and `owner<T*>`.
- [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — dangling pointers and the tools that find them.
- [Templates and performance](../templates-and-performance/index.md) — forwarding references in generic code, and measuring before optimizing.
- [Style guides](../style-guides/index.md) — how the Core Guidelines, Google's guide and Abseil's tips relate.
