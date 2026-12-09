---
schema: topic-index/v1
kind: subtopic
topic: cpp/undefined-behavior-and-safety
last-updated: 2026-12-09
---

# Undefined behavior and safety

Undefined behaviour in C++ and what catches it: lifetime, bounds, integer and type errors; warnings, sanitizers and library hardening.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [undefined-behavior-and-safety-deep-dive.md](undefined-behavior-and-safety-deep-dive.md) | deep-dive | Judged deep dive: the standard's behaviour categories, erroneous behaviour, how optimizers use undefined behaviour, and the warnings, sanitizers, library hardening and CERT rules that catch it | verified |
| [what-undefined-behavior-is.md](what-undefined-behavior-is.md) | concept | What undefined behaviour is: the standard's categories (undefined, unspecified, implementation-defined, ill-formed), why compilers assume it never happens, the Core Guidelines profiles, and five misconceptions. | verified |
| [kinds-of-undefined-behavior-and-what-catches-them.md](kinds-of-undefined-behavior-and-what-catches-them.md) | reference | Eleven kinds of undefined behaviour, each with the Core Guidelines rule that prevents it and the exact sanitizer check, warning or hardening mode that detects it, plus each tool's stated cost and limits. | verified |
| [turn-on-warnings-sanitizers-and-hardening.md](turn-on-warnings-sanitizers-and-hardening.md) | how-to | Steps to switch on GCC warnings (-Wall, -Wextra, -Wpedantic, -Werror), Clang sanitizer test builds (ASan, UBSan, MSan) and libc++ or libstdc++ hardening, with verify, troubleshooting and rollback. | verified |

## References
- `../../../frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.

## Related
- [C++ best practices and style guides](../index.md)
