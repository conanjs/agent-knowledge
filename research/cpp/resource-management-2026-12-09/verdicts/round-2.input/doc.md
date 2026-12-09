---
schema: deep-dive/v1
topic: cpp/resource-management
status: draft
applies-to: ["C++11 to C++23, as each cited source states its version", "C++ Core Guidelines and Google C++ Style Guide as published on 2026-12-09", "clang-tidy checks as documented for 24.0.0git (in progress)"]
last-updated: 2026-12-09
synthesized-into: []
tags: [cpp, raii, ownership, unique_ptr, shared_ptr, weak_ptr, make_unique, make_shared, rule-of-zero, rule-of-five, rule-of-three, move-semantics, std-move, copy-elision, cpp-core-guidelines, google-style-guide, clang-tidy]
ranked-sources: true
---

# Resource management in C++: ownership, RAII, smart pointers, special member functions and move

## Summary

**TL;DR:** The C++ Core Guidelines open their resource rules with R.1: encapsulate a resource that needs paired acquire/release calls in an object that acquires it in its constructor and releases it in its destructor (RAII), to avoid leaks and the complexity of manual resource management ✅[^cg]. Around that rule they say who owns what: a raw `T*` or `T&` is treated as non-owning, `std::unique_ptr` owns alone, `std::shared_ptr` shares ownership, and a class that only holds such members needs no special member functions of its own (the rule of zero). `std::move` is only a cast, and a moved-from object must be left valid but need not hold a known value. The Google C++ Style Guide agrees on single owners and `std::unique_ptr` but adds conditions on shared ownership and on declaring copy and move operations.

**Use this when:** you decide how a function or a class should hold a resource (by value, raw pointer or reference, `unique_ptr` or `shared_ptr`); you need the rule id, wording and stated reason of a Core Guidelines or Google rule on ownership, special members or `std::move`; you want to know which clang-tidy check enforces a rule; or you meet one of the four misconceptions in §6.

**Depth:** RAII and the meaning of "resource" and "owner"; owning and non-owning pointers and `owner<T*>`; `unique_ptr`, `shared_ptr`, `weak_ptr`, `make_unique`, `make_shared`, the control block and cycles; when the compiler declares each special member function; the rules of three, five and zero; what `std::move` does, the moved-from state, copy elision and guaranteed elision since C++17; a rule catalog with each Core Guidelines and Google rule and the clang-tidy checks that enforce some of them; lifetime mistakes, four misconceptions and where the sources disagree. No C++ code was run for this doc: the research harness has no C++ runtime, so every behaviour claim rests on the cited standard draft, cppreference and the guides.

## 1. Mental model

### The problem

The Core Guidelines define a resource as anything that must be acquired and later released, explicitly or implicitly, such as memory, file handles, sockets and locks; it usually has to be released because it can be in short supply, so even a delayed release might do harm, and the entity responsible for releasing it is its owner ✅[^cg]. The Google C++ Style Guide frames the same idea as bookkeeping: ownership is a technique for managing dynamically allocated memory and other resources, and the owner is the object or function responsible for deleting an object when it is no longer needed ✅[^google].

### The thesis: RAII

cppreference describes RAII (Resource Acquisition Is Initialization, also called Scope-Bound Resource Management) as binding the life cycle of a resource that must be acquired before use to the lifetime of an object: each resource lives in a class whose constructor acquires it (or throws) and whose destructor releases it and never throws ✅[^cpp-raii].

The Core Guidelines open their resource section with R.1, "Manage resources automatically using resource handles and RAII", giving as reason the avoidance of leaks and of the complexity of manual resource management; the language-enforced pairing of constructor and destructor mirrors acquire/release pairs such as `fopen`/`fclose`, `lock`/`unlock` and `new`/`delete` ✅[^cg]. Every other rule in this doc builds on that: once a resource sits in a handle, the remaining questions are which handle owns it, who may only look at it, and what copying or moving the handle means.

**Analogy.** A library loan. Borrowing a book is acquiring a resource; the person whose card is on the loan is the owner and must return it. RAII is a loan that returns itself when the borrower leaves the building (the scope ends), whatever door they leave by. A non-owning pointer or reference is someone reading over the borrower's shoulder: they may read, but returning the book is never their job, and they must not keep reading after the borrower has left.

### Scope

This doc covers ownership and release. It leaves to sibling runs general parameter passing and class design (`cpp/functions-and-classes/`), exception safety guarantees (`cpp/error-handling/`), lifetime errors as undefined behaviour and their run-time detection (`cpp/undefined-behavior-and-safety/`) and the thread safety of `shared_ptr` (`cpp/concurrency/`).

