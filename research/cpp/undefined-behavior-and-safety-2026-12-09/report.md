# Run report: C++ undefined behaviour and safety deep dive (2026-12-09)

**Verdict:** PASS in round 2. Overall 4.25 (citation integrity 5, rank compliance 4, factual grounding 4, Diataxis rigor 4). All 80 claims could be checked against saved pages: 76 fully supported, 4 overstated.

- Doc: `doc.md` in this folder (`status: verified`, `last-verified: 2026-12-09`), promoted to `knowledge/cpp/undefined-behavior-and-safety/undefined-behavior-and-safety-deep-dive.md`.
- Verdicts: `verdicts/round-1.json`, `verdicts/round-2.json`. Plan: `plan.md`.

## Rounds

- Round 1: FAIL at 4.25 (5, 5, 3, 4). 70 claims fully supported, 10 overstated; one was critical ("C++26" cited to a draft page that names no version). Only what the judge named was patched.
- Round 2: PASS. Quote check: round 1 had one quote not found (the judge joined list items of [intro.compliance.general] into one line); round 2 had none missing.
- Source cap: 4 per worker. The plan's request for 5 for the tools worker was not granted, so clang-tidy checks are not covered.

## Warnings left from round 2 (a PASS freezes the claims)

- Annex F covers clauses [intro] to [cpp], the core language, not the library. The doc says "the standard's clauses".
- Section 3.2 says "the compiler removes the test"; cppreference only says the code "may be compiled as" that.
- The libc++ assertion-semantic override is "experimental" and not available in C++03; the doc omits both.
- Misconception 2 refutes "only if the path runs" less strongly than the doc claims.
- P2795R5 notes that an erroneous `bool` value may not be a valid `bool`, so cppreference's `bool` example can still be undefined behaviour in C++26. The doc does not say so.

## Tokens (the agents' own results; the orchestrator's are not included)

| Agent | Tokens |
|---|---|
| Taxonomy worker | 80,347 |
| Ground-truth worker | 108,788 |
| Practitioner worker | 95,171 |
| Pitfall worker | 106,314 |
| Judge, round 1 | 212,127 |
| Judge, round 2 | 197,759 |
| **Total** | **800,506** |

## Tier B sources, as the judge ranked them (proposals only; V decides)

- eel.is C++ working draft, 4 pages: Rank 1 (one person's rendering of the draft). Possible rule: `eel.is/c++draft/` at Rank 1.
- P2795R5 (WG21 paper): Rank 1, as the paper that introduced erroneous behaviour. Possible rule: `www.open-std.org/jtc1/sc22/wg21/docs/papers/` at Rank 1, though papers are proposals, not the standard.
- SEI CERT wiki, 3 pages: Rank 1. Possible rule: `wiki.sei.cmu.edu/confluence/display/cplusplus/` at Rank 1.
- GCC 6 release notes: Rank 1. Possible rule: `gcc.gnu.org/gcc-` at Rank 1.
- cppreference: Rank 3. Possible rule: `en.cppreference.com/w/` at Rank 3.
- blog.regehr.org, 2 posts: Rank 6. Possible rule: `blog.regehr.org/` at Rank 6.

## Conflicts and terms

- Open conflict: CERT CTR50-CPP indexes with `size_t`, while Core Guidelines ES.107 says not to use unsigned types for subscripts. Both are Rank 1 and nothing settles it.
- Terms not passed to later workers: "locale-specific behavior" and "runtime-undefined behavior". "Pro.type" went out with a note that the Guidelines' own heading for that section is "Pro.safety".

## Left out for lack of a source

- No source ranks the kinds of undefined behaviour by how many defects they cause; the doc says so.
- clang-tidy checks; CERT rules other than EXP54 and CTR50 (EXP53 and EXP63 by title only).
- Measured overhead for libc++ hardening, `_GLIBCXX_ASSERTIONS` and UBSan; MemorySanitizer on GCC.
- That `-Wnull-dereference` is not in `-Wall`: shown only by its absence from the list.

Pages that would not load (not retried): cacm.acm.org (403), the eel.is front page (timeout), and the Wang et al. papers (PDF only). Not covered: data races and ThreadSanitizer in depth, ownership rules, MSVC, Valgrind, fuzzing beyond advice. No code was run.
