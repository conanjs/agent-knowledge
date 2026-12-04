# Where the lab agents spent their time, and what the checks cost (2026-12-04)

V asked on 2026-12-04 how long the tracker items took and on what, whether the validation scripts and doc checks take long, and whether they need a faster algorithm or a multi-threaded language. This folder holds the scripts and raw outputs behind the answer.

## Machine and data
- Windows 11 x64, Intel i7-10750H (6 cores, 12 threads), Docker Desktop with WSL 2. `docker ps` was empty during the timing runs (`out/check-timings.txt` line 1).
- Agent data: the 96 subagent transcripts of Claude Code session `cc5c2db2-f096-4709-b588-1c5a1813f02a` in `C:\Users\doqua\.claude\projects\D--Company-agent-config\cc5c2db2-f096-4709-b588-1c5a1813f02a\subagents\` (2026-12-02 to 2026-12-04). The transcripts are not copied here: they hold the full agent conversations.

## Method
- `agent-time.mjs`: for every transcript, wall time (first to last timestamp) and, for each tool call, the time from the `tool_use` entry to its `tool_result`, grouped by kind (validator, `verify-before-commit`, `--urls`, Docker lab, build/run, web, git, Edit/Write …). Output: `out/by-tool-kind.txt`, per agent `out/agents.csv`.
- `longest.mjs`: the longest single shell calls and the spread of validator calls. Output: `out/longest-calls.txt`.
- `peritem.mjs`: per agent of the 2026-12-04 doc rounds, minutes in lab runs, checks, web, edits and the rest. Output: `out/per-agent-2026-12-04-rounds.txt`.
- `out/check-timings.txt`: `node -e 0`, the validator and the Cucumber suite, each timed 2–3 times in Git Bash, once through the `node` on PATH and once through the real binary.

Limits:
- Shell calls started with `run_in_background` (141 of them) return at once, so their run time falls under "model and waiting", not under the tool kind.
- Wall time includes time an agent waited for a message or a background run, and parallel agents overlap.
- Categories come from regular expressions over the command text, so a few calls may sit in the wrong group.

## Results
- **All 96 agents:** 92.6 agent-hours of wall time, of which 22.1 h was waiting on tools (`out/agents.csv`, summed). The checks took:
  - the validator: 424 calls, 38.8 min in total, 5.5 s on average, 99 s at most;
  - `verify-before-commit`: 159 calls, 33.1 min, 12.5 s on average;
  - `--urls`: 71 calls, 18.7 min, 15.8 s on average, 182 s at most (`out/by-tool-kind.txt`).

  Together that is about 1.5 h, 1.6% of wall time. Validator and verify calls: p50 3.7 s, p90 23.8 s, max 181 s (`out/longest-calls.txt`, last line).
- **The 12 agents of the 2026-12-04 doc rounds:** 390 min of wall time, of which 121 min were lab runs, 11 min checks, 17 min web, 6 min edits and 229 min model time and waiting (`out/per-agent-2026-12-04-rounds.txt`).
- **The longest single shell calls (183–191 s)** are lab runs and waits for a lab log line, not checks (`out/longest-calls.txt`).
- **`node` on PATH is a shim:** `C:\Users\doqua\AppData\Local\Author Software\nvm\.nodejs\node.exe`, a 736,768-byte executable, not a link to the real binary. `node -e 0` took 2,040–2,042 ms through it and 440–460 ms through `D:\win11-software\nvm\installs\v24.22.1\node.exe` (`out/check-timings.txt`). In PowerShell the same pair measured 1,778–2,105 ms and 253–286 ms.
- **The validator** (792 docs, 122 deep dives, 204 indexes) took 9.5–9.8 s through the shim and 8.0–8.3 s through the real binary.
- **The Cucumber suite (`test-tools`)** took 27.9–28.4 s through the shim and 22.8 s with the real binary first on PATH.
- **CPU profile of the validator** (real binary, `--cpu-prof`, 8.0 s): no single hot spot. The largest entries were module top-level code at 1.4 s, the fence-stripping regex at 0.6 s, file reads at 0.5 s, `section()` at 0.5 s, and the residue regexes at 0.4 s.
- **Fence-stripping cache:** a throwaway copy that cached the result per text ran in 7.2–7.6 s, about 8% faster, with byte-identical output. The copy was deleted and not committed.

## Reading
- The checks are not where agent time goes: lab runs and the agents' own work are.
- A multi-threaded rewrite of the validator could save a few seconds per call. Across these 96 agents, that is minutes out of 92 hours.
- The `node` shim costs about 1.6 s on every `node` start: hooks, the tracker, `pnpm` and every validator call. Pointing PATH at the real binary is a machine setting for V to decide.
- Running the Cucumber suite only when the tools themselves change would save about 23–28 s per docs-only commit. This is a proposal: the suite tests the validator tools, not the docs.
