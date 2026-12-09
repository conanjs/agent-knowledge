---
schema: deep-dive/v1
topic: cpp/style-guides
status: verified
last-verified: 2026-12-09
applies-to: ["C++ Core Guidelines (living; targets C++20 and C++17)", "Google C++ Style Guide (living; targets C++20)", "LLVM Coding Standards (living, last updated 2026-12-09; C++17)", "Chromium C++ style guide (main branch; C++23)", "Mozilla C++ coding style (Firefox Source Docs, living)", "clang-format and clang-tidy documentation from the LLVM main branch (Extra Clang Tools 24.0.0git)", "GCC online manual, Warning Options (current)", "Clang Compiler User's Manual (main branch)", "all read 2026-12-09"]
last-updated: 2026-12-09
synthesized-into: []
tags: [cpp, style-guide, cpp-core-guidelines, google-cpp-style-guide, llvm-coding-standards, chromium, mozilla, naming, formatting, includes, exceptions, rtti, auto, macros, namespaces, clang-format, clang-tidy, compiler-warnings]
ranked-sources: true
---

# C++ style guides compared: what the Core Guidelines, Google and LLVM decide, and how a style is enforced

## Summary
**TL;DR:** The three main public C++ guides are not the same kind of document. The C++ Core Guidelines emphasize static type safety and resource safety, and are meant mainly as targets for tools ✅[^cg]. Google's guide calls its conventions "Style", and says that term is a misnomer because they cover far more than formatting ✅[^google]. The guides disagree on naming, braces, include order, exceptions, RTTI (run-time type information), `auto` and namespaces, and each one gives its own reason (§5). clang-format, clang-tidy and compiler warning flags enforce the parts a tool can check (§3).

**Use this when:** you are choosing a C++ style for a project or adopting one of these guides; you need to know why a rule exists in one guide and not in another; or you are setting up clang-format, clang-tidy and warning flags.

**Depth:** each guide's goals and its decisions on naming, formatting and line length, headers and include order, the C++ standard it targets, exceptions, RTTI, `auto`, lambdas, macros, namespaces and `using`, and comments, with the modal verb and stated reason kept. Chromium and Mozilla appear only where they depart from Google. The doc also covers how clang-format picks a style, how clang-tidy is configured and run, which warning flags matter, and seven misconceptions. Claims about tool and compiler behaviour rest on the saved official documentation: no code was run, because the research harness has no C++ runtime.

## 1. Mental model

### The problem
A C++ project needs one set of conventions so that its code reads the same everywhere. Several public guides offer one, and they disagree. Reading one guide's rule without knowing what kind of document it comes from leads to wrong conclusions, such as "Google bans exceptions, so exceptions are bad".

### The thesis: two kinds of document
- **Guidelines on safety and design.** The C++ Core Guidelines are "a set of core guidelines for modern C++ (currently C++20 and C++17)", and their aim is "to help C++ programmers to write simpler, more efficient, more maintainable code" ✅[^cg]. Their naming and layout rules are a side section (§2.1).
- **Project style guides.** The LLVM Coding Standards describe "coding standards that are used in the LLVM project". The document states that no coding standards "should be regarded as absolute requirements to be followed in all instances", but adds that they are particularly important for large-scale, library-based code bases like LLVM ✅[^llvm]. Google's guide is written for Google's code base in the same way (§6.3).
- **Derived project guides.** Chromium follows the Google C++ Style Guide "unless an exception is listed below" ✅[^chromium]. Mozilla adopts only some of Google's rules (§6.3).

### Analogy
The Core Guidelines are like a building safety code: they say which constructions fail and why, and inspectors can check many of the rules. A project style guide is a household's own rules: they keep the house consistent for the people who live in it, and they change when the household does. clang-format is the cleaner who puts every object back in its agreed place. clang-tidy is the inspector with a checklist that covers only part of the code.

Example: Google's guide does not use exceptions and gives a reason about its own existing code, while the Core Guidelines tell you to throw an exception when a function cannot do its task (both in §5.5). These are not two opinions about the same project: each is a decision for a different kind of reader.

### Scope
This doc compares the guides. Their detailed design rules belong to the other C++ subtopics, which have their own runs: ownership and RAII (`../resource-management/`), class and function design (`../functions-and-classes/`), the full exceptions debate (`../error-handling/`), undefined behaviour, sanitizers and hardening (`../undefined-behavior-and-safety/`), threads (`../concurrency/`), and templates and performance (`../templates-and-performance/`). Not covered: MISRA C++ and AUTOSAR (paywalled), build systems, and private company styles.

