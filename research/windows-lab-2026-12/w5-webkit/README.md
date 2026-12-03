# Lab folder `round-1203\w5-webkit`: the npm project of the WebKit-on-Windows runs (main's T-168, 2026-12-03)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w5-webkit\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full.

The folder installed `playwright-core` 1.61.1 and its WebKit build 2311 for the event-loop-blocking runs of WebKit on Windows (tracker item T-168 on `main`: "Event-loop blocking: the cases left on Windows"; `RESULTS.md` section 9). Those runs, their outputs and the runner `tools/wk-run.mjs` are on `main` in `research/javascript/event-loop-blocking/windows/`, not on this branch. `RESULTS.md` there quotes the `sha512` integrity value that this `package-lock.json` records.

| File | What it is |
|---|---|
| `package.json`, `package-lock.json` | The npm project (2026-12-03 11:12 UTC): `playwright-core` ^1.61.1, locked to 1.61.1 |

How to re-run: `npm ci` here, then the WebKit install and runs as `research/javascript/event-loop-blocking/windows/RESULTS.md` section 9 describes (it sets `PLAYWRIGHT_CORE` to the package folder and the browsers path to `ms-playwright\`).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `ms-playwright/` (352 files, 178 MB): `webkit-2311` (Playwright's WebKit build for Windows), `ffmpeg-1011`, `winldd-1007` | Third-party browser binaries | `npx playwright-core install webkit` with `PLAYWRIGHT_BROWSERS_PATH` set to this folder's `ms-playwright` |
| `node_modules/` (110 files, 12.7 MB): `playwright-core` | Package cache | `npm ci` |
