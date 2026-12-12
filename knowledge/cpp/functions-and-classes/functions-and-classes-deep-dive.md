---
schema: deep-dive/v1
topic: cpp/functions-and-classes
status: verified
applies-to: ["C++ Core Guidelines (living document, 'currently C++20')", "Google C++ Style Guide (targets C++20)", "LLVM Coding Standards (C++17)", "clang-tidy 24.0.0git documentation", "GCC 15.2.0"]
last-updated: 2026-12-09
last-verified: 2026-12-09
synthesized-into: []
tags: [cpp, parameter-passing, return-values, classes, invariants, inheritance, virtual, const, constexpr, enum, operator-overloading, clang-tidy, style-guides]
ranked-sources: true
---

# Designing C++ functions and classes: parameters, invariants and hierarchies in the Core Guidelines, Google and LLVM

## Summary

**TL;DR:** The C++ Core Guidelines call an interface "a contract between two parts of a program" and choose each parameter's passing form by what the function does with it: read it, change it, move from it, forward it, or produce it as a return value ✅[^cg]. The Google C++ Style Guide also prefers return values to output parameters and `explicit` single-argument constructors, but differs on consumed parameters, accessors and `struct` (§6.3). Several rules have a clang-tidy check or a GCC warning (§5.6).

**Use this when:** choosing how to pass or return a value in C++; deciding between `struct` and `class`, inheritance and a data member, or which of `virtual`, `override` and `final` to write; reviewing a C++ interface against the three public guides; looking up which check or warning enforces a rule.

**Depth:** Core Guidelines sections I (interfaces), F.15 to F.21 (parameter passing and return values), C (classes and class hierarchies, operator overloading), Con (`const` and `constexpr`) and Enum; the Google guide's Inputs and Outputs, Implicit Conversions, Structs vs. Classes, Inheritance, Operator Overloading, Access Control, Rvalue References, `const` and `constexpr` sections; what the LLVM Coding Standards add; the clang-tidy checks and GCC warnings that enforce these rules; five common misconceptions and others the sources name; where the guides disagree. No C++ code was run for this doc: the research harness has no C++ runtime, so every claim about what the language does rests on the cited pages.

## 1. Mental model

**The problem.** Most callers of a function or a class read only its declaration. If the declaration does not say whether an argument is changed, whether a value may be missing, or which state a class keeps consistent, callers guess. The Core Guidelines open section I with "An interface is a contract between two parts of a program", and rule I.1 asks to make interfaces explicit because assumptions not stated in an interface are easily overlooked and hard to test ✅[^cg].

**The thesis.** Each choice in a declaration is a promise the reader can see and the compiler can often check. F.16 gives the reason for its passing forms: passing by value and by reference to `const` both let the caller know the function will not modify the argument; F.17 says passing by reference to non-`const` makes it clear to callers that the object is assumed to be modified ✅[^cg].

**Analogy.** A function signature is like the ticket at a dry cleaner's: the boxes ticked say what the shop may do with your shirt (only look at it, alter it, or keep it). A class invariant is the shop's house rule, such as "every ticket number matches one garment": the constructor sets it up and every public member function must leave it true. Concrete example: in `void update(Record& r);` the non-`const` reference tells the caller that `update` may change `r`; in `void print(const Record& r);` the `const` tells the caller it will not.

**Scope.** The guides target different standards: the Core Guidelines say "currently C++20" and that almost all of their recommendations also apply to C++17, C++14 and C++11 ✅[^cg]; the Google guide says code should target C++20 and not use C++23 features ✅[^gsg]; LLVM subprojects are written in standard C++17 unless otherwise documented ✅[^llvm]. Out of scope here, each in its own subtopic of `cpp/`: special member functions, ownership and move semantics in depth (resource management), exceptions and `noexcept` (error handling), templates and concepts (templates and performance), and naming and formatting (style guides).

## 2. Concept architecture

### 2.1 Parameter kinds

The Core Guidelines classify each parameter by what the function does with it, and the kind decides the passing form (rule titles F.16 to F.21) ✅[^cg]:

| Kind (Core Guidelines term) | What the function does with it | Passing form |
|---|---|---|
| "in" | reads it | cheaply-copied types by value, others by reference to `const` (F.16) |
| "in-out" | reads and changes the caller's object | reference to non-`const` (F.17) |
| "will-move-from" | takes over what the argument owns | `X&&`, then `std::move` the parameter (F.18) |
| "forward" | passes it on to other code | `TP&&` with `TP` a template type parameter, only `std::forward`ed (F.19) |
| "out" | produces it | prefer a return value to an output parameter (F.20); several values: prefer returning a struct (F.21) |