## 2. Concept architecture

### Owners and non-owners

A raw pointer or reference is non-owning by default (rules R.3 and R.4, in the catalog in §5). The Core Guidelines' support-library section adds that references are never owners and that `owner<T&>` is discouraged; where code cannot yet be converted to resource handles (cost of conversion, an ABI, or the inside of a resource handle), an owning pointer is marked `owner<T*>`, which still needs an explicit `delete`, unlike a resource handle. Under R.3 the guide adds that `owner<T*>` has no meaning beyond `T*`: it changes no code or ABI and is only an indicator for programmers and analysis tools ✅[^cg].

### The standard smart pointers

| Type | What it owns | Copy and move |
|---|---|---|
| `std::unique_ptr<T>` (header `<memory>`, since C++11; `make_unique` since C++14) | Owns one object (or an array) through a pointer and disposes of it when the `unique_ptr` goes out of scope | Move-constructible and move-assignable, but neither copy-constructible nor copy-assignable ✅[^cpp-unique] |
| `std::shared_ptr<T>` (header `<memory>`, since C++11) | Several `shared_ptr` objects may own the same object | Copy-constructible and copy-assignable ✅[^cpp-shared] |
| `std::weak_ptr<T>` | Stores a weak reference to an object already managed by a `shared_ptr`; to reach the object it is converted to a `shared_ptr` with `lock` | Specializations shall be copy-constructible and copy-assignable (Cpp17CopyConstructible, Cpp17CopyAssignable) ✅[^std-weak] |

### The special member functions

The Core Guidelines call six functions the default operations: default constructor `X()`, copy constructor `X(const X&)`, copy assignment `operator=(const X&)`, move constructor `X(X&&)`, move assignment `operator=(X&&)` and destructor `~X()`; the compiler defines each one if it is used, and that default can be suppressed ✅[^cg]. cppreference calls them special member functions.

Three rules of thumb name how many of them a class should write:

- **Rule of three** (named by cppreference): a class that needs a user-defined destructor, copy constructor or copy assignment operator almost certainly needs all three ✅[^cpp-rule3].
- **Rule of five**: because a user-declared destructor, copy constructor or copy assignment (even `= default` or `= delete`) prevents the implicit move constructor and move assignment, a class that wants move semantics has to declare all five ✅[^cpp-rule3]. The Core Guidelines state it as C.21.
- **Rule of zero**: classes with custom destructors or copy/move operations should deal only with ownership, and other classes should have none ✅[^cpp-rule3]. The Core Guidelines state it as C.20.

### Copyable, movable and move-only types

The Google guide defines a movable type as one that can be initialized and assigned from temporaries, and a copyable type as one that can be initialized or assigned from any object of the same type without changing the source; `std::unique_ptr<int>` is movable but not copyable ✅[^google].

### `std::move` and copy elision

The standard specifies `std::move(t)` as returning `static_cast<remove_reference_t<T>&&>(t)`: a cast to an rvalue reference ✅[^std-move]. Copy elision: when certain criteria are met, an implementation is allowed to omit the copy or move construction of a class object even if the constructor or destructor has side effects; N4659 also requires it in constant-expression contexts and constant initialization ✅[^n4659-copy].

## 3. How it works

### 3.1 RAII releases on every exit

RAII guarantees that all resources are released when the lifetime of their controlling object ends, in reverse order of acquisition; if acquisition fails because the constructor throws, the resources of every fully constructed member and base subobject are released in reverse order of initialization ✅[^cpp-raii].

### 3.2 `unique_ptr`

The owned object is disposed of through the deleter when the managing `unique_ptr` is destroyed or is assigned another pointer through `operator=` or `reset()`; the default deleter uses `delete`. Only a non-const `unique_ptr` can transfer ownership; an object managed by a `const std::unique_ptr` lives only within the scope where that pointer was created ✅[^cpp-unique].

### 3.3 `shared_ptr`, the control block and `weak_ptr`

1. The object is destroyed and its memory freed when the last `shared_ptr` that owns it is destroyed or is assigned another pointer through `operator=` or `reset()`. `std::make_shared` allocates the control block and the object in one allocation; the `shared_ptr` constructors that take a pointer allocate them separately. When the count of shared owners reaches zero the control block calls the object's destructor, but the control block is not freed until the `weak_ptr` count reaches zero too ✅[^cpp-shared].
2. Destroying a `weak_ptr` has no effect on the object; `lock()` returns an empty `shared_ptr` if the `weak_ptr` has expired and otherwise a `shared_ptr` that shares ownership, executed atomically ✅[^std-weak].
3. Objects that own each other through `shared_ptr` keep each other's count above zero, so the cycle is never destroyed; R.24 (§5.1) breaks it with a `weak_ptr`.

