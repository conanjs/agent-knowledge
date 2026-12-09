---
schema: knowledge-doc/v1
type: how-to
topic: cpp/resource-management
status: verified
applies-to: ["C++ Core Guidelines, edition dated Jun 14, 2026", "Google C++ Style Guide, Abseil tips 55 and 126, clang-tidy, GCC and AddressSanitizer docs as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, ownership, unique_ptr, shared_ptr, weak_ptr, make_unique, smart-pointers, rule-of-zero, rule-of-five, clang-tidy, dangling, use-after-move]
ranked-sources: true
---

# Choose how to hold a resource in C++

## Summary
**TL;DR:** Walk the choices in order and stop at the first that fits: a scoped object with no pointer at all (R.5), then `std::unique_ptr` (R.21), then `std::shared_ptr` only when ownership really is shared (R.20, R.21), with `std::weak_ptr` to break cycles (R.24) ✅[^cg]. Type each function parameter by what the function does with ownership (F.7, R.32 to R.36), and, where you can, write the class so it needs no hand-written copy, move or destructor (C.20) ✅[^cg].
**Use this when:** you add a member, a local variable or a function parameter that refers to an object or another resource, and must decide between a plain object, a reference, a raw pointer and a smart pointer; or you review such a choice.
**Not this doc:** the ownership model and RAII (resource acquisition is initialization) itself → [ownership-and-raii.md](ownership-and-raii.md); the full catalog of smart-pointer and special-member rules → [smart-pointers-and-special-members.md](smart-pointers-and-special-members.md).

## Goal & prerequisites
**End state:** every resource in the changed code has one obvious holder: a scoped object, a `unique_ptr` or (rarely) a `shared_ptr`; every function signature shows whether the function only uses, takes over, shares or reseats the object; no class in the change declares a copy, move or destructor function unless it declares all of them.

**Terms, in plain English:**
- **Owner:** the object or function that is responsible for making sure a dynamically allocated object is deleted when it is no longer needed ✅[^google]. Analogy: the one person whose name is on the rental contract and who must return the car. Others may drive it (use it), but only that person returns it. Example: a `std::unique_ptr<Foo>` local variable owns its `Foo` and deletes it when the variable goes out of scope ✅[^google].
- **Scoped object:** a local object, a global object or a member ✅[^cg]. Example: `Gadget g{n};` inside a function.
- **Heap:** where a dynamically allocated object (`new`, `make_unique`) is stored; R.5 speaks of storing an object "on the heap instead of the stack" ✅[^cg].
- **Reseat:** make a pointer or a smart pointer refer to a different object ✅[^cg].
- **Special members**: the copy constructor, copy assignment operator, move constructor, move assignment operator and destructor that the compiler defines by default ✅[^tidy-smf].

**Prerequisites:**
- A compiler with `std::make_unique`, which was introduced in C++14 ✅[^tidy-mu]. For C++11 code, Abseil ships `absl::make_unique()`, a C++11 implementation of it, in `absl/memory/memory.h` ✅[^tip126].
- For the Verify section: `clang-tidy` with a `compile_commands.json` for the project (CMake writes one with `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON`) ✅[^tidy-main]; optionally GCC (GNU Compiler Collection) and a Clang build with AddressSanitizer.

**Whose rule is whose:** the steps follow the C++ Core Guidelines and keep each rule's own verb ("prefer", "use", "take"). Where the Google C++ Style Guide or an Abseil tip says something stricter or different, the step names it as that project's rule.

## Steps
1. **Start with a scoped object and no pointer.** R.5: "Prefer scoped objects, don't heap-allocate unnecessarily" ✅[^cg]. The Guidelines' reason: a scoped object has no separate allocation and deallocation cost beyond that of its containing scope or object, and its constructor and destructor manage its members' lifetimes ✅[^cg]. They call the `new` … `delete` version of the same function inefficient, vulnerable to leaks when an exception is thrown or the function returns early, and verbose ✅[^cg].
2. **Move to the heap only for a stated reason.** Abseil tip 126 gives one: sometimes an object needs to outlive its scope ✅[^tip126]. R.5 gives one exception of its own: if stack space is limited, it is OK to hold a big object through a local `const unique_ptr<BigObject>` ✅[^cg]. The Google guide's rule for this case: if dynamic allocation is necessary, prefer to keep ownership with the code that allocated it ✅[^google].
3. **Hold the heap object in a smart pointer, `unique_ptr` first.** R.20: use `unique_ptr` or `shared_ptr` to represent ownership, because they can prevent resource leaks ✅[^cg]. R.21: prefer `unique_ptr` over `shared_ptr` unless you need to share ownership; the stated reason is that `unique_ptr` is conceptually simpler, more predictable (you know when destruction happens) and faster (no use count is maintained) ✅[^cg].
4. **Create it with `make_unique`.** R.23: use `make_unique()` to make `unique_ptr`s; it states the construction more concisely and ensures exception safety in complex expressions in pre-C++17 code ✅[^cg]. Abseil's summary of its own rule: prefer `absl::make_unique()` over `absl::WrapUnique()`, and prefer `absl::WrapUnique()` over raw `new` ✅[^tip126]; its tip keeps `WrapUnique(new T(...))` for a factory function that uses a non-public constructor and for objects that require brace initialization ✅[^tip126].
5. **Use `shared_ptr` only when ownership is shared, and create it with `make_shared`.** R.22: use `make_shared()` to make `shared_ptr`s; besides being more concise, it gives an opportunity to eliminate a separate allocation for the reference counts by placing them next to the object ✅[^cg]. The Google guide is stricter than R.21: "Do not design your code to use shared ownership without a very good reason." ✅[^google] The one reason it names is avoiding expensive copy operations, and only if the performance benefits are significant and the underlying object is immutable (`std::shared_ptr<const Foo>`) ✅[^google].
6. **Break every `shared_ptr` cycle with `weak_ptr`.** R.24: use `std::weak_ptr` to break cycles of `shared_ptr`s, because the use count of a cyclic structure never goes to zero ✅[^cg]. In the Guidelines' example the forward reference is a `shared_ptr`, the back reference is a `weak_ptr`, and the code calls `lock()` on the back reference and uses the result only if it is non-null ✅[^cg].
7. **Type each function parameter by what the function does with ownership.** R.30: take smart pointers as parameters only to explicitly express lifetime semantics ✅[^cg]. Pick the row that matches:

   | The function … | Parameter type | Rule |
   |---|---|---|
   | only uses the object | `widget&`, or `widget*` if it can be `nullptr` | F.7: for general use, take `T*` or `T&` arguments rather than smart pointers ✅[^cg]; a function that does not manipulate lifetime should take raw pointers or references, so that it accepts any `widget`, not only one managed by a particular kind of smart pointer ✅[^cg] |
   | takes ownership (a "sink") | `unique_ptr<widget>` by value | R.32: this both documents and enforces the ownership transfer ✅[^cg] |
   | reseats the caller's unique pointer | `unique_ptr<widget>&` | R.33 ✅[^cg] |
   | shares ownership | `shared_ptr<widget>` by value | R.34: this makes the ownership sharing explicit ✅[^cg] |
   | might reseat the caller's shared pointer | `shared_ptr<widget>&` | R.35 ✅[^cg] |
   | might retain a reference count | `const shared_ptr<widget>&` | R.36; the rule's title and reason still carry "???" placeholders in the edition read, so treat it as unfinished ✅[^cg] |

   At the call site, give a `unique_ptr` to a sink with `std::move`: passing the named pointer without it does not compile, because `unique_ptr` cannot be copied ✅[^cg] ✅[^tip55]. The Google guide's wording for the same choice: if other code needs access to the object, consider passing it a copy, or passing a pointer or reference without transferring ownership, and prefer `std::unique_ptr` to make an ownership transfer explicit ✅[^google].
8. **Design the class so it needs no custom special members.** C.20: "If you can avoid defining default operations, do", known as the rule of zero ✅[^cg]. The Guidelines' example class holds a `string` and a `map`, declares no copy, move or destructor function, and needs no further work because its members already have all the special functions ✅[^cg]. Its Enforcement note gives the pattern to look for: a class with a (pointer, size) pair of members and a destructor that deletes the pointer could probably be converted to a `vector` ✅[^cg].
9. **If one special member is needed, handle all of them.** C.21: if you define or `=delete` any copy, move or destructor function, define or `=delete` them all ✅[^cg]. Write `=default` for a function whose default implementation you want, to show it is intentional, and `=delete` to suppress one you do not want ✅[^cg].

The steps on one small class (illustrative, not run):
```cpp
#include <memory>
#include <string>

struct Texture { std::string name; };

class Sprite {                        // step 8: no copy/move/destructor declared
 public:
  explicit Sprite(std::unique_ptr<Texture> t)   // step 7: sink, takes ownership
      : texture_(std::move(t)) {}
 private:
  std::string label_;                 // step 1: scoped member, no pointer
  std::unique_ptr<Texture> texture_;  // step 3: sole owner of a heap object
};

void Draw(const Texture& t);          // step 7: only uses the object

int main() {
  Texture local{"grass"};             // step 1: scoped object
  Draw(local);
  auto owned = std::make_unique<Texture>(Texture{"stone"});  // step 4
  Sprite s(std::move(owned));         // ownership moves into the sprite
}
```

## Verify
Run each check on the changed files; `widget.cpp` stands for one of them. The expected results describe what the tools' documentation says they report; nothing here was run for this doc.

| Confirms | Command | Expected result |
|---|---|---|
| Steps 4 and 5: no smart pointer is built from `new` | `clang-tidy widget.cpp -checks=-*,modernize-make-unique,modernize-make-shared` | No diagnostic. `modernize-make-unique` finds a `std::unique_ptr` created by calling the constructor with a `new` expression, and `reset()` calls with a `new` expression, and replaces them with `std::make_unique` ✅[^tidy-mu]. The check list names `modernize-make-shared` next to it and marks both as offering fixes ✅[^tidy-list] |
| Step 9: no class has a partial set of special members | `clang-tidy widget.cpp -checks=-*,cppcoreguidelines-special-member-functions` | No diagnostic. The check finds classes where some but not all of the special member functions are defined, counts `= delete` as a definition, and states that it implements C.21 ✅[^tidy-smf] |
| No local variable or function parameter is read after it was moved from | `clang-tidy widget.cpp -checks=-*,bugprone-use-after-move` | No diagnostic. The check warns if an object is used after it has been moved, and stays silent if the object is reinitialized between the move and the use ✅[^tidy-uam]. The check only considers `std::move` calls on local variables or function parameters, not member or global variables ✅[^tidy-uam] |
| No pointer or reference outlives a local object | `g++ -Wall -c widget.cpp` | No `-Wdangling-pointer` or `-Wuse-after-free` warning. `-Wdangling-pointer` warns about uses of pointers or C++ references to objects with automatic storage duration after their lifetime has ended, and `-Wall` includes its level 2 ✅[^gcc-warn]; `-Wuse-after-free` warns about uses of pointers to dynamically allocated objects after a deallocation call, and `-Wall` includes its level 2 ✅[^gcc-warn]. Both may yield different results with optimization than without ✅[^gcc-warn] |
| At run time: no use after free, no double free, no leak | `clang++ -O1 -g -fsanitize=address -fno-omit-frame-pointer widget.cpp && ./a.out` | No `ERROR: AddressSanitizer` report. AddressSanitizer can detect use-after-free, use-after-return (enabled by default on Linux; elsewhere set `ASAN_OPTIONS=detect_stack_use_after_return=1`), use-after-scope, double-free and invalid free, and (marked experimental) memory leaks ✅[^asan]; its leak detection is on by default on Linux and is enabled on macOS with `ASAN_OPTIONS=detect_leaks=1` ✅[^asan] |

How to read the `-checks=` value: it is a comma-separated list of globs, where `-*` disables all default checks and each following name adds one check ✅[^tidy-main]. The `cppcoreguidelines-` group holds the checks related to the C++ Core Guidelines ✅[^tidy-main]. The Guidelines' own Enforcement notes for R.21, R.32 to R.36 and F.7 describe further warnings (for example, a copyable smart-pointer parameter on which the function only calls `operator*`, `operator->` or `get()`) ✅[^cg]; no saved page names a clang-tidy check for them, so review those by hand against the table in step 7.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A reference or pointer taken from a smart pointer dangles in the middle of a call | The smart pointer was non-local or aliased, and code further down the call tree reset or reassigned it. R.37 calls this the number one cause of losing reference counts and ending up with a dangling pointer ✅[^cg] | R.37: do not pass a pointer or reference obtained from an aliased smart pointer. Take a local copy first (`auto pin = g_p;`) and pass `*pin`; one increment covers the whole call tree ✅[^cg] |
| Crash or corrupted data after a function returned a pointer or reference | It pointed to a local object of that function. F.43: never (directly or indirectly) return a pointer or a reference to a local object ✅[^cg] | Do not return it; the rule applies only to non-static local variables ✅[^cg]. GCC warns about returning a pointer (or, in C++, a reference) to a variable that goes out of scope after the function returns (`-Wreturn-local-addr`, which `-Wno-return-local-addr` turns off) ✅[^gcc-warn]; compile with `-Wall` so that `-Wdangling-pointer` also catches storing a local's address in an escaped pointer ✅[^gcc-warn] |
| `AcceptFoo(g)` fails to compile with "call to deleted constructor" of `std::unique_ptr` | The call tries to copy a `unique_ptr`, which would give one pointer value two names ✅[^tip55] | `AcceptFoo(std::move(g))`: Abseil tip 55 describes `std::move` as a name eraser, a promise not to read from `g` again until it is assigned a new value ✅[^tip55] |
| An object is empty or surprising after `std::move(x)` (use after move) | A move typically leaves behind an empty object, which ES.56 says can be surprising or even dangerous ✅[^cg] | ES.56: write `std::move()` only when you need to explicitly move an object to another scope, such as passing it to a sink ✅[^cg]. Assign a new value before reading the object again; `bugprone-use-after-move` reports the remaining cases for local variables and parameters ✅[^tidy-uam] |
| `bugprone-use-after-move` warns although the move and the use are in mutually exclusive branches | The check's analysis is flow-sensitive but not path-sensitive ✅[^tidy-uam] | Its documentation's remedy: silence the warning by reinitializing the object after the move ✅[^tidy-uam] |
| Double delete at run time, although the code compiles | Two `unique_ptr`s were constructed from the same raw pointer ✅[^tip55] | Create through `make_unique` (step 4) so the raw pointer never has a name; Abseil's tip adds that relying on `make_unique` and `WrapUnique`, and avoiding the constructors, leaves only the `WrapUnique` calls to inspect ✅[^tip126] |
| Objects held by `shared_ptr` are never destroyed | A cycle: the use count of a cyclic structure never goes to zero ✅[^cg]. The Google guide lists the same risk: with cyclic references, objects with shared ownership may never be deleted ✅[^google] | Step 6: make the back reference a `weak_ptr` and `lock()` it before use ✅[^cg]. The Guidelines' Enforcement note for R.24 reads "probably impossible": if cycles could be detected statically, `weak_ptr` would not be needed ✅[^cg] |
| Nobody can say where an object is destroyed; `shared_ptr` is everywhere | The Google guide's cautions: shared ownership can be a tempting alternative to careful ownership design and obfuscates the design of a system; it requires explicit bookkeeping at run time, which can be costly; and code using smart pointers is less explicit about where resources are released ✅[^google] | Google's rule: prefer single, fixed owners for dynamically allocated objects ✅[^google]. Go back to step 3: one `unique_ptr` owner, and `T&` or `T*` parameters for everything that only uses the object ✅[^cg] |
| A `shared_ptr` local or parameter whose count never exceeds 1 | Sharedness is not used; R.21's bad example calls this needlessly adding and maintaining a reference count, and F.7 notes that passing a shared smart pointer implies a run-time cost ✅[^cg] | Change the local to `unique_ptr` (R.21) and the parameter to `T&` or `T*` (F.7) ✅[^cg] |
| Double deletion after `x = y` on a class that has only a destructor | An incomplete set of copy, move and destructor operations: when the destructor needed special attention, the implicitly defined copy and move assignments are unlikely to be correct, and in C.21's bad example they give double deletion ✅[^cg] | Replace the raw owning member with a scoped member or smart pointer so that C.20 applies, or define or `=delete` all five (C.21) ✅[^cg] |
| Moves silently became copies, or the class became move-only | Declaring any copy, move or destructor function, even as `=default` or `=delete`, suppresses the implicit move constructor and move assignment operator; declaring a move operation makes the implicit copy operations deleted ✅[^cg] | Declare all of them explicitly (C.21) ✅[^cg]; `cppcoreguidelines-special-member-functions` finds the classes ✅[^tidy-smf] |

## Takeaways
- Default to a scoped object; reach for the heap only with a stated reason (R.5). [rule-candidate]
- On the heap, `unique_ptr` made with `make_unique` is the default; `shared_ptr` needs a reason that is written down (R.21, R.23, and the Google guide's "very good reason"). [rule-candidate]
- A function that only uses an object takes `T&` or `T*`, never a smart pointer (F.7, R.30). [rule-candidate]
- A class declares none of the copy, move and destructor functions, or all of them (C.20, C.21). [rule-candidate]
- Pin a non-local smart pointer in a local copy before passing what it points to down a call tree (R.37).

## Verification status
- Verified: 85 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, living (edition dated Jun 14, 2026). Rank 1. Backs: Summary; Goal & prerequisites; Steps 1–9 (R.5, R.20–R.24, R.30, R.32–R.36, F.7, C.20, C.21); Verify; Troubleshooting (R.37, F.43, ES.56). [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Goal & prerequisites; Steps 2, 5, 7; Troubleshooting ("Ownership and Smart Pointers"). [^google]
- [Clang-Tidy](https://clang.llvm.org/extra/clang-tidy/) — The Clang Team, living. Rank 1. Backs: Goal & prerequisites; Verify (`-checks=`, check groups, `compile_commands.json`). [^tidy-main]
- [Clang-Tidy Checks](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — The Clang Team, living. Rank 1. Backs: Verify (check names, "Offers fixes"). [^tidy-list]
- [modernize-make-unique](https://clang.llvm.org/extra/clang-tidy/checks/modernize/make-unique.html) — The Clang Team, living. Rank 1. Backs: Goal & prerequisites; Verify. [^tidy-mu]
- [cppcoreguidelines-special-member-functions](https://clang.llvm.org/extra/clang-tidy/checks/cppcoreguidelines/special-member-functions.html) — The Clang Team, living. Rank 1. Backs: Goal & prerequisites; Verify; Troubleshooting. [^tidy-smf]
- [bugprone-use-after-move](https://clang.llvm.org/extra/clang-tidy/checks/bugprone/use-after-move.html) — The Clang Team, living. Rank 1. Backs: Verify; Troubleshooting. [^tidy-uam]
- [Options to Request or Suppress Warnings](https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html) — GCC manual, Free Software Foundation, living. Rank 1. Backs: Verify; Troubleshooting (`-Wdangling-pointer`, `-Wuse-after-free`). [^gcc-warn]
- [AddressSanitizer](https://clang.llvm.org/docs/AddressSanitizer.html) — The Clang Team, living. Rank 1. Backs: Verify. [^asan]
- [Tip of the Week #55: Name Counting and unique_ptr](https://abseil.io/tips/55) — Titus Winters (Abseil), 2013, updated 2017. Rank 4. Backs: Step 7; Troubleshooting. [^tip55]
- [Tip of the Week #126: `make_unique` is the new `new`](https://abseil.io/tips/126) — James Dennett (Abseil), 2016. Rank 4. Backs: Goal & prerequisites; Steps 2, 4; Troubleshooting. [^tip126]
- `research/cpp/sources-2026-12-09/` — the saved page texts this doc was checked against (`cache/`, and `extra/choose-how-to-hold-a-resource/cache/` for the three clang-tidy check pages).

## Related
- [ownership-and-raii.md](ownership-and-raii.md) — the ownership model these steps apply.
- [smart-pointers-and-special-members.md](smart-pointers-and-special-members.md) — the full catalog of the smart-pointer and special-member rules.
- [Resource management subtopic](index.md) and [C++](../index.md).
- [Functions and classes](../functions-and-classes/index.md) — parameter passing and class design beyond ownership.
- [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — sanitizers and what a dangling pointer does at run time.
- [Style guides](../style-guides/index.md) — how the Core Guidelines and the Google guide relate.
