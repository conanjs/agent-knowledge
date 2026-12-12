---
schema: knowledge-doc/v1
type: reference
topic: cpp/style-guides
status: verified
applies-to: ["C++ Core Guidelines, Google C++ Style Guide, LLVM Coding Standards and Chromium C++ style guide as read on 2026-12-09", "Google guide targeting C++20; LLVM targeting C++17; Core Guidelines written for C++20 and C++17"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, style-guide, core-guidelines, google-style, llvm-style, chromium, naming, exceptions, rtti, auto, lambdas, macros, namespaces, include-guards]
ranked-sources: true
---

# C++ style guides compared rule by rule: Core Guidelines, Google, LLVM

## Summary
**TL;DR:** The three guides agree on little beyond "be consistent". They disagree outright on exceptions (the Core Guidelines say to throw ✅[^cg]; Google and LLVM do not use exceptions ✅[^google] ✅[^llvm]), on naming (`underscore_style`, `PascalCase` functions with `snake_case` variables, or camel case with upper-case variables) and on `using namespace std`. Each table below gives one rule per row, in each guide's own wording strength, with the reason that guide states.
**Use this when:** you must say what one of these guides requires on a point (and how strongly), compare two of them before choosing a house style, or check whether a review comment is backed by the guide a project claims to follow.
**Not this doc:** what each guide is for and who it binds → [what-style-guides-decide.md](what-style-guides-decide.md); making a tool apply a style → [enforce-a-style-with-clang-format-and-clang-tidy.md](enforce-a-style-with-clang-format-and-clang-tidy.md); exceptions versus error codes in depth → [error handling](../error-handling/index.md).

## Scope
- **Covered:** the C++ standard version targeted; naming of types, functions, variables, constants, enumerators and macros; line length and indentation; header guards and `#pragma once`, include order, forward declarations; exceptions; run-time type information (RTTI: asking an object for its class while the program runs, with `typeid` or `dynamic_cast`); `auto`; lambdas; macros; namespaces and `using` directives; comments.
- **Guides and versions:** the C++ Core Guidelines (a living document that describes itself as written for C++20 and C++17 ✅[^cg]), the Google C++ Style Guide and the LLVM Coding Standards, each as saved on 2026-12-09. The Chromium C++ style guide appears only in Lookup notes.
- **Wording strength:** each cell keeps the guide's own verb ("do not", "should", "prefer", "avoid", "never"). Text in quotation marks is the guide's; the rest is a paraphrase. Core Guidelines rule ids (for example SF.8, NL.10) are given; the Google and LLVM guides have section names, not rule ids.
- **"Not stated in the saved page":** a search of the saved copy of that guide found no rule on the point. It does not mean the project has no such convention elsewhere.
- **Reasons:** "Reason:" introduces the reason the guide itself gives. Where a cell has no reason, the guide gave none in the passage read.
- **Not covered:** classes, ownership, concurrency and the other areas these guides rule on; see the other subtopics under Related.

## Catalog

### C++ standard version and extensions

| Point | C++ Core Guidelines | Google C++ Style Guide | LLVM Coding Standards |
|---|---|---|---|
| Version targeted | "modern C++ (currently C++20 and C++17)" ✅[^cg] | Code "should target C++20, i.e., should not use C++23 features"; the targeted version "will advance (aggressively) over time" ✅[^google] | Unless otherwise documented, subprojects are written in standard C++17, limited to features available in the major toolchains supported as host compilers ✅[^llvm] |
| Compiler extensions | P.2: "Write in ISO Standard C++". Where extensions are necessary, localize their use. Reason: extensions often lack rigorously defined semantics, which hurts portability ✅[^cg] | "Do not use non-standard extensions." ✅[^google] | Code avoids "unnecessary vendor-specific extensions" ✅[^llvm] |

### Naming