"Sink" is not one of these kinds: the page uses `sink` as an example function name (F.16: `void sink(unique_ptr<widget>);`, commented "input only, and moves ownership of the widget") and, in ES.56, as a descriptive term for a function that takes an object by explicit move ("to pass it to a “sink” function"), not as a parameter kind ✅[^cg]. The Google guide uses a coarser vocabulary, inputs, outputs and input/output parameters (§5.1).

### 2.2 Invariants, `struct` and `class`

An invariant is "a logical condition for the members of an object that a constructor must establish for the public member functions to assume"; if all data members can vary independently of each other, no invariant is possible ✅[^cg]. Example: a `Date` whose day must be valid for its month has an invariant; a `Point {int x; int y;}` has none, because any pair of values is a valid point. The keyword (`class` or `struct`) is the reader's signal of which case applies (§5.2).

### 2.3 Class hierarchies and the two kinds of inheritance

A class hierarchy is constructed to represent a set of hierarchically organized concepts (only); typically base classes act as interfaces, and the two major uses of hierarchies are implementation inheritance and interface inheritance ✅[^cg]. The two guides define these differently:
- Core Guidelines C.129 defines them by purpose: interface inheritance separates users from implementations, so derived classes can be added and changed without affecting the users of base classes; implementation inheritance simplifies implementing new facilities by making useful operations available to their implementers ("programming by difference") ✅[^cg].
- Google defines them by shape: interface inheritance is inheritance from a pure abstract base class (one with no state or defined methods); all other inheritance is implementation inheritance ✅[^gsg].

### 2.4 Enumerations

A plain enum's enumerators sit in the same scope as the enum and convert implicitly to `int` (`int i = kRight;` compiles); in an `enum class` the enumerators are local to the enum and not implicitly convertible to integer types ✅[^totw86].

## 3. How it works

### 3.1 Members are initialized in declaration order

Members are initialized in the order they are declared, independent of the order of the member initializers. The Core Guidelines' bad example declares `int m1; int m2;`, writes `Foo(int x) :m2{x}, m1{++x} { }`, and notes `Foo x(1); // surprise: x.m1 == x.m2 == 2` ✅[^cg]. Reading the example: `m1` is initialized first, with `++x`, so `x` becomes 2; then `m2` is initialized with that `x`.

### 3.2 Why a by-value parameter can be cheap: copy elision

Tip of the Week #117 compares `explicit Widget(const std::string& name) : name_(name) {}` with `explicit Widget(std::string name) : name_(std::move(name)) {}`. When the argument is a temporary, such as `Widget widget(absl::StrCat(bar, baz));`, copy elision means the string "is never copied, but only moved once"; when the argument is an lvalue, both versions copy the string and the by-value version also moves it ✅[^totw117].

### 3.3 Why a return value can be cheap

Tip #176: in some cases returning values can be less efficient, for example if it leads to repeated allocation in a loop; in other cases returning values might be more efficient than you think thanks to (N)RVO (named return value optimization), and might even be more efficient than output parameters because the optimizer does not have to worry about aliasing ✅[^totw176].

### 3.4 What `const` on a parameter does

Top-level `const` on a parameter is not part of the function's type: `void F(const int);` re-declares `void F(int);`. Only the top-level (outermost) `const` of the parameter type is ignored, and the tip's rule is to never put top-level `const` on parameters in declarations that are not definitions ✅[^totw109]. The `const` in `const std::string&` is not top-level, so it is part of the signature.

### 3.5 Slicing

A polymorphic class is one that defines or inherits at least one virtual function. If it is passed by value with the implicitly generated copy constructor and assignment, only the base portion of a derived object is copied and the polymorphic behaviour is corrupted ✅[^cg]. Analogy: photocopying the first page of a contract and acting on it as if it were the whole contract.

### 3.6 Virtual calls during construction and destruction

During a constructor or destructor, a virtual call reaches the function of the object constructed so far, not an override in a derived class, and a direct or indirect call to an unimplemented pure virtual function from a constructor or destructor is undefined behaviour ✅[^cg]. The reason is the construction order; see the last misconception in §6.1.

### 3.7 Deleting through a base pointer

If a base class destructor is public, calling code can attempt to destroy a derived object through a base class pointer, and the result is undefined if that destructor is non-virtual ✅[^cg].

## 4. Worked examples

Each example below is quoted from the page it cites, with that page's stated input and result; none was compiled or run for this doc, because the research harness has no C++ runtime.

### 4.1 From output parameters to a returned struct

Tip #176 starts from `bool ExtractSpecs(Doodad doodad, FooSpec* foo_spec, BarSpec* bar_spec);` and rewrites it as `struct ExtractSpecsResult { FooSpec foo_spec; BarSpec bar_spec; };` returned by `std::optional<ExtractSpecsResult> ExtractSpecs(Doodad doodad);`, with `nullopt` for invalid input; afterwards there are no questions about null pointers or lifetimes, and the outputs cannot even be accessed if `nullopt` is returned ✅[^totw176].

