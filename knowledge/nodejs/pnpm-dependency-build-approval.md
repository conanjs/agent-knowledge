---
schema: knowledge-doc/v1
type: how-to
topic: nodejs
status: verified
applies-to: ["pnpm 12 (the living build settings page, read 2026-12-19 at docs repo commit e19bdde); `allowBuilds` replaced the older build settings in v11", "pnpm 12.21.0 in an app, 2026-12-16, and in one harness probe on Node.js 24.22.1, 2026-12-19 (the `ERR_PNPM_IGNORED_BUILDS` case)"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pnpm, install, build-scripts, postinstall, allowBuilds, strictDepBuilds, ERR_PNPM_IGNORED_BUILDS, onlyBuiltDependencies, supply-chain, pnpm-workspace-yaml]
ranked-sources: true
---

# Approving dependency build scripts in pnpm with `allowBuilds`

## Summary
**TL;DR:** pnpm 12 runs a dependency's build script (`preinstall`, `install`, `postinstall`) only when the package is approved: normally by `true` in `allowBuilds` in `pnpm-workspace.yaml`; also by `build: true` in a `permissions` entry (since v12.11.0) or by `dangerouslyAllowAllBuilds` ✅[^pnpm-build]. For npm dependencies not covered by a `build` entry in `permissions` or by `dangerouslyAllowAllBuilds`, a package not listed in `allowBuilds` is treated as unreviewed, and because `strictDepBuilds` defaults to `true`, `pnpm install` prints an error and exits non-zero (since v12.29.0, unapproved `crate:` dev dependencies fail with `ERR_PNPM_CRATE_BUILD_NOT_APPROVED` whatever `strictDepBuilds` says, and their keys are not added to `allowBuilds` for you) ✅[^pnpm-build]; in the app run, `ERR_PNPM_IGNORED_BUILDS` occurred even though every package was linked ✅[^app]. The fix is a decision per package: `true` to run its build, `false` to skip it.
**Use this when:** `pnpm install` fails with `ERR_PNPM_IGNORED_BUILDS`; a guide tells you to add `onlyBuiltDependencies`; or `pnpm-workspace.yaml` gained `allowBuilds` entries that nobody wrote.
**Not this doc:** how typing `pnpm` reaches an executable on Windows (nvm, corepack) → `nodejs/node-nvm-corepack-pnpm-yarn-architecture.md`.

## Goal & prerequisites
**End state:** every dependency with a build script is listed in `allowBuilds` with `true` or `false`, and `pnpm install` exits with code 0.

**Needed:**
- pnpm 11 or later. The settings `onlyBuiltDependencies`, `onlyBuiltDependenciesFile`, `neverBuiltDependencies`, `ignoredBuiltDependencies` and `ignoreDepScripts` were removed in v11 and replaced by `allowBuilds` ✅[^pnpm-build], so advice that names them is for older versions.
- Write access to the workspace root's `pnpm-workspace.yaml`, where `allowBuilds` lives ✅[^pnpm-build].
- A decision on each package: does it need its build to work? A build script runs code from the package on your machine at install time, so approving it means trusting the package.

## Steps
1. Run `pnpm install` and note each package the error names. Example from an app on pnpm 12.21.0: the install exited with code 1 and `ERR_PNPM_IGNORED_BUILDS` for `esbuild`, which came in through vite's optional `tsx` peer, while every package was linked and worked ✅[^app]. In a probe on pnpm 12.21.0 with default settings, a project with no `pnpm-workspace.yaml` whose only dependency was a local tarball package with a `postinstall` script gave the same: `pnpm install` exited with code 1 and printed `ERR_PNPM_IGNORED_BUILDS` with the package's name under "Ignored build scripts", and the package was still linked into `node_modules` and loaded, with its script not run ✅[^probe-02].
2. Open `pnpm-workspace.yaml` if it exists; otherwise create it at the project root and add an `allowBuilds` map with the package keys from the error. The saved Build Settings page says that during install pnpm adds dependencies with ignored builds that are not yet listed in `allowBuilds` to `pnpm-workspace.yaml` with placeholder values for you to set to `true` or `false` (see the `crate:` exception in Summary) ✅[^pnpm-build]. It does not specify whether install creates a missing file, so do not rely on a file or placeholder being present. Exception: if the file already has a `permissions` setting, pnpm writes build decisions there (`<package>: { build: true }`), and a package's `permissions` entry outranks its `allowBuilds` entry ✅[^pnpm-build].
3. Set each entry. `true` allows the build script to run; `false` disallows it ✅[^pnpm-build]. Packages not listed in `allowBuilds` are disallowed by default and treated as unreviewed; replace any placeholder value with `true` or `false` ✅[^pnpm-build]. The app approved `esbuild`:
   ```yaml
   allowBuilds:
     esbuild: true
   ```
   A key can also name exact versions, such as `nx@21.6.0: false`; a git or tarball dependency is approved only by its exact resolved path or its repository URL, never by its name alone ✅[^pnpm-build].
