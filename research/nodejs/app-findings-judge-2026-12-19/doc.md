# App findings judge input: 3 docs (commit cdd28a4f; E2–E4 of research/social-network-app-2026-12-16/README.md)

This file holds the three app findings added in commit `cdd28a4f`: excerpts holding the one new Edge cases row from `knowledge/nestjs/data/typeorm-module.md` (`[D1]`) and `knowledge/nestjs/security-and-observability/authentication-and-authorization.md` (`[D3]`), and the full text of the new how-to `knowledge/nodejs/pnpm-dependency-build-approval.md` (`[D2]`). Footnote labels start with the doc id (`[^D1-…]`, `[^D2-…]`, `[^D3-…]`), and the cited References entries are gathered under `## References`. `claims.json` lists every claim to ground (3 in D1, all 22 in D2, 6 in D3). Local artifact references (`[^D*-app]`) are not saved in `cache/` and get `not_checkable` when they are a claim's only source.

## [D1] The NestJS TypeORM module
Doc D1: `knowledge/nestjs/data/typeorm-module.md` · type: concept · status: verified · applies-to: ["NestJS 12.6.3", "@nestjs/typeorm 12.0.3", "TypeORM 1.1.4, pg 8.23.1, PostgreSQL 18.7", "Node.js 24.22.1, TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| `dataSource.query()` or `manager.query()` with `UPDATE … RETURNING` or `DELETE … RETURNING` on PostgreSQL | Resolves to `[rows, affectedCount]`, not to the rows; other statements, such as `SELECT` and `INSERT … RETURNING`, resolve to the rows ✅[^D1-typeorm-pg-qr]. An app on TypeORM 1.1.4 found it when a `rows.length === 0` check on an `UPDATE … RETURNING` never held, and reads such results through a small helper ✅[^D1-app] | The PostgreSQL query runner sets the raw result to `[raw.rows, raw.rowCount]` when the command is `UPDATE` or `DELETE`, and returns that raw result unless a structured result is asked for; `DataSource.query()` and `EntityManager.query()` pass it through ✅[^D1-typeorm-pg-qr][^D1-typeorm-ds] |

## [D2] Approving dependency build scripts in pnpm with `allowBuilds`
Doc D2: `knowledge/nodejs/pnpm-dependency-build-approval.md` · type: how-to · status: verified · applies-to: ["pnpm 12 (the living build settings page, read 2026-12-19 at docs repo commit e19bdde); `allowBuilds` replaced the older build settings in v11", "pnpm 12.21.0 in an app, 2026-12-16 (the `ERR_PNPM_IGNORED_BUILDS` case)"]

## [D2] Summary
**TL;DR:** pnpm 12 runs a dependency's build script (`preinstall`, `install`, `postinstall`) only when the package is approved: normally by `true` in `allowBuilds` in `pnpm-workspace.yaml`; also by `build: true` in a `permissions` entry (since v12.11.0) or by `dangerouslyAllowAllBuilds` ✅[^D2-pnpm-build]. A package with a build script that the list does not name is unreviewed, and because `strictDepBuilds` defaults to `true`, `pnpm install` then exits with a non-zero code and `ERR_PNPM_IGNORED_BUILDS`, even though every package was linked ✅[^D2-pnpm-build][^D2-app]. The fix is a decision per package: `true` to run its build, `false` to skip it.
**Use this when:** `pnpm install` fails with `ERR_PNPM_IGNORED_BUILDS`; a guide tells you to add `onlyBuiltDependencies`; or `pnpm-workspace.yaml` gained `allowBuilds` entries that nobody wrote.
**Not this doc:** how typing `pnpm` reaches an executable on Windows (nvm, corepack) → `nodejs/node-nvm-corepack-pnpm-yarn-architecture.md`.

## [D2] Goal & prerequisites
**End state:** every dependency with a build script is listed in `allowBuilds` with `true` or `false`, and `pnpm install` exits with code 0.

**Needed:**
- pnpm 11 or later. The settings `onlyBuiltDependencies`, `onlyBuiltDependenciesFile`, `neverBuiltDependencies`, `ignoredBuiltDependencies` and `ignoreDepScripts` were removed in v11 and replaced by `allowBuilds` ✅[^D2-pnpm-build], so advice that names them is for older versions.
- Write access to the workspace root's `pnpm-workspace.yaml`, where `allowBuilds` lives ✅[^D2-pnpm-build].
- A decision on each package: does it need its build to work? A build script runs code from the package on your machine at install time, so approving it means trusting the package.

## [D2] Steps
1. Run `pnpm install` and note each package the error names. Example from an app on pnpm 12.21.0: the install exited with code 1 and `ERR_PNPM_IGNORED_BUILDS` for `esbuild`, which came in through vite's optional `tsx` peer, while every package was linked and worked ✅[^D2-app].
2. Open `pnpm-workspace.yaml`. During install, pnpm has already added each unlisted package with an ignored build to `allowBuilds`, with a placeholder value for you to set to `true` or `false` ✅[^D2-pnpm-build]. Exception: if the file already has a `permissions` setting, pnpm writes build decisions there (`<package>: { build: true }`), and a package's `permissions` entry outranks its `allowBuilds` entry ✅[^D2-pnpm-build].
3. Set each entry. `true` allows the build script to run; `false` disallows it ✅[^D2-pnpm-build]. Either value makes the package reviewed: only unlisted packages count as unreviewed ✅[^D2-pnpm-build]. The app approved `esbuild`:
   ```yaml
   allowBuilds:
     esbuild: true
   ```
   A key can also name exact versions, such as `nx@21.6.0: false`; a git or tarball dependency is approved only by its exact resolved path or its repository URL, never by its name alone ✅[^D2-pnpm-build].
4. Instead of editing by hand, `pnpm approve-builds`, or the `--allow-build` flag of `pnpm add` for a new dependency, writes its entries to the same place ✅[^D2-pnpm-build].
5. Commit `pnpm-workspace.yaml` with the lockfile, so every clone and the CI (continuous integration) server make the same decisions.

## [D2] Verify
- Run `pnpm install`, then `echo $LASTEXITCODE` in PowerShell (`echo $?` in a POSIX shell). Expected: `0`, and no `ERR_PNPM_IGNORED_BUILDS` line. The error and the non-zero exit come only from dependencies whose build scripts are unreviewed ✅[^D2-pnpm-build], so a run where every such package is listed has none.
- Read `allowBuilds` in `pnpm-workspace.yaml`. Expected: no placeholder value is left; each key is `true` or `false`.

## [D2] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `pnpm install` exits non-zero with `ERR_PNPM_IGNORED_BUILDS`, although the app runs | A dependency's build script is unreviewed, and `strictDepBuilds` (default `true`) turns that into an error ✅[^D2-pnpm-build][^D2-app] | Set the package to `true` or `false` in `allowBuilds` (Steps 2–3). Setting `strictDepBuilds: false` turns the error into a warning ✅[^D2-pnpm-build] but leaves the decision unmade |
| `allowBuilds` entries appeared in `pnpm-workspace.yaml` that nobody typed | pnpm adds unlisted packages with ignored builds there during install ✅[^D2-pnpm-build]; the app's log records this as written by pnpm, not by hand ✅[^D2-app] | Expected. Set each value and commit the file |
| `onlyBuiltDependencies` (or `neverBuiltDependencies`, `ignoredBuiltDependencies`) has no effect | Removed in v11 and replaced by `allowBuilds` ✅[^D2-pnpm-build] | Move the names into `allowBuilds` (`onlyBuiltDependencies` names → `true`, the other two → `false`), or run the migration codemod `pnpx codemod run pnpm-v10-to-v11` ✅[^D2-pnpm-build] |
| A git-hosted dependency's build is still blocked after you list its name | A bare name never approves a git or tarball dependency ✅[^D2-pnpm-build] | Use the key the error prints, or `<name>@<git URL>` without `#<ref>` to approve any commit of that repository ✅[^D2-pnpm-build] |
| You want every build to run without a list | — | `dangerouslyAllowAllBuilds: true` runs every dependency's build scripts, now and in future, except those denied with `false` ✅[^D2-pnpm-build]. It approves packages nobody has looked at, so prefer the list |

## [D2] Rollback
Remove the package's key from `allowBuilds`, or set it to `false`, and run `pnpm install` again. With the key removed, the package is unreviewed again and the install fails as before ✅[^D2-pnpm-build].

## [D2] Takeaways
- Treat `ERR_PNPM_IGNORED_BUILDS` as a question to answer per package, `true` or `false` in `allowBuilds`, not as an install failure to silence with `strictDepBuilds: false`. [rule-candidate]
- On pnpm 11 and later, ignore advice that uses `onlyBuiltDependencies`: the setting no longer exists.
- Commit `pnpm-workspace.yaml`: pnpm itself writes entries there during install.

## [D2] Verification status
- Verified: 22 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19


## [D3] Authentication and authorization with @nestjs/authentication and @nestjs/authorization
Doc D3: `knowledge/nestjs/security-and-observability/authentication-and-authorization.md` · type: concept · status: verified · applies-to: ["NestJS 12.6.3", "@nestjs/authentication 0.1.8 (run)", "@nestjs/authentication 1.0.0 and Next.js 16.5.2 (an app, 2026-12-16; the rewrite edge case)", "@nestjs/authorization (docs only)", "Node.js 24.22.1, TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| The browser reaches the API only through a Next.js rewrite (web app on `http://localhost:3000`, `/api/:path*` rewritten to `http://localhost:4000/api/:path*`) | Next.js 16.5.2 proxies a rewrite to an external URL with `changeOrigin: true`, which changes `Host` to the target's, and adds `x-forwarded-host` with the original host ✅[^D3-next-proxy][^D3-httpxy]; the browser's `Origin` is still the web app's. The docs say to list the web app's origin in `session.trustedOrigins`, and behind a proxy that rewrites `Host` the public origin too ✅[^D3-docs-authn]. An app on `@nestjs/authentication` 1.0.0 did so: writes sent with `Origin: http://localhost:3000` answered 200, with `Origin: http://evil.example` 401, and in Microsoft Edge every write through the rewrite worked; the case without the entry was not run ✅[^D3-app] | The module judges a write's origin by `Sec-Fetch-Site`, `Origin` and `Host`, and ignores the session cookie on cross-origin writes ✅[^D3-docs-authn]. The cookie's name follows `cookie.secure` (`__Host-sid`, or `sid` when the settings rule out the prefix) ✅[^D3-docs-authn], so a web-side check for the cookie, such as an optimistic Next.js Proxy check, has to accept the name in use: the app's Proxy accepts both, and found `sid` in development ✅[^D3-app] |

## References

### D1: `nestjs/data/typeorm-module.md`
- [PostgresQueryRunner.ts at 1.1.4](https://github.com/typeorm/typeorm/blob/1.1.4/packages/typeorm/src/driver/postgres/PostgresQueryRunner.ts) — TypeORM team, 2026. Rank 1. Backs: Edge cases, the raw result of `UPDATE` and `DELETE`. [^D1-typeorm-pg-qr]
- [DataSource.ts at 1.1.4](https://github.com/typeorm/typeorm/blob/1.1.4/packages/typeorm/src/data-source/DataSource.ts) — TypeORM team, 2026. Rank 1. Backs: Edge cases, `query()` returns the query runner's result. [^D1-typeorm-ds]
- [`research/social-network-app-2026-12-16/`](../../../research/social-network-app-2026-12-16/README.md) — findings from building an app on TypeORM 1.1.4 and PostgreSQL 17 (entry E2). [^D1-app]

### D2: `nodejs/pnpm-dependency-build-approval.md`
- [Build Settings](https://pnpm.io/settings/build) — pnpm, living (read 2026-12-19; source `docs/settings/build.md` at commit e19bdde of the pnpm.io repository). Rank 1. Backs: `strictDepBuilds`, `allowBuilds` and its key forms, placeholders written during install, `pnpm approve-builds` and `--allow-build`, the settings removed in v11, `dangerouslyAllowAllBuilds`. [^D2-pnpm-build]
- [`research/social-network-app-2026-12-16/`](../../research/social-network-app-2026-12-16/README.md) — findings from building an app with pnpm 12.21.0 (entry E3). [^D2-app]

### D3: `nestjs/security-and-observability/authentication-and-authorization.md`
- [Authentication](https://docs.nestjs.com/security/authentication) — NestJS, living. Rank 1. Backs: the guard, providers, sign-in, cookies, tokens, stores, production checklist, module options. [^D3-docs-authn]
- [proxy-request.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/lib/router-utils/proxy-request.ts) — Vercel / Next.js, 2026. Rank 1. Backs: Edge cases, how a rewrite to an external URL is proxied. [^D3-next-proxy]
- [httpxy README](https://github.com/unjs/httpxy) — UnJS, living. Rank 1. Backs: Edge cases, what `changeOrigin` does (the proxy library Next.js compiles in). [^D3-httpxy]
- [`research/social-network-app-2026-12-16/`](../../../research/social-network-app-2026-12-16/README.md) — findings from building an app on Next.js 16.5.2 and `@nestjs/authentication` 1.0.0 (entry E4). [^D3-app]