### 4.2 A constructor that keeps a copy

clang-tidy's `modernize-pass-by-value`, which currently transforms only constructors, rewrites a constructor parameter that is copied into a field ✅[^tidy-pbv]:

```cpp
-  Foo(const std::string &Copied, const std::string &ReadOnly)
-    : Copied(Copied), ReadOnly(ReadOnly)
+  Foo(std::string Copied, const std::string &ReadOnly)
+    : Copied(std::move(Copied)), ReadOnly(ReadOnly)
```

`Copied` is stored in a field, so it becomes by-value and moved; `ReadOnly` stays `const&`.

### 4.3 Slicing through a by-value parameter

From the `cppcoreguidelines-slicing` page, a check that implements ES.63 and C.145: with `struct B { int a; virtual int f(); };` and `struct D : B { int b; int f() override; };`, a function `void use(B b) { b.f(); }` called as `use(d)` slices `d`, and `b.f()` calls `B::f` ✅[^tidy-slicing].

### 4.4 A braced list that compiles and is undefined

Tip #142: `std::vector<char> bad = {"hello", "world"};` compiles because the non-`explicit` iterator-range constructor matches, and it "gives undefined behavior as the second iterator is not reachable from the first" ✅[^totw142].

## 5. Reference & invariants

Modal verbs are given as each guide writes them. The Core Guidelines word their rules as "prefer", "avoid", "use", "don't", each with a Reason; the Google guide uses "must", "should", "prefer", "do not" in each section's Decision.

### 5.1 Parameters and return values

| Rule | Guide | What it says |
|---|---|---|
| F.15, F.16 | Core | Prefer simple and conventional ways of passing information; use the advanced techniques only after demonstrating need, and document that need in a comment. "In" parameters: pass cheaply-copied types by value and others by reference to `const`; two or three words (doubles, pointers, references) are usually best passed by value. Enforcement: warn when a by-value parameter is larger than `4 * sizeof(void*)`, and when a reference-to-`const` parameter is at most `2 * sizeof(void*)` ✅[^cg] |
| F.16 (advanced uses only) | Core | A function that keeps a copy of the argument to pass to another destination takes `const&` (for lvalues) and adds an overload taking `&&` (for rvalues) that `std::move`s it; avoid passing `T&&` "for efficiency", since most rumors about performance advantages from `&&` are false or brittle ✅[^cg] |
| F.17, F.19 | Core | "In-out": pass by reference to non-`const`; cheap-to-copy types with reference semantics, such as `span<T>` or iterators, may be passed by value. "Forward": pass by `TP&&` (`TP` a template type parameter), in that case only, and essentially always pass it onward with `std::forward` ✅[^cg] |
| F.18 | Core | "Will-move-from": pass by `X&&` and `std::move` the parameter, because `X&&` binds to rvalues and the caller must write an explicit `std::move` to pass an lvalue. Exception: move-only, cheap-to-move owner types such as `unique_ptr` can be passed by value, at the cost of one extra cheap move ✅[^cg] |
| F.20, F.21 | Core | "Out": prefer return values to output parameters, because a return value is self-documenting while an `&` could be in-out or out-only; this includes large objects like standard containers. Exceptions: return types in an inheritance hierarchy by `unique_ptr` or `shared_ptr`; a type expensive to move may be returned through a handle or filled through an out-parameter; an object that carries capacity reused in an inner loop is an in/out reference. Several values: prefer returning a struct, a named struct if possible ✅[^cg] |
| Inputs and Outputs | Google | Prefer return values over output parameters (readability, often the same or better performance); prefer to return by value, failing that by reference. Non-optional inputs should usually be values or `const` references, non-optional outputs and input/output parameters references; optional inputs `std::optional` or a `const` pointer, optional outputs non-`const` pointers. Put input-only parameters before output parameters ("not a hard-and-fast rule") ✅[^gsg] |
| Inputs and Outputs, Rvalue References | Google | Avoid functions that require a reference parameter to outlive the call (reference parameters can bind to temporaries, leading to lifetime bugs). Do not use rvalue references except in the listed cases; to "consume" an ordinary function parameter, prefer to pass it by value; a `Foo&&` / `const Foo&` overload pair is allowed, but "usually the preferred solution is just to pass by value" ✅[^gsg] |
| Tip #234 | Abseil | Numeric and enumeration types should usually be passed by value; types with an efficient move constructor (such as `std::vector<T>`, `std::string`) are passed by value only if the called function needs its own copy; when no rule applies, reference-to-`const` for required parameters and a pointer for optional ones ✅[^totw234] |

### 5.2 Classes: `struct` or `class`, access, construction

