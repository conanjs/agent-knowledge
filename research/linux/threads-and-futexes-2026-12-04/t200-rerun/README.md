# T-200 re-run of the threads and futexes lab (row L2), 2026-12-04

Draft written before the main run; completed after it.

## Run-time estimate (written before the main run)

- Smoke (`smoke.sh`): under 1 minute.
- Main run (`run-all.sh`): under 2 minutes; every Python step has a 60-second `timeout`, and the X3 process sleeps at most 30 seconds.
