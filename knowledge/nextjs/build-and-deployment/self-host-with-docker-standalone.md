---
schema: knowledge-doc/v1
type: how-to
topic: nextjs/build-and-deployment
status: verified
applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, Docker 29.9.2, node:24.13.0-slim (Node.js 24.13.0), Windows 11 host with Node.js 24.22.1, headless Edge (Chromium 159)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, docker, standalone, self-hosting, dockerfile, environment-variables]
derived-from: [nextjs/build-and-deployment/build-and-deployment-deep-dive.md]
ranked-sources: true
---

# Self-hosting Next.js in a container with the standalone output

## Summary
**TL;DR:** Set `output: "standalone"`, build with the three-stage Dockerfile of the official `with-docker` example, and start the container with `node server.js` as the non-root `node` user ✅[^docker-file][^docker-readme]. The pitfalls its sources document are static files (the standalone folder does not contain `public` and `.next/static` until they are copied ✅[^output]) and environment variables (`.env` is kept out of the image, and `NEXT_PUBLIC_` values must exist while the image is built ✅[^docker-readme]).
**Use this when:** you containerize a Next.js 16 app for a container platform or Kubernetes, or a container built from the standalone output returns 404 for assets or `undefined` for an environment variable.
**Not this doc:** why the output modes differ and what several containers must share → `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`; the option tables → `nextjs/build-and-deployment/build-and-config-reference.md`.

## Goal & prerequisites
**End state:** an image named `nextjs-standalone-image` whose container listens on port 3000, runs `node server.js` from the standalone output as the `node` user, and gets its secrets at run time.

**Terms.** The *standalone output* is like a packed suitcase: the build puts only what the trip needs into one folder, `.next/standalone`, instead of shipping the whole wardrobe (`node_modules`); the folder can be deployed without installing `node_modules` ✅[^output]. A *multi-stage build* is a Dockerfile with several `FROM` stages, where a later stage copies files out of an earlier one; the example has three, `dependencies`, `builder` and `runner` ✅[^docker-readme][^docker-file].

**Prerequisites:**
- Docker, and Node.js 20+ according to the example's README ✅[^docker-readme]. The floor that Next.js 16 itself sets is higher, 20.9.0: see `nextjs/versions-and-upgrade.md`.
- The example's `Dockerfile` and `.dockerignore`, from the `with-docker` example in the Next.js repository ✅[^docker-readme].
- A lockfile in the project (`package-lock.json`, `yarn.lock` or `pnpm-lock.yaml`): the Dockerfile picks the package manager from it and exits with "No lockfile found." without one ✅[^docker-file].

The example's base image is `node:24.13.0-slim`, set through the `NODE_VERSION` build argument; the README says to keep that argument on the latest Node.js LTS (long-term support) version ✅[^docker-readme].

## Steps
1. Turn on the standalone output in `next.config.js` (or `next.config.ts`) ✅[^docker-readme]:
   ```js
   module.exports = {
     output: "standalone",
   };
   ```
2. Copy the example's `Dockerfile` to the project root ✅[^docker-readme].
3. Copy the example's `.dockerignore` to the project root ✅[^docker-readme]. It excludes `.env`, so a local development file is never copied into the build context or the final image ✅[^docker-readme].
4. Check that the `runner` stage is the one below. It sets `NODE_ENV=production`, `PORT=3000` and `HOSTNAME="0.0.0.0"`, copies `public`, `.next/standalone` and `.next/static` from the `builder` stage, switches to the `node` user, exposes port 3000 and starts `node server.js` ✅[^docker-file]:
   ```dockerfile
   FROM node:${NODE_VERSION} AS runner
   WORKDIR /app
   ENV NODE_ENV=production
   ENV PORT=3000
   ENV HOSTNAME="0.0.0.0"
   # 1. static files that the standalone folder does not contain
   COPY --from=builder --chown=node:node /app/public ./public
   # 2. a .next directory that the node user may write to
   RUN mkdir .next
   RUN chown node:node .next
   # 3. the standalone server, then the hashed assets
   COPY --from=builder --chown=node:node /app/.next/standalone ./
   COPY --from=builder --chown=node:node /app/.next/static ./.next/static
   # 4. drop root, then start
   USER node
   EXPOSE 3000
   CMD ["node", "server.js"]
   ```
   The numbered comments are this doc's; the instructions are the example's. The `.next` directory is created and owned by `node` so that the server can write the prerender cache and optimized images at run time ✅[^docker-readme].
5. Only if a `NEXT_PUBLIC_` value must be in the client bundle: declare it in the `builder` stage, before the build step ✅[^docker-readme]:
   ```dockerfile
   ARG NEXT_PUBLIC_SITE_URL
   ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
   ```
6. Build the image ✅[^docker-readme]:
   ```bash
   docker build -t nextjs-standalone-image .
   ```
   With the value of step 5, add `--build-arg NEXT_PUBLIC_SITE_URL=https://example.com` ✅[^docker-readme].
