# Number check of the E7w write-up (2026-12-03)

Scripts and output that re-derived, from the raw lab files, every number that commits 27cc115 and a3a2d81 added to the
three V8 deep dives, the engine catalog and seven best-practice docs (Electron 45.6.0 run as Node on Windows 11 x64,
"E7w"). Run on 2026-12-03 on the same laptop, read-only, after the timing runs; nothing here was timed.

## Inputs
- E7w raw outputs: `D:\Company\labs-windows\js\out\electron-45.6.0\<doc>\<script>__electron__r<N>.txt` and `runs.csv`
  (files with `__b14__` are the 14.1-mask copies).
- W (Node.js 24.22.1 on the same laptop, 2026-12-02): `D:\Company\labs-windows\js\out\<doc>\<script>__24.22.1__r<N>.txt`
  (`__24.22.1__norm__r<N>` for lazy-timing, code-cache and compile-cache).
- E7 (Electron 43.7.7 on macOS): checked only against the docs as they were at 61e6832 (`git show 61e6832:<path>`), since
  its raw files are on the Mac.

## Files
| File | What |
|---|---|
| `recompute.py` | recomputes every E7w and W figure; prints per-run medians, per-run ratios and range-end ratios |
| `recompute-out.txt` | its output |
| `cpu_subsets.py` | start-CPU range and median of the 87 timing runs, per doc |
| `claimcount.py` | the stated "Verified: N" counts against the ✅ marks, before and after (ends with a TypeError on the two deep dives that have no "Verified:" line; the other rows printed) |
| `extract_added.py` | the word-level added text of the best-practice diff |
| `e7w-fix.mjs` | the eight text corrections applied after the check (exact before and after strings) |

Not kept: the diffs and the before/after copies of the docs the check read, since `git diff 61e6832..a3a2d81` and
`git show <commit>:<path>` give them back.

## Result
109 rows (a row is one figure, or a tight group from one sentence): 106 match, 2 did not, 1 could not be derived.
- **Fixed, W figures:** `forEach` against the index loop in loops-bench B on W was written 3.57 to 3.62 per run; 42.9 /
  12.0 = 3.575, rounded once in decimal 3.58 (the 3.57 came from binary floating point). `prealloc` on W was written 3.8 to
  4.9 times; from the range ends 12.23 / 2.47 = 4.95, so 3.8 to 5.0, and 4.0 to 4.7 per run (3.98, 4.70, 4.44). The
  second one was already in the docs before E7w (2026-12-02 text), in the object deep dive twice and numbers-and-arrays
  twice; all four now say 3.8 to 5.0 (range ends), the deep dive also 4.0 to 4.7 per run.
- **Kept, restored:** the new E7w comparison for `dicttime` quoted W as "12.6 and 13.4 times" and left out W's third run
  (6.8 times, fast read 0.97 ms); the comparison now names it.
- **Scoped:** functions-and-optimization and measuring-performance gave the start-CPU range of all 87 runs; they now also
  give the range of the runs they cite (45 compiler-pipeline and engine-catalog runs: 4.4 to 14.3 %, median 7.9 %; 15
  compiler-pipeline runs: 5.4 to 13.6 %, median 8.7 %), recomputed from `runs.csv`.
- **Not derived:** "Every accept and reject line was E7's" for code-cache: the docs at 61e6832 print 2 of E7's 5 lines
  (both match); the other 3 are only on the Mac.
- The snapshot claim holds: all 3 runs exit 1 with `ERR_NOT_BUILDING_SNAPSHOT` at `setDeserializeMainFunction`, and they
  are the only non-zero exits of the 87 runs.
