---
schema: knowledge-doc/v1
type: reference
topic: cpp/functions-and-classes
status: verified
applies-to: ["C++ Core Guidelines, edition dated Jun 14, 2026", "Google C++ Style Guide as read on 2026-12-09 (targets C++20)", "LLVM Coding Standards as read on 2026-12-09", "clang-tidy check list as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, core-guidelines, google-style, llvm-style, functions, classes, constructors, inheritance, operators, const, enum, clang-tidy]
ranked-sources: true
---

# C++ function and class rules: Core Guidelines, Google and LLVM

## Summary
**TL;DR:** One row per rule for functions, classes, constructors, hierarchies, operators, `const` and enumerations, with the guide, the rule id, the rule's own strength word, the guide's stated reason and a clang-tidy check where the check list has one with a matching name. The Core Guidelines and Google's guide agree on many points (return values over output parameters, `explicit` single-argument constructors, no `protected` data) and split on a few: the Core Guidelines prefer default arguments over overloading (F.51) ✅[^cg], while Google's guide says "When in doubt, use overloads" ✅[^google].
**Use this when:** you review a function or class and need the exact rule, its id and how binding it is before you cite it or put it in a team standard.
**Not this doc:** why interfaces and invariants matter → [interfaces-and-invariants.md](interfaces-and-invariants.md); choosing how to pass one parameter step by step → [choose-how-to-pass-and-return-a-value.md](choose-how-to-pass-and-return-a-value.md).

## Scope
- **Covered:** C++ Core Guidelines rules F.1–F.4, F.15–F.21, F.42–F.48, F.50–F.54, C.2, C.4, C.8, C.9, C.35, C.40–C.49, C.120–C.140 (selected), C.146 (cited in the Lookup notes only), C.160–C.168, Con.1–Con.5 and Enum.1–Enum.8; the Google C++ Style Guide's rules on the same points; and what the LLVM Coding Standards add.
- **Strength column:** the word the rule itself uses ("should", "prefer", "avoid", "never", "don't", "by default", "only"). "Imperative" means the rule is a bare instruction with no modal verb ("Keep functions short and simple").
- **Check column:** a clang-tidy check from the clang-tidy check list. That list gives check names, aliases and whether a check offers fixes; it does not give rule ids. A check is paired with a rule here only when its name carries the guide's prefix (`cppcoreguidelines-` is the group of checks "related to C++ Core Guidelines", `google-` the group "related to Google coding conventions" ✅[^tidy]) and plainly names the rule's subject. An empty cell means no such name was found, not that no check exists.
- **Linked, not repeated:** the parameter-passing rules F.15–F.21 are in outline only; the decision steps are in [choose-how-to-pass-and-return-a-value.md](choose-how-to-pass-and-return-a-value.md).
- **Abbreviations:** RTTI = run-time type information; UB = undefined behaviour; ABI = application binary interface; ADL = argument-dependent lookup; RVO = return value optimization; STL = Standard Template Library.

## Catalog

### Functions: definitions (Core Guidelines)

| Id | Rule | Strength | Stated reason |
|---|---|---|---|
| F.1 | "Package" meaningful operations as carefully named functions | imperative | Factored-out common code is more readable, more likely to be reused, and limits errors from complex code ✅[^cg] |
| F.2 | A function should perform a single logical operation | should | A single-operation function is simpler to understand, test and reuse ✅[^cg] |
| F.3 | Keep functions short and simple | imperative | Large functions are hard to read and more likely to hold complex code and variables in larger than minimal scopes ✅[^cg] |
| F.4 | If a function might have to be evaluated at compile time, declare it `constexpr` | imperative, conditional | `constexpr` is needed to tell the compiler to allow compile-time evaluation ✅[^cg] |

### Functions: parameter passing in outline (Core Guidelines)

| Id | Rule | Strength | Stated reason | clang-tidy check (name match) |
|---|---|---|---|---|
| F.15 | Prefer simple and conventional ways of passing information | prefer | "Unusual and clever" techniques cause surprises, slow other programmers' understanding and encourage bugs ✅[^cg] | |
| F.16 | For "in" parameters, pass cheaply-copied types by value and others by reference to `const` | imperative | Both tell the caller the function will not modify the argument, and both allow initialization by rvalues ✅[^cg] | |
| F.17 | For "in-out" parameters, pass by reference to non-`const` | imperative | Makes it clear to callers that the object is assumed to be modified ✅[^cg] | |
| F.18 | For "will-move-from" parameters, pass by `X&&` and `std::move` the parameter | imperative | Efficient, and removes call-site bugs: `X&&` binds to rvalues, so passing an lvalue needs an explicit `std::move` ✅[^cg] | `cppcoreguidelines-rvalue-reference-param-not-moved` ✅[^tidy-list] |
| F.19 | For "forward" parameters, pass by `TP&&` and only `std::forward` the parameter | imperative | An object only passed onward should leave the function agnostic to the argument's `const`-ness and rvalue-ness ✅[^cg] | `cppcoreguidelines-missing-std-forward` ✅[^tidy-list] |
| F.20 | For "out" output values, prefer return values to output parameters | prefer | A return value is self-documenting; a `&` could be in-out or out-only and is liable to be misused ✅[^cg] | |
| F.21 | To return multiple "out" values, prefer returning a struct | prefer | A return value is self-documenting as an "output-only" value ✅[^cg] | |

### Functions: return values (Core Guidelines)

| Id | Rule | Strength | Stated reason | clang-tidy check (name match) |
|---|---|---|---|---|
| F.42 | Return a `T*` to indicate a position (only) | imperative, "only" | That is what pointers are good for; returning a `T*` to transfer ownership is a misuse ✅[^cg] | |
| F.43 | Never (directly or indirectly) return a pointer or a reference to a local object | never | To avoid the crashes and data corruption that use of such a dangling pointer can cause ✅[^cg] | |
| F.44 | Return a `T&` when copy is undesirable and "returning no object" isn't needed | imperative | The language guarantees a `T&` refers to an object, so testing for `nullptr` isn't necessary ✅[^cg] | |
| F.45 | Don't return a `T&&` | don't | It asks to return a reference to a destroyed temporary object ✅[^cg] | |
| F.46 | `int` is the return type for `main()` | stated as fact | A language rule, violated through "language extensions" so often that it is worth mentioning ✅[^cg] | |
| F.47 | Return `T&` from assignment operators | imperative | Consistency with standard-library types; "do as the ints do" ✅[^cg] | `cppcoreguidelines-c-copy-assignment-signature`, an alias of `misc-unconventional-assign-operator` ✅[^tidy-list] |
| F.48 | Don't return `std::move(local)` | don't | Returning a local already moves it implicitly; an explicit `std::move` is "always a pessimization" because it prevents RVO ✅[^cg] | |

### Functions: lambdas and default arguments (Core Guidelines)

| Id | Rule | Strength | Stated reason | clang-tidy check (name match) |
|---|---|---|---|---|
| F.50 | Use a lambda when a function won't do (to capture local variables, or to write a local function) | imperative | Functions can't capture locals or be defined at local scope; lambdas don't overload; if either works, prefer a function ✅[^cg] | |
| F.51 | Where there is a choice, prefer default arguments over overloading | prefer | Default arguments give alternative interfaces to a single implementation; overloads carry no guarantee of the same semantics ✅[^cg] | |
| F.52 | Prefer capturing by reference in lambdas that will be used locally, including passed to algorithms | prefer | Efficiency and correctness: you "nearly always" want reference capture when the lambda is used locally ✅[^cg] | |
| F.53 | Avoid capturing by reference in lambdas that will be used non-locally, including returned, stored on the heap, or passed to another thread | avoid | Pointers and references to locals shouldn't outlive their scope, and a by-reference capture is one more place to store one ✅[^cg] | |
| F.54 | When writing a lambda that captures `this` or any class data member, don't use `[=]` default capture | don't | Confusing: `[=]` looks like capture by value but captures data members by reference, through the `this` pointer ✅[^cg] | `cppcoreguidelines-misleading-capture-default-by-value` ✅[^tidy-list] |

### Classes and constructors (Core Guidelines)

| Id | Rule | Strength | Stated reason | clang-tidy check (name match) |
|---|---|---|---|---|
| C.2 | Use `class` if the class has an invariant; use `struct` if the data members can vary independently | imperative | Readability; `class` alerts the programmer to the need for an invariant ✅[^cg] | |
| C.4 | Make a function a member only if it needs direct access to the representation of a class | only if | Less coupling, fewer functions that can modify object state, fewer functions to change after a change of representation ✅[^cg] | |
| C.8 | Use `class` rather than `struct` if any member is non-public | imperative | Readability; makes clear that something is hidden or abstracted ✅[^cg] | |
| C.9 | Minimize exposure of members | imperative | Encapsulation, information hiding, less chance of unintended access ✅[^cg] | |
| C.40 | Define a constructor if a class has an invariant | imperative | "That's what constructors are for." ✅[^cg] | |
| C.41 | A constructor should create a fully initialized object | should | A constructor establishes the invariant; a user should be able to assume a constructed object is usable ✅[^cg] | |
| C.42 | If a constructor cannot construct a valid object, throw an exception | imperative | Leaving behind an invalid object is asking for trouble ✅[^cg] | |
| C.43 | Ensure that a copyable class has a default constructor | imperative ("ensure") | Many language and library facilities rely on default constructors to initialize their elements, for example `T a[10]` ✅[^cg] | |
| C.44 | Prefer default constructors to be simple and non-throwing | prefer | Setting a value to "the default" without operations that might fail simplifies error handling and reasoning about moves ✅[^cg] | |
| C.45 | Don't define a default constructor that only initializes data members; use default member initializers instead | don't | The compiler then generates the function, and the generated one can be more efficient ✅[^cg] | `cppcoreguidelines-use-default-member-init`, an alias of `modernize-use-default-member-init` ✅[^tidy-list] |
| C.46 | By default, declare single-argument constructors `explicit` | by default | To avoid unintended conversions ✅[^cg] | `cppcoreguidelines-explicit-constructor`, an alias of `misc-explicit-constructor` ✅[^tidy-list] |
| C.47 | Define and initialize data members in the order of member declaration | imperative | That is the order in which initialization happens, whatever the order of the member initializers ✅[^cg] | |
| C.48 | Prefer default member initializers to member initializers in constructors for constant initializers | prefer | States that all constructors use the same value; avoids repetition and maintenance problems ✅[^cg] | |
| C.49 | Prefer initialization to assignment in constructors | prefer | Says explicitly that initialization is done, can be more efficient, and prevents "use before set" errors ✅[^cg] | `cppcoreguidelines-prefer-member-initializer` ✅[^tidy-list] |

### Class hierarchies (Core Guidelines)

| Id | Rule | Strength | Stated reason | clang-tidy check (name match) |
|---|---|---|---|---|
| C.35 | A base class destructor should be either public and virtual, or protected and non-virtual | should | To prevent UB: destroying a derived object through a base pointer is undefined if the public base destructor is non-virtual ✅[^cg] | `cppcoreguidelines-virtual-class-destructor` ✅[^tidy-list] |
| C.120 | Use class hierarchies to represent concepts with inherent hierarchical structure (only) | imperative, "only" | Direct representation of ideas in code eases comprehension and maintenance; do not use inheritance when a data member will do ✅[^cg] | |
| C.121 | If a base class is used as an interface, make it a pure abstract class | imperative | A class is more stable (less brittle) if it does not contain data ✅[^cg] | |
| C.122 | Use abstract classes as interfaces when complete separation of interface and implementation is needed | imperative | "Such as on an ABI (link) boundary." ✅[^cg] | |
| C.126 | An abstract class typically doesn't need a user-written constructor | typically | An abstract class typically has no data for a constructor to initialize ✅[^cg] | |
| C.127 | A class with a virtual function should have a virtual or protected destructor | should | Such a class is usually used through a pointer to base, and the last user usually has to `delete` through it ✅[^cg] | |
| C.128 | Virtual functions should specify exactly one of `virtual`, `override`, or `final` | should | Self-documenting, and lets the compiler catch type or name mismatches between base and derived; more than one of the three is redundant and a source of errors ✅[^cg] | `cppcoreguidelines-explicit-virtual-functions`, an alias of `modernize-use-override` ✅[^tidy-list] |
| C.129 | When designing a class hierarchy, distinguish between implementation inheritance and interface inheritance | imperative | Implementation details in an interface make it brittle: users may have to recompile after implementation changes ✅[^cg] | |
| C.130 | For making deep copies of polymorphic classes prefer a virtual `clone` function instead of public copy construction/assignment | prefer | Copying a polymorphic class is discouraged because of the slicing problem (C.67) ✅[^cg] | |
| C.132 | Don't make a function `virtual` without reason | don't | Redundant `virtual` increases run-time and object-code size, and an overridable function is open to mistakes in a derived class ✅[^cg] | |
| C.133 | Avoid `protected` data | avoid | `protected` data is a source of complexity and errors and complicates the statement of invariants ✅[^cg] | `cppcoreguidelines-non-private-member-variables-in-classes`, an alias of `misc-non-private-member-variables-in-classes` ✅[^tidy-list] |
| C.135 | Use multiple inheritance to represent multiple distinct interfaces | imperative | Not all classes support all interfaces, and not all callers want to deal with all operations ✅[^cg] | |
| C.136 | Use multiple inheritance to represent the union of implementation attributes | imperative | Some forms of mixins have state and often operations on that state ✅[^cg] | |
| C.139 | Use `final` on classes sparingly | sparingly | Capping a hierarchy with `final` classes is rarely needed for logical reasons and can damage the hierarchy's extensibility ✅[^cg] | |
| C.140 | Do not provide different default arguments for a virtual function and an overrider | do not | It can cause confusion: an overrider does not inherit default arguments ✅[^cg] | |

### Overloaded operators (Core Guidelines)

| Id | Rule | Strength | Stated reason |
|---|---|---|---|
| C.160 | Define operators primarily to mimic conventional usage | imperative ("primarily") | Minimize surprises ✅[^cg] |
| C.161 | Use non-member functions for symmetric operators | imperative | With member functions you need two; unless `==` is a non-member, `a == b` and `b == a` will be subtly different ✅[^cg] |
| C.162 | Overload operations that are roughly equivalent | imperative | Different names for logically equivalent operations confuse, encode type information in names and inhibit generic programming ✅[^cg] |
| C.163 | Overload only for operations that are roughly equivalent | only | The same name for logically different functions confuses and leads to errors in generic programming ✅[^cg] |
| C.164 | Avoid implicit conversion operators | avoid | Implicit conversions can be essential but often cause surprises ✅[^cg] |
| C.165 | Use `using` for customization points | imperative | To find function objects and functions defined in a separate namespace that "customize" a common function ✅[^cg] |
| C.166 | Overload unary `&` only as part of a system of smart pointers and references | only | The `&` operator is fundamental in C++, and many parts of the C++ semantics assume its default meaning ✅[^cg] |
| C.167 | Use an operator for an operation with its conventional meaning | imperative | Readability, convention, reusability, support for generic code ✅[^cg] |
| C.168 | Define overloaded operators in the namespace of their operands | imperative | Readability; operators can be found using ADL; avoids inconsistent definitions in different namespaces ✅[^cg] |

### `const` (Core Guidelines)

| Id | Rule | Strength | Stated reason |
|---|---|---|---|
| Con.1 | By default, make objects immutable | by default | Immutable objects are easier to reason about; prevents accidental or hard-to-notice change of value ✅[^cg] |
| Con.2 | By default, make member functions `const` | by default | A member function should be `const` unless it changes the object's observable state: more precise intent, more errors caught by the compiler ✅[^cg] |
| Con.3 | By default, pass pointers and references to `const`s | by default | To avoid a called function unexpectedly changing the value ✅[^cg] |
| Con.4 | Use `const` to define objects with values that do not change after construction | imperative | Prevent surprises from unexpectedly changed object values ✅[^cg] |
| Con.5 | Use `constexpr` for values that can be computed at compile time | imperative | Better performance, better compile-time checking, guaranteed compile-time evaluation, no possibility of race conditions ✅[^cg] |

### Enumerations (Core Guidelines)

| Id | Rule | Strength | Stated reason | clang-tidy check (name match) |
|---|---|---|---|---|
| Enum.1 | Prefer enumerations over macros | prefer | Macros do not obey scope and type rules, and their names usually don't appear in tools like debuggers ✅[^cg] | `cppcoreguidelines-macro-to-enum`, an alias of `modernize-macro-to-enum` ✅[^tidy-list] |
| Enum.2 | Use enumerations to represent sets of related named constants | imperative | An enumeration shows the enumerators to be related and can be a named type ✅[^cg] | |
| Enum.3 | Prefer class enums over "plain" enums | prefer | To minimize surprises: traditional enums convert to `int` too readily ✅[^cg] | `cppcoreguidelines-use-enum-class` ✅[^tidy-list] |
| Enum.4 | Define operations on enumerations for safe and simple use | imperative | Convenience of use and avoidance of errors ✅[^cg] | |
| Enum.5 | Don't use `ALL_CAPS` for enumerators | don't | Avoid clashes with macros ✅[^cg] | |
| Enum.6 | Avoid unnamed enumerations | avoid | If you can't name an enumeration, the values are not related ✅[^cg] | |
| Enum.7 | Specify the underlying type of an enumeration only when necessary | only when necessary | The default is the easiest to read and write; `int` is compatible with C enums ✅[^cg] | |
| Enum.8 | Specify enumerator values only when necessary | only when necessary | It's the simplest, and it avoids duplicate enumerator values ✅[^cg] | |

### Google C++ Style Guide on the same points

The Google guide has section names, not rule ids; the Point column gives the section.

| Point (section) | Google's rule | Strength | Stated reason | clang-tidy check (name match) |
|---|---|---|---|---|
| Output parameters (Inputs and Outputs) | Use return values over output parameters | prefer | They improve readability and often give the same or better performance ✅[^google] | |
| Parameter kinds (Inputs and Outputs) | Non-optional inputs are values or `const` references; non-optional output and input/output parameters are references; optional outputs and optional input/output parameters are non-`const` pointers | "should usually" | References cannot be null ✅[^google] | |
| Parameter order (Inputs and Outputs) | Put all input-only parameters before any output parameters | imperative, "not a hard-and-fast rule" | No reason stated; consistency with related functions may require bending the rule ✅[^google] | |
| Function length (Write Short Functions) | Small and focused functions; no hard limit, but past about 40 lines think about whether the function can be broken up | prefer | Short, simple functions are easier for other people to read and modify, and easier to test ✅[^google] | `google-readability-function-size`, an alias of `readability-function-size` ✅[^tidy-list] |
| Default Arguments | Allowed on non-virtual functions when the default is guaranteed to always have the same value; banned on virtual functions | allowed / banned; "When in doubt, use overloads" | A virtual call takes its defaults from the static type of the target object, and overrides are not guaranteed to declare the same defaults ✅[^google] | `google-default-arguments` ✅[^tidy-list] |
| Implicit Conversions | Type conversion operators, and constructors callable with a single argument, are marked `explicit` in the class definition; copy and move constructors are the exception | must (exception: "should not") | Implicit conversions can hide type-mismatch bugs and make it less obvious what code is called ✅[^google] | `google-explicit-constructor`, an alias of `misc-explicit-constructor` ✅[^tidy-list] |
| Structs vs. Classes | A `struct` only for passive objects that carry data; all fields public; no invariants that imply relationships between fields; "If in doubt, make it a `class`" | must (fields, invariants) | Direct user access to the fields may break such invariants ✅[^google] | |
| Inheritance | All inheritance is public; do not overuse implementation inheritance; try to restrict inheritance to the "is-a" case | should (public); imperative | Composition is often more appropriate; with implementation inheritance the code of a sub-class is spread between base and sub-class ✅[^google] | |
| Inheritance: overrides | Annotate overrides of virtual functions or virtual destructors with exactly one of `override` or (less frequently) `final`; do not use `virtual` when declaring an override | imperative | A function marked `override` or `final` that overrides nothing will not compile, and the specifiers serve as documentation ✅[^google] | |
| Inheritance: multiple | Multiple inheritance is permitted, but multiple implementation inheritance is "strongly discouraged" | permitted / strongly discouraged | It often imposes a higher performance overhead and risks "diamond" inheritance patterns ✅[^google] | |
| Operator Overloading | Define overloaded operators only if their meaning is obvious, unsurprising and consistent with the built-in operators, and only on your own types; do not overload logical AND, logical OR, comma or unary `&` | only if; do not | Unary `&` overloads can change a program's meaning depending on whether the declaration is visible; the other three cannot match the built-in evaluation order ✅[^google] | |
| Operator Overloading: binary operators | Define non-modifying binary operators as non-member functions | prefer | A member operator applies implicit conversions to the right-hand argument only, so `a + b` may compile while `b + a` doesn't ✅[^google] | |
| Access Control | Make classes' data members private, unless they are constants | imperative | Simplifies reasoning about invariants, at the cost of some accessor boilerplate ✅[^google] | |
| Declaration Order | A class definition starts with a `public:` section, then `protected:`, then `private:`; omit empty sections | "should usually" | No reason stated beyond grouping similar declarations with public parts earlier ✅[^google] | |
| Doing Work in Constructors | Constructors never call virtual functions | "should never" | Such calls are not dispatched to the subclass implementations ✅[^google] | |
| Use of const | Use `const` in APIs (function parameters, methods, non-local variables) wherever it is meaningful and accurate | "strongly recommend" | Consistent, mostly compiler-verified documentation of what objects an operation can mutate ✅[^google] | |
| RTTI | Avoid RTTI when possible outside unit tests, where it may be used freely | avoid | RTTI has legitimate uses but is prone to abuse ✅[^google] | |

### What the LLVM Coding Standards add

| Point (section) | LLVM's rule | Strength | Stated reason |
|---|---|---|---|
| Use of class and struct Keywords: consistency | All declarations and definitions of a given `class` or `struct` use the same keyword | must | No reason stated ✅[^llvm] |
| Use of class and struct Keywords: choice | `struct` is used when all members are declared public | should | No reason stated; the only language difference is the default member access ✅[^llvm] |
| Provide a Virtual Method Anchor for Classes in Headers | A class defined in a header that has a vtable always has at least one out-of-line virtual method | must | Without it the compiler copies the vtable and RTTI into every `.o` file that includes the header, bloating `.o` sizes and increasing link times ✅[^llvm] |
| Do not use RTTI or Exceptions | LLVM does not use exceptions or RTTI such as `dynamic_cast<>`; it uses a hand-rolled, opt-in form with `isa<>`, `cast<>` and `dyn_cast<>` | stated as project practice | To reduce code and executable size ✅[^llvm] |
| Do not use Braced Initializer Lists to Call a Constructor | No braced initializer lists for constructors with non-trivial logic, or when it matters which constructor is called | do not | Those calls should look like function calls with parentheses, not like aggregate initialization ✅[^llvm] |
| Don't use `inline` when defining a function in a class definition | No `inline` keyword on a member function defined in the class definition | don't | Such a function is implicitly inline ✅[^llvm] |
| Don't use default labels in fully covered switches over enumerations | No `default` label when a `switch` covers every enumerator | don't | With a `default` label, `-Wswitch` no longer fires when new enumerators are added ✅[^llvm] |

## Lookup notes
Where the guides disagree, each side is given with its own reason; no source picks a winner.

- **Default arguments versus overloads.** The Core Guidelines prefer default arguments where there is a choice (F.51), because they are alternative interfaces to one implementation and can avoid code replication ✅[^cg]. Google allows default arguments only on non-virtual functions with a default that always has the same value, and says "When in doubt, use overloads"; its listed costs are that defaults are re-evaluated at each call site, which can bloat the generated code, and that function pointers are confusing when the function signature does not match the call signature ✅[^google]. On virtual functions the two are close: C.140 forbids *different* defaults in a virtual function and its overrider ✅[^cg]; Google bans defaults on virtual functions altogether ✅[^google].
- **`struct` versus `class`: three different tests.** The Core Guidelines key on invariants (C.2) and on access (C.8) ✅[^cg]. Google keys on "passive objects that carry data" with all fields public and no cross-field invariants, and allows `struct` for stateless types such as traits "for consistency with STL" ✅[^google]. LLVM keys on access only: `struct` when all members are declared public ✅[^llvm]. A type with all-public members and a constructor that enforces nothing passes all three; a type with all-public members plus an invariant is a `struct` under LLVM's wording and a `class` under the other two.
- **Implicit conversions: "by default" versus "must".** C.46 says "by default" and C.164 says "avoid", and the Core Guidelines' note asks for explicitly named conversions "until a serious need is demonstrated" ✅[^cg]. Google says "must", and an implicit conversion between interchangeable types needs a waiver from the project leads; constructors taking a single `std::initializer_list` "should also omit `explicit`" ✅[^google].
- **Multiple implementation inheritance.** C.136 tells you to use multiple inheritance for the union of implementation attributes (mixins with state) ✅[^cg]; Google permits multiple inheritance but strongly discourages multiple *implementation* inheritance, citing performance overhead and diamond patterns ✅[^google]. Both accept multiple *interface* inheritance: C.135 says to use multiple inheritance to represent multiple distinct interfaces ✅[^cg], and Google permits multiple inheritance, discouraging only multiple implementation inheritance ✅[^google].
- **`final` on classes.** C.139 says "sparingly", because capping a hierarchy can damage its extensibility ✅[^cg]. Google says you "may use `final` on classes when you don't intend to support using them as base classes" ✅[^google].
- **Overloading unary `&`.** C.166 allows it only as part of a system of smart pointers and references ✅[^cg]; Google's rule has no such allowance: do not overload it ✅[^google].
- **RTTI: three positions.** C.146 says to use `dynamic_cast` where class hierarchy navigation is unavoidable, because it "is checked at run time" ✅[^cg]. Google says to avoid RTTI when possible outside unit tests, and adds "Do not hand-implement an RTTI-like workaround" ✅[^google]. LLVM does not use the language's RTTI, to reduce code and executable size, and does use a hand-rolled, opt-in form (`isa<>`, `cast<>`, `dyn_cast<>`) ✅[^llvm]. So LLVM does what Google's guide tells its own code not to do; each rule is that project's own.
- **A constructor that cannot produce a valid object.** C.42 says to throw an exception ✅[^cg]. Google's guide lists exceptions as "forbidden" in this section, says terminating the program may be an appropriate response, and otherwise points to a factory function or an `Init()` method ✅[^google]. The exception policies themselves are in [error handling](../error-handling/index.md).
- **Private inheritance.** Google says all inheritance "should be public" and that private inheritance should be replaced by a member of the base class type ✅[^google]. No Core Guidelines rule in the ranges read for this doc states a public-only rule.
- **Check names are not rule ids.** The clang-tidy check list gives each check's name and an "Offers fixes" flag, and, in its "Check aliases" table, the check each alias redirects to ✅[^tidy-list]. Several `cppcoreguidelines-` and `google-` names are aliases of one shared check: `cppcoreguidelines-explicit-constructor` and `google-explicit-constructor` both redirect to `misc-explicit-constructor` ✅[^tidy-list], so enabling both reports the same thing twice. What exactly a check flags is in that check's own page, which was not read for this doc.
- **Rule titles differ slightly inside the Core Guidelines.** The rule summary list words Enum.3 as "Prefer enum classes" and the rule's own heading as "Prefer class enums" ✅[^cg]; the tables above use the rule's own heading.

## Takeaways
- Cite a rule with its id and its own strength word: "never" (F.43), "should" (C.35), "prefer" (F.20), "by default" (C.46, Con.1) and Google's "must" are not interchangeable. [rule-candidate]
- Before adopting a default-argument, `struct`, multiple-inheritance, `final` or RTTI rule, decide which guide the project follows: these are the points where the Core Guidelines, Google and LLVM differ.
- Rules that both the Core Guidelines and Google's guide state, and that are safe defaults: return values over output parameters, `explicit` single-argument constructors, no `protected` data members, exactly one of `virtual`, `override` or `final`. [rule-candidate]
- A clang-tidy check with a `cppcoreguidelines-` or `google-` prefix is a starting point for enforcement; read the check's own page before relying on it for a specific rule id.

## Verification status
- Verified: 142 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, 2026. Rank 1. Backs: Summary; Catalog, all Core Guidelines tables; Lookup notes. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Summary; Catalog, Google table; Lookup notes. [^google]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living. Rank 1. Backs: Catalog, LLVM table; Lookup notes. [^llvm]
- [clang-tidy: Clang-Tidy Checks (list)](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — LLVM Project, living. Rank 1. Backs: Catalog, check columns; Lookup notes, aliases. [^tidy-list]
- [Clang-Tidy](https://clang.llvm.org/extra/clang-tidy/) — LLVM Project, living. Rank 1. Backs: Scope, check group prefixes. [^tidy]
- `research/cpp/sources-2026-12-09/cache/` — the saved page texts these claims were checked against.

## Related
- [Functions and classes subtopic](index.md) and [C++ best practices](../index.md).
- [interfaces-and-invariants.md](interfaces-and-invariants.md) — the model behind these rules, and common misconceptions.
- [choose-how-to-pass-and-return-a-value.md](choose-how-to-pass-and-return-a-value.md) — the parameter and return choice, step by step.
- [Style guides](../style-guides/index.md) — how the three guides differ overall, naming and formatting.
- [Resource management](../resource-management/index.md) — ownership, destructors and the copy and move operations.
- [Error handling](../error-handling/index.md) — exceptions versus other error reporting, `noexcept`.
- [Templates and performance](../templates-and-performance/index.md) — `constexpr`, forwarding and generic code.