### 3.4 Which special members the compiler declares

In the C++17 draft (N4659):

- A move constructor is implicitly declared as defaulted only if the class has no user-declared copy constructor, copy assignment operator, move assignment operator or destructor; when no move constructor exists, an expression that would have moved may call the copy constructor instead.
- If the class declares a move constructor or move assignment operator, the implicitly declared copy constructor is defined as deleted; otherwise it is defaulted, and that is deprecated when the class has a user-declared copy assignment operator or destructor ✅[^n4659-copy].

The consequence for class authors: writing any one of these functions changes which of the others exist, which is why C.21 (§5) asks for all or none.

### 3.5 What moves, and what is left behind

`std::move` only produces an rvalue; the move happens in the function chosen by overload resolution. Functions that take rvalue-reference parameters (move constructors, move assignment, `std::vector::push_back`) are chosen for rvalue arguments and may, but are not required to, move the resources the argument holds ✅[^cpp-move].

Move constructors typically transfer resources and leave the argument in a valid but otherwise indeterminate state; for some types, such as `std::unique_ptr`, the moved-from state is fully specified ✅[^cpp-movector]. For standard library objects, unless otherwise specified, a moved-from object is in a "valid but unspecified state": its invariants hold, so functions without preconditions, such as assignment, are safe to call ✅[^cpp-move].

### 3.6 Copy elision and returning by value

- **NRVO** (named return value optimization): in a `return` statement of a function with a class return type, when the expression is the name of a non-volatile automatic object (not a function parameter or handler variable) of the return type, the copy or move may be omitted by constructing the object directly in the return object. The C++17 draft says this elision is permitted, not that it is required ✅[^n4659-copy].
- **Prvalues since C++17**: a prvalue is not materialized until needed and is then constructed directly in its final storage, so the type needs no accessible copy or move constructor; the standard does not formally call this copy elision, because nothing is elided ✅[^cpp-elision].
- **When elision does not happen**: if the conditions for elision are met but the compiler does not elide, or the source is a function parameter, for a `return` or `throw` the compiler will attempt to use the move constructor even though the operand names an lvalue (until C++23; since C++23 the operand is treated as an rvalue) ✅[^cpp-elision].

## 4. Worked examples

All code below is quoted or adapted from the cited sources; none of it was compiled for this doc.

### 4.1 Rule of zero: no special members needed

```cpp
struct Named_map {
public:
    explicit Named_map(const string& n) : name(n) {}
    // no copy/move constructors, assignments or destructor
private:
    string name;
    map<int, int> rep;
};
Named_map nm("map");
Named_map nm2 {nm};   // copy construct
```

Because `std::map` and `string` already have all the special functions, the class needs no further work; C.20 calls this the rule of zero ✅[^cg].

### 4.2 Rule of five broken: double deletion

```cpp
struct M2 {                  // bad: incomplete set of copy/move/destructor operations
    ~M2() { delete[] rep; }
private:
    pair<int, int>* rep;
};
void use() { M2 x; M2 y; x = y; }   // the default assignment
```

C.21's bad example: the destructor needed special attention, so the implicitly defined copy and move assignments are unlikely to be correct, and here `x = y` gives double deletion ✅[^cg].

### 4.3 Passing an object without tying the caller to a smart pointer

```cpp
bool CanYouPetTheDog(const Dog& dog, absl::Duration min_delay);
Dog stack_dog;                       CanYouPetTheDog(stack_dog, delay);
auto heap_dog = std::make_unique<Dog>(); CanYouPetTheDog(*heap_dog, delay);

class Human {
    void Adopt(std::unique_ptr<Dog> dog);   // takes ownership
    void Adopt(std::shared_ptr<Cat> cat);   // adds a shared reference
};
```

Abseil Tip #188: a function that does not affect ownership takes a reference, so stack objects, `unique_ptr` and custom pointers all work; smart-pointer parameters are for functions that take or share ownership, such as `Adopt` ✅[^totw188].

### 4.4 Keeping a shared object alive across a call tree (R.37)

