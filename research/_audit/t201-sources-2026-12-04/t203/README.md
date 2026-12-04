# T-203 source excerpts (2026-12-04)

**What.** The sources for one T-203 claim settled by reading source rather than by a run. Each `process-*.txt` file is
one source file at a pinned ref, with its URL, the date read, the lines quoted and the exact lines, numbered as in the
source. `make-excerpts.py` writes them from the fetched files: `python -I make-excerpts.py <folder of fetched files> .`.

**Why.** T-203 scope extension (coordinator, 2026-12-04): `knowledge/dotnet/io/processes-and-signals.md` How it works
item 2 (line 54 at main 7d42aa0) ended "So on Windows `ArgumentList` delivers exact arguments only to children that split
their command line by the C runtime rules (analysis, ours) ⚠️ unverified". Each premise was already ✅; the word "only"
was the generalisation.

**How.**
- `dotnet/runtime` at tag `v10.0.12` (commit `4271d88e0aebf3d04f188f1334c2220d80555ef6`, 2026-08-21), the runtime of the
  doc's Windows lab; ref from `gh api repos/dotnet/runtime/git/ref/tags/v10.0.12`.
- The `CommandLineToArgvW` page from its docs repository, `MicrosoftDocs/sdk-api`, branch `docs` at commit
  `656e9656bfaef34dd29cd7ee9e1146aec17e924c` (2026-10-09T20:25:44Z), instead of learn.microsoft.com (automated reads of
  learn.microsoft.com were not used, as in T-201).
- The C++ page on `main` and its argument-parsing rules (`[^crt-args]` in the doc) was not re-read: its docs repository
  (`MicrosoftDocs/cpp-docs`) was not found on GitHub by `gh api` (HTTP 404), and the doc already cites the page with ✅.
- Files fetched with `curl` from `https://raw.githubusercontent.com/<repo>/<ref>/<path>`; the full files are not
  committed (public at the pinned refs). No lab was run for this claim; the doc's existing Windows lab output
  (`cmd.exe /c echo`) is the counter-case.

## Claim and result

| # | Doc and claim (before) | Result | Excerpts |
|---|---|---|---|
| P1 | `knowledge/dotnet/io/processes-and-signals.md` How it works 2: "`ArgumentList` delivers exact arguments only to children that split their command line by the C runtime rules (analysis, ours) ⚠️ unverified" | Narrowed and settled. The source states what the pasting is built for: a string that "parses back into the originals under pre- or post-2008 VC parsing rules" (`process-01`, line 12), and `AppendArgument`'s own comment lists those rules (`process-02`, lines 17–22); every `ArgumentList` item goes through it (`process-03`, line 204). `CommandLineToArgvW` documents the same backslash and quotation-mark rules and calls itself "similar to" the C run-time `argv` (`process-04`). No source states that every other parser fails, so "only" is not supported as a universal statement; what is supported is the guarantee for the VC rules, plus the lab's counter-case (`cmd.exe`). The sentence was narrowed to that, with a "Corrected on 2026-12-04" note | `process-01` … `process-04` |

## Files

| File | Source | Lines quoted |
|---|---|---|
| `process-01-PasteArguments.Windows.txt` | runtime v10.0.12 `src/libraries/System.Private.CoreLib/src/System/PasteArguments.Windows.cs` | 11–15 |
| `process-02-PasteArguments.txt` | runtime v10.0.12 `src/libraries/System.Private.CoreLib/src/System/PasteArguments.cs` | 10–27, 65–72, 81–93 |
| `process-03-ProcessStartInfo.txt` | runtime v10.0.12 `src/libraries/System.Diagnostics.Process/src/System/Diagnostics/ProcessStartInfo.cs` | 198–216 |
| `process-04-CommandLineToArgvW.txt` | sdk-api `656e9656` `sdk-api-src/content/shellapi/nf-shellapi-commandlinetoargvw.md` | 58, 96–98, 103–107 |
| `make-excerpts.py` | Writes the four files | — |
