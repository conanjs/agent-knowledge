# Run report: C++ error handling deep dive (2026-12-09)

**Verdict:** PASS after one judge round, with no patch round. Overall 4.5 (citation integrity 5, rank compliance 5, factual grounding 4, Diataxis rigor 4). 80 of 80 claims checkable: 78 entailed, 2 overstated (both WARN), 0 unsupported or contradicted. The `quotes` check found both of the judge's quotes, and stage 1 passed.

- Doc: `doc.md` in this folder (`status: verified`, `last-verified: 2026-12-09`), promoted to `knowledge/cpp/error-handling/error-handling-deep-dive.md`.
- Verdict: `verdicts/round-1.json`. Plan: `plan.md`.

## Two WARNs left in the doc (a PASS freezes the claims)

- Section 3.3, contracts: what happens on a violation ("quick-enforce" ends the program, "enforce" and "observe" call the handler) holds only outside constant evaluation. The claim leaves that condition out.
- Section 5.4, `bugprone-exception-escape`: the claim does not say that functions declared `noexcept(false)` or `throw(exception)` are excluded from the check.
- Soft warning: sections 4.1 and 4.2 show idioms without real input and output.

## Tokens (the agents' own results)

| Agent | Tokens |
|---|---|
| Taxonomy worker | 83,526 |
| Ground-truth worker | 86,333 |
| Practitioner worker | 68,278 |
| Pitfall worker | 121,678 |
| Judge, round 1 | 163,560 |
| **Total** | **523,375** |

## Tier B sources, as the judge ranked them

- Seven cppreference pages (exceptions, noexcept_spec, expected, contracts, error, error/assert, language/throw): Rank 3 each.
- P1640R0 on open-std.org: Rank 2.

Rule proposals (none added; V decides): `en.cppreference.com/w/` at Rank 3 (one operator, but a wiki anyone can edit, so the "single publisher" condition is arguable). No rule for `open-std.org/.../wg21/docs/papers/`, because many authors publish papers there.

## Conflicts

One left open and marked ⚖️: whether error codes are a significant burden (Google "Exceptions" versus Core Guidelines E.27, both Rank 1). Settled by rank: the FAQ's "costs nothing" is about run time, and the libstdc++ and P1640R0 size figures govern any claim about size; on destructors, C.36 and C.37 govern over the FAQ's weaker rule; on `noexcept` over allocating code, F.6 governs; E.15 qualifies catch-by-reference.

## Left out to stay within 80 claims

- Core Guidelines E.1, E.4, E.7, E.8, E.12 to E.14, E.17, E.18, E.19, E.26, E.28, E.30, E.31, C.37 and C.44 as catalog rows, and the I.10 "performance is not a valid reason" note.
- The Google ban on `exception_ptr` and `nested_exception`; LLVM's `cantFail`, `ExitOnError` and `handleErrors`; `-fno-rtti`, Clang's own `-fno-exceptions` docs and the `hicpp-*` checks.
- Not covered at all: measured run-time cost of a throw (P1640R0 measures size only), MISRA C++, AUTOSAR, the ISO standard text, `std::optional` beyond its one-line definition.
