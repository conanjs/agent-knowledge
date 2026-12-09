---
schema: knowledge-doc/v1
type: how-to
topic: cpp/style-guides
status: verified
applies-to: ["clang-format and clang-tidy documentation as read on 2026-12-09 (in-progress docs; the clang-tidy pages are labelled Extra Clang Tools 24.0.0git)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, clang-format, clang-tidy, style, formatting, linter, compilation-database, nolint, ci]
ranked-sources: true
---

# Enforce a C++ style with clang-format and clang-tidy

## Summary
**TL;DR:** clang-format rewrites layout (indentation, line breaks, spacing) from a `.clang-format` file that starts from one predefined style named in `BasedOnStyle` ✅[^cfso]. clang-tidy is a "linter" (a tool that reads code and reports suspicious constructs) whose checks are picked by name prefix in a `.clang-tidy` file, and which the docs say is easier to work with once the project has a compile command database ✅[^tidy]. clang-tidy prints the configuration used for a given file with `--dump-config` ✅[^tidy]; clang-format's `--dump-config` dumps its configuration options to standard output ✅[^cf].
**Use this when:** a project has agreed on a style and you want tools, not reviewers, to hold the code to it: on a developer machine, in a pre-commit step, or in continuous integration (CI).
**Not this doc:** what a style guide decides and why → [what-style-guides-decide.md](what-style-guides-decide.md); how the guides differ rule by rule → [style-guide-comparison.md](style-guide-comparison.md); compiler warnings and sanitizers → [../undefined-behavior-and-safety/index.md](../undefined-behavior-and-safety/index.md).

## Goal & prerequisites
**End state:** two files at the project root, `.clang-format` and `.clang-tidy`; a command that fails when a file is not formatted; a command that reports the chosen clang-tidy checks as errors; and a way to exempt a line or a region from either tool.

**Prerequisites:**
- `clang-format`, a standalone tool that formats C, C++, Java, JavaScript, JSON, Objective-C, Protobuf and C# code ✅[^cf].
- `clang-tidy`, whose stated purpose is diagnosing and fixing typical programming errors "like style violations, interface misuse, or bugs that can be deduced via static analysis" ✅[^tidy].
- A **compilation database** (the docs' "compile command database") for clang-tidy: a file named `compile_commands.json` in which clang-tidy looks up each source file it is given ✅[^tidy]. The docs' strength is that clang-tidy is "easier to work with" if you set one up; the alternative is step 8's `--` form ✅[^tidy]. Analogy: a recipe card per source file; clang-tidy reads the card to learn the include paths and defines, the same way the compiler was told them. CMake writes it when configured with `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` ✅[^tidy].

**Two terms used below:** both config files are written in YAML (YAML Ain't Markup Language, a `key: value` text format) ✅[^cfso] ✅[^tidy]. A *glob* is a name pattern with `*` as a wildcard, for example `modernize-*` for every check whose name starts with `modernize-`.

No command in this doc was run for it: every flag and behaviour is as the cited documentation page states it.

## Steps
### Part A: layout with clang-format
1. **Choose a predefined style.** `BasedOnStyle` is the style used for every option the configuration does not set itself ✅[^cfso]. The documented values, each described as complying with that project's guide, are `LLVM`, `Google`, `Chromium`, `Mozilla`, `WebKit`, `Microsoft` and `GNU` ✅[^cfso]. The `--style` help text lists the same seven presets ✅[^cf].
2. **Write `.clang-format` from that style.** The docs call this an easy way to get a valid file holding every option of a predefined style ✅[^cfso]:
   ```sh
   clang-format -style=llvm -dump-config > .clang-format
   ```
3. **Or keep the file short and override only what differs.** The docs' own example takes the LLVM defaults with a 4-column indent ✅[^cfso]:
   ```yaml
   BasedOnStyle: LLVM
   IndentWidth: 4
   ```
   The file is named `.clang-format` or `_clang-format` and sits in the project directory ✅[^cfso]. One file can hold several sections, each with a `Language:` key, and a language section overrides the default section ✅[^cfso].
4. **Format files in place.** With `-i` and file names, the files are edited in place; without `-i` the result goes to standard output ✅[^cf]. `--style=file` is the default: clang-format loads the `.clang-format` file from the closest parent directory of each input file ✅[^cf] ✅[^cfso].
   ```sh
   clang-format -i src/widget.cpp
   ```
5. **Check without changing anything.** `--dry-run` (alias `-n`) does not make the formatting changes, and `--Werror` changes formatting warnings to errors ✅[^cf].
   ```sh
   clang-format --dry-run --Werror src/widget.cpp
   ```
6. **Exempt code that must keep its layout.** Code between `// clang-format off` and `// clang-format on` is not formatted; a colon and more text may follow either comment to say why ✅[^cfso]. The docs' example:
   ```cpp
   int formatted_code;
   // clang-format off
   void unformatted_code ;
   // clang-format on
   void formatted_code_again;
   ```
   To skip whole files, list path patterns in a `.clang-format-ignore` file ✅[^cf].
7. **On an existing code base, format only what a change touches.** `git clang-format` formats just the lines touched in git commits ✅[^cf].

### Part B: checks with clang-tidy
8. **Give clang-tidy the compile commands.** `-p <build-path>` names the directory that holds `compile_commands.json`, for example a CMake build directory ✅[^tidy]. With no build path, clang-tidy searches for `compile_commands.json` through all parent paths of the first input file ✅[^tidy]. For a single file you can instead put the compile options on the command line after `--` ✅[^tidy].
9. **Choose check groups by name prefix.** The groups the docs list include ✅[^tidy]:

   | Prefix | What the docs say the group holds |
   |---|---|
   | `cppcoreguidelines-` | Checks related to C++ Core Guidelines |
   | `google-` | Checks related to Google coding conventions |
   | `llvm-` | Checks related to the LLVM coding conventions |
   | `modernize-` | Checks that advocate usage of modern language constructs (the docs add that "modern" currently means C++11) |
   | `readability-` | Checks that target readability-related issues that don't relate to any particular coding style |
   | `bugprone-` | Checks that target bug-prone code constructs |
   | `performance-` | Checks that target performance-related issues |

   `-list-checks` lists the enabled checks; with `-checks=*` it lists every available check ✅[^tidy].
10. **Write `.clang-tidy`.** clang-tidy reads, for each source file, the `.clang-tidy` file in the closest parent directory ✅[^tidy]. `Checks` takes a comma-separated list of globs processed in order: a glob without `-` adds matching checks, a glob with a `-` prefix removes them, so a leading `-*` disables all default checks ✅[^tidy]. `WarningsAsErrors` uses the same format and upgrades warnings to errors ✅[^tidy]. Illustrative, not run (the keys are the documented ones, the selection is an example):
    ```yaml
    Checks: '-*,bugprone-*,modernize-*,readability-*'
    WarningsAsErrors: 'bugprone-*'
    FormatStyle: file
    ```
    `FormatStyle: file` makes clang-tidy format the code around applied fixes with the `.clang-format` file; the default, `none`, turns that formatting off ✅[^tidy].
11. **Run it.** One file: `clang-tidy -p build src/widget.cpp`. A whole project: the `run-clang-tidy.py` script runs clang-tidy over all files in the compilation database in parallel, and requires that database ✅[^tidy]:
    ```sh
    run-clang-tidy.py -p=build/
    ```
12. **Apply fixes where a check offers one.** `--fix` applies suggested fixes, for the checks that support it ✅[^tidy]. The check list has an "Offers fixes" column: `modernize-use-nullptr` is marked Yes, `cppcoreguidelines-owning-memory` is not ✅[^checks].
13. **Suppress a finding in code that is known to be correct.** `// NOLINT` silences warnings on its own line, `// NOLINTNEXTLINE` on the next line, and `// NOLINTBEGIN` … `// NOLINTEND` on every line between them ✅[^tidy]. Each may carry check names or globs in parentheses ✅[^tidy]. From the docs' example:
    ```cpp
    Foo(double param); // NOLINT(google-explicit-constructor, google-runtime-int)
    // NOLINTNEXTLINE(google*)
    Foo(bool param);
    ```
    The docs note that some checks have their own way to be silenced (for example an explicit cast), and present `NOLINT` as the generic mechanism for when no specific one is available or wanted ✅[^tidy].
14. **In review or CI, report only changed lines.** `clang-tidy-diff.py` reads a diff and reports diagnostics only for the changed lines ✅[^tidy]. See Troubleshooting for what this misses.

## Verify
Each row is a documented flag and what its help text says it prints; none was run for this doc.

| Check | Command | Expected result |
|---|---|---|
| What configuration clang-format reports | `clang-format --dump-config` | The configuration options on standard output, then exit ✅[^cf]; look for the values your `.clang-format` sets, such as `IndentWidth: 4` |
| clang-format saw the files | `clang-format --verbose -n src/widget.cpp` | The list of processed files ✅[^cf] |
| A file is formatted | `clang-format --dry-run --Werror src/widget.cpp` | No formatting change is made; formatting warnings are reported as errors ✅[^cf] |
| clang-tidy uses your file | `clang-tidy --dump-config` | The effective configuration in YAML, with `Checks:` and `WarningsAsErrors:` lines; given a file name, the configuration used for that file ✅[^tidy] |
| Where each check was enabled | `clang-tidy --explain-config` | For each enabled check, whether it comes from the clang-tidy binary, the command line or a specific configuration file ✅[^tidy] |
| The config has no unknown names | `clang-tidy --verify-config` | Checks that each check and option in the config files is recognized, without running any checks ✅[^tidy] |
| The enabled set is what you meant | `clang-tidy --list-checks` | All enabled checks, then exit ✅[^tidy] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| clang-format formats in LLVM style and ignores your options | No `.clang-format` was found in a parent directory, so it fell back to `--fallback-style`, which defaults to `LLVM` ✅[^cf] | Put the file in a parent directory of the sources, or name it with `--style=file:<format_file_path>`; `-fallback-style=none` skips formatting when no file is found ✅[^cf] |
| Formatting from standard input uses the wrong config or language | For standard input the `.clang-format` file is searched relative to the current working directory, and unrecognized file names are treated as C++ ✅[^cf] | Pass `--assume-filename=<string>` ✅[^cf] |
| A different clang-format version rejects the config for an option it does not know | The configuration contains unknown (newer) options | `--Wno-error=unknown` only warns about them; the docs say to use it with caution because the result can differ dramatically depending on whether an option is supported ✅[^cf] |
| One subdirectory needs a slightly different layout | A second `.clang-format` there replaces the main one | Start it with `BasedOnStyle: InheritParentConfig`, which uses the parent directory's file and applies the changes on top ✅[^cfso] |
| A style page names six predefined styles, another seven | The intro of the style-options page lists six (no `GNU`); the `BasedOnStyle` value list and `--help` list seven ✅[^cfso] ✅[^cf] | Rely on the `BasedOnStyle` value list |
| Adding a `clang-diagnostic-` name to `Checks` did not turn on a compiler warning | `-checks=` does not affect compilation arguments, so it cannot turn on Clang warnings that the build configuration does not already turn on ✅[^tidy] | Turn the warning on in the build's compiler flags |
| `WarningsAsErrors` lists a group but nothing from it is reported | It upgrades warnings from enabled checks to errors; it "does not enable any checks itself" ✅[^tidy] | Also name the group in `Checks` |
| clang-tidy reports `clang-diagnostic-error` | Clang could not compile the file; this diagnostic cannot be disabled, and the errors must be fixed before clang-tidy can analyse ✅[^tidy] | Fix the compile error, or give clang-tidy the right compile commands (step 8) |
| `--fix` changes nothing | Without `-fix-errors`, clang-tidy bails out if any compilation errors were found ✅[^tidy] | Fix the compile errors first |
| `// NOLINT (some-check)` silences every check on the line | Whitespace between `NOLINT` and the opening parenthesis is not allowed; the comment is treated as a plain `NOLINT` ✅[^tidy] | Remove the space |
| `NOLINT` on a function's first line does not cover its body | It applies to the line of code it is on, not to a function or block ✅[^tidy] | Use `NOLINTBEGIN` … `NOLINTEND` |
| clang-tidy reports a `clang-tidy-nolint` error | A `NOLINTBEGIN` has no `NOLINTEND` with matching arguments; `NOLINTBEGIN(check-name)` cannot pair with a bare `NOLINTEND` ✅[^tidy] | Give both comments the same argument list |
| `clang-tidy-diff.py` passes but the full run fails | It reports only warnings on modified lines; a change can cause a finding elsewhere, such as `readability-function-size` reported at the function declaration ✅[^tidy] | Consider running clang-tidy on the whole affected files or the whole project with `run-clang-tidy.py`, especially before merging significant changes ✅[^tidy] |
| A flood of findings from headers you do not own | `--header-filter` defaults to `.*`, so diagnostics from all non-system headers are shown ✅[^tidy] | Narrow `HeaderFilterRegex`, or add `ExcludeHeaderFilterRegex`, which must be used together with the header filter ✅[^tidy] |

## Rollback
- **Preview fixes instead of applying them:** `--export-fixes=<filename>` stores the suggested fixes in a YAML file; they can be applied later with `clang-apply-replacements` ✅[^tidy].
- **Stop formatting one language:** a `Language:` section with `DisableFormat: true`, as the docs' example does for `.proto` files ✅[^cfso].
- **Undo an in-place run:** `-i` edits the files in place ✅[^cf] and `--fix` applies the suggested fixes ✅[^tidy], so run them on a clean working tree and revert with your version control system.

## Takeaways
- Start `.clang-format` from one `BasedOnStyle` and override only what the project's guide changes. [rule-candidate]
- Gate on `clang-format --dry-run --Werror`, not on a reformatting run, where the job must not change files. [rule-candidate]
- Begin `Checks` with `-*` and add groups by prefix, so the enabled set is explicit. [rule-candidate]
- A group in `WarningsAsErrors` must also be in `Checks`.
- Give every `NOLINT` a check name, with no space before the parenthesis. [rule-candidate]
- Check a configuration with `--dump-config` (clang-tidy prints the configuration used for a file; clang-format dumps its configuration options) and `--explain-config` (clang-tidy).

## Verification status
- Verified: 71 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [ClangFormat](https://clang.llvm.org/docs/ClangFormat.html) — The Clang Team (LLVM project), living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 1, 4–7; Verify; Troubleshooting. [^cf]
- [Clang-Format Style Options](https://clang.llvm.org/docs/ClangFormatStyleOptions.html) — The Clang Team (LLVM project), living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 1–4, 6; Troubleshooting; Rollback. [^cfso]
- [Clang-Tidy](https://clang.llvm.org/extra/clang-tidy/) — Extra Clang Tools (LLVM project), living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 8–14; Verify; Troubleshooting; Rollback. [^tidy]
- [Clang-Tidy Checks](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — Extra Clang Tools (LLVM project), living. Rank 1. Backs: Step 12. [^checks]
- `research/cpp/sources-2026-12-09/cache/` — the saved texts of the four pages above.

## Related
- [what-style-guides-decide.md](what-style-guides-decide.md) — what a style guide covers, and which parts a tool can enforce.
- [style-guide-comparison.md](style-guide-comparison.md) — the guides behind the predefined styles, rule by rule.
- [Style guides subtopic](index.md) and [C++ best practices](../index.md).
- [../undefined-behavior-and-safety/index.md](../undefined-behavior-and-safety/index.md) — compiler warnings and sanitizers, the checks these two tools do not replace.
