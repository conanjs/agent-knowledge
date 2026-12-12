# Run report: concurrency (2026-12-09)

Orchestrator's report, saved by the caller.

- **Verdict, round 1:** PASS, overall score 4.5 (citation integrity 5, rank compliance 5, factual grounding 4, Diataxis structure 4). All 80 claims checkable: 74 match their source, 5 overstate, 1 unsupported. No claims changed after the PASS, so no patch round. The quote check found all 11 of the judge's quotes. No probes: no C++ runtime in the harness.
- **Tokens per agent:** taxonomy 106,655; ground-truth 117,606; practitioner 123,574; pitfall 108,979; judge 206,528. Total for the agents the orchestrator started: 663,342 (its own usage not included).
- **Judge's ranks for the tier B sources:**
  - Rank 1: the C++ working draft at eel.is (two pages), the Core Guidelines (its own rules only), the Google style guide, Clang's ThreadSanitizer and Thread Safety Analysis pages, the sanitizers wiki manual, the Abseil guide, Abseil's `mutex.h`.
  - Rank 3: four cppreference pages. Rank 4: the KDAB blog, the ACCU Overload journal. Rank 6: the Preshing and Meyers blogs (and the GotW #103 comments, by an existing rule).
- **Proposed source-ranks.json rules (none added; V decides):**
  - Rank 1: `isocpp.github.io/CppCoreGuidelines/`, `google.github.io/styleguide/`, `clang.llvm.org/docs/`, `abseil.io/docs/`, `github.com/google/sanitizers/`, `raw.githubusercontent.com/abseil/abseil-cpp/`.
  - Rank 3: `en.cppreference.com/w/`. Rank 4: `accu.org/journals/overload/`, `kdab.com/`. Rank 6: `preshing.com/`, `scottmeyers.blogspot.com/`.
  - `eel.is/c++draft/` needs V's call: an unofficial rendering of the committee draft, run by one person.
- **Terms:** "thread-compatible" dropped (only a Rank 4 blog defines it). "Spurious wakeup" is used but defined by no saved source. "happens before" renamed "happens-before", "lock acquisition order" renamed "lock ordering".
- **Open conflicts:** ThreadSanitizer's typical slowdown (Clang's page: 5x to 15x; sanitizers wiki: 2x to 20x). Whether `absl::Mutex` deadlock detection is on by default (the Abseil guide says both; no saved source states the default).
- **Pages that refused the fetch:** queue.acm.org (Boehm and Adve) and stackoverflow.com, both HTTP 403; not retried, no archived copy used.
- **Warnings left in the doc:**
  - The Summary and section 2 data-race definitions omit the signal-handler and `volatile std::sig_atomic_t` exceptions.
  - Section 3 says a deferred `async` runs only at `get()`; the draft says any non-timed waiting function, so `wait()` triggers it too.
  - Section 5.5 drops the "without -fPIC" and "when linking an executable" conditions on the `-fPIE`/`-pie` behaviour.
  - The happens-before conflict in section 6 is not real: cppreference also gives a C++26 definition identical to the draft's.
  - Misconception 2's "protect related fields with one mutex" cites ACCU, but only Abseil supports it.
  - Section 3 Threads item 1 lost its check mark when claims were merged to stay under 80.
  - Three of the four worked examples restate the sources' examples rather than real run output.
- **Not covered:** clang-tidy concurrency checks; the ThreadSanitizer platform list; CP.32, CP.40, CP.41; latches, barriers, semaphores, `atomic_ref`; ThreadSanitizer with GCC.
- **Files:** `doc.md`, `plan.md`, `verdicts/round-1.json`, `ledger/`.