```cpp
shared_ptr<widget> g_p = ...;        // global, or aliased local
void g() { g_p = ...; }              // may destroy the widget
void f(widget& w) { g(); use(w); }

void my_code() {
    f(*g_p);                          // BAD: g() can reset g_p under f
    auto pin = g_p;                   // one increment covers the whole call tree
    f(*pin);                          // GOOD
}
```

R.37 calls passing such a reference the number one cause of lost reference counts and dangling pointers. If `g` reassigns `g_p` while it is the last `shared_ptr` to the widget, the widget is destroyed while `f` still uses `w`; the fix is to take a local copy of the `shared_ptr` and pass the reference obtained from it ✅[^cg].

### 4.5 Pass by value, then move into the member

```cpp
explicit Widget(const std::string& name) : name_(name) {}             // version 1
explicit Widget(std::string name) : name_(std::move(name)) {}          // version 2
Widget widget(absl::StrCat(bar, baz));   // temporary argument
```

Abseil Tip #117: with a temporary argument, version 2's parameter shares storage with the temporary (copy elision), so the string is never copied and is moved once; with a named argument both versions copy, and version 2 adds a cheap move. The tip's footnote adds that, strictly speaking, the compiler is not required to perform this copy elision, though it is extremely unlikely to meet one that does not ✅[^totw117].

### 4.6 Reading a moved-from string

```cpp
std::vector<std::string> v;
std::string str = "example";
v.push_back(std::move(str));   // str is now valid but unspecified
str.back();                    // undefined behaviour if size() == 0
```

`back()` has the precondition `!empty()`, which a moved-from string may not meet ✅[^cpp-move].

## 5. Reference & invariants

### 5.1 C++ Core Guidelines rules

The Core Guidelines word their rules as imperatives ("Use", "Prefer", "Avoid", "Never"); the titles below are as written. "Enforcement" is the guide's own note, which names no tool.

| Rule | Title (as written) and stated reason |
|---|---|
| R.3, R.4 | "A raw pointer (a T*) is non-owning"; "A raw reference (a T&) is non-owning". Reason: nothing in the standard or in most code says otherwise and most raw pointers and references are non-owning; the guide wants owners identified so that their objects can be deleted reliably and efficiently ✅[^cg] |
| R.5 | "Prefer scoped objects, don't heap-allocate unnecessarily". A scoped object is a local, a global or a member, and costs no allocation beyond its containing scope or object ✅[^cg] |
| R.10, R.11 | "Avoid malloc() and free()": they do not support construction and destruction and do not mix well with `new`/`delete`. "Avoid calling new and delete explicitly": the pointer from `new` should belong to a resource handle, or the object can leak; enforcement: warn on explicit `new` and `delete`, suggest `make_unique` ✅[^cg] |
| R.20, R.21 | "Use unique_ptr or shared_ptr to represent ownership": they can prevent leaks. "Prefer unique_ptr over shared_ptr unless you need to share ownership": `unique_ptr` is simpler, more predictable (you know when destruction happens) and faster (no use count) ✅[^cg] |
| R.22, R.23 | "Use make_shared() to make shared_ptrs": more concise, can place the use counts next to the object instead of in a separate allocation, and exception-safe in complex expressions in pre-C++17 code. "Use make_unique() to make unique_ptrs": more concise and the same pre-C++17 exception safety ✅[^cg] |
| R.24 | "Use std::weak_ptr to break cycles of shared_ptrs": the use count of a cyclic structure never reaches zero; enforcement: "probably impossible" ✅[^cg] |
| F.7 (R.30 points here) | "For general use, take T* or T& arguments rather than smart pointers": passing a smart pointer transfers or shares ownership and should be used only when that is intended; a function that does not manipulate lifetime should take raw pointers or references instead ✅[^cg] |
| R.32 to R.35 | Take `unique_ptr<widget>` to express that the function assumes ownership; `unique_ptr<widget>&` that it reseats the widget; `shared_ptr<widget>` to express shared ownership; `shared_ptr<widget>&` that it might reseat the shared pointer. Each makes the ownership effect explicit ✅[^cg] |
| R.36 | Unfinished on the page: its title ("Take a const shared_ptr<widget>& parameter to express that it might retain a reference count to the object") ends in "???" and its reason has a "???" placeholder ✅[^cg] |
| R.37 | "Do not pass a pointer or reference obtained from an aliased smart pointer": reason and example in §4.4 |
| I.11 | "Never transfer ownership by a raw pointer (T*) or reference (T&)": if there is doubt whether caller or callee owns an object, leaks or premature destruction will occur ✅[^cg] |
| F.26, F.27 | "Use a unique_ptr<T> to transfer ownership where a pointer is needed": the cheapest way to pass a pointer safely. "Use a shared_ptr<T> to share ownership": the standard way to represent shared ownership, where the last owner deletes the object ✅[^cg] |
| C.20 | "If you can avoid defining default operations, do": simplest, cleanest semantics; "the rule of zero"; enforcement: not enforceable ✅[^cg] |
| C.21 | "If you define or =delete any copy, move, or destructor function, define or =delete them all": their semantics are closely related, and declaring one changes which others are implicitly declared, which can turn moves into more expensive copies or make a class move-only; "the rule of five"; enforcement: a class declares all or none of them, `=delete` included ✅[^cg] |
| C.64 | "A move operation should move and leave its source in a valid state": after `y = std::move(x)`, `y` should hold the value `x` had and `x` should be in a valid state. The note says the standard requires only that a moved-from object can be destroyed, and asks to always leave it in some (necessarily specified) valid state, ideally the type's default value ✅[^cg] |
| ES.56 | "Write std::move() only when you need to explicitly move an object to another scope": a move typically leaves an empty object behind, so avoid moving from lvalues that might be used later; explicit moves belong in passing to a sink function and in implementing move operations and swap ✅[^cg] |