| Rule | Guide | What it says |
|---|---|---|
| C.2, C.8, C.9, C.133 | Core | Use `class` if the class has an invariant, `struct` if the data members can vary independently (the use of `class` alerts the programmer to the need for an invariant); use `class` rather than `struct` if any member is non-public; minimize exposure of members; avoid protected data ("make member data public or (preferably) private"), because protected data complicates the statement of invariants ✅[^cg] |
| Structs vs. Classes | Google | Use a `struct` only for passive objects that carry data. All fields must be public, the struct must not have invariants relating fields, and its methods must not require or enforce invariants; if more functionality or invariants are required, a class is more appropriate; "If in doubt, make it a class." ✅[^gsg] |
| class and struct keywords | LLVM | `struct` should be used when all members are declared public; all declarations and definitions of a given class must use the same keyword ✅[^llvm] |
| Access Control | Google | Make data members private unless they are constants; this simplifies reasoning about invariants, at the cost of accessor boilerplate. As an exception, for technical reasons, data members of a Google Test fixture class defined in a `.cc` file may be protected ✅[^gsg] |
| C.46, C.47, C.48, C.49 | Core | By default declare single-argument constructors `explicit`, to avoid unintended conversions; if an implicit conversion is really wanted (e.g. `Complex(double)`), don't use `explicit`; copy and move constructors should not be `explicit`. Define and initialize data members in the order of member declaration; prefer default member initializers for constant initializers; prefer initialization to assignment in constructors, which prevents "use before set" errors ✅[^cg] |
| Implicit Conversions | Google | Type conversion operators and constructors callable with a single argument must be marked `explicit`; copy and move constructors should not be. For types designed to be interchangeable, contact your project leads to request a waiver. Constructors taking a single `std::initializer_list` should omit `explicit` ✅[^gsg] |

### 5.3 Class hierarchies

| Rule | Guide | What it says |
|---|---|---|
| C.10, C.120 | Core | Prefer concrete types over class hierarchies; you need a reason (use cases) for a hierarchy. Do not use inheritance when simply having a data member will do ✅[^cg] |
| I.25, C.121 | Core | Prefer empty abstract classes as interfaces; a base class used as an interface should be a pure abstract class, and interfaces should normally be composed entirely of public pure virtual functions and a default/empty virtual destructor, since a class is more stable if it does not contain data ✅[^cg] |
| Inheritance | Google | Composition is often more appropriate than inheritance. All inheritance should be public (instead of private inheritance, include the base as a member); try to restrict inheritance to the "is-a" case; data members should be private; you may use `final` on classes not meant as base classes; multiple implementation inheritance is strongly discouraged ✅[^gsg] |
| C.128, C.132, C.139 | Core | Virtual functions should specify exactly one of `virtual` (a new virtual function), `override` (a non-final overrider) or `final` (a final overrider); writing more than one is redundant and a potential source of errors. Don't make a function virtual without reason; use `final` on classes sparingly ✅[^cg] |
| Inheritance | Google | Annotate overrides of virtual functions or virtual destructors with exactly one of `override` or (less frequently) `final`; do not use `virtual` when declaring an override. Rationale: a function marked `override` or `final` that is not an override will not compile ✅[^gsg] |
| C.35, C.67 | Core | A base class destructor should be either public and virtual, or protected and non-virtual (protected, not private, so derived destructors can call it). A polymorphic class should suppress public copy/move: `=delete` them if it has no data, otherwise make them protected ✅[^cg] |
| Virtual method anchor | LLVM | A class defined in a header that has a vtable must have at least one out-of-line virtual method; without it the compiler copies the vtable and RTTI (run-time type information) into every object file that includes the header ✅[^llvm] |

### 5.4 Operator overloading

| Rule | Guide | What it says |
|---|---|---|
| C.160, C.161, C.164, C.167, C.168 | Core | Define operators primarily to mimic conventional usage; use non-member functions for symmetric operators (otherwise `a == b` and `b == a` can be subtly different); avoid implicit conversion operators; don't define the conventional operators (comparisons, arithmetic, access, assignment) unconventionally; define overloaded operators in the namespace of their operands, so ADL (argument-dependent lookup) can find them ✅[^cg] |
| Operator Overloading | Google | Define overloaded operators only if their meaning is obvious, unsurprising and consistent with the built-in operators, only on your own types, in the same headers, `.cc` files and namespaces as those types; prefer non-modifying binary operators as non-members; for equality-comparable types define a non-member `operator==`; do not overload `&&`, `||`, `,` (comma) or unary `&`, and do not introduce user-defined literals ✅[^gsg] |

### 5.5 `const`, `constexpr` and enumerations

