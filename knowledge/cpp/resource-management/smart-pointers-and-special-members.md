---
schema: knowledge-doc/v1
type: reference
topic: cpp/resource-management
status: verified
applies-to: ["C++ Core Guidelines, page dated Jun 14, 2026", "Google C++ Style Guide as read on 2026-12-09 (targets C++20)", "clang-tidy check list and check pages, Extra Clang Tools 24.0.0git, as read on 2026-12-09", "Abseil Tip of the Week 126 (2016-12-12)", "cppreference rule of three/five/zero as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, smart-pointers, unique_ptr, shared_ptr, make_unique, special-member-functions, rule-of-zero, rule-of-five, destructors, copy-and-move, clang-tidy, core-guidelines]
ranked-sources: true
---

# Smart pointers and special member functions: the rules by guide

## Summary
**TL;DR:** Two Core Guidelines rule families cover this ground: the R rules in the "Resource management" section (who owns an object, which smart pointer holds it, how a smart pointer is passed to a function) and the C rules on the default operations in the "Classes and class hierarchies" section (destructor, copy and move operations). Two of the C rules have names: C.20, "If you can avoid defining default operations, do" (the rule of zero), and C.21, define or `=delete` all of them once you define or `=delete` any (the rule of five) ✅[^cg]. The Google C++ Style Guide states its own rules on the same ground and differs from the Core Guidelines on how many copy and move operations a class has to declare ✅[^google][^cg]; Abseil tip 126 adds rules on creating owners (`make_unique`, `WrapUnique`) ✅[^totw126].
**Use this when:** you need the exact rule, its id, how binding its wording is and the reason its guide gives, before you cite it in a review, a team standard or a clang-tidy configuration.
**Not this doc:** the ownership model and its misconceptions → [ownership-and-raii.md](ownership-and-raii.md); picking a holder for one resource step by step → [choose-how-to-hold-a-resource.md](choose-how-to-hold-a-resource.md).

## Scope
- **Covered:** Core Guidelines R.1, R.3, R.4, R.5, R.10, R.11, R.20 to R.24, R.30 to R.37; C.20 to C.22, C.30 to C.37 (the saved page has no C.34), C.60 to C.67, C.80 to C.82; the Google guide's sections "Ownership and Smart Pointers" and "Copyable and Movable Types"; Abseil Tip of the Week #126; the clang-tidy checks that the saved check list names for these rules.
- **Strength column:** the verb as the guide writes it. A Core Guidelines rule title in the imperative ("Use", "Make", "Define") is shown as "do"; "fact" means the title states the rule without a verb of obligation.
- **Check column:** "implements" means the check's own page says it implements that rule. "by name" means the check list names a check whose name matches the rule; the list page itself gives only check names, whether a check offers fixes, and aliases ✅[^tidy-list], and the `cppcoreguidelines-` prefix is described as "Checks related to C++ Core Guidelines" ✅[^tidy-main]. The check pages of the "by name" checks were not read.
- **Abbreviations:** RAII = resource acquisition is initialization; UB = undefined behaviour; ABI = application binary interface; GSL = Guidelines Support Library; TotW = Tip of the Week.
- **Company-neutral reading:** a Google or Abseil rule is that project's rule, reported with its own reason.

## Catalog

The clang-tidy check column is sourced in "clang-tidy checks named above".

### Core Guidelines: owners and allocation (R.1 to R.11)

| Rule id | Rule | Strength | Stated reason | clang-tidy check | Source |
|---|---|---|---|---|---|
| R.1 | Manage resources automatically using resource handles and RAII | do | "To avoid leaks and the complexity of manual resource management"; acquire in a constructor, release in the destructor | none named | ✅[^cg] |
| R.3 | A raw pointer (a `T*`) is non-owning | fact | Nothing in the standard or in most code says otherwise, and the guide wants owning pointers identified so that their objects can be deleted reliably and efficiently. Stated exception: legacy code, especially code that must stay compilable as C or meet C through ABIs | `cppcoreguidelines-owning-memory` (implements) | ✅[^cg] |
| R.4 | A raw reference (a `T&`) is non-owning | fact | Same reason as R.3, for references; enforcement is "See the raw pointer rule" | none named | ✅[^cg] |
| R.5 | Prefer scoped objects, don't heap-allocate unnecessarily | prefer | A scoped object (a local object, a global object or a member) has no separate allocation and deallocation cost beyond its containing scope or object. Stated exception: with limited stack space a local `const unique_ptr<BigObject>` is OK | none named | ✅[^cg] |
| R.10 | Avoid `malloc()` and `free()` | avoid | They do not support construction and destruction and do not mix well with `new` and `delete` | `cppcoreguidelines-no-malloc` (by name) | ✅[^cg] |
| R.11 | Avoid calling `new` and `delete` explicitly | avoid | The pointer `new` returns should belong to a resource handle that can call `delete`; assigned to a plain pointer, the object can be leaked. Enforcement text: warn on any explicit use and suggest `make_unique` | none named | ✅[^cg] |

### Core Guidelines: smart pointers (R.20 to R.24)

| Rule id | Rule | Strength | Stated reason | clang-tidy check | Source |
|---|---|---|---|---|---|
| R.20 | Use `unique_ptr` or `shared_ptr` to represent ownership | do | "They can prevent resource leaks" | none named | ✅[^cg] |
| R.21 | Prefer `unique_ptr` over `shared_ptr` unless you need to share ownership | prefer | A `unique_ptr` is conceptually simpler, more predictable (you know when destruction happens) and faster (no implicitly maintained use count) | none named | ✅[^cg] |
| R.22 | Use `make_shared()` to make `shared_ptr`s | do | A more concise statement of the construction; a chance to drop the separate allocation for the reference counts by placing them next to the object; exception safety in complex expressions in pre-C++17 code | `modernize-make-shared` (by name) | ✅[^cg] |
| R.23 | Use `make_unique()` to make `unique_ptr`s | do | A more concise statement of the construction; exception safety in complex expressions in pre-C++17 code | `modernize-make-unique` (by name) | ✅[^cg] |
| R.24 | Use `std::weak_ptr` to break cycles of `shared_ptr`s | do | The use count of a cyclic structure never goes to zero, so a mechanism is needed to destroy it. The guide's enforcement note: "probably impossible" | none named | ✅[^cg] |

### Core Guidelines: passing smart pointers to functions (R.30 to R.37)

| Rule id | Rule | Strength | Stated reason | clang-tidy check | Source |
|---|---|---|---|---|---|
| R.30 | Take smart pointers as parameters only to explicitly express lifetime semantics | do, "only" | The rule's body is "See F.7". F.7 (for general use, take `T*` or `T&` arguments rather than smart pointers): passing a smart pointer transfers or shares ownership, and it restricts the function to callers that use smart pointers | none named | ✅[^cg] |
| R.31 | If you have non-`std` smart pointers, follow the basic pattern from `std` | do | So the rules work on every smart pointer in use. A type that overloads unary `*` and `->` counts as a smart pointer: copyable is treated as a `shared_ptr`, not copyable as a `unique_ptr` | none named | ✅[^cg] |
| R.32 | Take a `unique_ptr<widget>` parameter to express that a function assumes ownership of a `widget` | do | It "both documents and enforces the function call's ownership transfer" | none named | ✅[^cg] |
| R.33 | Take a `unique_ptr<widget>&` parameter to express that a function reseats the `widget` | do | It documents and enforces the call's reseating semantics | none named | ✅[^cg] |
| R.34 | Take a `shared_ptr<widget>` parameter to express shared ownership | do | It makes the function's ownership sharing explicit | none named | ✅[^cg] |
| R.35 | Take a `shared_ptr<widget>&` parameter to express that a function might reseat the shared pointer | do | It makes the function's reseating explicit | none named | ✅[^cg] |
| R.36 | Take a `const shared_ptr<widget>&` parameter to express that it might retain a reference count to the object | do; the title ends in "???" | The reason reads "This makes the function's ??? explicit": the rule is unfinished in the guide | none named | ✅[^cg] |
| R.37 | Do not pass a pointer or reference obtained from an aliased smart pointer | do not | Breaking it "is the number one cause of losing reference counts and finding yourself with a dangling pointer"; the note says you sometimes need a local copy of the smart pointer to keep the object alive for the call tree | none named | ✅[^cg] |

### Core Guidelines: the default operations as a set (C.20 to C.22)

| Rule id | Rule | Strength | Stated reason | clang-tidy check | Source |
|---|---|---|---|---|---|
| C.20 | If you can avoid defining default operations, do ("the rule of zero") | do, if you can | "It's the simplest and gives the cleanest semantics." Enforcement: not enforceable | none named | ✅[^cg] |
| C.21 | If you define or `=delete` any copy, move, or destructor function, define or `=delete` them all ("the rule of five") | do, if any | The semantics of copy, move and destruction are closely related. Declaring any copy, move or destructor function, even as `=default` or `=delete`, suppresses the implicit move constructor and move assignment; declaring a move operation makes the implicit copy operations deleted | `cppcoreguidelines-special-member-functions` (implements) | ✅[^cg] |
| C.22 | Make default operations consistent | do | They are conceptually a matched set; users are surprised when copy or move construction and the matching assignment do logically different things | none named | ✅[^cg] |

### Core Guidelines: destructors (C.30 to C.37)

| Rule id | Rule | Strength | Stated reason | clang-tidy check | Source |
|---|---|---|---|---|---|
| C.30 | Define a destructor if a class needs an explicit action at object destruction | do, if | If the default destructor is sufficient, use it; define a non-default one only when the class must run code that is not already part of its members' destructors | none named | ✅[^cg] |
| C.31 | All resources acquired by a class must be released by the class's destructor | must | "Prevention of resource leaks, especially in error cases" | none named | ✅[^cg] |
| C.32 | If a class has a raw pointer (`T*`) or reference (`T&`), consider whether it might be owning | consider | "There is a lot of code that is non-specific about ownership" | none named | ✅[^cg] |
| C.33 | If a class has an owning pointer member, define a destructor | do, if | An owned object must be deleted when the object that owns it is destroyed | `cppcoreguidelines-owning-memory` (implements) | ✅[^cg] |
| C.35 | A base class destructor should be either public and virtual, or protected and non-virtual | should | To prevent UB: with a public non-virtual destructor, destroying a derived object through a base class pointer is undefined | `cppcoreguidelines-virtual-class-destructor` (implements) | ✅[^cg] |
| C.36 | A destructor must not fail | must not | "In general we do not know how to write error-free code if a destructor should fail"; the standard library requires destructors of the classes it deals with not to exit by throwing | none named | ✅[^cg] |
| C.37 | Make destructors `noexcept` | do | If a destructor tries to exit with an exception, "it's a bad design error and the program had better terminate" | `cppcoreguidelines-noexcept-destructor` (by name) | ✅[^cg] |

### Core Guidelines: copy and move (C.60 to C.67)

| Rule id | Rule | Strength | Stated reason | clang-tidy check | Source |
|---|---|---|---|---|---|
| C.60 | Make copy assignment non-`virtual`, take the parameter by `const&`, and return by non-`const&` | do | "It is simple and efficient" | `cppcoreguidelines-c-copy-assignment-signature` (by name) | ✅[^cg] |
| C.61 | A copy operation should copy | should | That is the generally assumed semantics: after `x = y`, `x == y` should hold. Enforcement: not enforceable | none named | ✅[^cg] |
| C.62 | Make copy assignment safe for self-assignment | do | If `x = x` changes the value of `x`, "people will be surprised and bad errors will occur (often including leaks)" | `bugprone-unhandled-self-assignment` (by name) | ✅[^cg] |
| C.63 | Make move assignment non-`virtual`, take the parameter by `&&`, and return by non-`const&` | do | "It is simple and efficient" | none named | ✅[^cg] |
| C.64 | A move operation should move and leave its source in a valid state | should | After `y = std::move(x)`, `y` should hold the value `x` had and `x` should be in a valid state. Enforcement: not enforceable | none named | ✅[^cg] |
| C.65 | Make move assignment safe for self-assignment | do | `std::swap` is implemented with move operations, so `swap(a, b)` on the same object could be "a serious and subtle error" if self-move is not handled | none named | ✅[^cg] |
| C.66 | Make move operations `noexcept` | do | A throwing move violates most people's reasonable assumptions; a non-throwing move is used more efficiently by standard-library and language facilities | `cppcoreguidelines-noexcept-move-operations` (by name) | ✅[^cg] |
| C.67 | A polymorphic class should suppress public copy/move | should | Passed by value by accident, it risks slicing: only the base portion is copied. If the class has no data, `=delete` the copy and move functions; otherwise make them protected. Stated exception: exception classes must be polymorphic and copy-constructible | `cppcoreguidelines-slicing` (by name) | ✅[^cg] |

### Core Guidelines: `=default`, `=delete` and virtual calls (C.80 to C.82)

| Rule id | Rule | Strength | Stated reason | clang-tidy check | Source |
|---|---|---|---|---|---|
| C.80 | Use `=default` if you have to be explicit about using the default semantics | do, if | The compiler is more likely to get the default semantics right, "and you cannot implement these functions better than the compiler" | `modernize-use-equals-default` (by name) | ✅[^cg] |
| C.81 | Use `=delete` when you want to disable default behavior (without wanting an alternative) | do, when | "In a few cases, a default operation is not desirable" | `modernize-use-equals-delete` (by name) | ✅[^cg] |
| C.82 | Don't call virtual functions in constructors and destructors | do not | The function called is that of the object constructed so far, not a possibly overriding one in a derived class; a call to an unimplemented pure virtual function from a constructor or destructor is UB | `clang-analyzer-optin.cplusplus.VirtualCall`, `clang-analyzer-cplusplus.PureVirtualCall` (by name) | ✅[^cg][^tidy-list] |

### Google C++ Style Guide: Ownership and Smart Pointers

| Rule | Strength | Stated reason | Source |
|---|---|---|---|
| Have single, fixed owners for dynamically allocated objects, and transfer ownership with smart pointers | prefer | Smart pointers can make ownership logic "explicit, self-documenting, and unambiguous" and can eliminate manual ownership bookkeeping | ✅[^google] |
| If dynamic allocation is necessary, keep ownership with the code that allocated it; if other code needs access, consider passing a copy, or a pointer or reference without transferring ownership | prefer; consider | Pointer semantics are more complicated than value semantics, and the guide says the performance costs of value semantics "are often overestimated" | ✅[^google] |
| Use `std::unique_ptr` to make ownership transfer explicit, for example `std::unique_ptr<Foo> FooFactory();` and `void FooConsumer(std::unique_ptr<Foo> ptr);` | prefer | The rule's own purpose clause: "to make ownership transfer explicit" | ✅[^google] |
| Do not design your code to use shared ownership "without a very good reason". One such reason is avoiding expensive copies, and then only if the performance benefits are significant and the underlying object is immutable (`std::shared_ptr<const Foo>`). If you do use shared ownership, prefer `std::shared_ptr` | do not; should only; prefer | Shared ownership can obscure a system's design, needs run-time bookkeeping that can be costly, and with cyclic references objects may never be deleted | ✅[^google] |
| Never use `std::auto_ptr`; use `std::unique_ptr` instead | never | No reason is given next to the rule | ✅[^google] |

### Google C++ Style Guide: Copyable and Movable Types

| Rule | Strength | Stated reason | Source |
|---|---|---|---|
| A class's public interface must make clear which copy and move operations the class supports; this should usually be done by explicitly declaring or deleting the appropriate operations in the public section | must; should usually | Copy constructors are invoked implicitly, which makes the invocation easy to miss | ✅[^google] |
| A copyable class should explicitly declare the copy operations, a move-only class the move operations, and a class that is neither should explicitly delete the copy operations. Declaring or deleting all four copy and move operations is "permitted, but not required" | should; permitted | The declarations may be left out only where they are obvious, for example a class with no private section or a base class that clearly is not copyable or movable | ✅[^google] |
| If you provide a copy or move assignment operator, you must also provide the corresponding constructor | must | Declaring or deleting one of the pair leaves the other "not obvious" | ✅[^google] |
| Avoid defining move operations for a copyable type unless they are significantly more efficient than the copy operations | avoid, unless | For copyable types they are "strictly a performance optimization" and a potential source of bugs and complexity | ✅[^google] |
| A type should not be copyable or movable if the meaning of copying or moving is unclear to a casual user, or if it incurs unexpected costs | should not | Some types do not need to be copyable, and copy operations for them "can be confusing, nonsensical, or outright incorrect" | ✅[^google] |
| To eliminate the risk of slicing, prefer to make base classes abstract (protected constructors, a protected destructor, or one or more pure virtual member functions), and prefer to avoid deriving from concrete classes | prefer | Copy operations on base classes used polymorphically are hazardous because they can lead to object slicing | ✅[^google] |

### Abseil Tip of the Week #126 (2016)

| Rule | Strength | Stated reason | Source |
|---|---|---|---|
| Use smart pointers (most commonly `std::unique_ptr`) instead of raw pointers when dynamically allocating objects | should prefer | A consistent story around allocation and ownership transfer, and a clearer visual signal where code needs closer inspection for ownership issues | ✅[^totw126] |
| By default, use `absl::make_unique()` for dynamic allocation, or `std::make_shared()` "for the rare cases where shared ownership is appropriate" | by default, use | It expresses the intent directly and can only do one thing; `std::unique_ptr<T> my_t(new T(args));` repeats the type name. `absl::make_unique()` is a C++11 implementation of C++14's `std::make_unique()` | ✅[^totw126] |
| In a factory function that uses a non-public constructor, return a `std::unique_ptr<T>` and use `absl::WrapUnique(new T(...))`; for an object that requires brace initialization, use `absl::WrapUnique(new T{...})` | use | The `WrapUnique` calls are then the only places a reviewer has to inspect for an ownership transfer | ✅[^totw126] |
| Prefer `absl::make_unique()` over `absl::WrapUnique()`, and `absl::WrapUnique()` over raw `new` | prefer | The tip's one-line summary | ✅[^totw126] |

### clang-tidy checks named above

| Check | Link to the rule | Offers fixes (per the check list) | Source |
|---|---|---|---|
| `cppcoreguidelines-special-member-functions` | Its page: "This check implements C.21"; it finds classes where some but not all special member functions are defined, and `= delete` counts as a definition | no ✅[^tidy-list] | ✅[^tidy-smf] |
| `cppcoreguidelines-owning-memory` | Its page: implements I.11, C.33, R.3 and GSL.Views, through the type-based semantics of `gsl::owner<T*>`; the checks are type based and not flow sensitive | no ✅[^tidy-list] | ✅[^tidy-own] |
| `cppcoreguidelines-virtual-class-destructor` | Its page: implements C.35; it diagnoses a class with a virtual method whether or not the class is used as a base class | yes ✅[^tidy-list] | ✅[^tidy-vcd] |
| `modernize-make-unique`, `modernize-make-shared` | by name (R.23, R.22) | yes, both | ✅[^tidy-list] |
| `cppcoreguidelines-noexcept-destructor`, `cppcoreguidelines-noexcept-move-operations` | by name (C.37, C.66); the list gives them as aliases that redirect to `performance-noexcept-destructor` and `performance-noexcept-move-constructor` | yes, both | ✅[^tidy-list] |
| `cppcoreguidelines-c-copy-assignment-signature` | by name (C.60); an alias that redirects to `misc-unconventional-assign-operator` | no | ✅[^tidy-list] |
| `modernize-use-equals-default`, `modernize-use-equals-delete` | by name (C.80, C.81) | yes, both | ✅[^tidy-list] |
| `clang-analyzer-optin.cplusplus.VirtualCall`, `clang-analyzer-cplusplus.PureVirtualCall` | by name (C.82); the list gives them as aliases of the Clang Static Analyzer checks `optin.cplusplus.VirtualCall` and `cplusplus.PureVirtualCall` | no, both | ✅[^tidy-list] |
| `cppcoreguidelines-no-malloc`, `cppcoreguidelines-slicing`, `bugprone-unhandled-self-assignment` | by name (R.10, C.67, C.62) | no, all three | ✅[^tidy-list] |
| `bugprone-use-after-move`, `misc-uniqueptr-reset-release`, `readability-uniqueptr-delete-release`, `bugprone-shared-ptr-array-mismatch` | Also in the list for moves and smart pointers; no rule in this catalog is matched to them | `bugprone-use-after-move` no; the other three yes | ✅[^tidy-list] |

## Lookup notes
- **The rule of three, five and zero, as cppreference words them (Rank 3).** Three: a class that requires a user-defined destructor, copy constructor or copy assignment operator "almost certainly requires all three". Five: because a user-defined destructor, copy constructor or copy assignment operator prevents the implicit move constructor and move assignment, a class for which move semantics are desirable has to declare all five. Zero: classes with custom destructors, copy or move operations should deal exclusively with ownership, and other classes should not have them; cppreference points to C.20 for it ✅[^cppref-r35]. The Core Guidelines name only two of these: C.20 is "the rule of zero" and C.21 "the rule of five" ✅[^cg].
- **Misconception: "every class needs all five".** C.21 is conditional (it starts with "If you define or `=delete` any"), C.20 says to avoid defining any when you can, the destructor section says that for most classes the answer to "does this class need a destructor?" is no, and a C.21 note ends: "To avoid the tedium and the possibility of errors, try to follow the rule of zero" ✅[^cg]. cppreference adds that, unlike the rule of three, leaving out the move operations "is usually not an error, but a missed optimization opportunity" ✅[^cppref-r35].
- **The guides differ on how much to declare.** The Core Guidelines ask for all of the copy, move and destructor functions once one is declared (C.21) ✅[^cg]. The Google guide asks only that copyability and movability be clear, and says declaring or deleting all four copy and move operations is "permitted, but not required" ✅[^google]. Each is its own project's rule; neither source ranks the other. The clang-tidy check for C.21 has options for this: `AllowMissingMoveFunctions` (default false) stops it flagging classes that define no move operations at all, and `AllowMissingMoveFunctionsWhenCopyIsDeleted` (default false) is described as related to the Google guide's "Copyable and Movable Types" ✅[^tidy-smf].
- **A virtual destructor is a declared destructor.** C.21's example defines it as `virtual ~AbstractBase() = default;` and, to prevent slicing as per C.67, makes the copy and move operations protected or `=delete`d ✅[^cg]. With `AllowSoleDefaultDtor` set to true (default false), the C.21 check triggers on a destructor only if it is defined and not defaulted ✅[^tidy-smf].
- **`make_unique` reasons differ by source and by standard.** The Core Guidelines limit the exception-safety reason of R.22 and R.23 to pre-C++17 code; the conciseness reason has no such limit ✅[^cg]. Abseil's reason is review: ownership expressed in the type system lets a reviewer check for leaks and double deletes "almost entirely by local inspection" ✅[^totw126].
- **C.37 does not ask for `noexcept` on every destructor.** Its note says a destructor is implicitly `noexcept` if all members of its class have `noexcept` destructors, that writing it everywhere would often be "distracting clutter", and its enforcement line is "A destructor should be declared `noexcept` if it could throw" ✅[^cg].
- **Shared ownership: preference versus caution.** R.21 says prefer `unique_ptr` unless you need to share ownership ✅[^cg]; the Google guide sets a higher bar ("a very good reason") and names one acceptable case, an immutable object whose copies would be expensive ✅[^google].
- **"by name" is weaker than "implements".** Before turning on a "by name" check for a rule, read that check's own page: the check list does not say what a check flags ✅[^tidy-list].

## Takeaways
- Default to the rule of zero (C.20): let members such as containers and smart pointers carry the special member functions; write a destructor only when the class itself owns something (C.30, C.33). [rule-candidate]
- When one of the five is declared, decide all five on purpose with `=default` or `=delete` (C.21, C.80, C.81), or state in the team standard that the Google form (copy and move visibility clear, all four not required) applies and set the C.21 check's options to match.
- Pass `T*` or `T&` unless the function takes part in ownership; then the parameter form says which part: `unique_ptr<T>` by value takes ownership, `shared_ptr<T>` by value shares it, a non-const reference to either reseats it (R.30, R.32 to R.35). [rule-candidate]
- Create owners with `make_unique` or `make_shared` (R.22, R.23, Abseil tip 126) and keep explicit `new` and `delete` out of ordinary code (R.11).
- Cite each rule with its own verb: C.31 and C.36 say "must", C.35 and C.67 "should", R.21 "prefer", and in the two Google sections read here "never" is used for `std::auto_ptr`.

## Verification status
- Verified: 88 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, living (page dated Jun 14, 2026). Rank 1. Backs: Summary; Catalog, all R and C rule tables; Lookup notes. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Summary; Catalog, the two Google tables; Lookup notes. [^google]
- [clang-tidy: Clang-Tidy Checks (list)](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — LLVM project, living. Rank 1. Backs: Catalog, checks table; Lookup notes. [^tidy-list]
- [Clang-Tidy](https://clang.llvm.org/extra/clang-tidy/) — LLVM project, living. Rank 1. Backs: Scope, the `cppcoreguidelines-` prefix. [^tidy-main]
- [clang-tidy: cppcoreguidelines-special-member-functions](https://clang.llvm.org/extra/clang-tidy/checks/cppcoreguidelines/special-member-functions.html) — LLVM project, living. Rank 1. Backs: Catalog, checks table; Lookup notes, check options. [^tidy-smf]
- [clang-tidy: cppcoreguidelines-owning-memory](https://clang.llvm.org/extra/clang-tidy/checks/cppcoreguidelines/owning-memory.html) — LLVM project, living. Rank 1. Backs: Catalog, checks table. [^tidy-own]
- [clang-tidy: cppcoreguidelines-virtual-class-destructor](https://clang.llvm.org/extra/clang-tidy/checks/cppcoreguidelines/virtual-class-destructor.html) — LLVM project, living. Rank 1. Backs: Catalog, checks table. [^tidy-vcd]
- [The rule of three/five/zero](https://en.cppreference.com/w/cpp/language/rule_of_three) — cppreference.com (community wiki), living. Rank 3. Backs: Lookup notes, the three rules and the misconception. [^cppref-r35]
- [Tip of the Week #126: `make_unique` is the new `new`](https://abseil.io/tips/126) — Abseil (James Dennett, from a post by Titus Winters), 2016. Rank 4. Backs: Catalog, Abseil table; Lookup notes. [^totw126]
- `research/cpp/sources-2026-12-09/` — the saved page texts (`cache/`), and the three clang-tidy check pages fetched for this doc (`extra/smart-pointers-and-special-members/`).

## Related
- [ownership-and-raii.md](ownership-and-raii.md) — the ownership model and its misconceptions.
- [choose-how-to-hold-a-resource.md](choose-how-to-hold-a-resource.md) — decision steps for one resource.
- [Resource management subtopic](index.md) and [C++ best practices and style guides](../index.md).
- [Style guides](../style-guides/index.md) — what each guide is and how binding it is.
- [Functions and classes](../functions-and-classes/index.md) — parameter passing (F.7) and class design.
- [Error handling](../error-handling/index.md) — exceptions, `noexcept` and destructors that must not fail.
- [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — use after move, dangling pointers, slicing.
