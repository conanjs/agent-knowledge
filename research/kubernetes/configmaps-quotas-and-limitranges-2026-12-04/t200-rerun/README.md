# T-200 L10 re-run: ConfigMap update delays (K2) and a reaping PID 1 (K3)

Draft written before the main run; completed after it.

## Run-time estimate (written before the run)

- Image preparation (`prep-images.sh`): under 1 min.
- Cluster start (`run.sh up`) and smoke: about 2 min (the original node was `Ready` about 1 min after `docker run`).
- K1 (in `../../custom-resources-operators-webhooks-2026-12-04/t200-rerun/`): about 1 min.
- K2: 5 runs, each a fresh pod (about 10 s) plus up to 180 s of polling; the original run took 89 s, so about 8 to 10 min.
- K3: two pods, each about 50 s (loop, 35 s wait, checks), so about 2 min.
- Total: about 15 min of run time.