| Rule | Guide | What it says |
|---|---|---|
| Con.1, Con.2, Con.3, Con.5 | Core | By default make objects immutable; make member functions `const` unless they change the object's observable state; pass pointers and references to `const` so a called function cannot unexpectedly change the value; use `constexpr` for values that can be computed at compile time. Exceptions to Con.1: a returned local that is cheaper to move than copy should not be `const`, and the rule is not enforced for by-value parameters ✅[^cg] |
| Use of const, Use of constexpr | Google | Strongly recommends `const` in APIs (parameters, methods, non-local variables) wherever meaningful and accurate; `const` on a by-value parameter is not recommended in declarations; declare methods `const` unless they alter the logical state of the object or cannot safely be invoked concurrently. Use `constexpr` for true constants and the functions that support their definitions; do not use `constexpr` or `consteval` to force inlining ✅[^gsg] |
| Enum.3, Enum.5, Enum.7 | Core | Prefer class enums over "plain" enums (traditional enums convert to `int` too readily); don't use ALL_CAPS for enumerators (clashes with macros); specify the underlying type only when necessary, for example to forward-declare an enum ✅[^cg] |
| Enumerator Names | Google | Name enumerators like constants (`kEnumName`), not like macros (`ENUM_NAME`); the macro style caused name collisions between enum values and macros ✅[^gsg] |
| Fully covered switches | LLVM | Don't use a `default` label in a switch that covers every enumerator, because then `-Wswitch` will not fire when new elements are added to the enumeration ✅[^llvm] |

### 5.6 What enforces the rules

The clang-tidy pages are the in-progress 24.0.0git documentation, not a release ✅[^tidy-list]. The "Related rule" column is this doc's mapping: of these pages, only `cppcoreguidelines-slicing` (§4.3) and `cppcoreguidelines-virtual-class-destructor` name the Core Guidelines rule they implement.

| Check or warning | Related rule | What it does |
|---|---|---|
| `modernize-use-override` | C.128, Google Inheritance | Adds `override` to overriding virtual functions and removes `virtual` from them ✅[^tidy-override] |
| `misc-explicit-constructor` | C.46, Google Implicit Conversions | Flags constructors callable with a single argument and conversion operators not marked `explicit`; copy and move constructors and constructors taking a single `initializer_list` should not be `explicit` ✅[^tidy-explicit] |
| `cppcoreguidelines-virtual-class-destructor` | C.35 | Flags classes with virtual functions whose destructor is neither public and virtual nor protected and non-virtual, whether or not the class is used as a base class ✅[^tidy-vdtor] |
| `performance-unnecessary-value-param` | F.16 | Flags by-value parameters of expensive-to-copy types where a `const` reference would suffice; suggests `std::move` instead when a non-`const` parameter is only copied or assigned once and its type has a non-trivial move constructor or move assignment operator ✅[^tidy-valueparam] |
| GCC `-Wdelete-non-virtual-dtor`, `-Wnon-virtual-dtor`, `-Wreorder`, `-Wsuggest-override` | C.35, C.47, C.128 | Warn at a `delete` of a class with virtual functions and a non-virtual destructor (in `-Wall`); at a class with virtual functions and an accessible non-virtual destructor; when member initializers are written in a different order from the declaration order, which GCC rearranges (in `-Wall`); at overrides not marked `override` ✅[^gcc] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

**"Pass everything by `const&`."** Wrong for small types. F.16 marks `void f4(const int& x);` "bad: overhead on access in f4()", and says that for small objects (up to two or three words) copying is also faster than passing by reference, because it needs no extra indirection ✅[^cg]. Tip #234 adds that a reference-to-`const` does not even guarantee the object stays unchanged during the call: it is only a promise not to mutate it through that parameter, and another alias can change it ✅[^totw234]. Harm: an access overhead on each use of the parameter, and reasoning that assumes a value cannot change when it can. Do instead: pass cheaply-copied types (numbers, enums, pointers, small trivially copyable types) by value and others by `const&` (F.16, §5.1).

**"Getters and setters make a class encapsulated."** C.131 says to avoid trivial getters and setters: they add no semantic value, the data item could just as well be public, and a class of only such accessors can be a `struct` with public data; an accessor earns its place only with semantics beyond a public member, such as maintaining a class invariant or converting between an internal type and an interface type ✅[^cg]. Harm, as C.131 shows it: its `Point` with `get_x`/`set_x` is marked "Bad: verbose", code that hides nothing a public member would expose. Do instead: give a class with an invariant member functions that keep it, and make a set of independent values a `struct` (C.2). The Google guide keeps data private with accessors even so (§6.3). See also [encapsulation in behaviour-owning models](../../software-design/oop/encapsulation.md).