### 5.2 Google C++ Style Guide rules

| Section | Rule (as written, modal verb kept) |
|---|---|
| Ownership and Smart Pointers | "Prefer to have single, fixed owners for dynamically allocated objects. Prefer to transfer ownership with smart pointers." Decision: "If dynamic allocation is necessary, prefer to keep ownership with the code that allocated it"; if other code needs the object, consider passing it a copy, or a pointer or reference without transferring ownership; prefer `std::unique_ptr` to make ownership transfer explicit ✅[^google] |
| Ownership and Smart Pointers | "Do not design your code to use shared ownership without a very good reason"; one such reason is avoiding expensive copies, but you should only do this if the performance benefits are significant and the underlying object is immutable (`std::shared_ptr<const Foo>`); if you do share ownership, prefer `std::shared_ptr`. "Never use `std::auto_ptr`. Instead, use `std::unique_ptr`." ✅[^google] |
| Copyable and Movable Types | A class's public API "must" make clear whether it is copyable, move-only, or neither: a copyable class should explicitly declare the copy operations, a move-only class the move operations, a non-copyable/movable class should delete the copy operations; declaring or deleting all four is "permitted, but not required"; a class that provides an assignment operator must also provide the matching constructor ✅[^google] |
| Copyable and Movable Types | Move operations for copyable types are strictly a performance optimization and a potential source of bugs, so avoid defining them unless they are significantly more efficient than the copies ✅[^google] |

### 5.3 What enforces the rules

The Core Guidelines' Appendix D (supporting tools) lists clang-tidy's `cppcoreguidelines-*` checks and the Microsoft compiler's C++ Core Check analysis as enforcing the guidelines ✅[^cg]. The rules' own Enforcement notes, quoted in §5.1, describe checks without naming a tool. The clang-tidy pages below were saved from the in-progress 24.0.0git documentation, so options may differ in a released version ✅[^ct-list].

| Check | What it does |
|---|---|
| `cppcoreguidelines-owning-memory` | Implements the type-based meaning of `gsl::owner<T*>` for I.11, C.33, R.3 and GSL.Views; purely type-based, not flow-sensitive ✅[^ct-owning] |
| `cppcoreguidelines-special-member-functions` | Finds classes that define some but not all special member functions (`= delete` counts as a definition); implements C.21 ✅[^ct-smf] |
| `modernize-make-unique` | Replaces `std::unique_ptr` built from a `new` expression, and `reset(new ...)`, with `std::make_unique` (C++14) ✅[^ct-make-unique] |
| `modernize-make-shared` | The same for `std::shared_ptr` and `std::make_shared` ✅[^ct-make-shared] |
| `bugprone-use-after-move` | Warns when an object is used after being moved, unless it was reinitialized in between; for `unique_ptr`, `shared_ptr` and `weak_ptr` the moved-from state is null and only `*`, `->` and `[]` count as bad uses ✅[^ct-uam] |
| `performance-move-const-arg` | Warns when `std::move` is called on a const argument or a trivially copyable type, or when its result is passed as a const reference, and suggests removing the `std::move` ✅[^ct-move-const] |

## 6. Trade-offs, pitfalls & misconceptions

### Misconception 1: "`shared_ptr` is the safe default"