7. Run the container ✅[^docker-readme]:
   ```bash
   docker run -p 3000:3000 nextjs-standalone-image
   ```
8. Pass secrets and other server-only values at run time, never at build time ✅[^docker-readme]:
   ```bash
   docker run -p 3000:3000 -e MY_SECRET=value nextjs-standalone-image
   ```
   Values read on the server at request time (Route Handlers, dynamically rendered Server Components, Server Actions) are read from the environment when the request happens, so they need nothing at build time; the README prefers this wherever it works, because it keeps one image promotable across environments ✅[^docker-readme]. In the lab run this held for a variable without the `NEXT_PUBLIC_` prefix, while a `NEXT_PUBLIC_` variable read in the same server code showed its build-time value (Verify) ✅[^lab].

**The same output without Docker.** After `next build`, copy the two folders into the standalone folder and start the server ✅[^output]:
```bash
cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
node .next/standalone/server.js
```
To listen on another port or host name, define `PORT` or `HOSTNAME` before running `server.js`; for example `PORT=8080 HOSTNAME=0.0.0.0 node server.js` starts the server on `http://0.0.0.0:8080` ✅[^output].

**Optional build cache.** The Dockerfile's comments offer `--mount=type=cache,target=/app/.next/cache` on the build step to speed up rebuilds, with a stated cost: `.next/cache/fetch-cache` is then not included in the final image, so cached `fetch` responses from the build are not available at run time ✅[^docker-file].

## Verify
Each check gives what the sources say must hold, then what this knowledge base's lab run of 2026-12-16 observed. The lab ran steps 1 to 8 as written, with the step 5 lines for a variable named `NEXT_PUBLIC_LAB`, on next 16.5.2 (Turbopack), Docker 29.9.2 and the `node:24.13.0-slim` base image (Node.js 24.13.0), from a Windows 11 host with Node.js 24.22.1; the image built with exit code 0 ✅[^lab]. The lab results are observations on these versions, not general rules.
- List the build output after `next build`: `ls -a .next/standalone .next/standalone/.next`. Expected: no `public` and no `.next/static` inside ✅[^output]. Observed: `.next/standalone` contained `.next`, `node_modules`, `package.json` and `server.js`; `public` and `.next/static` were not inside ✅[^lab].
- Check the container's user: `docker exec <container> id`. Expected: the `node` user of step 4. Observed: `uid=1000(node) gid=1000(node) groups=1000(node)`, with `/app/.next` owned by `node` and `/app` itself by `root` ✅[^lab].
- Open `http://localhost:3000` in a browser, the README's own check after `docker run` ✅[^docker-readme]. Expected: the app's page, with its CSS, JavaScript and `public` files, because `server.js` serves `public` and `.next/static` automatically once they are in place ✅[^output]. Observed with `curl -i` against the container ✅[^lab]:
  - `/` (a prerendered page): 200, `text/html`, `Cache-Control: s-maxage=31536000`.
  - `/lab.txt` (a file from `public`): 200, `Cache-Control: public, max-age=0`.
  - One `.css` and one `.js` file under `/_next/static/chunks/`: 200, `Cache-Control: public, max-age=31536000, immutable`.
- Counter-check: build a second image from the same Dockerfile without the two `COPY` lines for `public` and `.next/static`. Expected: the files they carry are unavailable from this output ✅[^output]. Observed: `/` still returned 200; `/lab.txt` returned 404 with the HTML not-found page; the same two chunk URLs returned 404 with `text/plain`; the container log had no line about it ✅[^lab].
- Start the container with `-e MY_SECRET=value` and read `process.env.MY_SECRET` in a Route Handler or a dynamically rendered Server Component. Expected: `value`, because such code reads the environment when the request happens ✅[^docker-readme]. Observed with a variable named `LAB_SERVER_VALUE`, absent at build time and passed as `-e LAB_SERVER_VALUE=run-time-server-value`: a dynamically rendered page and a Route Handler both returned `run-time-server-value` ✅[^lab].
- Build with one `NEXT_PUBLIC_` value and run with another. Expected: the browser shows the build's value, because it was inlined while `next build` ran ✅[^docker-readme]. Observed with `--build-arg NEXT_PUBLIC_LAB=build-time-value` and `docker run -e NEXT_PUBLIC_LAB=run-time-value`: 1 file under `/app/.next/static` contained `build-time-value` and 0 contained `run-time-value`, and the browser showed `build-time-value` after hydration ✅[^lab]. Server code showed `build-time-value` as well (a dynamically rendered Server Component and a Route Handler), although `echo $NEXT_PUBLIC_LAB` inside the container printed `run-time-value` ✅[^lab].
- Inspect what shipped: any env file that was present in the build context is in `.next/standalone` and therefore in the image ✅[^docker-readme]. Expected with the example's `.dockerignore`: no `.env` there. Observed: no env file in the container's `/app` ✅[^lab].
- Do not check a standalone build with `next start`. Observed on a build with `output: 'standalone'`: `next start` printed `⚠ "next start" does not work with "output: standalone" configuration. Use "node .next/standalone/server.js" instead.`; the server still answered requests ✅[^lab].