**"Inheritance is for code reuse."** Harm: C.129 says implementation details in an interface make it brittle, so users may have to recompile after implementation changes, and data in a base class can lead to replication of code; in its `Shape` example, adding a data member to `Shape` means all derived classes and all code using `Shape` must be reviewed, possibly changed and probably recompiled ✅[^cg]. Google adds that with implementation inheritance the code implementing a sub-class is spread between the base and the sub-class, so it can be more difficult to understand an implementation ✅[^gsg]. What holds instead: C.120 and Google both say to prefer a data member (composition) and to keep inheritance for a real "is-a" hierarchy (§5.3). Do instead: hold a member, and keep base classes as pure interfaces (C.121). See also [composition over inheritance](../../software-design/oop/composition-over-inheritance.md).

**"`const` is only documentation."** Wrong: the FAQ says const-correctness prevents you from inadvertently modifying something you did not expect to be modified, and the information is used by the compiler to prevent mistakes as well as by programmers as documentation; adding it late "results in a snowball effect: every const you add 'over here' requires four more to be added 'over there'" ✅[^faq-const]. Harm: modifications nobody intended go undetected, and retrofitting `const` later spreads through the code. Do instead: write `const` from the start (Con.1 to Con.3).

**"Output parameters are faster than return values."** Not in general: Tip #176 says returning values might be more efficient than you think thanks to (N)RVO, and might even be more efficient than output parameters because the optimizer does not have to worry about aliasing, while in some cases, such as repeated allocation in a loop, they can be less efficient; output parameters leave the contract (out or in/out, null allowed, lifetime, state on failure) unanswerable from the signature and unenforced by the compiler, and inflict boilerplate on every call site, which must allocate the outputs in advance ✅[^totw176]. Harm: callers misuse the outputs, and every call site carries extra code. Do instead: return a value, a struct for several values, `std::optional` for a missing one; for the loop case F.20 allows an in/out reference (§5.1); measure before choosing an output parameter for speed.

**"A base class with virtual functions works fine without a virtual destructor."** C.35's bad example: `unique_ptr<Base> p = make_unique<D>();` — "p's destruction calls ~Base(), not ~D(), which leaks D::s and possibly more" ✅[^cg]. Do instead: public and virtual, or protected and non-virtual (C.35).

**"Copying a derived object into a base is harmless."** Slicing most often leads to errors because the object was meant to be considered as a whole; in ES.63's example the result is meaningless because the center and radius are not copied, and the first defense is a base class that does not allow it ✅[^cg]. A less visible case: `std::transform` takes its function object by value, so passing a `Base const&` that refers to a `Derived` copies a `Base`, and only the base override runs; wrapping it in `std::ref` fixes it ✅[^fluent].

**"A single-argument constructor without `explicit` is harmless."** C.46's bad example: `String s = 10; // surprise: string of size 10` ✅[^cg].

**"An overloaded operator can mean whatever the type needs."** The FAQ: operator overloading exists to reduce the cost and defect rate of code that uses a class, and operators that confuse users defeat it; overloaded `&&` and `||` do not short-circuit, the overloaded comma loses its ordering properties, and making `x + y` behave like `x += y` because it is faster breaks what users expect from `+` ✅[^faq-op].

**"A virtual call in a constructor reaches the derived override."** The isocpp.org FAQ: objects are constructed base before derived, so in a constructor the virtual call mechanism is disabled; its example prints `B::f`, not `D::f`, and had `D::f` been called from `B::B()` it would have assigned to a not-yet-initialized string, most likely an immediate crash; if the rule were otherwise, no virtual function could rely on invariants established by base classes ✅[^faq-ctor]. Do instead: if a derived behaviour is needed during construction, the FAQ points to the Dynamic Binding During Initialization Idiom; C.82 points to factory functions.