| Point | C++ Core Guidelines | Google C++ Style Guide | LLVM Coding Standards |
|---|---|---|---|
| Overall style | NL.8: "Use a consistent naming style". NL.10: "Prefer underscore_style names", a default "to use only if you have a choice". Reason: it is the original C and C++ style and the one the standard library uses ✅[^cg] | The naming rules are called "pretty arbitrary", but consistency is held to matter more than individual preference: "the rules are the rules" ✅[^google] | "In general, names should be in camel case". Reason: inconsistent capitalization makes clients memorize an API or look up the exact spelling ✅[^llvm] |
| Types | NL.10's example: ISO Standard style, "but with upper case used for your own types and concepts" (`My_map`) ✅[^cg] | Start with a capital letter, a capital for each new word, no underscores: `MyExcitingClass` ✅[^google] | "should be nouns and start with an upper-case letter" (`TextFileReader`) ✅[^llvm] |
| Functions | No function-specific naming rule in the saved page; NL.8 and NL.10 apply | "Ordinarily, functions follow PascalCase" (`AddTableEntry()`); accessors and mutators "may be named like variables", in `snake_case` ✅[^google] | "should be verb phrases", camel case starting with a lowercase letter (`openFile()`) ✅[^llvm] |
| Variables | No variable-specific naming rule in the saved page; NL.8 and NL.10 apply | `snake_case`; data members of classes (not structs) also get a trailing underscore: `a_class_data_member_` ✅[^google] | "should be nouns", camel case starting with an upper-case letter (`Leader`, `Boats`) ✅[^llvm] |
| Constants | NL.9: "Use ALL_CAPS for macro names only", so a constant is not written in capitals. Reason: avoid confusing macros with names that obey scope and type rules ✅[^cg] | Variables declared `constexpr` or `const` whose value is fixed for the duration of the program are named with a leading "k" followed by mixed case (`kDaysInAWeek`); all such variables with static storage duration "should be named this way", and the convention "is optional for variables of other storage classes, e.g., automatic variables" ✅[^google] | Not stated in the saved page |
| Enumerators | Enum.5: "Don't use ALL_CAPS for enumerators". Reason: avoid clashes with macros ✅[^cg] | "should be named like constants, not like macros" (`kEnumName`, not `ENUM_NAME`). Reason: the macro-like style used until January 2009 caused name collisions between enum values and macros ✅[^google] | Enumerators "should start with an upper-case letter, just like types"; unless they sit in their own small namespace or inside a class, they "should have a prefix corresponding to the enum declaration name" (`VK_Argument`); enumerators that are just convenience constants are exempt from the prefix ✅[^llvm] |
| Macros | ES.32: "Use ALL_CAPS for all macro names". ES.33: "If you must use macros, give them unique names". Reason: macros do not obey scope rules ✅[^cg] | If absolutely needed, "named with all capitals and underscores, and with a project-specific prefix" (`MYPROJECT_ROUND`) ✅[^google] | Not stated in the saved page |

### Line length and indentation

| Point | C++ Core Guidelines | Google C++ Style Guide | LLVM Coding Standards |
|---|---|---|---|
| Line length | Not stated in the saved page | Each line "should be at most 80 characters long". Reason: the guide grants the rule is controversial, but much existing code follows it and consistency is important ✅[^google] | "Write your code to fit within 80 columns." Reason: developers can keep several files side by side on a modest display, and 80 is a standard many projects and editors already use ✅[^llvm] |
| Indentation and tabs | NL.4: "Maintain a consistent indentation style". Reason: readability and avoiding "silly mistakes". Enforcement: "Use a tool." ✅[^cg] | "Use only spaces, and indent 2 spaces at a time." Do not use tabs ✅[^google] | "In all cases, prefer spaces to tabs in source files." Reason: different editors expand tabs to different tab stops. The page says different preferred indentation levels are fine ✅[^llvm] |

### Header files