Not run in the lab: the `cp` commands of "The same output without Docker", the `PORT` and `HOSTNAME` overrides, the optional build cache mount, and the Alpine base image of the Troubleshooting table.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Everything under `_next/` and files from `public` return 404 when running `node .next/standalone/server.js`; reported on 15.1.1-canary.18 and closed as not planned, as expected behaviour according to the docs ✅[^issue-74275]. In the lab run on 16.5.2 the page itself still returned 200 while a `public` file and the chunks returned 404, with nothing in the container log ✅[^lab] | The standalone output does not copy `public` or `.next/static` by default ✅[^output] | Copy both folders (the `COPY` lines of step 4, or the `cp` command above), or serve them from a CDN (content delivery network) ✅[^output] |
| A value from `.env` is `undefined` inside the container, although the same code works with `next build && next start` locally ✅[^docker-readme] | The example's `.dockerignore` excludes `.env` ✅[^docker-readme] | Pass it at run time (step 8), or put non-secret defaults in `.env.production`, which is intentionally not ignored ✅[^docker-readme] |
| A `NEXT_PUBLIC_` value is missing or the same in every environment | It is inlined into the JavaScript sent to the browser, so it has to be present while `next build` runs ✅[^docker-readme]; after the build the app no longer responds to changes of it ✅[^env-vars]. In the lab run, server code (a dynamically rendered Server Component and a Route Handler) showed the build-time value too, while the container's environment held another one ✅[^lab] | Pass it as a build argument (steps 5 and 6) ✅[^docker-readme]; for a value that must differ per environment at run time, serve it from your own API ✅[^env-vars] |
| A credential can be read from the image | Secrets passed as build arguments are recoverable from the image history; an env file present in the build context is copied into `.next/standalone`, ships inside the image and is readable by anyone who can pull it ✅[^docker-readme] | Never pass secrets as build arguments; keep credentials out of committed env files and pass them at run time ✅[^docker-readme]. To remove copied files after the build: `rm -f .next/standalone/.env .next/standalone/.env.production`, then set every variable the server needs at run time ✅[^output] |
| Issues with some npm packages after switching the base image to Alpine | Alpine uses musl libc, the slim image glibc; the README chose slim for compatibility and lists when to consider Alpine instead: image size is critical, the npm packages need no native binaries that depend on glibc, all dependencies were tested with musl libc, or the deployment is security-focused ✅[^docker-readme] | Stay on the `slim` tag, or test all dependencies on Alpine first ✅[^docker-readme] |
| Stale pages, failing Server Functions or full reloads once a second container runs | Per-instance caches, per-build encryption keys and version skew ✅[^self-hosting] | See `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` |

## Takeaways
- Use the official three-stage Dockerfile as the base and keep its non-root `USER node` and the writable `.next` directory. [rule-candidate]
- Keep `.env` in `.dockerignore`; pass secrets with `-e` or the platform's environment settings at run time, never as build arguments. [rule-candidate]
- Treat `NEXT_PUBLIC_` values as build inputs: one build argument per value, one image per distinct value.
- When assets return 404 from a standalone server, check the two copied folders before anything else.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/build-and-deployment/build-and-deployment-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run A; raw output in `out/A-*.txt` and `out/B-D1-next-start-log.txt`): next 16.5.2 (Turbopack), react and react-dom 19.3.1, built on Windows 11 with Node.js 24.22.1 and as an image from `node:24.13.0-slim` (Node.js 24.13.0) with Docker 29.9.2, checked with curl and headless Edge (Chromium 159). It showed what `.next/standalone` contained, the container's user, the status codes and `Cache-Control` headers with and without the two `COPY` lines, the build-time and run-time values of two environment variables, and the `next start` warning. [^lab]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: what several instances need. [^self-hosting]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, the copy commands, `PORT` and `HOSTNAME`, removing copied env files. [^output]
- [Environment Variables (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/environment-variables.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `NEXT_PUBLIC_` values fixed after the build. [^env-vars]
- [with-docker Dockerfile (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/Dockerfile) — Vercel / Next.js, 2026. Rank 1. Backs: the runner stage, lockfile detection, the optional build cache mount. [^docker-file]
- [with-docker README (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/README.md) — Vercel / Next.js, 2026. Rank 1. Backs: setup steps, build and run commands, env handling, writable `.next`, base image, Node.js prerequisite. [^docker-readme]
- [output standalone breaks serving static from public and everything in _next/* (issue 74275)](https://github.com/vercel/next.js/issues/74275) — GitHub issue, 2024. Rank 6. Backs: missing static files in standalone. [^issue-74275]

## Related
- `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` — what the standalone output is, and what a second container changes.
- `nextjs/build-and-deployment/build-and-config-reference.md` — the environment-variable and output-mode tables.
- `kubernetes/volumes-secrets-and-projected.md` — delivering run-time config and secrets to pods.
- `kubernetes/container-cpu-memory-limits-deep-dive.md` — limits for the Node.js server container.
