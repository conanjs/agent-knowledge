# Plan: designing C++ functions and classes

Run: `research/cpp/functions-and-classes-2026-12-09` · written 2026-12-09 · status: **awaiting V's approval**

## Question

How should C++ functions and classes be designed, according to the C++ Core Guidelines (sections I, F, C, Con, Enum), the Google C++ Style Guide and the LLVM Coding Standards? For each rule: what the guide states, with its rule id (where it has one), its modal verb and its stated reason; where the guides disagree; what tool enforces the rule; and which common beliefs about it are wrong.

The deep dive will later be synthesized into three typed docs: a concept (interfaces and invariants: what a function signature and a class promise), a reference (the rule catalog for parameters, classes and hierarchies, with which guide states each rule and what enforces it) and a how-to (choose how to pass and return a value).

## Sub-questions per profile

| Profile | What it must find |
|---|---|
| `taxonomy` | The exact terms and rule ids the guides use for this area, so later workers search for the right words: the Core Guidelines' section names and rule ids in I, F, C, Con and Enum (for example the parameter kinds "in", "in-out", "out", "forward" and "sink" as F names them; "invariant"; "concrete type", "class hierarchy", "slicing", "interface inheritance" versus "implementation inheritance"); the Google guide's section names (Inputs and Outputs, Implicit Conversions, Structs vs. Classes, Inheritance, Operator Overloading, Access Control) and its own words for them; the LLVM section names on the same points. Also the C++ standard each guide states it targets, for `applies-to`. |
| `ground-truth` | What each guide states, quoted: (1) parameter passing: in, in-out, out, forward and sink parameters, when to pass by value, by `const&`, by `&&`, and returning values rather than output parameters (multiple return values included); (2) interfaces (I): explicit, strongly typed, stating pre- and postconditions; (3) classes (C): `struct` versus `class` and invariants, constructors and `explicit`, member initializers and initialization order, class hierarchies, `virtual`, `override` and `final`, virtual (or protected non-virtual) destructors, slicing, inheritance versus composition, operator overloading; (4) `const` and `constexpr` on interfaces (Con); (5) enumerations (Enum: `enum class`, underlying type, `ALL_CAPS`); (6) the Google guide on inputs and outputs, implicit conversions, structs versus classes, inheritance, operator overloading and access control; (7) what the LLVM Coding Standards add on these points. Each fact with rule id, modal verb (MUST, SHOULD, may, "prefer", "avoid", "do not") and the reason the guide gives. Where two guides state different rules for the same choice, record both as a conflict. |
| `practitioner` | How the rules are applied and checked in practice: clang-tidy checks that enforce them (for example the `cppcoreguidelines-*`, `google-*`, `modernize-*`, `performance-*` and `misc-*` checks on pass-by-value, `explicit` constructors, `override`, slicing, virtual destructors, `const` parameters), compiler warnings that catch them (for example `-Wnon-virtual-dtor`, `-Wsuggest-override`), and Abseil Tips that apply them with concrete code (pass-by-value and copy elision, return values versus output parameters, `explicit` on multi-parameter constructors). Each with the exact check name, what it flags, and an example input and output from the page. |
| `pitfall` | The false beliefs and what each breaks: "pass everything by `const&`"; "getters and setters make a class encapsulated"; "inheritance is for code reuse"; "`const` is only documentation"; "output parameters are faster than return values". Also others the sources name (for example: a base class without a virtual destructor, slicing when a derived object is copied into a base, implicit single-argument constructors, members initialized in an order other than declaration order, overloaded operators with surprising meaning). For each: the belief, what is wrong with it, what holds instead, the harm as the source states it (what breaks, for whom, how badly), and what to do instead, from a source that says so. |

## Out of scope, and what the knowledge base already covers

Out of scope (their own runs under `research/cpp/`, per V's master plan `research/cpp/research-plan.md`):
- special member functions (rule of zero, three and five), smart pointers, ownership and move semantics in depth: `cpp/resource-management`. This run names a sink parameter and `&&` only as a parameter-passing choice;
- exceptions and `noexcept`: `cpp/error-handling`;
- templates, concepts and `constexpr` beyond its use on an interface: `cpp/templates-and-performance`;
- naming and formatting (including enumerator naming beyond what Enum states as a correctness rule): `cpp/style-guides`;
- the C++ language from the basics, and running code: the research harness has no C++ runtime, so no probe is run; claims about language behaviour rest on the saved sources and the doc says so.

Already in `knowledge/` (the doc links to these instead of repeating them; none of them covers C++):
- `knowledge/software-design/oop/encapsulation.md`: encapsulation as behaviour-owning models (relevant to the getters-and-setters misconception);
- `knowledge/software-design/oop/composition-over-inheritance.md`: composition over inheritance, language-neutral;
- `knowledge/software-design/oop/design-by-contract.md`: preconditions, postconditions and class invariants;
- `knowledge/software-design/oop/polymorphism.md`: kinds of polymorphism;
- `knowledge/software-design/design-principles/liskov-substitution.md`: substitutability of a derived type;
- `knowledge/software-design/design-principles/interface-segregation.md`: small interfaces;
- `knowledge/software-design/functional-modeling/immutability.md` and `types-as-rules.md`: immutability and types that make invalid states unrepresentable (TypeScript examples);
- `knowledge/cpp/index.md` and `knowledge/cpp/functions-and-classes/index.md`: the empty topic indexes this doc goes into.

Terms already used in `knowledge/` for the same things, which the doc keeps: "invariant", "precondition", "postcondition", "encapsulation", "composition over inheritance", "Liskov substitution".

## Settings

| Setting | Value |
|---|---|
| `topic:` | `cpp/functions-and-classes` |
| `MODE` | `full-verified` |
| `CAP` | 4 sources per profile |
| Probes | none (no C++ runtime in the harness) |

Seeds per profile (candidates from V's master plan, not yet fetched; workers confirm each URL and its rank). The Core Guidelines are one very large page: the first worker to need it saves it once, and every worker searches the saved text for its section and quotes exact lines; no worker reads it whole.

| Profile | Seeds |
|---|---|
| `taxonomy` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (section headings and rule ids of I, F, C, Con, Enum); https://google.github.io/styleguide/cppguide.html |
| `ground-truth` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (sections I, F, C, Con, Enum); https://google.github.io/styleguide/cppguide.html (Classes, Functions); https://llvm.org/docs/CodingStandards.html |
| `practitioner` | https://abseil.io/tips/ (tips on parameter passing, return values and `explicit`); https://clang.llvm.org/extra/clang-tidy/checks/list.html |
| `pitfall` | https://isocpp.org/wiki/faq (const-correctness, inheritance, operator overloading sections); https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (the rules' "Reason" and "Note" text); https://abseil.io/tips/ |

None of these hosts has a rule in `source-ranks.json`, so they are tier B and the judge ranks them; the report lists the judge's ranks and proposes rules, and adds none. A page that refuses `fetch-source.mjs` is not retried and no archived copy is used; it is listed in the report.

## Token estimate

| Part | Estimate |
|---|---|
| 4 workers at about 135k each (CAP 4) | about 540k |
| Judge, one round, up to 80 claims at about 2,600 per claim | about 210k |
| This orchestrator (plan, reading passages, writing, scripts) | about 150k to 250k |
| **Expected total (one judge round)** | **about 0.9M to 1.0M** |
| Worst case (two patch rounds, so three judge rounds) | about 1.4M |

This is in line with the master plan's per-run figure (about 0.8M to 1.03M).