| Point | C++ Core Guidelines | Google C++ Style Guide | LLVM Coding Standards |
|---|---|---|---|
| Include guards | SF.8: "Use #include guards for all header files". Reason: avoid a file being included several times. Do not name the guard after the filename alone; add a differentiator such as the library or component name (`LIBRARY_FOOBAR_H`) ✅[^cg] | "All header files should have #define guards", named `<PROJECT>_<PATH>_<FILE>_H_`. Reason: basing the name on the full path in the source tree guarantees uniqueness ✅[^google] | The guard "should be the all-caps path that a user of this header would #include", with `_` in place of the path separator and extension marker (`LLVM_ANALYSIS_UTILS_LOCAL_H`) ✅[^llvm] |
| `#pragma once` | SF.8 note: a vendor extension that "is not standard and it is not portable"; the recommendation is to write in ISO C++ (P.2) ✅[^cg] | "Do not use #pragma once; instead use the standard Google include guards." (stated in the guide's Windows Code section) ✅[^google] | Not stated in the saved page |
| Include order | No ordering rule in the saved page. SF.12 covers the form only: "Prefer the quoted form of #include for files relative to the including file and the angle bracket form everywhere else" ✅[^cg] | Related header, C system headers, C++ standard library headers, other libraries' headers, your project's headers. Reason: with the related header first, a header that omits a needed include breaks the build for the people working on those files, not for other packages ✅[^google] | "We prefer" this order: main module header, local/private headers, LLVM project/subproject headers, system includes; each category sorted lexicographically by full path. Reason: including a header first in the `.cpp` file that implements it ensures it has no hidden dependencies ✅[^llvm] |
| Forward declarations | Not stated in the saved page | "Avoid using forward declarations where possible. Instead, include the headers you need." Also: "Do not use forward declarations of entities that your project does not own." Reasons listed: a forward declaration can hide a dependency, and swapping an include for one can silently change the meaning of code ✅[^google] | "#include as Little as Possible": do not include "unless you have to, especially in header files"; code using only a pointer or reference to a class does not need its header. Reason: `#include` hurts compile time ✅[^llvm] |

### Exceptions and RTTI

| Point | C++ Core Guidelines | Google C++ Style Guide | LLVM Coding Standards |
|---|---|---|---|
| Exceptions | E.2: "Throw an exception to signal that a function can't perform its assigned task". Reason: "To make error handling systematic, robust, and non-repetitive." ✅[^cg] | "We do not use C++ exceptions." Reason: the existing code is not exception-tolerant, so adopting exceptions costs more than in a new project; the guide calls its grounds practical, not "philosophical or moral" ✅[^google] | "LLVM does not use exceptions or RTTI". Reason: "In an effort to reduce code and executable size" ✅[^llvm] |
| When exceptions are unavailable | E.25: simulate RAII (resource acquisition is initialization: a resource is tied to an object's lifetime) for resource management. E.26: "consider failing fast". E.27: "use error codes systematically" ✅[^cg] | Named alternatives: error codes and assertions, which the guide does not believe "introduce a significant burden" ✅[^google] | Not stated in the saved page |
| RTTI | C.146: "Use dynamic_cast where class hierarchy navigation is unavoidable". Reason: `dynamic_cast` is checked at run time ✅[^cg] | "Avoid using run-time type information (RTTI)." It may be used freely in unit tests; "avoid it when possible in other code". Reason: needing an object's type at run time often indicates a flawed class hierarchy, and RTTI is prone to abuse ✅[^google] | No language RTTI (same rule and reason as for exceptions). LLVM instead uses "a hand-rolled form of RTTI" with templates like `isa<>`, `cast<>` and `dyn_cast<>`, which is opt-in per class ✅[^llvm] |

### `auto` and lambdas

| Point | C++ Core Guidelines | Google C++ Style Guide | LLVM Coding Standards |
|---|---|---|---|
| `auto` | ES.11: "Use auto to avoid redundant repetition of type names". Reason: "Simple repetition is tedious and error-prone." Exception: avoid `auto` for initializer lists and where you know exactly which type you want and an initializer might require conversion ✅[^cg] | "Use type deduction only if it makes the code clearer to readers who aren't familiar with the project, or if it makes the code safer." Not merely to avoid writing an explicit type. Reason: readers are not necessarily on your team, and spelled-out types often give them useful information ✅[^google] | "Use auto if and only if it makes the code more readable or easier to maintain." Not "almost always"; do use it where the type is already obvious, as with `cast<Foo>(...)` ✅[^llvm] |
| `auto` and copies | ES.11's example shows `auto` making a copy and `auto&` avoiding it ✅[^cg] | No rule on `auto` and copies in the saved page | "Use auto & for values and auto * for pointers unless you need to make a copy." Reason: the default behaviour of `auto` is a copy, which is expensive when careless, particularly in range-based `for` loops ✅[^llvm] |
| When to use a lambda | F.50: "Use a lambda when a function won't do (to capture local variables, or to write a local function)"; if either will work, prefer writing a function ✅[^cg] | "Use lambda expressions where appropriate." ✅[^google] | Format a multi-line lambda "like a block of code". Use generic lambdas (with `auto` parameters) where you would have used a template ✅[^llvm] |
| Captures | F.52: prefer capturing by reference in lambdas used locally. F.53: avoid capturing by reference in lambdas used non-locally (returned, stored on the heap, passed to another thread). F.52's reason: efficiency and correctness. F.53's reason: pointers and references to locals should not outlive their scope ✅[^cg] | "Prefer explicit captures when the lambda will escape the current scope." Use `[&]` only when the lambda's lifetime is obviously shorter than any potential captures ✅[^google] | Not stated in the saved page |
| `[=]` and `this` | F.54: when a lambda captures `this` or any class data member, "don't use [=] default capture". Reason: it looks like capture by value but captures data members by reference through `this` ✅[^cg] | Use `[=]` only to bind a few variables for a short lambda where the captured set is obvious at a glance and `this` is not captured implicitly ✅[^google] | Not stated in the saved page |

### Macros

| Point | C++ Core Guidelines | Google C++ Style Guide | LLVM Coding Standards |
|---|---|---|---|
| Defining macros | ES.30: "Don't use macros for program text manipulation". ES.31: "Don't use macros for constants or 'functions'". Reason: macros are a major source of bugs and do not obey the usual scope and type rules ✅[^cg] | "Avoid defining macros, especially in headers; prefer inline functions, enums, and const variables." Do not use macros to declare pieces of a C++ API. Reason: the code you see is not the code the compiler sees, and macros have global scope ✅[^google] | No general rule on defining macros in the saved page |

### Namespaces and `using` directives

| Point | C++ Core Guidelines | Google C++ Style Guide | LLVM Coding Standards |
|---|---|---|---|
| `using namespace` | SF.6: use the directive "for transition, for foundation libraries (such as std), or within a local scope (only)". Reason: it can lead to name clashes, so it should be used sparingly. A note adds that a `.cpp` file is a form of local scope ✅[^cg] | "Do not use using-directives (e.g., using namespace foo)." The example is labelled forbidden because it pollutes the namespace ✅[^google] | "we never use 'using namespace std;' in LLVM". Reason: explicit prefixes are clearer and more portable. A `.cpp` file that implements code in a namespace may use that namespace and its parents, "but should not use any others" ✅[^llvm] |
| In headers | SF.7: "Don't write using namespace at global scope in a header file". Reason: it removes the includer's ability to disambiguate and makes headers order-dependent ✅[^cg] | Covered by the ban above | A `using namespace` directive in a header "pollutes the namespace of any source file" that includes it ✅[^llvm] |
| Unnamed namespaces | SF.21: do not use one in a header. SF.22: "Use an unnamed (anonymous) namespace for all internal/non-exported entities" ✅[^cg] | Internal linkage (an unnamed namespace or `static`) is "encouraged" in `.cc` files for code that need not be referenced elsewhere. "Do not use internal linkage in .h files." ✅[^google] | "make anonymous namespaces as small as possible, and only use them for class declarations". Reason: they encourage indentation of their body and reduce locality of reference ✅[^llvm] |

### Comments

| Point | C++ Core Guidelines | Google C++ Style Guide | LLVM Coding Standards |
|---|---|---|---|
| What to write | NL.1: "Don't say in comments what can be clearly stated in code". Reason: compilers do not read comments, and comments are less precise and less consistently updated than code. NL.2: "State intent in comments" ✅[^cg] | Comments are "absolutely vital", but "the best code is self-documenting". Almost every function declaration should have a comment immediately before it saying what the function does and how to use it ✅[^google] | Write comments "as English prose", with proper capitalization and punctuation; "Aim to describe what the code is trying to do and why, not how it does it at a micro level" ✅[^llvm] |
| Syntax | Not stated in the saved page | "Use either the // or /* */ syntax, as long as you are consistent." ✅[^google] | "In general, prefer C++-style comments" (`//` for normal comments, `///` for doxygen documentation comments) ✅[^llvm] |
| File header | Not stated in the saved page | "Start each file with license boilerplate." ✅[^google] | "Every source file should have a header on it that describes the basic purpose of the file." ✅[^llvm] |

### Tool names the saved pages give for these guides

| Tool | What the saved page says |
|---|---|
| clang-tidy check groups | `cppcoreguidelines-`: "Checks related to C++ Core Guidelines"; `google-`: checks related to Google coding conventions; `llvm-`: checks related to the LLVM coding conventions ✅[^tidy] |
| clang-tidy check names in these areas | The check list includes `llvm-header-guard`, `llvm-include-order`, `llvm-qualified-auto`, `google-build-using-namespace`, `google-readability-todo`, `cppcoreguidelines-macro-usage`, `portability-avoid-pragma-once`, `readability-identifier-naming` and `modernize-use-auto` ✅[^tidy-list] |
| clang-format `BasedOnStyle` | Possible values include `LLVM` ("A style complying with the LLVM coding standards"), `Google` and `Chromium` ✅[^cf-opts] |
| `cpplint.py` | The Google guide says to use it to detect style errors and notes it has both false positives and false negatives ✅[^google] |

## Lookup notes
- **The guides differ in how binding they claim to be.** The Core Guidelines' naming and layout section calls its rules ones "you might use if you have no better ideas, but the real aim is consistency" ✅[^cg]. The LLVM page says no coding standard should be regarded as an absolute requirement, and its "golden rule" is to keep the style already used in the code you are extending or fixing ✅[^llvm]. Read an NL rule or an LLVM formatting rule as a default, not a ban.
- **Direct disagreement: exceptions.** The Core Guidelines say to throw (E.2) and call exceptions "the only complete and systematic way of handling non-local errors in C++" ✅[^cg]. Google and LLVM do not use them, for different stated reasons: existing code that is not exception-tolerant ✅[^google], and code and executable size ✅[^llvm]. The Google guide itself says that, on their face, the benefits of exceptions outweigh the costs, "especially in new projects" ✅[^google]. None of the saved pages picks a winner for other projects; see [error handling](../error-handling/index.md).
- **Direct disagreement: naming.** A variable is `snake_case` in the Google guide and starts with an upper-case letter in LLVM; a function is `PascalCase` in the Google guide and starts with a lowercase letter in LLVM; the Core Guidelines default is `underscore_style` throughout (rows above). The Core Guidelines and the Google guide both reserve all-capitals names for macros, not enumerators; the LLVM page states no macro naming rule (Naming table).
- **Direct disagreement: `using namespace std`.** The Core Guidelines allow the directive for foundation libraries "such as std" (SF.6) ✅[^cg]; LLVM never uses it ✅[^llvm]; the Google guide bans all using-directives ✅[^google].
- **Direct disagreement: system headers first or last.** The Google order puts C system and standard library headers before the project's own headers; the LLVM order puts system includes last (Header files table).
- **`auto`: same direction, different strength.** ES.11 says "use" ✅[^cg]; LLVM says "if and only if" it helps readability or maintenance ✅[^llvm]; the Google guide says "only if" it makes code clearer or safer ✅[^google].
- **Chromium is the Google guide plus listed exceptions.** Its page says it follows the Google C++ Style Guide "unless an exception is listed below" ✅[^chromium]. Exceptions that touch this catalog: Chromium targets C++23 while Google targets C++20 (as of 01/2026); it "prefers forward declarations to #includes where possible", unlike the Google guide, to reduce compile times and recompilation ✅[^chromium]. It keeps the Google stance on `#pragma once` (do not use it), with its own reason: it was historically not supported on all platforms and does not seem to outperform include guards ✅[^chromium]. Simple accessors "should generally be the only inline functions" and "should be named using snake_case()", and by policy clang-format's output "should always be accepted in code reviews" ✅[^chromium].
- **Check names are names only.** The clang-tidy list page gives each check's name, not what it tests. Do not infer that a check enforces a row above exactly; what each tool does is in [enforce-a-style-with-clang-format-and-clang-tidy.md](enforce-a-style-with-clang-format-and-clang-tidy.md).
- **"Not stated" is about the saved page.** For example, the LLVM page gives no general rule on defining macros, yet tells readers to use the `assert` macro "to its fullest" ✅[^llvm].

## Takeaways
- Cite a guide's rule with its own verb: "We do not use", "avoid", "prefer" and "if and only if" are not interchangeable, and the Core Guidelines' naming and layout rules are stated as defaults. [rule-candidate]
- Name the guide a project follows before applying a row: the three guides give opposite answers on exceptions, variable and function naming, `using namespace std` and where system headers go.
- A project that "follows Google style" may still differ on listed points, as Chromium does on the C++ version and forward declarations; read the project's own exception list.
- Where a guide states a reason tied to its own code base (exception-intolerant existing code, executable size), check whether that reason holds for your project before copying the rule.

## Verification status
- Verified: 100 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, living. Rank 1. Backs: Summary; Scope; Catalog, Core Guidelines column; Lookup notes. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Summary; Catalog, Google column and cpplint row; Lookup notes. [^google]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living. Rank 1. Backs: Summary; Catalog, LLVM column; Lookup notes. [^llvm]
- [Chromium C++ style guide](https://chromium.googlesource.com/chromium/src/+/main/styleguide/c++/c++.md) — The Chromium Authors, living. Rank 1. Backs: Lookup notes, Chromium. [^chromium]
- [Clang-Tidy](https://clang.llvm.org/extra/clang-tidy/) — LLVM Project, living. Rank 1. Backs: Catalog, check groups. [^tidy]
- [clang-tidy: Clang-Tidy Checks](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — LLVM Project, living. Rank 1. Backs: Catalog, check names. [^tidy-list]
- [Clang-Format Style Options](https://clang.llvm.org/docs/ClangFormatStyleOptions.html) — LLVM Project, living. Rank 1. Backs: Catalog, `BasedOnStyle`. [^cf-opts]
- `research/cpp/sources-2026-12-09/cache/` — the saved text of the pages above, as fetched on 2026-12-09.

## Related
- [Style guides subtopic](index.md) and [C++ best practices and style guides](../index.md).
- [what-style-guides-decide.md](what-style-guides-decide.md) — what each guide is for and who it binds.
- [enforce-a-style-with-clang-format-and-clang-tidy.md](enforce-a-style-with-clang-format-and-clang-tidy.md) — applying a style with tools.
- [Error handling](../error-handling/index.md) — exceptions, error codes and `noexcept` in depth.
- [Functions and classes](../functions-and-classes/index.md) — lambdas and class design rules beyond style.
- [Templates and performance](../templates-and-performance/index.md) — `auto`, templates and copies.
