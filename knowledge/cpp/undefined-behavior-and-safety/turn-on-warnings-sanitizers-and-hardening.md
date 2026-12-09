---
schema: knowledge-doc/v1
type: how-to
topic: cpp/undefined-behavior-and-safety
status: verified
applies-to: ["GCC, Clang, libc++ and libstdc++ online documentation as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, undefined-behavior, warnings, wall, wextra, werror, sanitizers, asan, ubsan, msan, libcxx-hardening, glibcxx-assertions]
ranked-sources: true
---

# Turn on warnings, sanitizers and library hardening

## Summary
**TL;DR:** Three safety nets catch undefined behaviour (UB) at three moments. Compiler warnings act at build time: `-Wall` plus `-Wextra`, and `-Werror` "Turn all warnings into errors" ✅[^gcc-warn]. Sanitizers act in test runs: `-fsanitize=address` and `-fsanitize=memory` are bug detection tools whose runtimes are not meant to be linked against production executables ✅[^asan] ✅[^msan], and the `-fsanitize=undefined` runtime is meant for testing purposes ✅[^ubsan]. Library hardening acts in the shipped program: libc++'s fast mode is the one its documentation recommends most projects adopt ✅[^libcxx].
**Use this when:** you set up or review the build flags of a C++ project and want each flag spelled as its official documentation spells it, with what it covers, what it leaves out, and how to see that it is active.
**Not this doc:** what UB is and why the compiler may assume it away → [what-undefined-behavior-is.md](what-undefined-behavior-is.md); which kind of UB each tool catches → [kinds-of-undefined-behavior-and-what-catches-them.md](kinds-of-undefined-behavior-and-what-catches-them.md); ThreadSanitizer → [concurrency](../concurrency/index.md); clang-tidy → [style guides](../style-guides/index.md).

## Goal & prerequisites
**End state:** three build configurations of one project:
- every build compiles with a warning set and fails on a warning;
- a test build runs under AddressSanitizer (ASan) plus UndefinedBehaviorSanitizer (UBSan), and, where the whole dependency tree can be rebuilt, a separate test build runs under MemorySanitizer (MSan);
- the production build has the standard library's cheap precondition checks switched on.

**Prerequisites:**
- GCC (the GNU Compiler Collection) for the warning flags as steps 1 to 4 spell them; the flag descriptions there are GCC's own ✅[^gcc-warn].
- Clang for the sanitizer flags as steps 5 to 9 spell them; the three sanitizer pages are part of the Clang documentation, and each tells you to use `clang` or `clang++`, not `ld`, for the final link (for UBSan, unless all enabled checks use trap mode) ✅[^asan] ✅[^ubsan] ✅[^msan].
- A supported operating system (OS): ASan lists Linux, macOS, iOS Simulator, Android, NetBSD, FreeBSD and Windows 8.1+ ✅[^asan]; MSan lists only Linux, NetBSD and FreeBSD ✅[^msan].
- `llvm-symbolizer` in `PATH` if you want file names and line numbers in sanitizer reports ✅[^asan] ✅[^msan].
- Knowing which standard library the project links: libc++ (step 10) or libstdc++ (step 11). Their macros differ.

No command on this page was run for this doc; every command and output below is quoted from the cited page, except the two marked illustrative (step 4 and the libstdc++ row of Verify).

## Steps

### A. Compiler warnings (GCC)
1. **Add `-Wall`.** It enables all the warnings about constructions that some users consider questionable and that are easy to avoid or modify, even in conjunction with macros ✅[^gcc-warn]. Its list includes `-Wuninitialized`, `-Wreturn-type`, `-Wdelete-non-virtual-dtor`, `-Wmismatched-new-delete`, `-Wuse-after-free=2` and `-Wdangling-pointer=2`; `-Warray-bounds=1` is in the list "only with -O2" ✅[^gcc-warn]. Despite the name it is not every warning: some warning flags are not implied by `-Wall`; some of those are enabled by `-Wextra`, "but many of them must be enabled individually" ✅[^gcc-warn].
2. **Add `-Wextra`.** It enables some extra warning flags that `-Wall` does not, among them `-Wdangling-reference` (C++ only), `-Wdeprecated-copy`, `-Wredundant-move`, `-Wimplicit-fallthrough=3`, `-Wmissing-field-initializers` and `-Wtype-limits`; `-Wunused-parameter` comes with it only together with `-Wunused` or `-Wall` ✅[^gcc-warn].
3. **Decide on `-Wpedantic`.** It issues all the warnings demanded by strict ISO C and ISO C++ (ISO = International Organization for Standardization) and diagnoses programs that use forbidden extensions, following the standard version given by any `-std` option ✅[^gcc-warn]. It is not a complete conformance check: it does not warn about the alternate keywords whose names begin and end with `__`, and some warnings about non-conforming programs are controlled by other options ✅[^gcc-warn].
4. **Add `-Werror`** so a warning fails the build: "Turn all warnings into errors." ✅[^gcc-warn] To promote or exempt one warning, use `-Werror=` and `-Wno-error=` with the warning's name, for example `-Werror=switch` and `-Wno-error=switch`; `-Werror=foo` automatically implies `-Wfoo`, while `-Wno-error=foo` implies nothing ✅[^gcc-warn].
   ```sh
   g++ -Wall -Wextra -Wpedantic -Werror -c widget.cc
   ```
   (Illustrative, not run: the four flags are GCC's; the file name is invented.)

### B. Sanitizer builds for tests (Clang)
5. **Build the tests with AddressSanitizer.** Compile and link with `-fsanitize=address` ✅[^asan]. The ASan page's advice on the other flags: add `-O1` or higher "to get a reasonable performance", add `-fno-omit-frame-pointer` to get nicer stack traces, and for perfect stack traces you may need to disable inlining (just use `-O1`) and tail call elimination (`-fno-optimize-sibling-calls`) ✅[^asan]. The page's own command, which also passes `-g`:
   ```sh
   clang++ -O1 -g -fsanitize=address -fno-omit-frame-pointer example_UseAfterFree.cc
   ```
6. **Set ASan's runtime options through `ASAN_OPTIONS`.** Runtime flags are passed in that environment variable, colon-separated, and take precedence over compile-time default options ✅[^asan]:
   ```sh
   ASAN_OPTIONS="verbosity=1:detect_stack_use_after_return=1" ./a.out
   ```
   Options the page documents: `help=1` prints the full flag list; `check_initialization_order=1` enables the dynamic initialization order check (not supported on macOS); `detect_leaks=1` enables leak detection on macOS (it is on by default on Linux and not yet supported on other platforms) ✅[^asan].
7. **Add UndefinedBehaviorSanitizer.** Compile and link with `-fsanitize=undefined`, using `clang++` as the linker so the UBSan runtime libraries are linked, unless all enabled checks use trap mode ✅[^ubsan]. The ASan page describes running ASan "with integrated" UBSan, and says UBSan's flags should then go in `UBSAN_OPTIONS`, not in `ASAN_OPTIONS` ✅[^asan]. The `undefined` group is not every check: it leaves out `float-divide-by-zero`, `unsigned-integer-overflow`, `implicit-conversion`, `local-bounds`, `vptr` and the `nullability-*` group ✅[^ubsan].
8. **Make UBSan failures stop the test.** By default, for most checks the instrumented program prints a verbose error report and continues execution ✅[^ubsan]. The page gives two options that change this ✅[^ubsan]:
   - `-fno-sanitize-recover=...`: print a verbose error report and exit the program;
   - `-fsanitize-trap=...`: execute a trap instruction, which needs no UBSan runtime support; if the signal is not caught, the program typically terminates due to a `SIGILL` or `SIGTRAP` signal.

   The page's own examples:
   ```sh
   # continue after signed overflow, exit after the first null use, trap on the first misaligned pointer
   clang++ -fsanitize=signed-integer-overflow,null,alignment -fno-sanitize-recover=null -fsanitize-trap=alignment a.cc
   # every check of the "undefined" group in trap mode; the UBSan runtime library is not linked
   clang++ -fsanitize=undefined -fsanitize-trap=all a.cc
   ```
   The saved page shows `-fno-sanitize-recover=` only with a single check name (`null`), so this doc gives no whole-group spelling for it.
9. **Add a separate MemorySanitizer build if you can rebuild everything.** Compile and link with `-fsanitize=memory`; the page gives the same `-O1` or higher and `-fno-omit-frame-pointer` advice as ASan ✅[^msan]. Its command:
   ```sh
   clang -fsanitize=memory -fno-omit-frame-pointer -g -O2 umr.cc
   ```
   The requirement that decides whether this step is feasible: "MemorySanitizer requires that all program code is instrumented. This also includes any libraries that the program depends on, even libc." Failing to achieve this may result in false reports ✅[^msan]. For a report that also shows where the uninitialized value came from, add `-fsanitize-memory-track-origins=2` (or simply `-fsanitize-memory-track-origins`) ✅[^msan].

### C. Standard library hardening
10. **libc++: choose a hardening mode.** Pass one of these to the compiler ✅[^libcxx]:
    ```
    -D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_NONE
    -D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_FAST
    -D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_EXTENSIVE
    -D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_DEBUG
    ```
    What the page says about each mode ✅[^libcxx]:

    | Mode | Checks | The page's guidance |
    |---|---|---|
    | none (unchecked) | Disables all hardening checks | The default a vendor's build has unless the vendor sets another |
    | fast | Security-critical checks that can be done with relatively little overhead in constant time | Intended for production: "We recommend most projects adopt this." |
    | extensive | All of fast, plus checks that incur relatively little overhead but are not security-critical | Production builds needing a broader set "should consider" it; the page recommends benchmarking |
    | debug | All available checks, including heuristic checks that might have significant overhead and internal library assertions | "should be used in non-production environments"; not intended to be used in production |

    First ask what you already have: the page tells users to consult their vendor to determine the level of hardening enabled by default ✅[^libcxx].
11. **libstdc++: define the assertion macro.** These macros are changed with `#define`/`#undef` or the `-D`/`-U` compiler flags ✅[^libstdcxx].
    - `-D_GLIBCXX_ASSERTIONS` enables precondition assertions, such as bounds checking in strings and null pointer checks when dereferencing smart pointers. It is defined by default when compiling with no optimization and undefined by default when compiling with optimization, so an optimized build needs it stated ✅[^libstdcxx].
    - `-D_GLIBCXX_DEBUG` compiles user code using the debug mode and defines `_GLIBCXX_ASSERTIONS` automatically; it is undefined by default ✅[^libstdcxx]. `_GLIBCXX_DEBUG_PEDANTIC`, defined together with it, turns the use of libstdc++ extensions and libstdc++-specific behaviour into errors ✅[^libstdcxx].

## Verify
The commands and outputs are the cited pages' own examples, not runs made for this doc.

| Check | Command | Expected result |
|---|---|---|
| Which option produced a warning | Read the compiler's message | GCC's message for each controllable warning includes the option that controls it, unless `-fno-diagnostics-show-option` disables that ✅[^gcc-warn] |
| ASan is active and reports | Build the page's `example_UseAfterFree.cc` with the step 5 command, then `./a.out` | An error message on stderr starting `==9442== ERROR: AddressSanitizer heap-use-after-free on address …`, ending `==9442== ABORTING`, and a non-zero exit code; ASan exits on the first detected error ✅[^asan] |
| ASan is compiled in | Guard a line with the page's `#if defined(__has_feature)` / `# if __has_feature(address_sanitizer)` test | The guarded code is built only under AddressSanitizer ✅[^asan] |
| UBSan reports | `clang++ -fsanitize=undefined test.cc` on the page's `test.cc`, then `./a.out` | `test.cc:3:5: runtime error: signed integer overflow: 2147483647 + 1 cannot be represented in type 'int'` ✅[^ubsan] |
| UBSan prints a stack trace | Compile with `-g`, `-fno-sanitize-merge` and `-fno-omit-frame-pointer`; run with `UBSAN_OPTIONS=print_stacktrace=1`; `llvm-symbolizer` in `PATH` | A symbolized stack trace for each error report ✅[^ubsan] |
| MSan reports | Build the page's `umr.cc` with the step 9 command, then `./a.out` | `WARNING: MemorySanitizer: use-of-uninitialized-value` followed by a stack trace, and a non-zero exit code ✅[^msan] |
| libc++ hardening fires | Trigger a checked precondition in a test build | By default (no `_LIBCPP_ASSERTION_SEMANTIC` override and no vendor handler): fast and extensive: the program traps at once, with no detail other than the stack trace. debug: the program terminates and writes the associated error message to the error output ✅[^libcxx] |
| libstdc++ macro is defined | Illustrative, not run: add `#ifndef _GLIBCXX_ASSERTIONS` / `#error assertions off` / `#endif` after a standard header in one file of the optimized build | The file compiles |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A warning appears only in the optimized build, or looks wrong there | GCC: some warnings may not be issued at all unless optimization is enabled, and optimization "in some cases" may also cause false positives ✅[^gcc-warn] | Compare both builds; exempt one warning from `-Werror` with `-Wno-error=<name>` ✅[^gcc-warn] |
| `-Werror=pedantic` does not reject all non-standard code | GCC calls it "unlikely to be useful": it only makes errors of the diagnostics controlled by `-Wpedantic`, and `-pedantic-errors` is not equivalent to it ✅[^gcc-warn] | Use `-pedantic-errors` if required diagnostics must be errors |
| ASan build fails to link a shared library | The ASan runtime is not linked into shared libraries, so `-Wl,-z,defs` may cause link errors ✅[^asan] | Do not use `-Wl,-z,defs` with ASan; static linking of executables is not supported either ✅[^asan] |
| ASan reports a container overflow that looks false | The page says container overflow detection "is prone to false positives", for example when the binary is only partially ASan-instrumented ✅[^asan] | Instrument everything, or set `ASAN_OPTIONS=detect_container_overflow=0` ✅[^asan] |
| You suspect any other ASan or UBSan report is a false alarm | Both pages: the tool "is not expected to produce false positives"; most likely it is a true positive ✅[^asan] ✅[^ubsan] | Look again before suppressing |
| MSan reports uninitialized use inside or after a library call | Some code is not instrumented; MSan needs all of it, even libc, though its runtime has 70+ interceptors for the most common libc functions ✅[^msan] | Rebuild the dependencies with `-fsanitize=memory`; the page's authors linked against a self-built instrumented libc++ ✅[^msan] |
| Sanitized tests are slow or run out of memory | Typical slowdown: ASan 2x, MSan 3x; MSan origin tracking adds a factor of 1.5x to 2x on top ✅[^asan] ✅[^msan]. ASan has shown up to a 3x increase in stack memory; MSan uses 2x more real memory, 3x with origin tracking ✅[^asan] ✅[^msan]. UBSan's checks have a small runtime cost ✅[^ubsan] | Keep `-O1` or higher; raise test timeouts and limits |
| UBSan prints an error but the test still passes | Default behaviour for most checks is report and continue ✅[^ubsan] | Step 8 |
| `-fsanitize-trap=` or `-fsanitize-recover=` seems ignored | They are a no-op without a `-fsanitize=` option, and there is no unused command line option warning ✅[^ubsan] | Add the `-fsanitize=` option |
| `-fsanitize=vptr` fails to build or cannot trap | It is incompatible with `-fno-rtti` (RTTI = run-time type information), is not part of the `undefined` group, and does not support `-fsanitize-trap=vptr` ✅[^ubsan] | Enable RTTI for that build, link with `clang++`, and leave `vptr` out of trap mode |
| A UBSan suppression file has no effect | It is only possible to suppress recoverable checks ✅[^ubsan] | Keep the suppressed check recoverable; the page's example passes `-fsanitize-recover=` with the suppressed checks' names |
| libc++ hardening does not catch an out-of-bounds iterator | Iterator checks need bounded iterators enabled in the application binary interface (ABI); whether a check exists depends on the hardening mode and the vendor's ABI options together ✅[^libcxx] | Ask the vendor which ABI options the library was built with |
| libc++ checks are missing inside the pre-built library | The static and shared library parts are built by the vendor, so a user-set `_LIBCPP_HARDENING_MODE` has no impact on them; it is "mostly respected" because most libc++ code is header-based ✅[^libcxx] | Use a vendor build with the wanted default |
| Odd crashes after setting the libc++ mode in one source file | Overriding the level per translation unit must be done before including any headers, to avoid one definition rule (ODR) issues ✅[^libcxx] | Set the macro on the command line for the whole build |
| ASan misses accesses to a `std::vector`'s unused capacity with libstdc++ | Those annotations exist only when `_GLIBCXX_SANITIZE_VECTOR` is defined ✅[^libstdcxx] | Define it to the same value for all translation units that create, destroy or modify vectors, as the page requires ✅[^libstdcxx] |

## Rollback
1. **Warnings:** remove the flag, or keep the warning visible but non-fatal with `-Wno-error=<name>`; each specific `-W` option also has a `-Wno-` form that turns it off ✅[^gcc-warn].
2. **Sanitizers:** remove `-fsanitize=...` from both the compile and the link command, since step 5 added it to both. Do not ship the sanitizer build instead of rolling it back: the ASan and MSan runtimes are "not meant to be linked against production executables" and may compromise the security of the executable ✅[^asan] ✅[^msan]. For UBSan in security-sensitive applications the page says to consider the minimal runtime (`-fsanitize-minimal-runtime`) or trap mode for all checks ✅[^ubsan].
3. **libc++:** remove the `-D_LIBCPP_HARDENING_MODE=...` option, or set `_LIBCPP_HARDENING_MODE_NONE`. The page states: "Enabling hardening has no impact on the ABI." ✅[^libcxx] Its mixing caution is the ODR one for per-translation-unit overrides (see Troubleshooting).
4. **libstdc++:** remove `-D_GLIBCXX_ASSERTIONS` or `-D_GLIBCXX_DEBUG`. In a build with no optimization, `_GLIBCXX_ASSERTIONS` is still defined by default; `-D_GLIBCXX_NO_ASSERTIONS` prevents that implicit definition ✅[^libstdcxx].

## Takeaways
- Build with `-Wall -Wextra` and treat warnings as errors; remember that `-Wall` is not all warnings. [rule-candidate]
- Run the test suite under `-fsanitize=address` and `-fsanitize=undefined` at `-O1` or higher with `-fno-omit-frame-pointer`. [rule-candidate]
- Make UBSan failures fatal in tests, because by default most checks only print and continue. [rule-candidate]
- Use MemorySanitizer only when every dependency can be rebuilt with it.
- Ship with the standard library's cheap checks on (libc++ fast mode, or `_GLIBCXX_ASSERTIONS`); keep the full ASan and MSan runtimes out of production. [rule-candidate]

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Options to Request or Suppress Warnings](https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html) — GCC manual, GNU Project, living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 1–4; Verify; Troubleshooting; Rollback 1. [^gcc-warn]
- [AddressSanitizer](https://clang.llvm.org/docs/AddressSanitizer.html) — Clang documentation, The Clang Team, living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 5–7; Verify; Troubleshooting; Rollback 2. [^asan]
- [UndefinedBehaviorSanitizer](https://clang.llvm.org/docs/UndefinedBehaviorSanitizer.html) — Clang documentation, The Clang Team, living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 7–8; Verify; Troubleshooting; Rollback 2. [^ubsan]
- [MemorySanitizer](https://clang.llvm.org/docs/MemorySanitizer.html) — Clang documentation, The Clang Team, living. Rank 1. Backs: Summary; Goal & prerequisites; Step 9; Verify; Troubleshooting; Rollback 2. [^msan]
- [Hardening Modes](https://libcxx.llvm.org/Hardening.html) — libc++ documentation, LLVM Project, living. Rank 1. Backs: Summary; Step 10; Verify; Troubleshooting; Rollback 3. [^libcxx]
- [Macros](https://gcc.gnu.org/onlinedocs/libstdc++/manual/using_macros.html) — The GNU C++ Library Manual, GNU Project, living. Rank 1. Backs: Step 11; Troubleshooting; Rollback 4. [^libstdcxx]
- `research/cpp/sources-2026-12-09/cache/` — the saved text of the six pages above (local artifact, not a fact source).

## Related
- [what-undefined-behavior-is.md](what-undefined-behavior-is.md) — the concept these flags defend against.
- [kinds-of-undefined-behavior-and-what-catches-them.md](kinds-of-undefined-behavior-and-what-catches-them.md) — which tool catches which kind of UB.
- [Undefined behavior and safety](index.md) and [C++ best practices and style guides](../index.md).
- [Concurrency](../concurrency/index.md) — ThreadSanitizer and Clang's Thread Safety Analysis.
- [Style guides](../style-guides/index.md) — clang-tidy and clang-format.
- [Resource management](../resource-management/index.md) — ownership rules that prevent the lifetime bugs ASan reports.