**"Members are initialized in the order the initializer list gives."** They are initialized in declaration order, whatever the order of the member initializers, and C.47 gives "to minimize confusion and errors" as the reason for writing them in that order; its example `Foo(int x) :m2{x}, m1{++x} { }` yields `x.m1 == x.m2 == 2` for `Foo x(1)` ✅[^cg]. Harm: a member initialized from another member that is not yet initialized, or a value that differs from what the list suggests. Do instead: write member initializers in declaration order, and build with `-Wreorder` (in GCC's `-Wall`, §5.6).

### 6.2 Conflicts between sources (the lower rank governs §1 to §5)

- **What `delete` through a base pointer with a non-virtual destructor does, and when a destructor must be virtual.** Raymond Chen's post (Rank 4) says `delete p` invokes the destructor of the pointer's class rather than that of the most derived type, and that "virtual destructor if and only if the class has a virtual method" is wrong in both directions (a class without virtual methods still needs one when `delete p` may see a derived object; COM objects with virtual methods need none because they are deleted through their own type) ✅[^chen-dtor]. The first point describes what an implementation typically does: the Core Guidelines (Rank 1) and the FAQ (Rank 3) say the result is undefined, so §3.7 states undefined behaviour. The second point holds against a strict "if and only if": the FAQ gives "virtual if any virtual function" only as a rule of thumb that usually protects you, and its condition is deletion through a base pointer ✅[^faq-virt].
- **Calling a pure virtual function from a base constructor.** Chen (Rank 4) describes the "pure virtual function call" error being raised and the program terminated ✅[^chen-pure]. That is one runtime's behaviour; C.82 (Rank 1) makes the call undefined behaviour (§3.6).
- **An input the function stores a copy of, and `const&` as the default.** F.16 (Rank 1) governs §5.1: small types by value, and for a stored copy `const&` plus an `&&` overload. Tip #117 (Rank 4) passes a stored copy by value instead, limits that to parameters that must be copied ("useless at best and harmful at worst" otherwise), calls `const&` "simpler and safer" and "still a good default choice", and notes that for a setter (a copy assignment) pass-by-reference can sometimes reuse the member's existing buffer where pass-by-value would allocate ✅[^totw117].
- **What `const` on a member function means.** The FAQ (Rank 3) ties constness to the object's logical state. Herb Sutter (Rank 6) says that since C++11 `const` on a possibly shared object means "read-only, or safe to read concurrently", so each `const` member function must be bitwise `const` or internally synchronized ✅[^sutter]. The Google guide (Rank 1) states both conditions (§5.5).

### 6.3 Where the guides disagree

These are differences between rules, each one true of its own guide (sources in §5); the doc takes no side.

| Choice | Core Guidelines | Google | LLVM |
|---|---|---|---|
| Parameter the function consumes | F.18: `X&&` and `std::move` (by value only for move-only, cheap-to-move owners) | prefer by value; `&&` only in listed cases | — |
| Stored copy of an input | F.16: `const&` plus `&&` overload (advanced use) | by value usually preferred; an overload pair sometimes performs better, with evidence | — |
| Trivial accessors | C.131: avoid; make the data public in a `struct` | data members private, accepting accessor boilerplate | — |
| `struct` or `class` | invariant (C.2) or any non-public member (C.8) | passive data only; "if in doubt, make it a class" | `struct` when all members are public |
| Specifier on an override | exactly one of `virtual`, `override`, `final` (C.128) | `override` or `final`, never `virtual`, destructors included | — |
| A wanted implicit conversion | omit `explicit` (C.46 exception) | ask project leads for a waiver | — |
| `final` on classes | use sparingly (C.139) | may use on classes not meant as bases | — |

### 6.4 Enforcement trade-offs

- GCC says `-Wdelete-non-virtual-dtor` should be preferred to `-Wnon-virtual-dtor`, because it warns about the unsafe cases without false positives ✅[^gcc]; `cppcoreguidelines-virtual-class-destructor` flags any class with a virtual method, used as a base or not (§5.6).
- `modernize-pass-by-value` can generate wrong code when the referenced object is modified through a "hidden" reference before the assignment in the init-list ✅[^tidy-pbv].
- `misc-explicit-constructor` checks only constructors callable with a single argument, while Tip #142 asks for `explicit` on multi-parameter constructors too, since in C++11 `explicit` became meaningful for copy-initialization from braced lists such as `f({1, 2})`; its rule is to make a constructor `explicit` unless its arguments "are" the value of the new object ✅[^totw142].

## References

- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), living. Rank 1. Backs: sections I, F.15–F.21, C, Con, Enum, ES.63; §1–§6. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: C++ Version, Inputs and Outputs, Rvalue References, Implicit Conversions, Structs vs. Classes, Inheritance, Operator Overloading, Access Control, Use of const, Use of constexpr, Enumerator Names. [^gsg]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living. Rank 1. Backs: C++ Standard Versions, Use of class and struct Keywords, Virtual Method Anchor, fully covered switches. [^llvm]
- [Clang-Tidy checks list](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — LLVM Project, living (24.0.0git, in progress). Rank 1. Backs: §5.6 documentation version. [^tidy-list]
- [modernize-pass-by-value](https://clang.llvm.org/extra/clang-tidy/checks/modernize/pass-by-value.html) — LLVM Project, living (24.0.0git). Rank 1. Backs: §4.2, §6.4. [^tidy-pbv]
- [misc-explicit-constructor](https://clang.llvm.org/extra/clang-tidy/checks/misc/explicit-constructor.html) — LLVM Project, living (24.0.0git). Rank 1. Backs: §5.6. [^tidy-explicit]
- [modernize-use-override](https://clang.llvm.org/extra/clang-tidy/checks/modernize/use-override.html) — LLVM Project, living (24.0.0git). Rank 1. Backs: §5.6. [^tidy-override]
- [cppcoreguidelines-slicing](https://clang.llvm.org/extra/clang-tidy/checks/cppcoreguidelines/slicing.html) — LLVM Project, living (24.0.0git). Rank 1. Backs: §4.3. [^tidy-slicing]
- [cppcoreguidelines-virtual-class-destructor](https://clang.llvm.org/extra/clang-tidy/checks/cppcoreguidelines/virtual-class-destructor.html) — LLVM Project, living (24.0.0git). Rank 1. Backs: §5.6. [^tidy-vdtor]
- [performance-unnecessary-value-param](https://clang.llvm.org/extra/clang-tidy/checks/performance/unnecessary-value-param.html) — LLVM Project, living (24.0.0git). Rank 1. Backs: §5.6. [^tidy-valueparam]
- [GCC 15.2.0 Manual: Options Controlling C++ Dialect](https://gcc.gnu.org/onlinedocs/gcc-15.2.0/gcc/C_002b_002b-Dialect-Options.html) — GNU Project, 2025. Rank 1. Backs: §5.6, §6.4. [^gcc]
- [isocpp.org FAQ: Const Correctness](https://isocpp.org/wiki/faq/const-correctness) — Standard C++ Foundation, living. Rank 3. Backs: §6.1. [^faq-const]
- [isocpp.org FAQ: Virtual Functions](https://isocpp.org/wiki/faq/virtual-functions) — Standard C++ Foundation, living. Rank 3. Backs: §6.2. [^faq-virt]
- [isocpp.org FAQ: Inheritance — What your mother never told you](https://isocpp.org/wiki/faq/strange-inheritance) — Standard C++ Foundation, living. Rank 3. Backs: §6.1. [^faq-ctor]
- [isocpp.org FAQ: Operator Overloading](https://isocpp.org/wiki/faq/operator-overloading) — Standard C++ Foundation, living. Rank 3. Backs: §6.1. [^faq-op]
- [Tip of the Week #117: Copy Elision and Pass-by-value](https://abseil.io/tips/117) — Abseil, 2016. Rank 4. Backs: §3.2, §6.2. [^totw117]
- [Tip of the Week #176: Prefer Return Values to Output Parameters](https://abseil.io/tips/176) — Abseil, 2020. Rank 4. Backs: §3.3, §4.1, §6.1. [^totw176]
- [Tip of the Week #142: Multi-parameter Constructors and explicit](https://abseil.io/tips/142) — Abseil, 2018. Rank 4. Backs: §4.4, §6.4. [^totw142]
- [Tip of the Week #234: Pass by Value, by Pointer, or by Reference?](https://abseil.io/tips/234) — Abseil, 2024. Rank 4. Backs: §5.1, §6.1. [^totw234]
- [Tip of the Week #109: Meaningful const in Function Declarations](https://abseil.io/tips/109) — Abseil, 2016. Rank 4. Backs: §3.4. [^totw109]
- [Tip of the Week #86: Enumerating with Class](https://abseil.io/tips/86) — Abseil, 2015. Rank 4. Backs: §2.4. [^totw86]
- [When should your destructor be virtual?](https://devblogs.microsoft.com/oldnewthing/?p=39443) — Raymond Chen, The Old New Thing (Microsoft), 2004. Rank 4. Backs: §6.2. [^chen-dtor]
- [What is __purecall?](https://devblogs.microsoft.com/oldnewthing/?p=39613) — Raymond Chen, The Old New Thing (Microsoft), 2004. Rank 4. Backs: §6.2. [^chen-pure]
- [GotW #6a Solution: Const-Correctness, Part 1](https://herbsutter.com/2013/05/24/gotw-6a-const-correctness-part-1-3/) — Herb Sutter, Sutter's Mill, 2013. Rank 6. Backs: §6.2. [^sutter]
- [How to Pass a Polymorphic Object to an STL Algorithm](https://www.fluentcpp.com/2018/04/17/pass-polymorphic-object-stl-algorithm/) — Jonathan Boccara, Fluent C++, 2018. Rank 6. Backs: §6.1. [^fluent]

## Related

- [Functions and classes](index.md) — the subtopic index this doc belongs to.
- [Encapsulation in behavior-owning models](../../software-design/oop/encapsulation.md) — encapsulation as behaviour that keeps state valid, language-neutral.
- [Composition over inheritance](../../software-design/oop/composition-over-inheritance.md) — when to wire collaborators instead of subclassing.
- [Design by contract](../../software-design/oop/design-by-contract.md) — preconditions, postconditions and class invariants.
- [Liskov substitution](../../software-design/design-principles/liskov-substitution.md) — what a derived class must keep promising.
- [Interface segregation](../../software-design/design-principles/interface-segregation.md) — small interfaces.
- [Polymorphism](../../software-design/oop/polymorphism.md) — kinds of polymorphism.
- [Immutability](../../software-design/functional-modeling/immutability.md) — immutable values, the idea behind Con.1.
