# Patch-round judge input: excerpt of knowledge/nodejs/pnpm-dependency-build-approval.md (round 3)

Round 3 (patch round 2 of 2) of Task C: re-checks the single Summary sentence replacing round-2 WARN D2-P1.

## [D2] Approving dependency build scripts in pnpm with `allowBuilds`

## [D2] Summary
**TL;DR:** pnpm 12 runs a dependency's build script (`preinstall`, `install`, `postinstall`) only when the package is approved: normally by `true` in `allowBuilds` in `pnpm-workspace.yaml`; also by `build: true` in a `permissions` entry (since v12.11.0) or by `dangerouslyAllowAllBuilds` ✅[^D2-pnpm-build]. For npm dependencies not covered by a `build` entry in `permissions` or by `dangerouslyAllowAllBuilds`, a package not listed in `allowBuilds` is treated as unreviewed, and because `strictDepBuilds` defaults to `true`, `pnpm install` prints an error and exits non-zero (since v12.29.0, unapproved `crate:` dev dependencies fail with `ERR_PNPM_CRATE_BUILD_NOT_APPROVED` whatever `strictDepBuilds` says) ✅[^D2-pnpm-build]; in the app run, `ERR_PNPM_IGNORED_BUILDS` occurred even though every package was linked ✅[^D2-app]. The fix is a decision per package: `true` to run its build, `false` to skip it.

## References

### D2: `nodejs/pnpm-dependency-build-approval.md`
- [Build Settings](https://pnpm.io/settings/build) — pnpm, living (read 2026-12-19; source `docs/settings/build.md` at commit e19bdde of the pnpm.io repository). Rank 1. Backs: `strictDepBuilds`, `allowBuilds` and its key forms, placeholders written during install, `pnpm approve-builds` and `--allow-build`, the settings removed in v11, `dangerouslyAllowAllBuilds`. [^D2-pnpm-build]
- [`research/social-network-app-2026-12-16/`](../../research/social-network-app-2026-12-16/README.md) — findings from building an app with pnpm 12.21.0 (entry E3). [^D2-app]