## 2. Concept architecture

### 2.1 The C++ Core Guidelines: rules, sections, profiles
- **Rule.** Each rule (also called a guideline or suggestion) can have several parts: the rule itself, a rule reference number whose letter prefix names a major section (C.7 is the 7th rule related to classes), Reasons, Examples, Alternatives, Exceptions and Enforcement, the last being "ideas about how the rule might be checked 'mechanically'" ✅[^cg].
- **Profile.** Where appropriate, a rule is labelled in its Enforcement section with the name of a group of related rules, called a "profile". The first profiles are type, bounds and lifetime ✅[^cg].
- **Sections.** Major sections hold the design rules: P (philosophy), C (classes), R (resources), ES (expressions and statements), E (error handling), SF (source files) and others. NL (naming and layout) is not one of them: it is listed among the supporting sections (§6.4).

### 2.2 Google and LLVM: goals, then rules
- Google states the goals its rules serve. Among them: "Style rules should pull their weight" (a rule's benefit "must be large enough to justify asking all of our engineers to remember it"), "Optimize for the reader, not the writer", and "Be consistent with existing code". It closes with "The coding conventions described above are mandatory", although they "sometimes have exceptions" ✅[^google].
- LLVM treats formatting as the least fixed part. Mechanical formatting, whitespace and other "microscopic details" are "not fixed standards". The golden rule is that when you extend, enhance or fix existing code, you use the style that code already uses ✅[^llvm].

### 2.3 The tools and how they map to the guides
- **clang-format** is a formatter. Its `BasedOnStyle` option takes predefined styles: LLVM, Google, Chromium, Mozilla, WebKit, Microsoft and GNU. The docs describe each as "a style complying with" that project's guide or coding standards ✅[^cfopts].
- **clang-tidy** is a linter whose checks fall into "groups of checks" by name prefix. `cppcoreguidelines-` holds "Checks related to C++ Core Guidelines", `google-` "Google coding conventions" and `llvm-` "the LLVM coding conventions". `modernize-` checks advocate modern constructs, where "modern" currently means "C++11". `readability-` checks target readability issues "that don't relate to any particular coding style" ✅[^tidy].
- **Compiler warnings** come from the compiler's own flags, not from clang-tidy (§3.3).

## 3. How it works

### 3.1 How clang-format picks a style
1. `--style` takes a preset (LLVM, GNU, Google, Chromium, Microsoft, Mozilla, WebKit), `file`, or `file:<format_file_path>`. `file` loads the style from a `.clang-format` file in one of the source file's parent directories and falls back to `--fallback-style` if none is found. `--style=file` is the default ✅[^cf].
2. `--fallback-style` defaults to `LLVM`, and `-fallback-style=none` skips formatting ✅[^cf]. So a file with no `.clang-format` above it is formatted in LLVM style unless you say otherwise.
3. Inside the file, `BasedOnStyle` supplies every option the configuration does not set. `BasedOnStyle: InheritParentConfig` takes the parent directory's `.clang-format` and applies the current file's changes on top ✅[^cfopts].
4. Code between `// clang-format off` and `// clang-format on` (or the `/* */` forms) is not formatted ✅[^cfopts].

### 3.2 Formatting only what a change touched
The `git clang-format` script formats "just the lines touched in git commits" ✅[^cf]. `clang-format-diff.py` reads a unified diff and reformats the changed lines. The documented git usage is `git diff -U0 --no-color --relative HEAD^ | clang-format-diff.py -p1 -i` ✅[^cf]. Both fit LLVM's rule against large reformatting patches (§6.6).

### 3.3 How clang-tidy runs
1. **Compile commands.** `-p <build-path>` names a directory that holds `compile_commands.json`; CMake writes it with `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON`. Without `-p`, clang-tidy searches for the file through all parent paths of the first input file ✅[^tidy].
2. **Choosing checks.** `-checks=` takes a comma-separated list of positive and negative (`-`-prefixed) globs. Positive globs add checks and negative globs remove them ✅[^tidy].
3. **Configuration file.** For each source file, clang-tidy reads a YAML `.clang-tidy` from the closest parent directory. When an option also exists on the command line, the command line takes precedence. The `--checks` value is appended to the file's `Checks` option ✅[^tidy].
4. **Suppressing a finding.** `NOLINT` applies only to the line it is on, not to a function or block; `NOLINTNEXTLINE` covers the next line, and `NOLINTBEGIN` / `NOLINTEND` cover all lines between the two comments ✅[^tidy].
5. **Failing a build.** `-checks=` does not change compilation arguments, so it cannot turn on Clang warnings the build does not already enable. `-warnings-as-errors=` upgrades warnings from the selected checks to errors, "but it does not enable any checks itself" ✅[^tidy].

### 3.4 How compiler warnings become errors
- In GCC, `-Werror` turns all warnings into errors. `-Werror=foo` turns one warning into an error and implies `-Wfoo`, while `-Wno-error=foo` implies nothing ✅[^gcc].
- LLVM's section "Treat Compiler Warnings Like Errors" says warnings "are often useful and help improve the code", and the ones that are not useful can often be suppressed with a small code change. Its example adds parentheses around an assignment in an `if` condition ✅[^llvm]. The section asks for clean code; it names no compiler flag.

## 4. Worked examples

These come from the tools' own docs. They were not run.

### 4.1 Start a `.clang-format` from a predefined style
Input:

```sh
clang-format -style=llvm -dump-config > .clang-format
```

Result, as the Style Options page states it: "a valid .clang-format file containing all configuration options of a certain predefined style", here LLVM ✅[^cfopts]. You then edit the options you want to change.

### 4.2 A multi-language `.clang-format`
Input, from the Style Options page. Result, as the file's own comments state it: C++ code gets the LLVM defaults with 4 columns of indentation and pointers forced to the type, and JavaScript gets a 100-column limit ✅[^cfopts].

```yaml
---
# We'll use defaults from the LLVM style, but with 4 columns indentation.
BasedOnStyle: LLVM
IndentWidth: 4
---
Language: Cpp
# Force pointers to the type for C++.
DerivePointerAlignment: false
PointerAlignment: Left
---
Language: JavaScript
# Use 100 columns for JS.
ColumnLimit: 100
```

### 4.3 Choose clang-tidy checks with globs
Input ✅[^tidy]:

```sh
clang-tidy test.cpp -checks=-*,clang-analyzer-*,-clang-analyzer-cplusplus*
```

Effect, as the docs state it: `-*` disables all default checks, then all `clang-analyzer-*` checks are enabled except the `clang-analyzer-cplusplus*` ones.

### 4.4 Silence checks with `NOLINT`
Input lines and their effect, from the clang-tidy docs ✅[^tidy]:

| Input | Effect |
|---|---|
| `Foo(double param); // NOLINT(google-explicit-constructor, google-runtime-int)` | silences only those two checks, on this line |
| `Foo(bool param); // NOLINT(google*)` | silences all checks from the `google` module, on this line |
| `int array[10]; // NOLINT(*-avoid-c-arrays)` | silences all checks ending with `-avoid-c-arrays`, on this line |

The scope rules are in §3.3.

## 5. Reference & invariants

Each cell keeps the guide's modal verb. "—" means the saved guide states no rule on the point.

### 5.1 Standard targeted

| Guide | Decision |
|---|---|
| Google | "Currently, code should target C++20, i.e., should not use C++23 features", and "Do not use non-standard extensions" ✅[^google] |
| LLVM | "Unless otherwise documented, LLVM subprojects are written using standard C++17 code and avoid unnecessary vendor-specific extensions" ✅[^llvm] |
| Core Guidelines | P.2 enforcement: "Use an up-to-date C++ compiler (currently C++20 or C++17) with a set of options that do not accept extensions" ✅[^cg] |
| Chromium | "Chromium style targets C++23, whereas Google style targets C++20 (as of 01/2026)", and some features of supported versions remain forbidden ✅[^chromium] |

### 5.2 Naming

| Guide | Decision and stated reason |
|---|---|
| Google | Type names start with a capital letter and capitalize each new word, with no underscores (`MyExcitingClass`). Variables, parameters and data members are `snake_case`, and data members of classes (not structs) add a trailing underscore. Functions ordinarily follow PascalCase (`AddTableEntry()`). Constants fixed for the program's duration take a leading "k" (`kDaysInAWeek`). Enumerators "should be named like constants, not like macros" (`kEnumName`). Macros, if absolutely needed, "should be named with all capitals and underscores, and with a project-specific prefix". C++ files should have a `.cc` extension and headers a `.h` extension. Reason: the style of a name "immediately informs us what sort of thing the named entity is", and although the rules are "pretty arbitrary", "the rules are the rules" ✅[^google] |
| LLVM | "In general, names should be in camel case". Type names should be nouns and start with an upper-case letter (`TextFileReader`). Variable names should be nouns, in camel case, starting with an upper-case letter (`Leader`). Function names should be verb phrases, in camel case, starting with a lower-case letter (`openFile()`). Enumerators should start with an upper-case letter and, unless they are defined in their own small namespace or inside a class, should have a prefix corresponding to the enum's name (`VK_Argument`); enumerators that are just convenience constants are exempt from the prefix ✅[^llvm] |
| Core Guidelines | NL.10 "Prefer `underscore_style` names", because underscores are "the original C and C++ style and used in the C++ Standard Library"; it is "a default to use only if you have a choice". NL.17 notes: capitalize the names of your user-defined types, and do not capitalize function names. Enum.5: do not use ALL_CAPS for enumerators, to "avoid clashes with macros". ES.32: use ALL_CAPS for all macro names. NL.27: use `.cpp` for code files and `.h` for interface files, but if your project uses something else, follow that ✅[^cg] |

### 5.3 Formatting: line length, indentation, braces

| Guide | Decision and stated reason |
|---|---|
| Google | Each line "should be at most 80 characters long"; the guide calls the rule controversial but keeps it because so much existing code adheres to it. "Use only spaces, and indent 2 spaces at a time." A function's opening brace is always at the end of the last line of the declaration. Controlled statements go inside braces, but "for historical reasons" the guide allows, and discourages, omitting them when the whole statement fits on one or two lines ✅[^google] |
| LLVM | "Write your code to fit within 80 columns", so that developers can have several files side by side on a modest display. "In all cases, prefer spaces to tabs", because editors expand tabs to different tab stops. To "reduce unnecessary line noise", omit braces when the body of an `if`, `else` or loop is a single simple statement that is not preceded by a comment, and any `else` clause meets the same criteria; use braces in all other cases, including multi-statement bodies and an `if` that ends with a nested `if` lacking an `else` ✅[^llvm] |
| Core Guidelines | NL.4 "Maintain a consistent indentation style", for readability and to avoid "silly mistakes". NL.17 notes: use separate lines for each statement, the branches of an `if` and the body of a `for`; the `{` for a class or struct is not on a separate line, but the `{` for a function is ✅[^cg] |

### 5.4 Headers and include order

| Guide | Decision and stated reason |
|---|---|
| Google | Headers should be self-contained (compile on their own) and end in `.h`. All headers should have `#define` guards named `<PROJECT>_<PATH>_<FILE>_H_`. Include order: related header, C system headers, C++ standard library headers, other libraries' headers, your project's headers. Reason for the order: if the related header omits a necessary include, the build of its own `.cc` breaks first, "for the people working on these files, not for innocent people in other packages". Avoid forward declarations where possible and include the headers you need; never forward-declare entities your project does not own ✅[^google] |
| LLVM | Headers should be self-contained and end in `.h`. The guard should be the all-caps path a user would `#include`, with `_` for separators (`LLVM_ANALYSIS_UTILS_LOCAL_H`). LLVM prefers this include order: main module header, local/private headers, LLVM project and subproject headers, system includes, and each category should be sorted lexicographically by the full path. Reason: including the main module header first ensures it has no hidden dependencies ✅[^llvm] |
| Core Guidelines | SF.8 use `#include` guards for all header files, named with a differentiator such as the library or component and not just the file name. `#pragma once` "is not standard and it is not portable"; the recommendation is to write ISO C++. SF.11 headers should be self-contained. SF.12 prefer the quoted form of `#include` for files relative to the including file, and angle brackets everywhere else ✅[^cg] |
| Chromium | "Unlike the Google style guide, Chromium style prefers forward declarations to #includes where possible", to reduce compile times and the number of files recompiled when a header changes ✅[^chromium] |

### 5.5 Language features

| Feature | Google | LLVM | Core Guidelines |
|---|---|---|---|
| Exceptions and RTTI | "We do not use C++ exceptions." The guide says that on their face the benefits outweigh the costs, "especially in new projects", but most existing C++ code at Google "is not prepared to deal with exceptions". RTTI: "You may use it freely in unit tests, but avoid it when possible in other code" ✅[^google] | "In an effort to reduce code and executable size, LLVM does not use exceptions or RTTI". It uses a hand-rolled, opt-in form of RTTI (`isa<>`, `cast<>`, `dyn_cast<>`) ✅[^llvm] | E.2 "Throw an exception to signal that a function can't perform its assigned task", to make error handling "systematic, robust, and non-repetitive". C.146 "Use `dynamic_cast` where class hierarchy navigation is unavoidable", because it is checked at run time ✅[^cg] |
| `auto` and lambdas | "Use type deduction only if it makes the code clearer to readers who aren't familiar with the project, or if it makes the code safer", not merely to avoid writing a type. "Prefer explicit captures when the lambda will escape the current scope", because captures can cause dangling-pointer bugs ✅[^google] | "Use `auto` if and only if it makes the code more readable or easier to maintain": not "almost always", but yes where the type is obvious, as with `cast<Foo>(...)`. Use generic lambdas "where you would have used a template" ✅[^llvm] | ES.11 "Use `auto` to avoid redundant repetition of type names", because repetition is tedious and error-prone. F.53 avoid capturing by reference in lambdas used non-locally, because references to locals should not outlive their scope ✅[^cg] |
| Macros | "Avoid defining macros, especially in headers; prefer inline functions, enums, and `const` variables." Reason: "the code you see is not the same as the code the compiler sees", and macros have global scope ✅[^google] | — | ES.30 and ES.31: do not use macros for program text manipulation, constants or functions. Reasons: macros are "a major source of bugs", do not obey scope and type rules, and show the reader something different from what the compiler sees ✅[^cg] |
| Namespaces and `using` | "Do not use using-directives (e.g., `using namespace foo`). Do not use inline namespaces." File-local definitions in a `.cc` get internal linkage through an unnamed namespace or `static`, never in `.h` files ✅[^google] | LLVM never uses `using namespace std;`, because standard library implementations and future standards add symbols to `std`. A `.cpp` file that implements code in a namespace may use that namespace (and its parents'), but should not use any others. Make anonymous namespaces as small as possible, and only use them for class declarations ✅[^llvm] | SF.6 use `using namespace` directives only for transition, for foundation libraries such as `std`, or within a local scope. SF.7 do not write `using namespace` at global scope in a header. SF.22 use an unnamed namespace for all internal entities ✅[^cg] |

### 5.6 Comments

| Guide | Decision and stated reason |
|---|---|
| Google | "Use either the `//` or `/* */` syntax, as long as you are consistent", although `//` is much more common. Almost every function declaration should have a comment immediately before it that describes what the function does and how to use it ✅[^google] |
| LLVM | "In general, prefer C++-style comments (`//` for normal comments, `///` for doxygen documentation comments)". Methods and global functions should be documented: what they do and their edge cases ✅[^llvm] |
| Core Guidelines | NL.1 "Don't say in comments what can be clearly stated in code", because compilers do not read comments and comments are less precise and less consistently updated than code. NL.2 state intent in comments ✅[^cg] |

### 5.7 Tool options to know

| Option | Value and effect |
|---|---|
| clang-format `ColumnLimit` | The column limit. `0` means no limit, in which case clang-format respects the input's line breaks within statements unless they contradict other rules ✅[^cfopts] |
| clang-format includes | `SortIncludes` controls if and how `#include`s are sorted (`Enabled: false` replaces the deprecated `Never`). With `IncludeBlocks: Regroup`, the blocks are merged, sorted as one, then split by `IncludeCategories` priority. `IncludeCategories` regular expressions assign a category: no match gets `INT_MAX`, and a source file's main header gets category 0 ✅[^cfopts] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "a style guide is only formatting"
- **Wrong:** Google says the term Style "is a bit of a misnomer, since these conventions cover far more than just source file formatting" ✅[^google]. §5.5 shows what else the guides decide: exceptions, RTTI, `auto`, macros and namespaces.
- **Harm:** the Core Guidelines say that "a program that uses a rule is less error-prone and more maintainable than one that does not" ✅[^cg]. A team that adopts only the formatting part keeps the formatting and gives up that gain.
- **Instead:** adopt a guide's language-feature and header rules as well, and let clang-format handle the layout.

### 6.2 Misconception: "one guide is *the* standard C++ style"
- **Wrong:** the Core Guidelines say they are "not meant to define a single 'one true C++' language" ✅[^cg]. LLVM says no coding standards should be regarded as absolute requirements in all instances (§1).
- **Harm:** the Core Guidelines note that "most real-world projects include code from many sources, so standardizing on a single style for all code is often impossible" ✅[^cg]. Forcing one style on imported code means rewriting code you do not own.
- **Instead:** NL.8 says to choose a "house style", but leave "imported" libraries with their original style ✅[^cg].

### 6.3 Misconception: "the Google guide suits every project"
- **Wrong:** Google's own reasons are tied to Google. Some rules exist because of its scale, "a codebase of 100+ million lines and thousands of engineers"; and its advice against exceptions rests on practical grounds, not philosophical ones: "Things would probably be different if we had to do it all over again from scratch" ✅[^google].
- **Evidence from another project:** Mozilla adopts parts of the Google style, "but not all of its rules"; "the plan is not to adopt all rules", and some rules are "explicitly unlikely to be adopted at any time" ✅[^mozilla].
- **Harm:** Google says that for a new project, the benefits of exceptions on their face outweigh the costs (§5.5). A new project that copies the exceptions ban takes on a decision made for a code base it does not have.
- **Instead:** read each rule's stated goal. Google wrote its goals section so that it is "clearer to everyone when a rule may be waived (some can be)" ✅[^google].

### 6.4 Misconception: "the Core Guidelines are a style guide like the others"
- **Wrong:** their emphasis is type and resource safety, and their main use is as targets for tools (Summary). Their naming and layout rules come with this note: "we present a set of rules that you might use if you have no better ideas, but the real aim is consistency, rather than any particular rule set" ✅[^cg]. They also expect "most large organizations, specific application areas, and even large projects" to need further rules ✅[^cg].
- **Harm:** a project that treats them as one style guide among several, to be swapped for another, swaps out the safety rules too.
- **Instead:** use the Core Guidelines for safety and design and a project guide for layout and naming; the two do not compete. The guidelines admit that a rule can do harm, by prohibiting something useful or by failing to prohibit something that enables a serious error, and say that if you cannot live with a rule, "object to it, ignore it, but don't water it down until it becomes meaningless" ✅[^cg].

### 6.5 Misconception: "enabling `cppcoreguidelines-*` enforces the Core Guidelines"
- **Wrong:** the guidelines say enforcement "might be done by code review, by static analysis, by compiler, or by run-time checks", and that their Enforcement sections are not limited to what anyone knows how to enforce: "some comments are mere wishes that might inspire some tool builder" ✅[^cg]. clang-tidy describes the group only as "Checks related to C++ Core Guidelines" (§2.3).
- **Example of the gap:** an LLVM issue reports that `cppcoreguidelines-virtual-class-destructor` claims to implement guideline C.35 but "only implements the first of the two enforcement rules"; its author calls the second rule "more opinionated" and suggests that, if it is added to that check, it be an opt-in option disabled by default ✅[^tidy-issue].
- **Harm:** code can pass the whole group while it breaks rules that no check covers.
- **Instead:** know which checks you rely on, and cover the remaining rules in code review.

### 6.6 Trade-off: reformat the whole code base, or only what you touch?
- **LLVM (Rank 1, governs):** the long-term goal is for all code to follow the conventions, but "we explicitly do not want patches that do large-scale reformatting of existing code". Renaming a class's methods is reasonable if you are about to change the class anyway, committed separately ✅[^llvm]. For TableGen files, reformatting only the lines you change avoids "unnecessary churn in the file history", needless recompilation, and harder rebases for forks ✅[^llvm].
- **The other side (Rank 4), and when it holds:** writing on Red Hat Developer, a contributor to the xsimd project reports that the project formatted its whole code base in a single commit. The author calls the approach debatable because it "does not interact well with later git blame calls", and note that `git blame --ignore-revs-file` can skip bulk reformatting commits ✅[^redhat]. The author adds that reformatting can break the build: clang-format may reorder includes, which can reveal hidden dependencies between headers ✅[^redhat]. This holds for a project adopting its first style that accepts those costs. It does not hold for LLVM's code base.
- **Instead, by default:** format only changed lines with `git clang-format` or `clang-format-diff.py` (§3.2).

### 6.7 Misconception: "`-Wall` turns on all warnings"
- **Wrong, and the harm:** GCC's manual says "some warning flags are not implied by `-Wall`". Some of them warn about constructions "which occasionally you might wish to check for", and `-Wall` does not enable them. Some are enabled by `-Wextra`, but "many of them must be enabled individually" ✅[^gcc].
- **Instead, and not the opposite extreme:** the Clang manual does not recommend `-Weverything`, which enables every diagnostic. It calls `-Wall -Wextra` "a better choice for most projects", because `-Weverything` makes compiler updates harder by exposing you to experimental diagnostics ✅[^clang-manual].

### 6.8 Trade-off: local consistency against the guide
All three project guides let local consistency win in existing code. Google says you "may diverge from the rules when dealing with code that does not conform to this style guide" ✅[^google]. Mozilla says to use "the prevailing style in a file or module" for existing code ✅[^mozilla]. Google also sets a limit: consistency "should not generally be used as a justification to do things in an old style without considering the benefits of the new style" ✅[^google]. In practice, follow the file you are in, but do not use consistency as the only argument for keeping an old style in new code.

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (eds.), living. Rank 1. Backs: Summary; §1 thesis; §2.1; §5.1–5.6 Core Guidelines rows; §6.1, §6.2, §6.4, §6.5. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Summary; §2.2; §5.1–5.6 Google rows; §6.1, §6.3, §6.8. [^google]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living (last updated 2026-12-09). Rank 1. Backs: §1 thesis; §2.2; §3.4; §5.1–5.6 LLVM rows; §6.6. [^llvm]
- [Chromium C++ style guide](https://chromium.googlesource.com/chromium/src/+/main/styleguide/c++/c++.md) — The Chromium Authors, living (main branch). Rank 1. Backs: §1 thesis; §5.1; §5.4. [^chromium]
- [C++ Coding style — Firefox Source Docs](https://firefox-source-docs.mozilla.org/code-quality/coding-style/coding_style_cpp.html) — Mozilla, living. Rank 1. Backs: §6.3, §6.8. [^mozilla]
- [ClangFormat](https://clang.llvm.org/docs/ClangFormat.html) — LLVM Project, living (main branch). Rank 1. Backs: §3.1, §3.2. [^cf]
- [Clang-Format Style Options](https://clang.llvm.org/docs/ClangFormatStyleOptions.html) — LLVM Project, living (main branch). Rank 1. Backs: §2.3; §3.1; §4.1, §4.2; §5.7. [^cfopts]
- [Clang-Tidy](https://clang.llvm.org/extra/clang-tidy/) — LLVM Project, living (Extra Clang Tools 24.0.0git). Rank 1. Backs: §2.3; §3.3; §4.3, §4.4; §5.7. [^tidy]
- [Warning Options (Using the GNU Compiler Collection)](https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html) — GNU Project, living. Rank 1. Backs: §3.4; §6.7. [^gcc]
- [Clang Compiler User's Manual](https://clang.llvm.org/docs/UsersManual.html) — LLVM Project, living (main branch). Rank 1. Backs: §6.7. [^clang-manual]
- [Enforce code consistency with clang-format](https://developers.redhat.com/articles/2022/02/25/enforce-code-consistency-clang-format) — Red Hat Developer, 2022. Rank 4. Backs: §6.6 (the other side). [^redhat]
- [[clang-tidy] Extend `cppcoreguidelines-virtual-class-destructor` or create a new check · Issue #184184](https://github.com/llvm/llvm-project/issues/184184) — llvm/llvm-project issue tracker, 2026. Rank 6. Backs: §6.5. [^tidy-issue]

## Related
- [C++ best practices and style guides](../index.md): the topic index and the six other subtopics this doc links instead of repeating.
- [Doc-comment standards across languages](../../code-documentation/doc-comments.md): doc comments in other languages; §5.6 gives the C++ guides' comment rules.
- [Performance problem classes: language runtimes](../../performance/code-review/problem-classes-language-runtimes.md): already cites clang-tidy `performance-` checks and Core Guidelines F.16.
- [Static analysis in Go](../../go/tooling/static-analysis-and-linters.md), [Go code style and naming](../../go/best-practices/code-style-and-naming.md), [Rust lints, formatting and CI](../../rust/best-practices/lints-formatting-and-ci.md), [Python idioms and style](../../python/best-practices/idioms-and-style.md): the same questions in other languages; PEP 8 also puts project consistency above the guide.
- [Review a change](../../software-roles/software-engineer/review-a-change.md): in Google's code review guide, the style guide is the authority on style.
