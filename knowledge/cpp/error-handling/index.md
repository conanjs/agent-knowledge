---
schema: topic-index/v1
kind: subtopic
topic: cpp/error-handling
last-updated: 2026-12-09
---

# Error handling

Reporting and handling errors in C++: exceptions versus error codes, noexcept, optional and expected, assertions, and why some guides ban exceptions.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [error-handling-deep-dive.md](error-handling-deep-dive.md) | deep-dive | Judged deep dive: exceptions, noexcept, the exception-safety guarantees, std::expected, std::optional, error codes, assertions and C++26 contracts, with where the Core Guidelines, Google and LLVM disagree | verified |
| [error-reporting-models-and-exception-safety.md](error-reporting-models-and-exception-safety.md) | concept | Why guides split on exceptions versus error values: Core Guidelines E rules, Google and LLVM bans with their own reasons, the isocpp FAQ case, exception-safety guarantees, what noexcept means, three misconceptions. | verified |
| [error-handling-rules.md](error-handling-rules.md) | reference | Rule catalog: every Core Guidelines E rule plus I.10, F.6, C.36, C.37, C.44, C.66, the Google and LLVM exception, noexcept, assert and Error rules, each with strength, stated reason and proposed check. | verified |
| [choose-how-a-function-reports-failure.md](choose-how-a-function-reports-failure.md) | how-to | Decision steps for reporting failure: exceptions or not per project, assert bugs, throw purpose-designed types with RAII and noexcept, or return checked errors (LLVM Error/Expected); constructors and destructors. | verified |

## References
- `../../../frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.

## Related
- [C++ best practices and style guides](../index.md)
