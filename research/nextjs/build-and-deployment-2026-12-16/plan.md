# Plan: Next.js 16 build, run and upgrade (research run 2026-12-16)

## Question
How is a Next.js 16 app built, run and upgraded? Covers `proxy.ts` (the former `middleware.ts`), Turbopack as the default bundler, the React Compiler option, build output modes, self-hosting, the release and support policy, and the 15 → 16 upgrade. Baseline facts from the request, which workers confirm against a source: 16.x is Active LTS (released 2025-10-21, latest 16.5.2, needs Node.js >=20.9.0); 15.x is Maintenance LTS with security releases through 2027-01-31.

## Sub-questions per profile
- **taxonomy**: the official names and boundaries of the parts: `proxy` / `proxy.ts` (and its relation to the former `middleware`, plus the name of its runtime), `matcher`, Turbopack, the React Compiler option (`reactCompiler`), `output` modes (`standalone`, `export`, the default Node.js server with `next start`), adapters, `cacheHandler` / `cacheHandlers`, `instrumentation`, build ID / deployment ID (version skew), Active LTS vs Maintenance LTS vs canary. Each term must come from a Rank 1 or Rank 3 source and say what it names.
- **ground-truth**: exact behaviour and values from the official docs and source: what `proxy.ts` runs on (runtime, location, `matcher` syntax and limits, what it can return); Turbopack as default for `next dev` and `next build` and the flag or option to opt out (Webpack); how to enable the React Compiler and its requirements; what `next build` emits per output mode, what `output: 'standalone'` copies and leaves out, the features static export does not support; self-hosting: when environment variables are inlined (build time, `NEXT_PUBLIC_`) vs read at runtime, the default cache and `cacheHandler` / `cacheHandlers` for several instances, image optimization when self-hosted, streaming behind a reverse proxy (buffering), build ID and `deploymentId` for version skew, `instrumentation.ts` `register`; the support policy (Active vs Maintenance LTS, durations, canary); the 15 → 16 upgrade: minimum Node.js and TypeScript and browser versions, breaking changes, removals, renamed options and the codemods (`npx @next/codemod`).
- **practitioner**: how teams actually build and run it: the official deploying and production-checklist guidance, the Next.js 16 release post, official Docker examples (`with-docker`), deploying several instances behind a load balancer or on Kubernetes, how upgrades from 15 went (the codemod output, what had to be fixed by hand). Concrete commands, Dockerfiles and config with their real output where the source shows it.
- **pitfall**: the false beliefs and what goes wrong, with the harm stated by the source: (1) "middleware / proxy is the place to do authorization": official authentication guidance and the CVE-2025-29927 middleware-bypass advisory (affected versions, fix, impact); (2) "Next.js only runs properly on Vercel"; (3) "static export supports every feature"; (4) "`NEXT_PUBLIC_` variables can be changed at runtime"; (5) "the in-memory cache is fine with several instances". Also version skew during rolling deploys, missing static files in a standalone image, and proxy buffering breaking streaming, if sources record them.

## Out of scope
- Rendering and routing (Server/Client Components, streaming as a rendering model, navigation) and data fetching and the caching layers (`use cache`, revalidation, Server Functions): sibling runs cover them; this doc touches them only for `cacheHandler(s)` on several instances and streaming behind a proxy.
- React itself (see `knowledge/react/`); the Pages Router beyond upgrade notes; Vercel-platform product features beyond "what is Vercel-specific vs portable".
- General container, Kubernetes, config and token-security material already in the knowledge base (linked, not repeated):
  - `knowledge/operations/config-at-startup.md`: environment variables as config, validating at startup.
  - `knowledge/security/jwt-storage-and-revocation-deep-dive.md`: sessions, cookies and tokens (where authorization data lives).
  - `knowledge/kubernetes/workloads/deployments-and-rollouts.md`: rolling updates (context for version skew).
  - `knowledge/kubernetes/volumes-secrets-and-projected.md`: delivering runtime config and secrets to pods.
  - `knowledge/kubernetes/container-cpu-memory-limits-deep-dive.md`: container limits for the Node.js server.
  - `knowledge/js-runtime/index.md`: Node.js runtime behaviour.
  - `knowledge/web-apis/index.md`: HTTP API design and HTTP versions.
  - Siblings: `knowledge/nextjs/rendering-and-routing/index.md`, `knowledge/nextjs/data-and-caching/index.md` (empty indices so far).

## Settings
- Doc topic: `nextjs/build-and-deployment` (folder exists, empty index). Doc path in the run: `RUN/doc.md`, schema `deep-dive/v1`.
- MODE: `full-verified`. CAP: 4 sources per profile.
- Rate limits: eight other sessions fetch at the same time; each worker backs off on a 429 or a refused fetch instead of retrying hard, and falls back to the docs' Markdown source in github.com/vercel/next.js/tree/canary/docs (Rank 1) when a page saves badly.

## Seeds per profile
- taxonomy: https://nextjs.org/docs/app/getting-started/proxy
- ground-truth: https://nextjs.org/docs/app/api-reference/file-conventions/proxy , https://nextjs.org/docs/app/getting-started/deploying , https://nextjs.org/docs/app/guides/self-hosting , https://nextjs.org/docs/app/guides/static-exports , https://nextjs.org/docs/app/guides/upgrading/version-16 , https://nextjs.org/support-policy
- practitioner: https://nextjs.org/blog/next-16 , https://nextjs.org/docs/app/guides/production-checklist
- pitfall: https://nextjs.org/docs/app/guides/authentication , https://nextjs.org/blog/cve-2025-29927

Ground-truth has six seeds for a cap of 4: the worker keeps the four that carry the most facts and may cite the rest only if the cap allows.

## Token estimate
- Workers: 4 x about 135k = about 540k.
- Judge: at most 80 claims x about 2,600 = about 210k per round; 1 to 3 rounds = 210k to 630k.
- Orchestrator (reading passages, writing, patching): about 150k to 250k.
- Total: about 0.9M (one judge round) to 1.4M (two patch rounds).
