# Verification evidence for the Windows runs (2026-12-03)

The scripts and outputs that checked the Windows numbers against the raw archives, kept so every corrected or added
value can be re-checked. V asked on 2026-12-03 that lab evidence be committed in full.

| Folder | What it is | How it was run |
|---|---|---|
| `t106-check/` | The independent read-only check of PR #56's Windows numbers (about 1,000 values in `../RESULTS.md` and the event-loop-blocking docs). `summarize.mjs` is `../tools/summarize.mjs` with only the data-folder path changed; `checks.mjs` computes what the summarizer does not print (Deno histogram catches, `longtask` counts, blocked-page server timelines, back-pressure, end-cost differences, shaped-network idle waits); `count.mjs` roughly counts the measured values per section of `RESULTS.md` (the "about 1,000"). `summary-all.txt` and `checks-out.txt` are their outputs; `kb-deep-lines.txt` and `kb-typed-lines.txt` are the doc lines that were checked. | Each `../<area>/out.tar.gz` of main at ef4ebf3 extracted into its own empty folder, then `node summarize.mjs <dataDir>`, `node checks.mjs <dataDir> ../pass.log`, `node count.mjs ../RESULTS.md` |
| `corrections-recheck/` | The second, separate re-derivation of each correction before it was written (commit 736a45f): `rc1.mjs` (per-run end-cost steps and probe gaps from the `win-endcosts-*.out` files), `rc2.mjs` (values grouped by a file-name pattern), `loads.txt` (the 389 `.load` files that fix the run count). | On fresh extractions of the same archives, and of the macOS `download-server` archive for the macOS ratios |
| `webkit-analysis/` | The analysis of the WebKit runs (RESULTS.md §9): `wk-analyze.mjs` and its outputs for Windows (`win-webkit.txt`) and macOS (`mac-webkit.txt`). | `node wk-analyze.mjs <browser out dir> <download-browser out dir> [label]` on `../browser/out` and `../download-browser/out` (Windows) and on the macOS `browser/out` and `download-browser/out` |

Not kept here: the extracted copies of the archives (they are the committed `out.tar.gz` files, unpacked).
