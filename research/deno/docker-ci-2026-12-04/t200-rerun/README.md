# T-200 re-run, lab L5 (Deno 2.9.8, local) — draft

## Run-time estimate (written before the main run)

About 5 minutes for all of L5 (D1–D5): each case is a few `docker run` calls on the local `denoland/deno:alpine-2.9.8` image with `--network none`; D2 adds one small `docker build` and up to a minute of health-check polling. Durations are not findings here.

(Results and the file table follow after the run.)