**Wrong.** Both guides make `unique_ptr` the default and shared ownership the exception (R.21 and the Google rules in §5). Shared ownership has costs the belief ignores: the Core Guidelines note that pervasive `shared_ptr` use has a measurable aggregate cost from atomic operations on the reference count, and offer as an alternative a single object, such as a scoped object, that owns the shared object and destroys it when all users are done ✅[^cg]. **Harm:** the Google guide lists that shared ownership can be a tempting alternative to careful ownership design, obscuring the design of a system, needs run-time bookkeeping that can be costly, and with cyclic references may never delete its objects ✅[^google]. **Instead:** use a scoped object (R.5), then `unique_ptr`, and `shared_ptr` only when ownership is truly shared.

### Misconception 2: "raw pointers are always wrong"

**Wrong.** The guides forbid raw pointers that *own* (R.3, I.11), not raw pointers as such: R.3, R.4 and F.7 make `T*` and `T&` the normal non-owning way to pass an object. Herb Sutter's GotW #91 answers the "raw pointers are evil" objection directly: non-owning `*` and `&` are fine for observing an object whose lifetime exceeds theirs, which is usually true for function parameters ✅[^gotw91]. **Harm of replacing them with smart pointers:** passing by smart pointer restricts a function to callers that use that smart pointer, and passing a `shared_ptr` implies a run-time cost ✅[^cg]. **Instead:** take `T*` or `T&` unless the function takes, shares or reseats ownership (F.7, R.32 to R.35).

### Misconception 3: "`std::move` moves"

**Wrong.** ES.56 states that `std::move()` is a cast to `&&` in disguise: it does not move anything itself, but marks a named object as a candidate to be moved from ✅[^cg]. Abseil Tip #77 adds that a statement such as `std::move(foo);` on its own does nothing; only a move constructor or move assignment using the reference does the work ✅[^totw77]. **Harm:** written on a const object, `std::move` is silently transformed into a copy, which `performance-move-const-arg` reports (§5.3); written on a returned local, it can cost the elision (next entry). **Instead:** write `std::move` only to move an object to another scope (ES.56), and never "just because it's more efficient" ✅[^cg].

**⚖️ open conflict: does `return std::move(local)` always cost the elision?** The two sides are Rank 1 and in the same guide. F.48 (Core Guidelines, Rank 1) says an explicit `std::move` on a returned local "is always a pessimization, because it prevents Return Value Optimization (RVO)" ✅[^cg]. ES.56 (Core Guidelines, Rank 1) says it "can actually be detrimental because on some compilers it interferes with RVO" ✅[^cg]. What the C++17 draft does settle: the named-return elision is permitted only when the returned expression is the name of a non-volatile automatic object ✅[^n4659-copy], and `std::move(local)` is a function call, not a name. Whether a given compiler then pays for an extra move, which is where "always" and "on some compilers" differ, no saved source settles. Both sides agree on the practice: write `return local;`.

### Misconception 4: "every class needs all five special members"

**Wrong.** C.20, the rule of zero, says to avoid defining them when you can (§4.1 shows a class that needs none). The five belong together only once one of them is declared (C.21). **Harm of writing them all by hand:** C.21 notes that a minor mistake, such as a misspelling, a missing `const`, `&` instead of `&&` or a missing function, can lead to errors or warnings, and advises following the rule of zero to avoid the tedium and the errors ✅[^cg]. And omitting the move operations, unlike breaking the rule of three, is usually not an error but a missed optimization ✅[^cpp-rule3]. **Instead:** hold resources in members that already manage them (`unique_ptr`, containers) and write no special members; write all five only in a class whose job is to own a resource.

### Lifetime mistakes

- **Dangling pointer or reference to a local.** F.43, "Never (directly or indirectly) return a pointer or a reference to a local object", aims to avoid the crashes and data corruption that can result from using such a dangling pointer; it applies to references too, and the guide notes most modern compilers warn on the simple case ✅[^cg].
- **Use after move.** Abseil Tip #77: for most standard types a moved-from value is "valid but unspecified", so the safe approach is only to assign to it or let it go out of scope; clang-tidy's `bugprone-use-after-move` catches some cases, but static analysis will never catch all of them, so call them out in code review ✅[^totw77]. The check's own limits: its analysis is flow-sensitive but not path-sensitive, so mutually exclusive branches can give a false warning, and it only considers `std::move` of local variables and function parameters, not of members or globals ✅[^ct-uam].
- **`shared_ptr` cycles.** See §3.3 and R.24: cycles leak, and the Core Guidelines think detecting them statically is probably impossible.
- **`make_shared` and a long-lived `weak_ptr`.** With `make_shared` the object and control block share one allocation, so a straggler `weak_ptr` that outlives the last `shared_ptr` keeps the whole block allocated, where the two-allocation form keeps only the control block; this matters only for long-lived weak references, such as in a cache, and only when the object is large or numerous ✅[^oldnewthing]. R.22 recommends `make_shared` without mentioning this cost.
- **A `unique_ptr` that never moves.** Abseil Tip #187: a `unique_ptr` that is never moved to or from another one likely should not be one; it signals transferable ownership that is not used, adds a null state, and costs a heap allocation with poorer cache locality, so a local made with `make_unique` and only passed by `.get()` should be a stack object ✅[^totw187].

