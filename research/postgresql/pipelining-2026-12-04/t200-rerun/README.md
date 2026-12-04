# T-200 re-run, lab L4 cases Q5–Q6: `ROLLBACK` after a failed pipeline block, and the cost of a Sync per statement (PostgreSQL 18.7, 2026-12-04)

## Run-time estimate (written before the main run)

About 3 minutes: container start ~10 s, apt install ~30–60 s (the original lab: "about 1 minute, most of it apt"), Q5 a few seconds, Q6 smoke (100 inserts) a second, Q6 main run 3 rounds × 3 modes × 10,000 inserts, estimated 1–2 minutes (per-statement commits dominate; Docker Desktop's WSL 2 disk makes each commit's WAL flush cost unknown in advance).
