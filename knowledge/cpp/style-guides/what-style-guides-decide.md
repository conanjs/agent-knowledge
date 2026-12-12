---
schema: knowledge-doc/v1
type: concept
topic: cpp/style-guides
status: verified
applies-to: ["C++ Core Guidelines dated Jun 14, 2026", "Google C++ Style Guide targeting C++20, as read on 2026-12-09", "LLVM Coding Standards (C++17), as read on 2026-12-09", "Chromium C++ style guide targeting C++23, as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, style-guide, core-guidelines, google-style, llvm-coding-standards, chromium, naming, formatting, enforcement]
ranked-sources: true
---

# What C++ style guides decide

## Summary
**TL;DR:** The four public guides people cite most are different kinds of document. The C++ Core Guidelines are safety and design guidelines whose main intended use is to be targets for tools, and they say they are "less concerned" with naming and indentation ✅[^cg]. The Google C++ Style Guide describes the conventions that govern Google's own C++ code ✅[^google], the LLVM Coding Standards describe the standards used in the LLVM project ✅[^llvm], and Chromium follows the Google guide unless it lists an exception ✅[^chromium]. This doc groups what the guides decide into five kinds: naming, formatting, headers, allowed language features and comments (one example of each is in How it works, section 2).
**Use this when:** you are choosing or writing a C++ style for a project, someone says "just follow the standard C++ style", or you need to know how binding a guide says its own rules are before you cite one.
**Not this doc:** the rule-by-rule comparison of the guides → [style-guide-comparison.md](style-guide-comparison.md); setting up the tools → [enforce-a-style-with-clang-format-and-clang-tidy.md](enforce-a-style-with-clang-format-and-clang-tidy.md).

## Problem
"Style guide" is used for documents that do different jobs. One team reads it as "where the braces go", another as "which language features are banned", a third as "how to design a safe interface". When a project adopts a guide without knowing which job that guide was written for, three things go wrong:

- It copies rules whose stated reason is another organization's code base, not its own.
- It expects a design guideline to settle naming and layout, or a layout guide to make code safe.
- It argues about which guide is "the standard" one, when none of the guides claims that.

## Mental model
**Analogy:** a publisher's house style manual and a building code. The house style manual makes many authors read like one: spelling, layout, how to cite. It is right for that publisher and arbitrary elsewhere. The building code is about what must not fall down, and inspectors check it. The Google and LLVM documents are mostly house style manuals that also ban some constructions; the C++ Core Guidelines are mostly a building code that adds a short, optional chapter on house style.

**Artifact:** the same three declarations under two house styles. The names are the guides' own examples ✅[^google] ✅[^llvm]; the layout is illustrative, not run.

```cpp
// Google C++ Style Guide
class UrlTable;          // type: capital letter for each word, no underscores
void AddTableEntry();    // function: PascalCase
int a_local_variable;    // variable: snake_case

// LLVM Coding Standards
class TextFileReader;    // type: starts with an upper-case letter
bool openFile();         // function: camel case, starts with a lowercase letter
int Leader;              // variable: camel case, starts with an upper-case letter
```

Neither block is more correct C++. Each is one project's answer to the same question.

## How it works

### 1. What each document says it is

| Guide | What it says it is | Its stated aim | How binding it says it is |
|---|---|---|---|
| C++ Core Guidelines | "a set of guidelines for using C++ well", focused on relatively high-level issues such as interfaces, resource management, memory management and concurrency ✅[^cg] | To help developers adopt modern C++ (it names C++20 and C++17) and to achieve a more uniform style across code bases ✅[^cg]. The rules emphasize static type safety and resource safety ✅[^cg] | Ideals for new code and opportunities to exploit when working on older code; the rules are designed to allow gradual adoption ✅[^cg] |
| Google C++ Style Guide | A description "in detail" of the dos and don'ts of writing C++ code; "Style, also known as readability, is what we call the conventions that govern our C++ code" ✅[^google] | To manage the complexity of C++, keeping the code base manageable while still allowing coders to use language features productively ✅[^google] | "The coding conventions described above are mandatory", with listed exceptions ✅[^google]. Most open-source projects developed by Google conform to it ✅[^google] |
| LLVM Coding Standards | A description of "coding standards that are used in the LLVM project" ✅[^llvm] | "to increase the readability and maintainability of our common source base" ✅[^llvm] | No coding standards "should be regarded as absolute requirements to be followed in all instances"; its guidance on mechanical formatting and whitespace is "not fixed standards" ✅[^llvm] |
| Chromium C++ style guide | A list of exceptions: Chromium follows the Google C++ Style Guide unless an exception is listed ✅[^chromium] | Not stated separately. One listed difference: Chromium style targets C++23, whereas Google style targets C++20 (as of 01/2026) ✅[^chromium] | By policy, clang-format's formatting of code should always be accepted in code reviews ✅[^chromium] |

Two more facts place the Core Guidelines apart from the other three:

1. **Naming and layout are a suggestion section.** The section is titled "NL: Naming and layout suggestions". It presents "a set of rules that you might use if you have no better ideas, but the real aim is consistency, rather than any particular rule set", and calls the rules suggested defaults to follow unless you have reasons not to ✅[^cg].
2. **They expect other guides on top.** The Core Guidelines expect that most large organizations, specific application areas and even large projects will need further rules, and encourage such rules as addenda to the core guidelines ✅[^cg].

The Google guide lists eight goals that its rules serve: style rules should pull their weight; optimize for the reader, not the writer; be consistent with existing code; be consistent with the broader C++ community when appropriate; avoid surprising or dangerous constructs; avoid constructs that the average C++ programmer there would find tricky or hard to maintain; be mindful of scale; concede to optimization when necessary ✅[^google]. The LLVM standards put one rule above the rest, which they call the golden rule: when extending, enhancing or bug fixing already implemented code, use the style that is already being used, so that the source is uniform and easy to follow ✅[^llvm].

### 2. The five kinds of decision

One example per kind, each from a different part of the guides. The full side-by-side is in [style-guide-comparison.md](style-guide-comparison.md).

| Kind of decision | Example rule | Guide and strength | The guide's stated reason |
|---|---|---|---|
| Naming | Type names start with a capital letter and have a capital letter for each new word, with no underscores (`MyExcitingClass`) | Google, stated as fact ✅[^google] | The style of a name immediately tells the reader what sort of thing the entity is, without a search for its declaration ✅[^google] |
| Formatting | "Write your code to fit within 80 columns" | LLVM, imperative ✅[^llvm] | There must be some limit so that developers can have multiple files side by side in windows on a modest display; the guide calls the exact number somewhat arbitrary ✅[^llvm] |
| Headers | SF.8: use `#include` guards for all header files | Core Guidelines, imperative ✅[^cg] | To avoid files being `#include`d several times. Enforcement: flag `.h` files without `#include` guards ✅[^cg] |
| Allowed language features | "We do not use C++ exceptions" | Google, stated as fact ✅[^google] | Most existing C++ code at Google is not prepared to deal with exceptions, so adopting code that generates them is comparatively difficult ✅[^google] |
| Comments | Every source file should have a header that describes the basic purpose of the file | LLVM, "should" ✅[^llvm] | Comments are important for readability and maintainability ✅[^llvm] |

### 3. How each guide expects its rules to be enforced

1. **Core Guidelines: by tools first.** Each rule has an Enforcement section listing ideas for enforcement, which might be done by code review, by static analysis, by compiler, or by run-time checks ✅[^cg]. The authors prefer "mechanical" checking and static checking wherever possible, and suggest run-time checks only rarely, where no alternative exists ✅[^cg]. The Abstract offers, as one way of thinking about the guidelines, "a specification for tools that happens to be readable by humans" ✅[^cg].
2. **Not every rule is checkable.** Some rules can be completely enforced, but others are based on heuristics ✅[^cg]. In the naming and layout section, the Enforcement of NL.4 (maintain a consistent indentation style) is "Use a tool", and the Enforcement of NL.10 (prefer underscore_style names) is "Impossible" ✅[^cg].
3. **Rules are grouped and can be suppressed.** Related rules are labelled as "profiles"; the first ones are type, bounds and lifetime ✅[^cg]. Tools that implement the rules shall respect the attribute `[[gsl::suppress("tag")]]` to explicitly suppress a rule ✅[^cg].
4. **Google: a checker plus people.** The guide says to use `cpplint.py` to detect style errors, and adds that the tool is not perfect and has both false positives and false negatives ✅[^google]. For rules against tricky constructs, a waiver can be sought by asking the project leads when in doubt ✅[^google].
5. **Chromium: the formatter decides layout.** A checkout should give you clang-format to format C++ code automatically, and by policy its formatting should always be accepted in code reviews ✅[^chromium].
6. **LLVM: the surrounding code decides.** The golden rule above applies, and the project explicitly does not want patches that do large-scale reformatting of existing code ✅[^llvm].

Setting up a formatter and a checker is in [enforce-a-style-with-clang-format-and-clang-tidy.md](enforce-a-style-with-clang-format-and-clang-tidy.md).

## Worked example
One question put to each guide: a new function opens a file and can fail. What is it called, and may it throw an exception?

1. **Core Guidelines.** Name: NL.10 says to prefer underscore_style names, so `open_file`; the rule's note says it is a default to use only if you have a choice ✅[^cg]. Failure: E.2 says to throw an exception to signal that a function can't perform its assigned task, to make error handling systematic, robust and non-repetitive ✅[^cg].
2. **Google C++ Style Guide.** Name: functions ordinarily follow PascalCase; one of the guide's own examples is `OpenFileOrDie()` ✅[^google]. Failure: "We do not use C++ exceptions" ✅[^google].
3. **LLVM Coding Standards.** Name: function names should be verb phrases in camel case that start with a lowercase letter; the guide's own example is `openFile()` ✅[^llvm]. Failure: LLVM does not use exceptions or run-time type information (RTTI), in an effort to reduce code and executable size ✅[^llvm].
4. **Chromium.** The page lists no exception to the Google guide for ordinary function names or for C++ exceptions, and it follows the Google guide unless an exception is listed, so the Google answers apply ✅[^chromium].

Result: three names (`open_file`, `OpenFile...`, `openFile`) and two answers on exceptions, each with its own stated reason. The sources pick no winner. What they agree on is the step before the question: inside existing code, match what is there. LLVM states it as its golden rule ✅[^llvm]; the Google guide says you may diverge from its rules when dealing with code that does not conform to it, to stay consistent with the local conventions ✅[^google]; the note on NL.10 says that often you must follow an established style for consistency ✅[^cg].

## Edge cases

| Case | What happens | Why |
|---|---|---|
| Misconception: "a style guide is only formatting" | The guides cover far more: which language features are used, how headers are written, how failures are reported | The Google guide says the term Style "is a bit of a misnomer, since these conventions cover far more than just source file formatting" ✅[^google]. The LLVM page's sections include treating compiler warnings like errors and not using RTTI or exceptions ✅[^llvm] |
| Misconception: "one guide is the standard C++ style" | No guide claims it. Each describes one project's conventions, or offers defaults | The Core Guidelines say that standardizing on a single style for all code is often impossible, because most real-world projects include code from many sources ✅[^cg]. They also say they are not meant to define a single "one true C++" language, and they send readers to the ISO C++ standard for the final word on language definition issues ✅[^cg]. clang-format ships several predefined styles side by side, among them LLVM, Google, Chromium, Mozilla, WebKit, Microsoft and GNU ✅[^cf] |
| Misconception: "the Google guide suits every project" | Several of its rules are justified by Google's existing code and size, and the guide says so | It gives a code base of 100+ million lines and thousands of engineers as the reason to be mindful of scale ✅[^google]. On exceptions it says that, on their face, the benefits outweigh the costs, especially in new projects, and that "Things would probably be different if we had to do it all over again from scratch" ✅[^google]. It also says standard features are sometimes designed without that code base's needs in mind ✅[^google] |
| Misconception: "the Core Guidelines are a style guide like the others" | They do not fix a house style. A project that adopts them still has to choose naming and layout | The Abstract says "We are less concerned with low-level issues, such as naming conventions and indentation style" ✅[^cg]. NL.8 says to choose a "house style" but leave "imported" libraries with their original style ✅[^cg] |
| A guide derived from another guide | The derived guide still differs on real points | Chromium targets C++23 where Google targets C++20, and keeps the `_unittest.cc` file suffix although the Google guide deprecates it ✅[^chromium] |
| Part of one code base deviates from its own standard | Allowed, with a stated reason | LLVM notes that some code bases, for example libc++, have special reasons to deviate: its naming and other conventions are dictated by the C++ standard ✅[^llvm] |
| A convention newer than most of the code | The code base is not uniform, and stays so for a while | LLVM says its naming convention is not uniformly followed because it is relatively new; the long-term goal is for the entire code base to follow it, but not through large-scale reformatting patches ✅[^llvm] |

## Trade-offs

| Option | Gains | Costs |
|---|---|---|
| Fix one answer for an arbitrary choice (a name style, a line length) | Using one style consistently lets a team focus on other issues, and tools that format code only work properly when the code matches their expectations ✅[^google] | The Google guide warns that consistency should not generally be used as a justification to do things in an old style without considering the benefits of the new style ✅[^google] |
| Many rules | The Core Guidelines hold that the ideal is to use all rules, which gives the greatest benefits ✅[^cg] | People don't like to read lots of rules and can't remember many; enforcement of all rules is possible only for a small weak set of rules or for a specific user community ✅[^cg]. The Google guide's answer is that the benefit of a rule must be large enough to justify asking all of its engineers to remember it ✅[^google] |
| A subset of the rules | Meets a variety of needs ✅[^cg] | "arbitrary subsetting leads to chaos" ✅[^cg]; the Core Guidelines try to resolve this with tools and with named groups of related rules (profiles) |
| Ban a language feature | Google: new code fits existing code that is not exception-tolerant ✅[^google]. LLVM: smaller code and executable size ✅[^llvm] | The Google guide concedes that the benefits of exceptions outweigh the costs on their face, especially in new projects ✅[^google]. The Core Guidelines differ: among the things their rules emphasize is the systematic use of exceptions ✅[^cg] |

## Takeaways
- Before adopting a guide, read what it says it is for: the Core Guidelines Abstract and In.aims, the Google guide's Background and Goals, the LLVM Introduction. [rule-candidate]
- Cite a guide's rule as that project's rule with its stated reason and strength, not as "the C++ standard style". [rule-candidate]
- The Core Guidelines do not replace a house style: pair them with a naming and layout convention of your own or a borrowed one.
- Check a borrowed rule's reason against your own project: a reason such as "our existing code is not exception-tolerant" may not hold for new code.
- Inside existing code, match the local style first; all three main guides say so.
- This doc groups a style guide's decisions into five kinds (naming, formatting, headers, allowed features, comments); a guide that is silent on one of them leaves that decision to you.

## Verification status
- Verified: 79 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, living (dated Jun 14, 2026). Rank 1. Backs: Summary; How it works 1–3 (Abstract, In.aims, In.not, In.force, NL, SF.8, NL.4, NL.10); Worked example (NL.10, E.2); Edge cases (NL.8); Trade-offs. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Summary; Mental model; How it works 1–3 (Background, Goals of the Style Guide, Naming, Exceptions, cpplint, Exceptions to the Rules); Worked example; Edge cases; Trade-offs. [^google]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living. Rank 1. Backs: Summary; Mental model; How it works 1–3 (Introduction, Source Code Width, Commenting, naming); Worked example; Edge cases; Trade-offs. [^llvm]
- [Chromium C++ style guide](https://chromium.googlesource.com/chromium/src/+/main/styleguide/c++/c++.md) — The Chromium Authors, living. Rank 1. Backs: Summary; How it works 1 and 3; Worked example; Edge cases. [^chromium]
- [Clang-Format Style Options](https://clang.llvm.org/docs/ClangFormatStyleOptions.html) — LLVM Project, living. Rank 1. Backs: Edge cases, the predefined styles of `BasedOnStyle`. [^cf]
- `research/cpp/sources-2026-12-09/cache/` — the saved page texts the claims were checked against (local artifact, not a fact source).

## Related
- [style-guide-comparison.md](style-guide-comparison.md) — the rule-by-rule comparison of the guides.
- [enforce-a-style-with-clang-format-and-clang-tidy.md](enforce-a-style-with-clang-format-and-clang-tidy.md) — formatter and checker setup.
- [Style guides subtopic](index.md) and [C++ best practices and style guides](../index.md).
- [Error handling](../error-handling/index.md) — the exceptions question in full.
- [Resource management](../resource-management/index.md) and [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — the safety rules the Core Guidelines focus on.
