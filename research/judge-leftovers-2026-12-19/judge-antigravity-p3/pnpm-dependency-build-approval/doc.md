# Judge input: Phase-3 judge: knowledge/nodejs/pnpm-dependency-build-approval.md (commit db35827f; line 41 and Steps 2 skipped)

This file holds an excerpt of 1 doc(s) of the knowledge base, showing only the lines changed or added by commits `61dc3c81` and `db35827f` (plus one unchanged prior `no_cache` claim where noted), under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Approving dependency build scripts in pnpm with `allowBuilds`
Doc D1: `knowledge/nodejs/pnpm-dependency-build-approval.md` · type: how-to · status: verified · applies-to: ["pnpm 12 (the living build settings page, read 2026-12-19 at docs repo commit e19bdde); `allowBuilds` replaced the older build settings in v11", "pnpm 12.21.0 in an app, 2026-12-16, and in one harness probe on Node.js 24.22.1, 2026-12-19 (the `ERR_PNPM_IGNORED_BUILDS` case)"]

## [D1] Steps
1. Run `pnpm install` and note each package the error names. Example from an app on pnpm 12.21.0: the install exited with code 1 and `ERR_PNPM_IGNORED_BUILDS` for `esbuild`, which came in through vite's optional `tsx` peer, while every package was linked and worked ✅[^D1-app]. In a probe on pnpm 12.21.0 with default settings, a project with no `pnpm-workspace.yaml` whose only dependency was a local tarball package with a `postinstall` script gave the same: `pnpm install` exited with code 1 and printed `ERR_PNPM_IGNORED_BUILDS` with the package's name under "Ignored build scripts", and the package was still linked into `node_modules` and loaded, with its script not run ✅[^probe-02].

## References

### D1: `nodejs/pnpm-dependency-build-approval.md`
- [`research/social-network-app-2026-12-16/`](../../research/social-network-app-2026-12-16/README.md) — findings from building an app with pnpm 12.21.0 (entry E3). [^D1-app]
- [`research/judge-leftovers-2026-12-19/harness-probes/probes/probe-02.js`](../../research/judge-leftovers-2026-12-19/harness-probes/probes/probe-02.js) — the `probe-02` block of `research/judge-leftovers-2026-12-19/harness-probes/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-pnpm12:12.21.0` (pnpm 12.21.0 on Node.js 24.22.1, no network; the dependency is the image's tarball `kb-build-fixture` 1.0.0, whose `postinstall` writes a marker file); printed exit 1, the `ERR_PNPM_IGNORED_BUILDS` error, the loaded package and no marker; the harness result is in `research/judge-leftovers-2026-12-19/harness-probes/verdicts/round-1.harness.json`. [^probe-02]
