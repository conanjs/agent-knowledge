# Patch-round judge input: excerpts of knowledge/nodejs/pnpm-dependency-build-approval.md (round 2)

Round 2 of Task C (app findings judge). Holds only the 5 patched lines replacing round-1 WARN findings D2-C2, D2-C6, D2-C9, D2-C12, and D2-C22.

## [D2] Approving dependency build scripts in pnpm with `allowBuilds`

## [D2] Summary
**TL;DR:** pnpm 12 runs a dependency's build script (`preinstall`, `install`, `postinstall`) only when the package is approved: normally by `true` in `allowBuilds` in `pnpm-workspace.yaml`; also by `build: true` in a `permissions` entry (since v12.11.0) or by `dangerouslyAllowAllBuilds` ✅[^D2-pnpm-build]. For npm dependencies not covered by `permissions` or `dangerouslyAllowAllBuilds`, a package not listed in `allowBuilds` is treated as unreviewed, and because `strictDepBuilds` defaults to `true`, `pnpm install` prints an error and exits non-zero (since v12.29.0, `crate:` dev dependencies fail with `ERR_PNPM_CRATE_BUILD_NOT_APPROVED` whatever `strictDepBuilds` says) ✅[^D2-pnpm-build]; in the app run, `ERR_PNPM_IGNORED_BUILDS` occurred even though every package was linked ✅[^D2-app]. The fix is a decision per package: `true` to run its build, `false` to skip it.

## [D2] Steps
…
2. Open `pnpm-workspace.yaml`. During install, pnpm automatically adds dependencies with ignored builds that are not yet listed in `allowBuilds`, with a placeholder value for you to set to `true` or `false` (except `crate:` dev dependencies since v12.29.0, which are not added to `allowBuilds` for you) ✅[^D2-pnpm-build]. Exception: if the file already has a `permissions` setting, pnpm writes build decisions there (`<package>: { build: true }`), and a package's `permissions` entry outranks its `allowBuilds` entry ✅[^D2-pnpm-build].
3. Set each entry. `true` allows the build script to run; `false` disallows it ✅[^D2-pnpm-build]. Packages not listed in `allowBuilds` are disallowed by default and treated as unreviewed; replace any placeholder value with `true` or `false` ✅[^D2-pnpm-build]. The app approved `esbuild`:

## [D2] Verify
- Run `pnpm install`, then `echo $LASTEXITCODE` in PowerShell (`echo $?` in a POSIX shell). Expected: `0`, and no `ERR_PNPM_IGNORED_BUILDS` line. Under `strictDepBuilds: true` (default), `pnpm install` exits non-zero if any dependencies have unreviewed build scripts (other failures, such as `ERR_PNPM_CRATE_BUILD_NOT_APPROVED`, also fail the install) ✅[^D2-pnpm-build].

## [D2] Rollback
Remove the package's key from `allowBuilds`, or set it to `false`, and run `pnpm install` again. With the key removed (and assuming `strictDepBuilds` stays `true`, no `permissions` entry covers the package, and `dangerouslyAllowAllBuilds` is not `true`), the package is treated as unreviewed and the install fails as before ✅[^D2-pnpm-build].

## References

### D2: `nodejs/pnpm-dependency-build-approval.md`
- [Build Settings](https://pnpm.io/settings/build) — pnpm, living (read 2026-12-19; source `docs/settings/build.md` at commit e19bdde of the pnpm.io repository). Rank 1. Backs: `strictDepBuilds`, `allowBuilds` and its key forms, placeholders written during install, `pnpm approve-builds` and `--allow-build`, the settings removed in v11, `dangerouslyAllowAllBuilds`. [^D2-pnpm-build]
- [`research/social-network-app-2026-12-16/`](../../research/social-network-app-2026-12-16/README.md) — findings from building an app with pnpm 12.21.0 (entry E3). [^D2-app]
