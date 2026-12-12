---
schema: knowledge-doc/v1
type: concept
topic: cpp/resource-management
status: verified
applies-to: ["C++ Core Guidelines, Google C++ Style Guide, Abseil tips 55 and 77 (both updated 2017-10-20) and cppreference, as read on 2026-12-09", "C++11 and later (move semantics, unique_ptr, shared_ptr)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, ownership, raii, unique_ptr, shared_ptr, weak_ptr, raw-pointer, move-semantics, std-move, moved-from, dangling, core-guidelines, google-style]
ranked-sources: true
---

# Ownership and RAII in C++: who releases a resource, and when

## Summary
**TL;DR:** The guides give every resource one answer to "who releases this?": its owner, the entity responsible for releasing it ✅[^cg]. RAII (resource acquisition is initialization) makes an object the owner, so the release runs in its destructor on every path. A raw pointer or reference then means "not the owner" (R.3, R.4), `unique_ptr` and `shared_ptr` mean "owner" (R.20) ✅[^cg], and `std::move` only marks an object as movable: the move constructor or move assignment does the transfer ✅[^tip77].
**Use this when:** you read or review C++ code and need to say who owns an object, what a `T*` parameter promises, or what state an object is in after `std::move`.
**Not this doc:** the full rule catalog for smart pointers and special member functions → [smart-pointers-and-special-members.md](smart-pointers-and-special-members.md); the decision steps for one variable or parameter → [choose-how-to-hold-a-resource.md](choose-how-to-hold-a-resource.md).

**Abbreviations:** RAII = resource acquisition is initialization; UB = undefined behaviour; RVO = return value optimization; ABI = application binary interface; API = application programming interface.

## Problem
Without an ownership model, release is a manual chore and a guessing game:

- **Manual release fails on some path.** In the R.1 "bad" example a function locks a mutex, opens a port and later unlocks, closes and deletes by hand. The guideline's comment: the author must remember all three on all paths, each exactly once, and if the code in between throws, the object is leaked and the mutex remains locked ✅[^cg].
- **A bare pointer does not say who deletes.** The R.3 example marks a class member `T* p` as bad because "it is unclear whether p is owning or not" ✅[^cg].
- **Doubt has two outcomes, both bugs.** I.11's reason: if there is any doubt whether the caller or the callee owns an object, leaks or premature destruction will occur ✅[^cg].

## Mental model
**Analogy:** a rented flat. The tenant on the lease (the owner) must hand the keys back when leaving. Visitors (raw pointers and references) may walk in while the tenant is there, but they never hand back the keys, and they must not stay after the lease ends. A lease with one name that can be signed over to another person is `unique_ptr`; a joint lease that ends when the last tenant leaves is `shared_ptr`. RAII is a lease that ends by itself the moment the tenant walks out of the building (leaves the scope), so nobody can forget to hand back the keys.

**Artifact** (Illustrative, not run; modelled on the R.1 example):
```cpp
void send(std::unique_ptr<Message> msg, std::string_view destination)  // msg owns the Message
{
    Port port{destination};                   // port owns the port handle
    std::lock_guard<std::mutex> guard{mu};    // guard owns the lock
    transmit(port, *msg);                     // transmit(Port&, const Message&) borrows, owns nothing
}   // guard unlocks, port closes, msg deletes the Message
```
R.1 says of its own version of this function that all resource cleanup is automatic, performed once on all paths whether or not there is an exception, and that the `unique_ptr` parameter advertises that the function takes over ownership ✅[^cg]. cppreference states the same idea as a definition: RAII binds the life cycle of a resource that must be acquired before use to the lifetime of an object ✅[^cppref-raii].

## How it works

### 1. Resource and owner
- The Core Guidelines define a resource as anything that must be acquired and (explicitly or implicitly) released, such as memory, file handles, sockets and locks ✅[^cg]. The reason it must be released is typically that it can be in short supply, so even delayed release might do harm ✅[^cg].
- An owner is an entity that is responsible for releasing a resource ✅[^cg]. The stated aim is to leak no resource and to hold no resource longer than needed ✅[^cg].
- The Google guide defines ownership as "a bookkeeping technique for managing dynamically allocated memory (and other resources)"; the owner is an object or function responsible for ensuring the object is deleted when no longer needed ✅[^google].

### 2. RAII: the owner is an object
- **R.1:** manage resources automatically using resource handles and RAII. Reason: to avoid leaks and the complexity of manual resource management ✅[^cg].
- **Mechanism:** the language enforces constructor/destructor symmetry, which mirrors acquire/release pairs such as `fopen`/`fclose`, `lock`/`unlock` and `new`/`delete`. So the guideline says to put the resource in an object that acquires it in its constructor and releases it in its destructor ✅[^cg].
- **A resource with no destructor** (R.1 calls it "ill-behaved"): wrap it in a class or use `finally` ✅[^cg].
- **R.5:** prefer scoped objects, don't heap-allocate unnecessarily. A scoped object is a local object, a global object or a member; it has no separate allocation and deallocation cost, and its constructor and destructor manage its members' lifetimes ✅[^cg].

### 3. Raw pointers and references: non-owning
- **R.3:** a raw pointer (a `T*`) is non-owning. **R.4:** a raw reference (a `T&`) is non-owning. The reason given for both: nothing in the C++ standard or in most code says otherwise, most raw pointers and references are non-owning, and the guidelines want owners identified so that the objects they point to can be deleted reliably and efficiently ✅[^cg].
- **F.7:** for general use, take `T*` or `T&` arguments rather than smart pointers. Passing a smart pointer transfers or shares ownership and "should only be used when ownership semantics are intended"; a function that does not manipulate lifetime should take raw pointers or references ✅[^cg]. Two more stated reasons: a smart-pointer parameter restricts the function to callers that use smart pointers, and passing a shared smart pointer implies a run-time cost ✅[^cg].
- **I.11:** never transfer ownership by a raw pointer (`T*`) or reference (`T&`) ✅[^cg].

So in the guidelines a `T*` or `T&` in an interface is a promise: "I use this object, I do not release it".

### 4. Owning types
- **R.20:** use `unique_ptr` or `shared_ptr` to represent ownership. Reason: they can prevent resource leaks ✅[^cg].
- **R.21:** prefer `unique_ptr` over `shared_ptr` unless you need to share ownership. Reason: a `unique_ptr` is conceptually simpler and more predictable (you know when destruction happens) and faster (no implicitly maintained use count) ✅[^cg].
- **F.26** names `unique_ptr` the cheapest way to pass a pointer safely; **F.27** names `shared_ptr` the standard way to represent shared ownership, where the last owner deletes the object ✅[^cg].
- **Values come first.** I.11 says to consider returning the result by value; passing ownership by smart pointer is "less elegant and often less efficient than returning the object itself", so use smart pointers only if reference semantics are needed ✅[^cg].
- The Google guide describes the two types the same way: `std::unique_ptr` expresses exclusive ownership, deletes the object when it goes out of scope, and cannot be copied but can be moved to represent ownership transfer ✅[^google]; `std::shared_ptr` can be copied, all copies share ownership, and the object is deleted when the last `std::shared_ptr` is destroyed ✅[^google].

The remaining rules for these types (R.22, R.23, R.30 and onward, and the special member functions) are in [smart-pointers-and-special-members.md](smart-pointers-and-special-members.md).

### 5. Copy, move and `std::move`
- **Copy versus move, by counting names** (Abseil tips 55 and 77): giving a second name to the same data is a copy; with one name, as in returning a local variable, it is a move ✅[^tip77]. A value held in a `std::unique_ptr` may have only one name at any time, so anything that looks like a copy does not compile ✅[^tip55].
- **What `std::move` does:** ES.56 calls it "a cast to `&&` in disguise; it doesn't itself move anything, but marks a named object as a candidate that can be moved from" ✅[^cg]. Tip 77 adds that the move constructor or move assignment using that reference does the work, and that a bare `std::move(foo);` statement does nothing ✅[^tip77]. Tip 55 calls `std::move` a "name-eraser": a promise not to read from the name again until a new value is assigned to it ✅[^tip55].
- **When to write it (ES.56):** only when you need to explicitly move an object to another scope, notably to pass it to a "sink" function and inside move operations and swap operations. Moving is done implicitly when the source is an rvalue, such as a returned value ✅[^cg].
- **The moved-from object (C.64):** a move operation should move and leave its source in a valid state ✅[^cg]. Ideally that state is the type's default value; the standard requires only that the moved-from object can be destroyed, and the standard library assumes that it can be assigned to ✅[^cg].
- **How to treat it:** ES.56 says to assume the object has been moved from and not to read its state again until you first set it to a new value ✅[^cg]. Tip 77 says the same for most standard library types, which are left in a "valid but unspecified state": re-assign to them or let them go out of scope, and assume nothing else ✅[^tip77].

### 6. The Google guide's position
Rule: "Prefer to have single, fixed owners for dynamically allocated objects. Prefer to transfer ownership with smart pointers." ✅[^google] The guide lists pros and cons before deciding:

| Pros the guide states | Cons the guide states |
|---|---|
| Managing dynamically allocated memory without some ownership logic is virtually impossible ✅[^google] | Ownership must be represented and transferred via pointers, whose semantics are more complicated than value semantics: aliasing, lifetime and mutability also need thought ✅[^google] |
| Transferring ownership can be cheaper than copying, if copying is possible at all ✅[^google] | The performance costs of value semantics are often overestimated, so the benefit of ownership transfer might not justify its readability and complexity costs ✅[^google] |
| Transferring ownership can be simpler than "borrowing" a pointer or reference, because it reduces the need to coordinate the object's lifetime between two users ✅[^google] | APIs that transfer ownership force their clients into a single memory management model ✅[^google] |
| Smart pointers can improve readability by making ownership logic explicit, self-documenting and unambiguous, and can eliminate manual ownership bookkeeping ✅[^google] | Code using smart pointers is less explicit about where resources are released ✅[^google] |
| For `const` objects, shared ownership can be a simple and efficient alternative to deep copying ✅[^google] | Shared ownership can be a tempting alternative to careful ownership design, needs run-time bookkeeping that can be costly, and with cyclic references objects may never be deleted ✅[^google] |

Decision, in the guide's own strength words:
1. If dynamic allocation is necessary, prefer to keep ownership with the code that allocated it ✅[^google].
2. If other code needs access, consider passing it a copy, or passing a pointer or reference without transferring ownership ✅[^google].
3. Prefer `std::unique_ptr` to make ownership transfer explicit ✅[^google].
4. Do not design code to use shared ownership without a very good reason. One such reason is avoiding expensive copies, but you should only do this if the performance benefits are significant and the underlying object is immutable (`std::shared_ptr<const Foo>`). If you do share, prefer `std::shared_ptr` ✅[^google].
5. Never use `std::auto_ptr`; use `std::unique_ptr` instead ✅[^google].

Both guides agree on the order: a single owner first, shared ownership only with a reason. They differ in wording, not in direction: the Core Guidelines say "prefer `unique_ptr` ... unless you need to share ownership" (R.21), the Google guide says not to design for shared ownership "without a very good reason".

## Worked example
One function traced line by line (Illustrative, not run; it joins the ES.56 `sink` example and the cppreference `std::move` example, whose printed "possible output" is quoted in the table).

```cpp
void sink(std::unique_ptr<Widget> p);     // sink takes ownership

void f()
{
    auto w = std::make_unique<Widget>();  // line 1
    sink(std::move(w));                   // line 2
    // sink(w);                           // line 3: does not compile

    std::string str = "Salut";
    std::vector<std::string> v;
    v.push_back(str);                     // line 4
    v.push_back(std::move(str));          // line 5
}
```

| Line | Owner or names | What happens | Source |
|---|---|---|---|
| 1 | `w` owns the `Widget` | R.20 labels this form "good, unique ownership" | ✅[^cg] |
| 2 | `w` is erased as a name; `p` inside `sink` is the single name | ES.56 comments this call "ok, give to sink()". The `Widget` is deleted when the owning `unique_ptr` goes out of scope: here `p` at the end of `sink`, unless `sink` moves `p` on to another owner | ✅[^cg] ✅[^tip55] ✅[^google] |
| 3 | would be two names, `w` and `p` | Compile error: ES.56 says `unique_ptr` is designed so that it cannot be copied; Tip 55 shows the compiler reporting a call to a deleted constructor | ✅[^cg] ✅[^tip55] |
| 4 | `str` and `v[0]` each hold their own text | The `const T&` overload copies; the page prints `After copy, str is "Salut"` | ✅[^cppref-move] |
| 5 | `v[1]` takes the text of `str` | The `T&&` overload moves the contents; the page's possible output is `After move, str is ""` and the vector holds `{"Salut", "Salut"}`. Its comment says `str` "might now be empty", not that it is | ✅[^cppref-move] |

After line 5 the safe default for `str` is what section 5 lists: assign to it or let it be destroyed. The Edge cases table names the calls without preconditions (`empty()`, `clear()`) that are also fine.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Misconception: "`shared_ptr` is the safe default" | Both guides point the other way: R.21 prefers `unique_ptr` unless ownership must be shared ✅[^cg]; the Google guide wants a very good reason for shared ownership ✅[^google] | A `shared_ptr` that is never copied "needlessly adds and maintains a reference count" (R.21 example) ✅[^cg] |
| Misconception: "raw pointers are always wrong" | A raw pointer is the guidelines' way to say non-owning (R.3), and F.7 asks for `T*` or `T&` parameters in general use ✅[^cg]. The Google guide lists as a con that smart pointers are not perfect substitutes for plain pointers ✅[^google] | What the rules reject is an *owning* raw pointer: `int* p1 = new int{7};` is marked "bad: raw owning pointer" ✅[^cg] |
| Misconception: "`std::move` moves" | It is exactly equivalent to a `static_cast` to an rvalue reference type; an overload that receives the result has the option, but is not required, to move resources ✅[^cppref-move] | On a `const` object the move is silently transformed into a copy, so ES.56 says never to write it there ✅[^cg] |
| Reading a moved-from object | `str.back()` after `v.push_back(std::move(str))` is UB if `size() == 0`, because `back()` has a precondition; calls without preconditions, such as `empty()` or `clear()`, are fine ✅[^cppref-move] | The state is valid but unspecified. Tip 77 names the clang-tidy check `bugprone-use-after-move` and warns that static analysis will never catch every case ✅[^tip77] ✅[^tidy-list] |
| `return std::move(local);` | ES.56: never write it ✅[^cg] | The language already knows the local is a move candidate, and on some compilers the explicit move interferes with RVO ✅[^cg] |
| Dangling pointer or reference to a local | F.43: never (directly or indirectly) return a pointer or a reference to a local object; the reason given is crashes and data corruption ✅[^cg] | After the return the local objects no longer exist. The rule applies only to non-static locals: pointers to static variables cannot dangle ✅[^cg] |
| Two `unique_ptr` objects built from one raw pointer | It compiles, breaks the one-name rule and will double-delete at run time ✅[^tip55] | Tip 55 calls this outsmarting the compiler: several `unique_ptr` names for one pointer may compile, but give a run-time memory problem ✅[^tip55] |
| `shared_ptr` cycle | The objects are never destroyed: the use count of a cyclic structure never goes to zero ✅[^cg] | R.24: use `std::weak_ptr` to break cycles of `shared_ptr`s; the R.24 example holds the back reference as a `weak_ptr` and calls `lock()` before using it ✅[^cg] |
| Legacy and C-compatible code with owning `T*` | R.3 lists it as a major exception: such code cannot all be rewritten ✅[^cg] | I.11 says to mark the owning pointers with `owner` from the guidelines support library; R.3 notes `owner<T*>` has no default semantics beyond `T*` and does not affect ABIs ✅[^cg] |
| A leak that is acceptable | The Core Guidelines name a few cases, such as a program that only turns an input into an output with memory proportional to the input size, where never deleting can be the optimal strategy; the R section then sets these cases aside ✅[^cg] | The stated reason is performance and ease of programming, on condition that there is enough memory for the largest input and a good error message if there is not ✅[^cg] |
| Resources RAII cannot manage | cppreference: RAII does not apply to resources that are not acquired before use, such as CPU time, cache capacity, network bandwidth or stack memory ✅[^cppref-raii] | A constructor cannot guarantee their availability for the object's lifetime |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Scoped object or value (no pointer) | No separate allocation and deallocation cost (R.5) ✅[^cg]; value semantics are simpler than pointer semantics ✅[^google] | A copy may be expensive or impossible: the Google guide lists as a pro that transferring ownership can be cheaper than copying, if copying is even possible ✅[^google] |
| `unique_ptr` (sole owner) | Simpler, predictable destruction time, no use count (R.21) ✅[^cg] | Ownership transfer uses move semantics, which "can be complex and may confuse some programmers" ✅[^google] |
| `shared_ptr` (shared owner) | The last owner deletes the object (F.27) ✅[^cg]; for `const` objects a simple and efficient alternative to deep copying ✅[^google] | Run-time bookkeeping, with cyclic references, objects that may never be deleted, and, when shared ownership stands in for careful ownership design, an obfuscated system design ✅[^google] |
| Raw pointer or reference (borrow) | The function accepts any object, however its lifetime is managed (F.7) ✅[^cg] | The two users must coordinate the object's lifetime ✅[^google]; a mistake is a dangling pointer (F.43) ✅[^cg] |

Picking among these for one concrete variable, member or parameter is the subject of [choose-how-to-hold-a-resource.md](choose-how-to-hold-a-resource.md).

## Takeaways
- Give every resource an owner that is an object, and let its destructor do the release (R.1). [rule-candidate]
- Read `T*` and `T&` as "non-owning"; never pass ownership through them (R.3, R.4, I.11). [rule-candidate]
- Reach for a value first, `unique_ptr` second, `shared_ptr` only when ownership is really shared (I.11, R.21, and the Google guide's decision). [rule-candidate]
- `std::move` is a cast. After it, assign to the object or let it die; do not read it (ES.56, C.64). [rule-candidate]
- Break `shared_ptr` cycles with `weak_ptr` (R.24).

## Verification status
- Verified: 96 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), living. Rank 1. Backs: Summary; Problem; Mental model; How it works §1–§5 (R section introduction, R.1, R.3, R.4, R.5, R.20, R.21, F.7, F.26, F.27, I.11, ES.56, C.64); Worked example; Edge cases (R.24, F.43); Trade-offs. [^cg]
- [Google C++ Style Guide: Ownership and Smart Pointers](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: How it works §1, §4, §6; Worked example; Edge cases; Trade-offs. [^google]
- [clang-tidy: Clang-Tidy Checks](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — LLVM project, living. Rank 1. Backs: Edge cases, the `bugprone-use-after-move` check exists. [^tidy-list]
- [RAII](https://en.cppreference.com/w/cpp/language/raii) — cppreference.com (community wiki), living. Rank 3. Backs: Mental model; Edge cases. [^cppref-raii]
- [std::move](https://en.cppreference.com/w/cpp/utility/move) — cppreference.com (community wiki), living. Rank 3. Backs: Worked example; Edge cases. [^cppref-move]
- [Tip of the Week #55: Name Counting and unique_ptr](https://abseil.io/tips/55) — Titus Winters (Abseil), 2013, updated 2017. Rank 4. Backs: How it works §5; Worked example; Edge cases. [^tip55]
- [Tip of the Week #77: Temporaries, Moves, and Copies](https://abseil.io/tips/77) — Titus Winters (Abseil), 2014, updated 2017. Rank 4. Backs: Summary; How it works §5; Edge cases. [^tip77]
- `research/cpp/sources-2026-12-09/cache/` — the saved page texts every claim was checked against.

## Related
- [smart-pointers-and-special-members.md](smart-pointers-and-special-members.md) — the full rule catalog for smart pointers and the special member functions.
- [choose-how-to-hold-a-resource.md](choose-how-to-hold-a-resource.md) — decision steps for one variable, member or parameter.
- [Resource management](index.md) and [C++ best practices and style guides](../index.md).
- [Style guides](../style-guides/index.md) — where the Core Guidelines and the Google guide come from and how they differ.
- [Functions and classes](../functions-and-classes/index.md) — parameter passing and class design rules that build on ownership.
- [Error handling](../error-handling/index.md) — exceptions rely on RAII for cleanup.
- [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — dangling pointers and the tools that find them.