4. Instead of editing by hand, `pnpm approve-builds`, or the `--allow-build` flag of `pnpm add` for a new dependency, writes its entries to the same place ✅[^pnpm-build].
5. Commit `pnpm-workspace.yaml` with the lockfile, so every clone and the CI (continuous integration) server make the same decisions.

## Verify
- Run `pnpm install`, then `echo $LASTEXITCODE` in PowerShell (`echo $?` in a POSIX shell). Expected: `0`, and no `ERR_PNPM_IGNORED_BUILDS` line. Under `strictDepBuilds: true` (default), `pnpm install` exits non-zero if any dependencies have unreviewed build scripts ✅[^pnpm-build], so setting every such package to `true` or `false` in `allowBuilds` (replacing any placeholder present, and using the exact key the error shows for a git-hosted or named-registry package) clears that failure and yields `0` unless another error occurs (for example, the `crate:` exception in Summary).
- Read `allowBuilds` in `pnpm-workspace.yaml`. Expected: no placeholder value is left; each key is `true` or `false`.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `pnpm install` exits non-zero with `ERR_PNPM_IGNORED_BUILDS`, although the app runs | A dependency's build script is unreviewed, and `strictDepBuilds` (default `true`) turns that into an error ✅[^pnpm-build][^app] | Set the package to `true` or `false` in `allowBuilds` (Steps 2–3). Setting `strictDepBuilds: false` turns the error into a warning ✅[^pnpm-build] but leaves the decision unmade |
| `allowBuilds` entries appeared in `pnpm-workspace.yaml` that nobody typed | pnpm adds unlisted packages with ignored builds there during install ✅[^pnpm-build]; the app's log records this as written by pnpm, not by hand ✅[^app] | Expected. Set each value and commit the file |
| `onlyBuiltDependencies` (or `neverBuiltDependencies`, `ignoredBuiltDependencies`) has no effect | Removed in v11 and replaced by `allowBuilds` ✅[^pnpm-build] | Move the names into `allowBuilds` (`onlyBuiltDependencies` names → `true`, the other two → `false`), or run the migration codemod `pnpx codemod run pnpm-v10-to-v11` ✅[^pnpm-build] |
| A git-hosted dependency's build is still blocked after you list its name | A bare name never approves a git or tarball dependency ✅[^pnpm-build] | Use the key the error prints, or `<name>@<git URL>` without `#<ref>` to approve any commit of that repository ✅[^pnpm-build] |
| You want every build to run without a list | — | `dangerouslyAllowAllBuilds: true` runs every dependency's build scripts, now and in future, except those denied with `false` ✅[^pnpm-build]. It approves packages nobody has looked at, so prefer the list |

## Rollback
Remove the package's key from `allowBuilds`, or set it to `false`, and run `pnpm install` again. With the key removed (and assuming `strictDepBuilds` stays `true`, no `permissions` entry covers the package, and `dangerouslyAllowAllBuilds` is not `true`), the package is treated as unreviewed and the install fails as before ✅[^pnpm-build].

## Takeaways
- Treat `ERR_PNPM_IGNORED_BUILDS` as a question to answer per package, `true` or `false` in `allowBuilds`, not as an install failure to silence with `strictDepBuilds: false`. [rule-candidate]
- On pnpm 11 and later, ignore advice that uses `onlyBuiltDependencies`: the setting no longer exists.
- Commit `pnpm-workspace.yaml`: pnpm itself writes entries there during install.

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- [Build Settings](https://pnpm.io/settings/build) — pnpm, living (read 2026-12-19; source `docs/settings/build.md` at commit e19bdde of the pnpm.io repository). Rank 1. Backs: `strictDepBuilds`, `allowBuilds` and its key forms, placeholders written during install, `pnpm approve-builds` and `--allow-build`, the settings removed in v11, `dangerouslyAllowAllBuilds`. [^pnpm-build]
- [`research/social-network-app-2026-12-16/`](../../research/social-network-app-2026-12-16/README.md) — findings from building an app with pnpm 12.21.0 (entry E3). [^app]
- [`research/judge-leftovers-2026-12-19/harness-probes/probes/probe-02.js`](../../research/judge-leftovers-2026-12-19/harness-probes/probes/probe-02.js) — the `probe-02` block of `research/judge-leftovers-2026-12-19/harness-probes/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-pnpm12:12.21.0` (pnpm 12.21.0 on Node.js 24.22.1, no network; the dependency is the image's tarball `kb-build-fixture` 1.0.0, whose `postinstall` writes a marker file); printed exit 1, the `ERR_PNPM_IGNORED_BUILDS` error, the loaded package and no marker; the harness result is in `research/judge-leftovers-2026-12-19/harness-probes/verdicts/round-1.harness.json`. [^probe-02]

## Related
- `nodejs/node-nvm-corepack-pnpm-yarn-architecture.md` — how `pnpm` itself is installed and found on Windows.
- `nodejs/express-service/starting-a-new-project.md` — day-one steps of a Node.js service.
