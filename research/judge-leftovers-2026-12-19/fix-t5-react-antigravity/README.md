# Fix round for Antigravity judge findings on five React worked examples (2026-12-19)

Follow-up fix round in worktree `D:/Company/agent-knowledge/.claude/worktrees/antigravity-fix-react` (branch `antigravity/fix-t5-react-2026-12-19`, starting head `54ca2df9`) for findings raised in `research/judge-leftovers-2026-12-19/judge-antigravity-t5/README.md` (which judged commit `aa5a49e0`) and the new `expect=` rule in `frameworks/knowledge/agents/knowledge-judge/body.md` (commit `9f967524`: every value a doc reports from a probe must be checked by the probe's `expect=`).

Nothing under `frameworks/`, `TRACKER.md`, or `TRACKER.done.md` was edited. Earlier run folders (`worked-react-claude/`, `browser-round-claude/`) were left untouched as history. No branch switch, no push, no self-judging (Codex re-judges).

## Probe reruns

One single harness run in this folder (`doc.md` → `probes/` → `verdicts/round-1.harness.json`):

`node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-react-antigravity 1`

Docker engine `29.9.2`, kernel `6.18.58.1-microsoft-standard-WSL2`. Runtime images (checked with `docker image inspect`; not rebuilt):
- `kb-probe-reactlibs1:1.0.0` (`sha256:6b30eeca896c7fbc978ce985c1cf05eaba8669cdbd95480c20fc4a86ca510ef6`)
- `kb-probe-reactbrowser1:1.0.0` (`sha256:9d72b509b7a1db8ec043638e3f796a1893aebf9c19b69e8b799db36c89db85ea`)

Both runtimes recorded `--network none` in `verdicts/round-1.harness.json` (`runtimes.<name>.sandbox`).

Result: `probes: 5 | pass 5 | fail 0 | mixed 0 | not_run 0` (no probe rerun more than once; no hand-merged harness JSON; `extract` + `node --check` run beforehand with zero Docker runs).

| Probe | Runtime | Status | Duration | `stdout` chars | `block_sha` | What changed in the probe |
|---|---|---|---:|---:|---|---|
| `probe-01` | `reactlibs1` | `pass` (exit 0) | 8515 ms | 2515 | `a6afcedd0e4b` | `expect=` / `result:` now check all 7 versions, exact first import line, line-for-line compiled `MyApp` against react.dev's Build Output example, character-for-character unchanged `Counter` with no `_c`, ESLint exit 1, `2 problems (2 errors, 0 warnings)`, and both `react-hooks/refs` errors `'Cannot access refs during render'` on line 10 (`10:3`, `10:21`). |
| `probe-23` | `reactbrowser1` | `pass` (exit 0) | 15882 ms | 1411 | `4c3760abcafa` | Same app and browser steps as `browser-round-claude`; `expect=` / `result:` now check all 7 versions, static mark `○ /posts`, build GET count `1`, browser GET counts (`0`, `+1`, `+1`, `+0`), `visibilitychange` before dispatch (`none`) and dispatched (`yes`), step-5 server GET `+1`, and API post count `13`. |
| `probe-03` | `reactlibs1` | `pass` (exit 0) | 9224 ms | 1514 | `84c47729e286` | `expect=` / `result:` now check all 4 versions, static mark `○ /posts`, `getPosts` `+1 GET` and IDs `1, 2, 3`, all 4 provided tags before and after `editPost` (`[{type:Post,id:1},{type:Post,id:2},{type:Post,id:3},{type:Post}]`), and Server Function `location /posts`. |
| `probe-04` | `reactlibs1` | `pass` (exit 0) | 37437 ms | 3063 | `6680d502bf93` | Added build `A2` (isolated React Aria `Button`-only server page), build `D` (`Accordion` `render` function moved inside `'use client'` `app/settings/header-accordion.js`), and `--- page B` output; dropped redundant full dumps of `page A`/`page C` from stdout to stay well under the 4000-char cap; `expect=` / `result:` now check all 5 versions, `Failed to collect configuration for /settings`, `createContext is not a function`, absence of `client-only` (A and A2), exact `"use server"` error and `{render: function render, children: </>}` (B), static mark `○ /settings`, `GET /settings` 200, and trigger/`<h2>`/React Aria button tag attributes (C and D). |
| `probe-05` | `reactlibs1` | `pass` (exit 0) | 26363 ms | 2690 | `670709bf0558` | `expect=` / `result:` now check all 8 versions, exact `"use server"` error sentence and exact object shapes for builds 1 and 2, 5 static-marked routes in build 3, anchor structure with no trailing space in `class` and matching `href` for `/mui-wrapped` and `/mantine-wrapped`, and Emotion `<style data-emotion>` counts (`1` in `<head>`, `0` in `<body>`) on `/mui-wrapped`. |

Not modified or rerun:
- `probe-02` (`client-cache-with-nextjs-app-router.md`): superseded as the Worked example by `probe-23` in commit `4eebadb0`. Only its `[^probe-02]` References entry wording was corrected.
- `probe-24` (`rtk-query-with-nextjs-app-router.md`, step 6) and `probe-25` (`styling-and-server-components.md`, click row): added in commit `4eebadb0`, accepted by Codex (`judge-codex-browser/`) with no CRITICAL_FAIL or WARN, and no finding from `judge-antigravity-t5` applied to them.

Note on `probe-04` minified identifier: build A printed `TypeError: l.default.createContext is not a function`, and isolated build A2 printed `TypeError: h.default.createContext is not a function`; the doc reports `createContext is not a function` to match `expect=`.

## Findings addressed (every CRITICAL_FAIL, WARN, and SOFT_WARN from `judge-antigravity-t5`)

### CRITICAL_FAIL

| Finding | Doc (`knowledge/react/…`) | Fix |
|---|---|---|
| `D1-J2` (`grounding`) | `core/react-compiler.md` | Moved run date (`2026-12-19`), runner (`run-code-harness.mjs`), `--network none` (recorded in `runtimes.reactlibs1.sandbox`), and kernel (`6.18.58.1-microsoft-standard-WSL2`) into a preceding sentence outside `✅[^probe-01]`; added `✅[^compiler-install]` for the installation page's Babel setup; added `@babel/plugin-syntax-jsx` 8.1.5 and `node v24.22.1` inside `✅[^probe-01]` (now all checked by `expect=`). |
| `D1-J4` (`grounding`) | `core/react-compiler.md` | Dropped the uncited `"the plugin README's flat-config form of"` attribution; cited `✅[^compiler-install]` for `recommended-latest` and noted `probe-01` writes `reactHooks.configs.flat['recommended-latest']` plus JSX parsing for `src/**/*.jsx`. |
| `D1-J4` (`grounding`) | `data-fetching/rtk-query-with-nextjs-app-router.md` | Replaced `api.endpoints.getPosts.initiate()` with `rtk.endpoints.getPosts.initiate()` (noting slice name `rtk`, reducer path `api`, in `probe-03.js`), removed the ungrounded equivalence claim under `[^rtkq-refetch]`, and kept `✅[^rtkq-refetch]` strictly on `useGetPostsQuery()`. |
| `D1-J16` (`grounding`) | `data-fetching/rtk-query-with-nextjs-app-router.md` | Split the citation: `✅[^probe-03]` backs steps 3–5's observations (disclosing RTK Query ran in a separate Node.js process and step 5 had no control run omitting `revalidatePath`); `✅[^rdx-next]` backs `"one of the calls the Redux guide says you should make after a mutation, alongside revalidateTag (How it works step 7)"`. |
| `D1-J2` (`grounding`) | `ui-libraries/primitives-in-server-components.md` | Moved run date (`2026-12-19`), `--network none`, kernel (`6.18.58.1-microsoft-standard-WSL2`), and `next.config.js` `turbopack: { root: '/' }` outside `✅[^probe-04]`; versions checked by `expect=`. |
| `D1-J13` (`grounding`, `invalid_probe`) | `ui-libraries/primitives-in-server-components.md` | Extended `probe-04` with isolated `Button`-only build `A2` and client-file `render`-function build `D` (`app/settings/header-accordion.js` with `'use client'`), and narrowed the summary sentence to the tested page (`no 'use client'`, statically built, no server-only API tested) and tested parts (`Dialog.Root`, `Dialog.Trigger`, and the `Accordion` parts). |
| `D1-J6` (`grounding`) | `ui-libraries/styling-and-server-components.md` | Moved run date (`2026-12-19`), `--network none`, kernel (`6.18.58.1-microsoft-standard-WSL2`), and `next.config.js` `turbopack: { root: '/' }` outside `✅[^probe-05]`; versions checked by `expect=`. |
| `D1-J12` (`grounding`) & `D1-J12` (`KB-15`) | `ui-libraries/styling-and-server-components.md` | Rewrote the role-1 `Takeaways` bullet to cite only Rank 1 sources: Material UI's conditional wrapper rule (`✅[^mui-nextjs]`) and Mantine's direct `Link` guide example (`✅[^mantine-next]`), pointing readers to Worked example and Edge cases for the open conflict and static-build results. Removed all local probe/lab reliance from role 1. |

### WARN

| Finding | Doc (`knowledge/react/…`) | Fix |
|---|---|---|
| `D1-J5` (`grounding`) | `data-fetching/client-cache-with-nextjs-app-router.md` | Still applied in `probe-23` step 2 after `4eebadb0`: replaced `"fresh for 60 s"` with `"with \`staleTime: 60 * 1000\` configured (the 60 s boundary itself was not tested; How it works step 4)"`. |
| `D1-J1` (`grounding`) | `data-fetching/rtk-query-with-nextjs-app-router.md` | Replaced `"a /posts screen whose list comes from RTK Query"` with accurate description (RTK Query run headlessly in Node.js against a loopback API next to a Next.js Server Component `/posts` page); moved `2026-12-19`, `turbopack`, `--network none`, and kernel outside `✅[^probe-03]`. |
| `D1-J1` (`grounding`) | `ui-libraries/primitives-in-server-components.md` | In `Problem`, cited `✅[^rac-index]` for `import "client-only";` and `✅[^react-use-client]` for `"may need a client wrapper module"`, added `"from a Server Component"`, softened `"needs"` to `"may need"`, and clarified page C wraps `Button` (not `Dialog`). |
| `D1-J7` (`grounding`) | `ui-libraries/primitives-in-server-components.md` | Narrowed `"whose parts come from files that start with 'use client'"` to `"whose parts include ./root/DialogRoot.mjs, which starts with 'use client';"` and cited `[^baseui-dialog-index][^baseui-dialog-parts][^baseui-dialogroot]` alongside `[^react-use-client]`. |
| `D1-J11` (`grounding`) | `ui-libraries/primitives-in-server-components.md` | Qualified the serializable-props sentence to `"a function that is neither a Server Function nor exported from a client-marked module is not a supported prop from a Server Component to a Client Component, while JSX is"`. |
| `structure` (Mental model artifact) | `ui-libraries/primitives-in-server-components.md` | Changed `app/settings/page.tsx` (`tsx` fence) to `app/settings/page.js` (`jsx` fence) and narrowed comment to `// e.g. DialogRoot.mjs starts with 'use client'`. |
| `structure` (Build A/B/C) | `ui-libraries/primitives-in-server-components.md` | Added isolated `Button`-only build `A2`, printed `page B` in `probe-04`, changed `` `/settings` `○ (Static)` `` to `` `○ /settings` (static) `` (checked in `expect=`). Stack traces remain filtered by `probe-04` to stay under the harness's 4000-char stdout cap, disclosed in `[^probe-04]`. |
| `D1-J9` (`grounding`) | `ui-libraries/styling-and-server-components.md` | Removed the trailing space before `"` in both quoted `<a>` tags (`…"`), verified in `probe-05` `expect=`, and changed `every page \`○ (Static)\`` to `all 5 listed routes marked \`○\` (static; the legend line is omitted from stdout)`. |
| `citation` (`[^probe-05]`) | `ui-libraries/styling-and-server-components.md` | Removed `@emotion/styled 11.14.1` and `@mantine/hooks 9.9.1` from the printed-versions list (noting they are in `reactlibs1.Dockerfile` but unused/unprinted by `probe-05`); fixed output description (`Compiled` line, route table, `<a>` tags truncated to 260 chars for `/mui-wrapped` and `/mantine-wrapped` only, Emotion `<style data-emotion=>` count on `/mui-wrapped` only); separated external run date, config option, and recorded sandbox flag; updated paths to `fix-t5-react-antigravity/`. |

### SOFT_WARN

| Finding | Doc (`knowledge/react/…`) | Status / Fix |
|---|---|---|
| `D1-J5` (line 71) | `core/react-compiler.md` | Noted `src/App.jsx` is written by `probe-01` and `✅[^compiler-install]` shows only the compiled output of `MyApp`. |
| `structure` (line 73) | `core/react-compiler.md` | Replaced paraphrased commands with exact `babel.transformFileAsync(path.join(proj, 'src/App.jsx'), { cwd: proj, root: proj })` and `spawnSync(process.execPath, ['/opt/kb/node_modules/eslint/bin/eslint.js', 'src/App.jsx'], { cwd: proj, encoding: 'utf8' })` invocations (with `proj/node_modules` symlinked). |
| `structure` (lines 111, 118) | `core/react-compiler.md` | Line 111 now notes the omitted `versions:`, `--- end`, and `result:` lines; line 118 moved `✅[^compiler-install]` to the end of the sentence after `"React Developer Tools extension"`. |
| `citation` (`[^probe-01]`) | `core/react-compiler.md` | Updated to `fix-t5-react-antigravity/`, mentioned leading `versions:` line, noted `2026-12-19` external to `harness.json`, `--network none` recorded in `sandbox`, and strengthened `result:` summary. Link to `research/` follows repo convention for all worked-example probes. |
| `structure` (`probe-01` `result:`) | `core/react-compiler.md` | Fixed in `probe-01` rerun (now checks exact `MyApp`, unchanged `Counter`, error count 2, and both line-10 `react-hooks/refs` errors). |
| `structure` (lines 75, 82, 83, 85, 79, 69–73) | `data-fetching/client-cache-with-nextjs-app-router.md` | **No longer applies** — those Node.js `probe-02` simulation passages were replaced by the real browser run (`probe-23`) in commit `4eebadb0` (accepted in `judge-codex-browser/`). |
| `structure` (line 67, line 92) | `data-fetching/client-cache-with-nextjs-app-router.md` | Still applied: moved `2026-12-19`, `turbopack: { root: '/' }`, `--network none`, and kernel outside `✅[^probe-23]`; added `"among the steps run,"` before `"only the Server Function with \`revalidatePath\` changed what the server rendered"`. |
| `structure` (`[^probe-02]`) | `data-fetching/client-cache-with-nextjs-app-router.md` | Fixed to say `"prints the count Next.js serves in step 1 and steps 3 to 5 and the client cache's posts in steps 2 to 4"`, and clarified `2026-12-19`, `turbopack: { root: '/' }`, and the absence of a `sandbox` field in `worked-react-claude`'s older `round-1.harness.json`. |
| `structure` (lines 69, 94) | `data-fetching/rtk-query-with-nextjs-app-router.md` | Split `on loopback` (`127.0.0.1:4100`, in `probe-03.js`) and probe post names from `✅[^rtkq-refetch]` (IDs 1, 2, 3); disclosed separate Node.js process and missing control run without `revalidatePath` on line 94. |
| `structure` (`[^probe-03]`) | `data-fetching/rtk-query-with-nextjs-app-router.md` | Fixed execution order (builds/starts Next.js first, then runs RTK Query in Node.js) and exact printed values (IDs after `getPosts`, tags before/after `editPost`, `post 1`'s name after `editPost`, rendered count + `post 1` per Next.js `GET`); updated to `fix-t5-react-antigravity/`. |
| `citation` (`[^probe-04]`) | `ui-libraries/primitives-in-server-components.md` | Added `next.config.js`, `app/layout.js`, `app/settings/save-button.js`, `app/settings/header-accordion.js`, noted builds A/A2/B/C/D and `page B` printed, regex filtering dropping stack traces/extra lines, external run date, config option, and recorded sandbox flag; updated to `fix-t5-react-antigravity/`. |
| `citation` (`[^rac-index]`) | `ui-libraries/primitives-in-server-components.md` | Resolved by citing `[^rac-index]` in `Problem`. |
| `D1-J1` (`grounding`, Edge cases) | `ui-libraries/styling-and-server-components.md` | Scoped to statically prerendered `next build` / `next start` of a Server Component file on `next 16.5.2` (with `react 19.3.1`, `@mui/material 9.6.0`, `@mantine/core 9.9.1`) and replaced `"the cases the lab did not run"` with `"the cases neither the lab nor the probe ran (\`next dev\`, dynamically rendered pages, a \`'use client'\` page file, and other library versions)"`. |
| `grounding` (lines 125, 129, 131) | `ui-libraries/styling-and-server-components.md` | Added `href="/mantine-target"` on line 125; added period after `"use server"` and `…` for the omitted sentence on line 129; changed `"both pages returned 200"` to `"both wrapped pages (\`/mui-wrapped\` and \`/mantine-wrapped\`) returned 200"` on line 131. |
| `citation` (line 81, How it works) | `ui-libraries/styling-and-server-components.md` | Added `[^probe-05]` after `"the Worked example's probe"` and noted `probe-05.js` ran JS route-group `app/(mui)/layout.js` with `{ children }` rather than TS `app/layout.tsx` with `props.children`. |
| `citation` (`[^lab]`) | `ui-libraries/styling-and-server-components.md` | Added `dynamically rendered pages,` to what `[^lab]` did not run (verified against `research/nextjs/lab-conflicts-2026-12-16/README.md` line 106). |
| `structure` (`Takeaways`) | `ui-libraries/styling-and-server-components.md` | Resolved by the Role-1 rewrite citing `[^mui-nextjs]` and `[^mantine-next]` and pointing to Edge cases / Worked example for the open conflict and static-build results. |

## Verification status counts & doc hygiene

All five docs keep LF endings (`crlf: false`), unchanged front matter keys, `last-updated: 2026-12-19`, and exact `✅` counts (excluding the legend `✅` on the `Verification status` line itself):
- `knowledge/react/core/react-compiler.md`: 41 → 44
- `knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md`: 64 → 64
- `knowledge/react/data-fetching/rtk-query-with-nextjs-app-router.md`: 79 → 81
- `knowledge/react/ui-libraries/primitives-in-server-components.md`: 102 → 109
- `knowledge/react/ui-libraries/styling-and-server-components.md`: 81 → 83

`plugin/skills/review-knowledge-doc/SKILL.md` steps 2–3 applied to all five docs: no removed content without reason, front matter keys untouched, `Backs:` lists updated (`[^baseui-dialog-index]`, `[^baseui-dialog-parts]`, `[^baseui-dialogroot]` in `primitives-in-server-components.md`; `[^mui-nextjs]`, `[^mantine-next]` in `styling-and-server-components.md`), and every probe-backed value in touched claims checked by the rerun probe's `expect=`.

## Cleanup

`docker ps -a --filter "name=kbprobe"` returned no containers (every run used `--rm`). No probe volumes were created. No scratch folder was created outside this run folder. Runtime images (`kb-probe-reactlibs1:1.0.0`, `kb-probe-reactbrowser1:1.0.0`, `kb-probe-next16:16.5.2`, `kb-probe-browser1:1.66.1`) were kept; Docker's disk was not compacted.

## Checks

- `pnpm install --frozen-lockfile --prefer-offline`: exit 0 (`Done in 1.1s using pnpm v12.21.0`).
- `pnpm run verify-before-commit`: exit 0 (`knowledge validate: 1237 docs, 217 deep dives, 315 indexes`, `PASS (35 warning(s))`, none in the five changed docs; `152 scenarios (152 passed)`, `944 steps (944 passed)`).
- Not run: `pnpm run validate-docs-urls` (no external URL was added or changed in any doc); knowledge-judge (Codex re-judges these fixes).
