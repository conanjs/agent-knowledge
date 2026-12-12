---
schema: topic-index/v1
kind: subtopic
topic: cpp/functions-and-classes
last-updated: 2026-12-09
---

# Functions and classes

Designing functions and classes: parameter passing, return values, const, interfaces, constructors, inheritance, operator overloading.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [functions-and-classes-deep-dive.md](functions-and-classes-deep-dive.md) | deep-dive | Judged deep dive: parameter passing, return values, const, class invariants, virtual functions and destructors across the guides, with four conflicts settled by rank | verified |
| [interfaces-and-invariants.md](interfaces-and-invariants.md) | concept | What a signature and a class promise: explicit, precisely typed interfaces; class for an invariant, struct otherwise; constructors, explicit, const, inheritance, slicing; Core Guidelines, Google and LLVM compared. | verified |
| [function-and-class-rules.md](function-and-class-rules.md) | reference | Rule catalog for functions, classes, constructors, hierarchies, operators, const and enums: Core Guidelines ids, Google and LLVM rules, strength, reason, clang-tidy check, and where the guides disagree. | verified |
| [choose-how-to-pass-and-return-a-value.md](choose-how-to-pass-and-return-a-value.md) | how-to | Decision steps for one parameter or result: in, in-out, out, consume, forward (Core Guidelines F.15-F.21, F.42-F.49, F.60), Google's and Abseil's advice, the clang-tidy and GCC checks, two misconceptions. | verified |

## References
- `../../../frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.

## Related
- [C++ best practices and style guides](../index.md)
