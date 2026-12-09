---
schema: knowledge-doc/v1
type: concept
topic: cpp/functions-and-classes
status: verified
applies-to: ["C++ Core Guidelines as read on 2026-12-09", "Google C++ Style Guide as read on 2026-12-09 (it targets C++20)", "LLVM Coding Standards as read on 2026-12-09", "clang-tidy check list as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, interfaces, invariants, struct-vs-class, constructors, explicit, const, inheritance, virtual-destructor, override, slicing, core-guidelines, google-style]
ranked-sources: true
---

# Interfaces and invariants in C++: what a signature and a class promise

## Summary
**TL;DR:** A function signature and a class are promises to the caller. The C++ Core Guidelines ask that the promise be explicit and carried by precise types (I.1, I.4) ✅[^cg], that a `class` exist to hold an invariant which its constructor establishes, and a `struct` be used when the members can vary independently (C.2, C.40, C.41) ✅[^cg]. `const`, `explicit`, `override` and the destructor of a base class are the parts of that promise the compiler can check. The Google C++ Style Guide and the LLVM Coding Standards draw the `struct`/`class` line in slightly different places, each for its own reason.
**Use this when:** you design or review a function signature, decide between `struct` and `class`, write a constructor, add a base class, or need the reason behind `explicit`, `const` or `override` before you argue for it.
**Not this doc:** the full rule catalog with tool checks → [function-and-class-rules.md](function-and-class-rules.md); how to pass and return a value → [choose-how-to-pass-and-return-a-value.md](choose-how-to-pass-and-return-a-value.md); encapsulation and inheritance independent of C++ → [software design](../../software-design/index.md).

## Problem
C++ lets a caller misuse code that compiles cleanly, because much of what a function or a class expects is not written anywhere the compiler reads:

- A call such as `draw_rect(100, 200, 100, 500)` compiles, yet the reader must guess what the four `int` values mean, since an `int` can carry values of many units ✅[^cg].
- A class whose comment says "call `init()` before any other function" can be read from before `init()` runs, giving a crash or a bad read; the Core Guidelines' remark on that example is "Compilers do not read comments." ✅[^cg]
- A constructor `String(int)` makes `String s = 10;` compile and produce a string of size 10, a conversion the author did not intend ✅[^cg].
- A base class with an implicit public non-virtual destructor lets a `unique_ptr<Base>` destroy a derived object through `~Base()`, which leaks the derived object's members ✅[^cg].

Each case has the same root: a promise (what the arguments mean, when an object is usable, which conversions exist, how an object is destroyed) was left implicit.

## Mental model
**Analogy:** a `struct` is a paper form: any box can hold any value, and changing one box never makes another box wrong. A `class` is a sealed thermostat: the factory ships it already working, and the few buttons on the front are the only way to change it, each of which leaves it working. The "always working" condition is the invariant; the buttons are the interface.

**Terms:** an invariant is a logical condition on an object's members that a constructor must establish so that the public member functions can assume it ✅[^cg]. Every member function called from outside the class must re-establish it on exit (I.5 note) ✅[^cg].

**Artifact** (adapted from the example under Core Guidelines rule C.2; illustrative, not run):
```cpp
struct Pair {            // members can vary independently: no invariant is possible
    string name;
    int volume;
};

class Date {             // {yy, mm, dd} must form a valid date: an invariant
public:
    Date(int yy, Month mm, char dd);   // validates, then initializes
private:
    int y;
    Month m;
    char d;
};
```

## How it works

### 1. A function signature states its assumptions (Core Guidelines I.1, I.4)
- **I.1, make interfaces explicit.** The stated reason is correctness: assumptions not stated in an interface are easily overlooked and hard to test ✅[^cg]. The rule's own alternative wording is to avoid passing information across an interface through non-local or implicit state, such as a global variable that changes what a function returns ✅[^cg].
- **I.4, make interfaces precisely and strongly typed.** The stated reason: types are the simplest and best documentation and are checked at compile time ✅[^cg]. The guideline calls a `void*` parameter "weak and under-qualified", because callers cannot tell which types are allowed or whether the data may be mutated ✅[^cg]. Its fix for the `draw_rect` call is types that name the meaning: `draw_rectangle(Point top_left, Point bottom_right)` or `(Point top_left, Size height_width)` ✅[^cg].
- Parameter passing (by value, by reference, by pointer) is in [choose-how-to-pass-and-return-a-value.md](choose-how-to-pass-and-return-a-value.md).

### 2. `class` announces an invariant, `struct` announces none (C.2, C.8, C.9)
- **C.2:** use `class` if the class has an invariant; use `struct` if the data members can vary independently. The reason given is readability: the keyword `class` alerts the programmer to the need for an invariant, and the guideline calls this "a useful convention" ✅[^cg].
- If a class has any private data, a user cannot completely initialize an object without a constructor, so the definer provides one and must specify its meaning, which in effect means defining an invariant ✅[^cg].
- **C.8:** use `class` rather than `struct` if any member is non-public, to make it clear that something is being hidden ✅[^cg].
- **C.9, minimize exposure of members:** to enforce a relation among members, make them private and enforce the relation through constructors and member functions ✅[^cg].

### 3. The constructor establishes the invariant (C.40, C.41, C.42, C.46)
- **C.40:** define a constructor if a class has an invariant; the reason given is "That's what constructors are for." ✅[^cg]
- **C.41:** a constructor should create a fully initialized object, because a user of a class should be able to assume that a constructed object is usable. The stated exception: if a valid object cannot conveniently be constructed by a constructor, use a factory function ✅[^cg].
- **C.42:** if a constructor cannot construct a valid object, throw an exception; the reason given is that leaving behind an invalid object is asking for trouble ✅[^cg]. Projects that ban exceptions take another route: see Trade-offs and [error handling](../error-handling/index.md).
- **C.46:** by default, declare single-argument constructors `explicit`, to avoid unintended conversions. The exception is a conversion you really want, such as `Complex(double)`. Copy and move constructors should not be made `explicit` because they do not perform conversions ✅[^cg].

### 4. `const` is part of the interface (Con.1, Con.2)
- **Con.1:** by default, make objects immutable; make an object non-`const` only when there is a need to change its value ✅[^cg].
- **Con.2:** by default, make member functions `const`. A member function should be marked `const` unless it changes the object's observable state; the stated gains are a more precise statement of design intent, better readability, more errors caught by the compiler, and sometimes more optimization opportunities ✅[^cg].
- The same rule says what a non-`const` parameter tells the reader: a function taking a plain `T*` or `T&` must be assumed to modify the object referred to ✅[^cg].
- A `const` member function can still modify a `mutable` member or an object reached through a pointer member (the guideline's example is a cached string); the guideline's phrase is that constness is not transitive, and it makes the class responsible for doing such mutation only when it fits the invariants offered to users ✅[^cg].

### 5. Inheritance: interface versus implementation (C.120 to C.122, C.129, C.35, C.128)
- **C.120:** use class hierarchies to represent concepts with inherent hierarchical structure (only). Do not use inheritance when simply having a data member will do ✅[^cg].
- **C.129** defines the two uses. Interface inheritance separates users from implementations, so derived classes can be added and changed without affecting users of the base class. Implementation inheritance simplifies implementing new facilities by making useful operations available to implementers. The rule asks designers to distinguish the two, because implementation details in an interface make it brittle ✅[^cg].
- **C.121:** if a base class is used as an interface, make it a pure abstract class; interfaces should normally be composed entirely of public pure virtual functions and a default or empty virtual destructor ✅[^cg].
- **C.122:** use abstract classes as interfaces when complete separation of interface and implementation is needed, such as on an ABI (application binary interface, the link-level boundary between compiled parts) boundary ✅[^cg].
- **C.35:** a base class destructor should be either public and virtual, or protected and non-virtual. The reason: with a public destructor, calling code can destroy a derived object through a base class pointer, and the result is undefined if the base destructor is non-virtual ✅[^cg].
- **C.128:** virtual functions should specify exactly one of `virtual`, `override` or `final`. `virtual` means "this is a new virtual function", `override` means "this is a non-final overrider", and writing one of them lets the compiler catch a mismatch of types or names between base and derived classes ✅[^cg].

### 6. What the Google C++ Style Guide says, with its reasons
These are Google's rules for Google's code, not universal ones.

- **Structs versus classes:** use a `struct` only for passive objects that carry data; everything else is a `class`. All fields of a struct must be public, and the struct must not have invariants that imply relationships between fields, because direct user access to the fields may break them. "If in doubt, make it a `class`." ✅[^google]
- **Access control:** make classes' data members private unless they are constants; the guide's reason is that this simplifies reasoning about invariants, at the cost of some accessor boilerplate ✅[^google].
- **Inheritance:** composition is often more appropriate than inheritance; all inheritance should be public; try to restrict inheritance to the "is-a" case; multiple inheritance is permitted, but multiple implementation inheritance is strongly discouraged ✅[^google].
- **Overrides:** annotate overrides of virtual functions or virtual destructors with exactly one of `override` or (less frequently) `final`, and do not use `virtual` when declaring an override. The rationale: a function so marked that does not override a base virtual function will not compile, and without a specifier the reader has to check all ancestors to learn whether the function is virtual ✅[^google].
- **Implicit conversions:** type conversion operators, and constructors callable with a single argument, must be marked `explicit`; copy and move constructors should not be. The reasons listed include that implicit conversions can hide type-mismatch bugs and that, without `explicit`, there is no reliable way to tell an intended conversion from a forgotten keyword ✅[^google].
- **`const`:** the guide strongly recommends `const` in APIs (function parameters, methods, non-local variables) wherever it is meaningful and accurate, calling it "consistent, mostly compiler-verified documentation of what objects an operation can mutate" ✅[^google]. Methods are declared `const` unless they alter the object's logical state (or enable the user to modify it), or cannot safely be invoked concurrently, and all of a class's `const` operations should be safe to invoke concurrently with each other ✅[^google].

### 7. What the LLVM Coding Standards say
LLVM's rule is about the keyword only: `struct` should be used when all members are declared public, and all declarations and definitions of a given class or struct must use the same keyword ✅[^llvm].

## Worked example
One small type taken through sections 1 to 4. Illustrative, not run.

```cpp
#include <stdexcept>

struct Celsius { double value; };            // one member, nothing to keep consistent: struct (C.2)

class TemperatureRange {                      // low <= high must always hold: class (C.2)
public:
    TemperatureRange(Celsius low, Celsius high)        // establishes the invariant (C.40, C.41)
        : low_{low}, high_{high}
    {
        if (low.value > high.value)
            throw std::invalid_argument{"low > high"};  // no invalid object is left behind (C.42)
    }
    explicit TemperatureRange(Celsius single)          // single argument: explicit (C.46)
        : TemperatureRange{single, single} {}

    bool contains(Celsius t) const                     // observable state unchanged: const (Con.2)
    { return low_.value <= t.value && t.value <= high_.value; }

private:
    Celsius low_;                                      // related members are private (C.9)
    Celsius high_;
};

bool safe_to_store(const TemperatureRange& allowed, Celsius measured);   // types say what each argument is (I.4)
```

Reading it with real values:

1. `TemperatureRange fridge{Celsius{2.0}, Celsius{8.0}};` passes the check, so `fridge` holds `low_ = 2.0`, `high_ = 8.0`, and `fridge.contains(Celsius{5.0})` compares `2.0 <= 5.0 && 5.0 <= 8.0`.
2. `TemperatureRange broken{Celsius{8.0}, Celsius{2.0}};` reaches the `throw`, so no object with `low_ > high_` ever exists; this is rule C.42's point about not leaving an invalid object behind ✅[^cg].
3. `safe_to_store(Celsius{5.0}, Celsius{5.0})` would need a silent conversion from `Celsius` to `TemperatureRange`. The constructor is `explicit`, and an explicit constructor can only be used when the destination type is explicit at the point of use ✅[^google], so the caller has to write `TemperatureRange{Celsius{5.0}}` and the swap of arguments cannot hide.
4. `contains` is `const`, so it can be called through the `const TemperatureRange&` parameter; in the Core Guidelines' own example a getter that was not marked `const` fails to compile when called through a `const` reference ✅[^cg].
5. Had the signature been `bool safe_to_store(double, double, double)`, every one of these mistakes would compile: that is the `draw_rect` problem from the Problem section.

Under the Google guide the same class changes in one place: the guide's text treats exceptions as forbidden, so the failing case goes through a factory function instead of a `throw` (see Trade-offs).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Misconception: "private data plus a getter and setter per member is encapsulation" | The Core Guidelines say to avoid trivial getters and setters (C.131) and to consider making such a class a `struct` with public data | A trivial getter or setter adds no semantic value; the data item could just as well be public. An accessor earns its place when it has non-trivial semantics, such as maintaining a class invariant or converting between an internal type and an interface type ✅[^cg] |
| Misconception: "inheritance is for code reuse" | C.120 says not to use inheritance when simply having a data member will do; the Google guide says not to overuse implementation inheritance, since composition is often more appropriate | Core Guidelines: the idea in the base class has to match all derived types exactly, and inheritance is tight coupling ✅[^cg]. Google: with implementation inheritance the code of a sub-class is spread between base and sub-class, which can make an implementation harder to understand ✅[^google] |
| Misconception: "`const` is only documentation" | The compiler rejects a call to a non-`const` member function through a `const` reference (the Con.2 example) ✅[^cg]; Google additionally reads `const` on a method as a statement about concurrent use ✅[^google] | Con.2 lists "more errors caught by the compiler" among its reasons; Google calls `const` "mostly compiler-verified" |
| The limit of `const` | A `const` member function may still change `mutable` members and objects reached through non-`const` pointers | Constness is not transitive (Con.2 note) ✅[^cg] |
| Slicing: a derived object is copied into a base-class object | Only the base part is copied. In the C.67 example, `auto b2 = b;` on a `B&` that refers to a `D` gives an object whose `m()` returns `'B'` | ES.63 defines slicing as copying only part of an object using assignment or initialization, which most often leads to errors because the object was meant to be considered as a whole ✅[^cg] |
| Defences against slicing | C.67: a polymorphic class should suppress public copy/move; if it has no data, `=delete` the copy/move functions, otherwise make them protected. C.145: access polymorphic objects through pointers and references. ES.63: if you mean to slice, define an explicit operation to do so | With copying suppressed, the compiler detects the inadvertent copy ✅[^cg] |
| A `struct` with a private member | C.8 has checkers flag it; LLVM's example says to avoid `struct` there and use `class` instead | Core Guidelines: private data hidden far from public data decreases readability ✅[^cg]. LLVM: `struct` is for the case where all members are declared public ✅[^llvm] |
| A constructor calls a virtual function | Google: constructors should never call virtual functions | The calls will not get dispatched to the subclass implementations ✅[^google] |
| Tool support | The clang-tidy check list has entries named `google-explicit-constructor`, `modernize-use-override`, `cppcoreguidelines-virtual-class-destructor` and `cppcoreguidelines-slicing` ✅[^tidy] | Which check enforces which rule is in [function-and-class-rules.md](function-and-class-rules.md) |

## Trade-offs
The guides disagree at these points; each row gives the option and what its own source says about it.

| Option | Gains | Costs |
|---|---|---|
| Core Guidelines: `class` exactly when there is an invariant; plain data becomes a `struct` with public members (C.2, C.131) | The keyword tells the reader whether an invariant exists; no accessor boilerplate ✅[^cg] | Any user of the struct can change its members arbitrarily and independently, and in a large code base it is hard to find which code does so (C.9) ✅[^cg] |
| Google: `struct` only for passive data; a class is also the better fit when the type has wide visibility and is expected to evolve; "if in doubt", a class with private data members | Simpler reasoning about invariants ✅[^google] | "Some easy boilerplate in the form of accessors" ✅[^google] |
| Core Guidelines: a constructor that cannot build a valid object throws (C.42) | A user of the class can assume that a constructed object is usable (C.41) ✅[^cg] | Not available where a project forbids exceptions (next row) |
| Google: avoid initialization that can fail if you cannot signal an error; consider a factory function or an `Init()` method | Works where exceptions are forbidden, as the guide's text says they are ✅[^google]; avoids what the guide lists as a con of fallible constructor work: an object in an unusual state that needs an `IsValid()`-style check, which is easy to forget to call ✅[^google] | The guide says to avoid `Init()` methods on objects with no other states that affect which public methods may be called, since such semi-constructed objects are particularly hard to work with correctly ✅[^google] |
| Core Guidelines C.46: leave out `explicit` when you really want the implicit conversion | Unsurprising conversions such as `Complex z = 10.7;` stay short ✅[^cg] | The guideline itself says good non-explicit single-argument constructors are rare in most code bases ✅[^cg] |
| Google: `explicit` is a must; an implicit conversion needs a waiver from the project leads | Removes what the guide lists as a con: no reliable way to tell an intended implicit conversion from a forgotten `explicit` ✅[^google] | Loses what the guide lists as pros of implicit conversions: a type can be more usable and expressive when naming the type is obviously unnecessary ✅[^google] |
| `const` throughout an API | Consistent, mostly compiler-verified documentation of what objects an operation can mutate ✅[^google] | Google's listed con: `const` is viral, a particular problem when calling library functions ✅[^google] |

## Takeaways
- Put meaning into parameter types; a signature of several `int` or `bool` values or a `void*` leaves the promise unstated (I.1, I.4). [rule-candidate]
- Choose the keyword by the invariant: `class` when members must stay consistent with each other, `struct` when they vary independently (C.2); where a house style such as Google's or LLVM's draws the line elsewhere, follow the house style consistently.
- A constructor leaves a fully usable object or reports failure (C.41, C.42, or a factory function where exceptions are banned); no `init()` step that callers must remember. [rule-candidate]
- Single-argument constructors are `explicit` by default (C.46; a "must" in the Google guide). [rule-candidate]
- Member functions are `const` by default (Con.2), and a `mutable` member has to keep the promise the class makes to its users.
- A base class used as an interface is pure abstract with a virtual destructor (C.121, C.35); overriders say `override` (C.128). [rule-candidate]
- A getter and setter per member is not an invariant; either enforce a relation between the members or make the type a `struct` (C.131).
- Polymorphic classes suppress public copy and move, and are used through pointers and references, so they cannot be sliced (C.67, C.145).

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Standard C++ Foundation (isocpp), living. Rank 1. Backs: rules I.1, I.4, I.5, C.2, C.8, C.9, C.35, C.40, C.41, C.42, C.46, C.67, C.120, C.121, C.122, C.128, C.129, C.131, C.145, Con.1, Con.2, ES.63 with their reasons and examples. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Google's rules on Structs vs. Classes, Access Control, Inheritance, Implicit Conversions, Doing Work in Constructors and Use of const. [^google]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living. Rank 1. Backs: LLVM's rule on the `class` and `struct` keywords. [^llvm]
- [clang-tidy: Clang-Tidy Checks](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — LLVM Project, living. Rank 1. Backs: the names of the checks listed under Edge cases. [^tidy]

## Related
- [index.md](index.md): functions and classes subtopic
- [../index.md](../index.md): C++ best practices and style guides
- [function-and-class-rules.md](function-and-class-rules.md): the full rule catalog with tool checks
- [choose-how-to-pass-and-return-a-value.md](choose-how-to-pass-and-return-a-value.md): parameter passing and return values
- [../error-handling/index.md](../error-handling/index.md): exceptions versus other ways to report a constructor failure
- [../resource-management/index.md](../resource-management/index.md): constructors that acquire resources, destructors that release them
- [../style-guides/index.md](../style-guides/index.md): how the guides differ and how to pick one
- [../../software-design/index.md](../../software-design/index.md): encapsulation, composition over inheritance and design by contract independent of language