### Where the sources disagree

- **C.21 versus the Google guide on declaring special members.** C.21 says to define or `=delete` all of the copy, move and destructor functions once any is declared; the Google guide asks each class to declare what it supports, finds declaring all four copy and move operations "permitted, but not required", and lets the declarations be omitted when they are obvious (§5.1, §5.2). These are two guides' rules, both Rank 1, each stated with its source; a codebase follows one of them.
- **F.27 versus the Google guide on shared ownership.** F.27 gives `shared_ptr` as the standard way to share ownership with no further condition; the Google guide requires "a very good reason" and an immutable object when the reason is avoiding copies (§5.1, §5.2). The two are compatible: Google's rule narrows when sharing is chosen, F.27 says how to express it once chosen.
- **"All modern compilers do RVO" (Tip #11, 2012), Rank 4.** Tip #11 says all modern compilers perform RVO by default, even in debug builds ✅[^totw11]. The C++17 draft, Rank 1, governs: the named case is permitted, not required (§3.6). Abseil's later Tip #120 draws the practical rule: rely on NRVO for performance but not for correctness, since compiler options and implementation quality decide whether it happens ✅[^totw120].
- **`const shared_ptr&` parameters.** R.36, which would cover them, is unfinished (§5.1). Abseil Tip #188 (Rank 4) governs: avoid smart-pointer parameters unless ownership is transferred or modified (§4.3). GotW #91 (Rank 6) allows one narrow case: use `const shared_ptr&` only when the function is unsure whether it will take a copy and share ownership, and otherwise `widget*` or `widget&` ✅[^gotw91].

## References

- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), living. Rank 1. Backs: resource, owner, R.1, R.3 to R.37, I.11, F.7, F.26, F.27, F.43, F.48, C.20 to C.22, C.64, C.65 note, ES.56, `owner<T*>`, glossary, Appendix D tools. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: ownership definition, Ownership and Smart Pointers rules and cons, Copyable and Movable Types. [^google]
- [Working Draft, [util.smartptr.weak]](https://eel.is/c++draft/util.smartptr.weak) — C++ standard working draft (eel.is rendering), living. Rank 1. Backs: `weak_ptr` definition, destructor, `lock()`. [^std-weak]
- [Working Draft, [forward]](https://eel.is/c++draft/forward) — C++ standard working draft (eel.is rendering), living. Rank 1. Backs: `std::move` as a `static_cast`. [^std-move]
- [N4659 [class.copy]](https://timsong-cpp.github.io/cppwp/n4659/class.copy) — C++17 draft N4659 (timsong-cpp rendering), 2017. Rank 1. Backs: implicit copy and move constructors, copy elision, NRVO. [^n4659-copy]
- [Clang-Tidy Checks list](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — LLVM project, living. Rank 1. Backs: docs version 24.0.0git. [^ct-list]
- [cppcoreguidelines-owning-memory](https://clang.llvm.org/extra/clang-tidy/checks/cppcoreguidelines/owning-memory.html) — LLVM project, living. Rank 1. Backs: §5.3. [^ct-owning]
- [cppcoreguidelines-special-member-functions](https://clang.llvm.org/extra/clang-tidy/checks/cppcoreguidelines/special-member-functions.html) — LLVM project, living. Rank 1. Backs: §5.3. [^ct-smf]
- [modernize-make-unique](https://clang.llvm.org/extra/clang-tidy/checks/modernize/make-unique.html) — LLVM project, living. Rank 1. Backs: §5.3. [^ct-make-unique]
- [modernize-make-shared](https://clang.llvm.org/extra/clang-tidy/checks/modernize/make-shared.html) — LLVM project, living. Rank 1. Backs: §5.3. [^ct-make-shared]
- [bugprone-use-after-move](https://clang.llvm.org/extra/clang-tidy/checks/bugprone/use-after-move.html) — LLVM project, living. Rank 1. Backs: §5.3, use-after-move limits. [^ct-uam]
- [performance-move-const-arg](https://clang.llvm.org/extra/clang-tidy/checks/performance/move-const-arg.html) — LLVM project, living. Rank 1. Backs: §5.3. [^ct-move-const]
- [RAII](https://en.cppreference.com/w/cpp/language/raii) — cppreference.com, living. Rank 3. Backs: RAII definition, release order, what RAII does not cover. [^cpp-raii]
- [The rule of three/five/zero](https://en.cppreference.com/w/cpp/language/rule_of_three) — cppreference.com, living. Rank 3. Backs: the three rules, missing moves as a missed optimization. [^cpp-rule3]
- [Copy elision](https://en.cppreference.com/w/cpp/language/copy_elision) — cppreference.com, living. Rank 3. Backs: prvalue semantics since C++17, implicit move on return. [^cpp-elision]
- [Move constructors](https://en.cppreference.com/w/cpp/language/move_constructor) — cppreference.com, living. Rank 3. Backs: moved-from state of a move constructor's argument. [^cpp-movector]
- [std::unique_ptr](https://en.cppreference.com/w/cpp/memory/unique_ptr) — cppreference.com, living. Rank 3. Backs: definition, versions, disposal, const `unique_ptr`. [^cpp-unique]
- [std::shared_ptr](https://en.cppreference.com/w/cpp/memory/shared_ptr) — cppreference.com, living. Rank 3. Backs: definition, version, control block and `make_shared` layout. [^cpp-shared]
- [std::move](https://en.cppreference.com/w/cpp/utility/move) — cppreference.com, living. Rank 3. Backs: rvalue overloads may move, valid but unspecified state, moved-from `back()` example. [^cpp-move]
- [Tip of the Week #11: Return Policy](https://abseil.io/tips/11) — Abseil (Paul S. R. Chisholm), 2012. Rank 4. Backs: the "all compilers do RVO" claim in §6. [^totw11]
- [Tip of the Week #77: Temporaries, Moves, and Copies](https://abseil.io/tips/77) — Abseil (Titus Winters), 2014, updated 2017. Rank 4. Backs: `std::move` does nothing alone, moved-from "zombies". [^totw77]
- [Tip of the Week #117: Copy Elision and Pass-by-value](https://abseil.io/tips/117) — Abseil (Geoff Romer), 2016. Rank 4. Backs: §4.5. [^totw117]
- [Tip of the Week #120: Return Values are Untouchable](https://abseil.io/tips/120) — Abseil (Samuel Benzaquen), 2012. Rank 4. Backs: rely on NRVO for performance, not correctness. [^totw120]
- [Tip of the Week #187: std::unique_ptr Must Be Moved](https://abseil.io/tips/187) — Abseil (Andy Soffer), 2020. Rank 4. Backs: a `unique_ptr` that never moves. [^totw187]
- [Tip of the Week #188: Be Careful With Smart-Pointer Function Parameters](https://abseil.io/tips/188) — Abseil (Krzysztof Kosiński), 2020. Rank 4. Backs: §4.3. [^totw188]
- [Inside STL: The shared_ptr constructor vs make_shared](https://devblogs.microsoft.com/oldnewthing/20230815-00/?p=108602) — Raymond Chen, The Old New Thing (Microsoft), 2023. Rank 4. Backs: straggler `weak_ptr` keeps the `make_shared` block. [^oldnewthing]
- [GotW #91 Solution: Smart Pointer Parameters](https://herbsutter.com/2013/06/05/gotw-91-solution-smart-pointer-parameters/) — Herb Sutter, Sutter's Mill, 2013. Rank 6. Backs: §6, raw pointers for observing and `const shared_ptr&`. [^gotw91]

## Related

- `rust/ownership/` — Rust's ownership, moves and drop order, the compile-time counterpart of these rules.
- `rust/smart-pointers/` — `Box`, `Rc`, `Weak` and reference cycles, the Rust counterparts of `unique_ptr`, `shared_ptr` and `weak_ptr`.
- `rust/design-patterns/idioms-and-api-guidelines.md` — RAII guards in Rust.
- `cpp/functions-and-classes/`, `cpp/error-handling/`, `cpp/undefined-behavior-and-safety/`, `cpp/concurrency/` — the sibling subtopics that hold what §1 leaves out.
