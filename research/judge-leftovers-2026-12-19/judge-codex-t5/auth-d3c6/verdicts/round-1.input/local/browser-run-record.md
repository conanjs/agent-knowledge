# Browser probe for D3-C6: the harness runtime `browser1` (2026-12-19)

Tracker item T-s8sf27. `D3-C6` in `knowledge/nestjs/security-and-observability/authentication-and-authorization.md` (a web-side Next.js Proxy check for the session cookie has to accept the cookie name in use) rested only on the app report `[^app]`. The knowledge-judge rated it `not_checkable`: checking it needs a browser, and design §3.6 left browser probes out of v1 (`../harness-probes/README.md`, row `D3-C6`). V decided to add a browser runtime. This folder holds that runtime's first run: `doc.md` (the tagged blocks), `probes/` (as the harness extracted them) and `verdicts/round-1.harness.json`. Nobody has judged the doc change yet: another agent will.

## The runtime

| What | Value |
|---|---|
| Tag | `browser1` (harness `RUNTIMES` table) |
| Image | `kb-probe-browser1:1.66.1`, id `sha256:e281d312ea41b17eeed225a7ba948afe0ffe827264c3595a51f076deaae41307`, 1.75 GB (`docker image inspect`: 1,752,152,910 bytes) |
| Definition | `frameworks/knowledge/tools/run-code-harness/images/browser1.Dockerfile`; build once, with network access: `docker build -t kb-probe-browser1:1.66.1 - < browser1.Dockerfile` (about 2 minutes here, 65 s of it the install) |
| Packages, all pinned and installed at image build time | Playwright 1.66.1 and its Chrome Headless Shell 161.0.8219.4 (`chromium-headless-shell` v1260; `npx playwright install --with-deps --only-shell chromium`, which also installs the system libraries and fonts the browser needs and Playwright's FFmpeg); next 16.5.2, react 19.3.1, react-dom 19.3.1; `@nestjs/authentication` 1.0.0, `@nestjs/common`, `@nestjs/core` and `@nestjs/platform-express` 12.6.3, reflect-metadata 0.2.2, rxjs 7.8.2 |
| Base | `node:24.22.1-bookworm-slim` (Node.js 24.22.1, Debian 12) |
| Limits | 180 s, 1 CPU, 2 GB memory, 1024 processes, 1 GB `/tmp` |
| Sandbox flags (recorded in `harness.json`) | `--network none --read-only --tmpfs /tmp:rw,exec,nosuid,size=1g --cpus 1 --memory 2g --pids-limit 1024 --cap-drop ALL --security-opt no-new-privileges --user 65534:65534`: the same flags as every runtime, with only the limits raised |

Why these choices:
- **Not built on `next16` or `nestauth1`.** Those images are Alpine. Playwright's Docker page says "Alpine Linux and other distributions that are based on the musl standard library are not supported", and its system requirements list Debian 12. So the image starts from the Debian 12 variant of the same Node.js and installs the same app packages at the same versions as `next16` plus `nestauth1`, next to Playwright.
- **Only the headless shell.** Headless launches use it, so the full Chromium is not installed (`--only-shell`, Playwright docs "Browsers").
- **`PLAYWRIGHT_BROWSERS_PATH=/opt/kb/ms-playwright`.** At run time `HOME` is `/tmp`, and Playwright would otherwise look for its browsers under it.
- **No extra container setting for Chromium.** Playwright's Docker page recommends `--ipc=host`, so Chromium does not run out of memory, and a seccomp profile with a non-root user for Chromium's own sandbox. `--ipc=host` shares the host's IPC namespace, and a seccomp profile that allows the sandbox's namespaces loosens the container for every process in it. Neither was needed. Playwright 1.66.1 starts Chromium with `--disable-dev-shm-usage` (`playwright-core/lib/coreBundle.js` line 37133 in the image), so it keeps shared memory in `/tmp` rather than Docker's 64 MB `/dev/shm`. It also passes `--no-sandbox` unless `chromiumSandbox: true` (lines 46057–46058; the docs give `false` as the default). The container is then the browser's only sandbox, as for any probe process, and the browser only loads pages the probe itself serves on loopback. Design §3.6 now says this.
- **180 s.** One `next build` plus one browser run fits: `probe-05` below (`next dev`, an API, eight page loads) took 13.7 s, and `probe-03` of `../harness-probes` ran two `next build`s in 17.3 s.

## Harness changes

- `run-code-harness.mjs`: the `browser1` row, and `sandboxOf(runtime)`, the `docker run` flags of one probe, now used both to start the container and to record a `sandbox` string per runtime in `harness.json`. The flags are the ones the harness passed before; only where they are written changed.
- `tests/run-code-harness.feature`: `browser1` in the app-runtime outline (image `kb-probe-browser1:1.66.1`, 180 s); the first scenario checks the default `sandbox` string (`node24`); a new scenario, "The browser runtime gets the same sandbox as every runtime, with only its limits raised", checks the whole `browser1` `sandbox` string. As before, no scenario starts a container (scenarios run without Docker), so the scenarios prove the flags the harness gives `browser1`; `probe-06` below proves, once, that the runtime works and that the sandbox holds inside a real container.
- DD-6 (`frameworks/knowledge/schemas/deep-dive.schema.md`) and its validator scenario list `browser1`.
- Design §3.6 (`frameworks/knowledge/research-agent.design.md`): the v1 browser exclusion now excepts `browser1` only; the app-runtime list, the limits, a paragraph on Chromium in the sandbox, and three Playwright doc references (read 2026-12-19).
- Not changed: `frameworks/knowledge/agents/research-orchestrator/body.md` (another agent is editing its runtime list; `browser1` is to be added there at merge).

Scenario results: `pnpm run verify-before-commit` passes, 142 scenarios, 899 steps; the validator passes with 35 warnings, none in the files changed here.

## Probes

Command: `node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/browser-probe-claude 1`, one run, 2026-12-19, Docker 29.9.2, kernel 6.18.58.1-microsoft-standard-WSL2: 2 probes, 2 `pass`, exit 0.

| Probe | Backs | What it does | Result (its `result:` line), time |
|---|---|---|---|
| `probe-05` | `D3-C6` | `next dev` 16.5.2 on `http://localhost:3000` rewrites `/api/:path*` to `@nestjs/authentication` 1.0.0 (NestJS 12.6.3) on `http://localhost:4000`, with `http://localhost:3000` in `session.trustedOrigins`, as in the app. Chromium opens the sign-in page and signs in with `fetch`, then opens three private pages behind a Proxy that only checks that a cookie with an accepted name exists, and otherwise redirects to `/sign-in`: accepting `__Host-sid` or `sid` (the app's list), only `__Host-sid`, only `sid`. The API runs with `cookie.secure: false`, then with the default cookie settings, each with a fresh browser context | `pass`, 13.7 s. "cookie.secure false: sign-in 200, browser stored sid; Proxy accepting __Host-sid or sid: opened (200), only __Host-sid: redirected to /sign-in, only sid: opened (200); default cookie settings: sign-in 200, browser stored __Host-sid (Secure); Proxy accepting __Host-sid or sid: opened (200), only __Host-sid: opened (200), only sid: redirected to /sign-in". Its log also shows the `Set-Cookie` headers: `sid=<value>; Max-Age=3600; Path=/; HttpOnly; SameSite=Lax`, and `__Host-sid=<value>; Max-Age=3600; Path=/; HttpOnly; Secure; SameSite=Lax` |
| `probe-06` | the runtime itself | Starts Chromium, renders a page, opens `http://1.1.1.1/`, reads the browser processes' flags from `/proc`, and tries a write outside `/tmp` | `pass`, 1.6 s. "uid 65534; write to /opt/kb: EROFS; /dev/shm 64 MB; page rendered: rendered; http://1.1.1.1: net::ERR_INTERNET_DISCONNECTED; browser started with --no-sandbox: yes, --disable-dev-shm-usage: yes" |

How each probe can fail: it prints a `result:` line built from what it saw (cookie names, statuses, the URL the browser ended on and the page text, error codes, flags), and `expect=stdout:` names that whole line. Any other outcome prints another line, and the probe fails.

Two things the run showed beyond the doc's claim, not added to the doc:
- Chromium 161 stored the default `__Host-sid` cookie, which is `Secure`, from `http://localhost:3000`, so the default cookie settings also worked over plain HTTP on `localhost`.
- The browser's `fetch` sent `Origin: http://localhost:3000` and `Sec-Fetch-Site: same-origin`, and the API answered 200 through the rewrite with the origin in `session.trustedOrigins`. `probe-04` sent `Origin` with no `Sec-Fetch-Site`. Whether a browser's same-origin request would pass without the `trustedOrigins` entry was not run.

## The doc change

`knowledge/nestjs/security-and-observability/authentication-and-authorization.md`, Edge cases, the rewrite row, column 3. The run agrees with the doc; nothing it said was wrong.

- Before: "…for example with `cookie.secure: false` ✅[^docs-authn], so a web-side check for the cookie, such as an optimistic Next.js Proxy check, has to accept the name in use: the app's Proxy accepts both, and found `sid` in development ✅[^app]"
- After: "…for example with `cookie.secure: false` ✅[^docs-authn]. In a probe in which Chromium 161.0.8219.4 (Playwright 1.66.1) signed in through that rewrite to `@nestjs/authentication` 1.0.0 behind `next dev` 16.5.2 on `http://localhost:3000`, the browser stored `sid` with `cookie.secure: false` and `__Host-sid` (`Secure`) with the default cookie settings, and a Next.js Proxy check that only looks for whether the cookie exists opened the page when it accepted the name in use and otherwise redirected to sign-in: one that accepts `__Host-sid` or `sid` opened it both times, one that accepts only `__Host-sid` redirected with `sid`, and one that accepts only `sid` redirected with `__Host-sid` ✅[^probe-05]. The app's Proxy accepts both names, and in Microsoft Edge it found `sid` in development ✅[^app]"
- The rule "has to accept the name in use" became the observation that shows it, with its versions (design §3.6: a claim a probe alone backs is worded as an observation). The app sentence stays on `[^app]`, now naming Microsoft Edge as the app report does (`research/social-network-app-2026-12-16/README.md`, E4).
- A References entry for `[^probe-05]`; Verification status 31 → 32 (one new ✅); `applies-to` now names the two probes and Chromium 161.0.8219.4 with Playwright 1.66.1 (same keys); `last-updated` stays 2026-12-19; LF endings.
- Review (`plugin/skills/review-knowledge-doc/SKILL.md` steps 2–3): the doc read in full. The probe sentence stands alone, names its versions, mode (`next dev`, headless Chromium), settings and host, and the `Set-Cookie` attributes it saw match How it works step 3. The only removed text is the clause reworded above. No other section repeats it. Front matter keys unchanged.

## Lab and cleanup

Before the harness run, the probes ran as scratch runs with the harness's flags, from a scratch folder outside the repo: `probe-06` once, `probe-05` twice (the second time after its result labels were reworded). The harness run above is the recorded result. Afterwards the scratch folder was removed; the scratch containers ran with `--rm` and the harness's own too, so no container or volume was left. The image `kb-probe-browser1:1.66.1` stays for other agents, with the shared runtime images; the coordinator removes them at the end. Docker's build cache from this build was not pruned, since a prune would also hit other agents' cache, and Docker's disk was not compacted.

## Left

- `frameworks/knowledge/agents/research-orchestrator/body.md` does not list `browser1` yet (the coordinator adds it at merge).
- Nobody has judged the doc change.
