---
schema: topic-index/v1
kind: subtopic
topic: cpp/style-guides
last-updated: 2026-12-09
---

# Style guides

What the main public C++ style guides decide (naming, formatting, headers, allowed features), where they differ and why, and how a style is enforced with clang-format and clang-tidy.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [style-guides-deep-dive.md](style-guides-deep-dive.md) | deep-dive | Judged deep dive: what the Core Guidelines, Google, LLVM, Chromium and Mozilla guides decide, where they differ, and how clang-format, clang-tidy and compiler warnings enforce a style | verified |
| [what-style-guides-decide.md](what-style-guides-decide.md) | concept | What kind of document the C++ Core Guidelines, Google, LLVM and Chromium guides each are, the five kinds of decision a style guide makes with one example each, and four common misconceptions. | verified |
| [style-guide-comparison.md](style-guide-comparison.md) | reference | Side-by-side tables of what the C++ Core Guidelines, Google and LLVM guides say on version, naming, layout, headers, exceptions, RTTI, auto, lambdas, macros, namespaces and comments, with reasons. | verified |
| [enforce-a-style-with-clang-format-and-clang-tidy.md](enforce-a-style-with-clang-format-and-clang-tidy.md) | how-to | How-to: pick a BasedOnStyle, write .clang-format and .clang-tidy, check with --dry-run --Werror, choose check groups, NOLINT and clang-format off, confirm the config with --dump-config, documented pitfalls. | verified |

## References
- `../../../frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.

## Related
- [C++ best practices and style guides](../index.md)
