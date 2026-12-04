# T-202: "(analysis, ours)" markers in the PR #61 docs, 2026-12-04

**What.** PR #61 changed 168 knowledge files. Many of its lines write "(analysis, ours) ⚠️ unverified", but 68 lines in 19 files wrote "(analysis, ours)" with no marker (correction, update and settled notes were already filtered out). `input-lines.txt` is that list, as the coordinator gave it, with each line's text at main before this change.

**Rule.** `frameworks/knowledge/schemas/_system.md` §3: `⚠️ unverified` marks a claim not checked against a cited source; `✅` needs a footnote or link. The validator counts the markers for a typed doc's Verification status line (KD-9), and `status: verified` allows no `⚠️ unverified` (KD-2, which the validator applies to deep dives too).

**Method.** Each line was re-read in its paragraph, list or table. No labs were run and no sources were opened; only the doc text and the footnotes already in it were used. Classes:

| Class | Meaning | Action |
|---|---|---|
| M | A factual claim (behaviour, cause, mechanism, number) resting on our own reasoning | ` ⚠️ unverified` appended right after the "(analysis, ours…)" label |
| R | An M claim that a short lab could settle | Marked as M; listed below with what a run needs |
| S | The same paragraph, list or table already cites a source or raw output that states the claim | No ⚠️. Where the claim's own sentence had no footnote, the existing one was appended after the label |
| A | Advice, a trade-off judgement, a choice, an analogy or a framing label | Label left as it is, no ⚠️ |
| skip | A quote inside a correction or update note | None |

No claim's wording changed and no sentence was split, so no "Updated on" note was needed. Line numbers did not move.

## Counts

| Class | Lines |
|---|---|
| M | 8 |
| R | 17 |
| S | 17 |
| A | 26 |
| skip | 0 |
| **Total** | **68** |

Mixed lines, counted once under the class that decided the action:
- `node-diagnostics-channel-and-reports-deep-dive.md:133` holds two labels; both are R and both got the ⚠️ (the second rests on the first's unverified cause, see Review).
- `async-traits-and-closures-deep-dive.md:176` is advice (A) with one factual clause, "paying one allocation per call", which got the ⚠️ (counted R, the same claim as `async-traits-and-async-closures.md:67`).
- `ado-net-deep-dive.md:117` is advice (A) whose factual premise is ✅ in the same sentence.
- `node-permission-model-deep-dive.md:129` is R for the grant set and A for the `has()` advice; the ⚠️ sits right after the grant set, before the advice.

## Per line

| file:line | Class | Claim | Reason |
|---|---|---|---|
| `dotnet/app-model/localization-and-resources.md:75` | R | A neutral culture has no region, so no currency | Cause stated without a source; the lab shows only the `¤` |
| `dotnet/app-model/localization-deep-dive.md:96` | S | Nothing throws; a key typo shows as untranslated text | The same paragraph: the source returns `value ?? name` and the lab's missing key returned its name with `ResourceNotFound = True`; `✅[^localizer-src] ✅[^lab]` added |
| `dotnet/app-model/localization-deep-dive.md:116` | R | A culture set at the start of a request or job reaches the work it starts | Generalised from `Task.Run` and a new `Thread`; pool threads already busy were not tested |
| `dotnet/app-model/localization-deep-dive.md:145` | R | An invariant-globalization image cannot serve translations unless the setting is off; common for small images | Inference; ignores `PredefinedCulturesOnly=false`; "common for small images" has no source |
| `dotnet/app-model/localization-deep-dive.md:156` | R | Listing `fr-FR` or `fr-CA` gives real currency formats | Not run in the request flow; the docs' `fr-CA` example is in §3.4, not this paragraph |
| `dotnet/app-model/openapi-deep-dive.md:100` | R | `MapOpenApi` and build-time generation run after the app is built, so timing matters only for code reading ApiExplorer | Mechanism inferred, not cited |
| `dotnet/app-model/openapi.md:113` | A | Rollback steps | Instructions |
| `dotnet/data/ado-net-deep-dive.md:57` | M | Real I/O, pooling and protocol work are in the provider | Inferred from the base-class defaults |
| `dotnet/data/ado-net-deep-dive.md:64` | S | `OpenAsync` is asynchronous only if overridden; otherwise it blocks the caller | Items 1 and 2 of the same list: the source calls `Open()` and returns `Task.CompletedTask`, and the lab ran `Open` on the calling thread; `✅[^dbconn-src] ✅[^lab]` added |
| `dotnet/data/ado-net-deep-dive.md:69` | A | A custom provider must close on dispose itself | Directive to provider authors; the fact behind it is ✅ in the bullet above |
| `dotnet/data/ado-net-deep-dive.md:80` | A | Build every connection string in one place | Advice; the two-pool fact is ✅ |
| `dotnet/data/ado-net-deep-dive.md:102` | A | Check `IsDBNull` before typed getters | Advice; the lab facts are ✅ above |
| `dotnet/data/ado-net-deep-dive.md:117` | A | Use `OpenConnection`/`BeginTransaction` for transactions | Advice; "cannot join a transaction" is ✅ in the same sentence |
| `dotnet/data/ado-net-deep-dive.md:177` | A | Raw ADO.NET costs: manual mapping and disposal | Trade-off judgement |
| `dotnet/io/processes-and-signals.md:54` | M | `ArgumentList` delivers exact arguments only to children that parse by the C runtime rules | A generalisation over all children; each premise is ✅, the "only" is ours |
| `ef-core/applying-migrations.md:91` | S | The SQL Server lock spanning the run is what the three-instance race needed | The span is ✅ (startup log, same bullet); the race lab it points to shows the two waiting instances queued in `sp_getapplock` and then logged `No migrations were applied.`; `✅[^lab-ss-race]` added. First classed M; changed after review (it is the same cause as row 212) |
| `ef-core/applying-migrations.md:122` | M | The failure belongs to the provider and EF Core, not the client's operating system | Conclusion drawn from two passes that differ in more than one way |
| `ef-core/applying-migrations.md:140` | S | Only `app1`'s server log lines changed; the lab cannot tell which change caused it | The comparison is the table above, cited in the same paragraph; the rest states the lab's limit; `✅[^lab-pg11-kill]` added |
| `ef-core/applying-migrations.md:207` | S | Neither version throws unless the app configures the warning to throw | Same row: the lab shows no exception on 10.0.15 and 9.0.23, and the cited throw lists omit the warning |
| `ef-core/applying-migrations.md:212` | S | The plan is read under the lock that covers every migration | Same cell: the cited sources take the lock before the history table and release it after the last migration |
| `ef-core/applying-migrations.md:213` | A | Create the database in a deployment step first | Advice ("not run"); row 212's lab already ran with the database in place, 3 of 3 exit 0 |
| `ef-core/applying-migrations.md:238` | M | A bundle, script or single-instance `Migrate()` does not depend on the lock | Reasoning, no source |
| `js-runtime/node-diagnostics-channel-and-reports-deep-dive.md:25` | A | Intercom and flight-recorder analogy | Analogy; its facts carry their own ✅ |
| `js-runtime/node-diagnostics-channel-and-reports-deep-dive.md:120` | S | Which report fields answer "how much memory" | Every item cites the lab values |
| `js-runtime/node-diagnostics-channel-and-reports-deep-dive.md:133` | R | Exit 137 is the kernel OOM killer acting first; a report needs the heap limit below the container limit | First claim: cause inferred from the exit code (the lab recorded only `exit: 137`). Second: the three rows show the pattern, but "has to" and its reason rest on the first claim; both marked. A `✅[^lab]` on the second was replaced by ⚠️ after review |
| `js-runtime/node-diagnostics-channel-and-reports-deep-dive.md:169` | A | Match server events by the `request` object | Advice |
| `js-runtime/node-diagnostics-channel-and-reports.md:68` | A | Load the instrumentation first (`--require`) | Fix column |
| `js-runtime/node-diagnostics-channel-and-reports.md:69` | A | Correlate by the `request` object | Fix column |
| `js-runtime/node-diagnostics-channel-and-reports.md:70` | A | Trace the synchronous call yourself | Fix column |
| `js-runtime/node-diagnostics-channel-and-reports.md:73` | A | Read `constrained_memory` as a string or `BigInt` | Fix column |
| `js-runtime/node-permission-model-deep-dive.md:25` | A | Seat-belt analogy | Analogy; the docs' facts are ✅ |
| `js-runtime/node-permission-model-deep-dive.md:36` | A | "Three questions to keep apart" | Framing label; the answers carry ✅ |
| `js-runtime/node-permission-model-deep-dive.md:129` | R | The audit messages map to `--allow-fs-read=secret --allow-child-process --allow-worker` | The grant set was not run in enforce mode; the `has()` part is advice, so the ⚠️ follows the grant set |
| `js-runtime/node-permission-model-deep-dive.md:139` | R | For a local bin, grant the project's folder | Inferred from the error's `resource`; the lab granted the "work folder", not shown to be the project |
| `js-runtime/node-permission-model-deep-dive.md:170` | A | Treat `--allow-worker` as `--allow-fs-read=*` | Advice; the fact is ✅ |
| `js-runtime/node-permission-model-deep-dive.md:173` | A | Compare paths after normalizing | Advice |
| `js-runtime/node-permission-model.md:25` | A | Seat-belt analogy | Analogy |
| `js-runtime/require-esm-and-cjs-interop-deep-dive.md:25` | A | Mail-order and shop-counter analogy | Analogy |
| `js-runtime/require-esm-and-cjs-interop-deep-dive.md:82` | S | The string export changes only the CommonJS view | The lab in the same sentence shows the namespace unchanged; the table above shows the `require` view changed |
| `js-runtime/require-esm-and-cjs-interop-deep-dive.md:89` | M | The check is on the graph, not on evaluation state | Mechanism read from a stack-frame name |
| `js-runtime/require-esm-and-cjs-interop.md:25` | A | Mail-order analogy | Analogy |
| `js-runtime/require-esm-and-cjs-interop.md:59` | M | The graph is checked, not its state | Same as the deep dive's line 89 |
| `js-runtime/require-esm-and-cjs-interop.md:60` | M | A cycle cannot be loaded synchronously | Cause stated without a source |
| `js-runtime/require-esm-and-cjs-interop.md:64` | S | The warning text was not updated when the feature became stable | Same row: the lab shows the warning, the docs (✅) the stable status |
| `js-runtime/require-esm-and-cjs-interop.md:71` | R | Dual CJS/ESM works on old Node.js versions | No version or source given |
| `rust/async/async-traits-and-async-closures.md:44` | S | The future is a different type from `S`, so bounds on `S` do not help | Item 1 of the same list cites `[^it]` (an anonymous associated type); the lab error in this item names `impl Future<Output = String>`, not `S`, and appeared with the bounds written; `✅[^it] ✅[^lab]` added after "is analysis, ours". First classed M; changed after review (the deep dive's §5 row states it with ✅[^lab]) |
| `rust/async/async-traits-and-async-closures.md:67` | R | The adapter costs one heap allocation per call | "not measured" |
| `rust/async/async-traits-and-async-closures.md:84` | R | One allocation and an indirect call per invocation | Not measured |
| `rust/async/async-traits-and-closures-deep-dive.md:73` | R | The future of `load(&self, ..)` borrows `self` | Applied from the capture rule, not observed |
| `rust/async/async-traits-and-closures-deep-dive.md:87` | S | `S: Send` says nothing about the anonymous future type | §3.1 cites `[^it]` for the anonymous type; the lab error names the future type with the bounds written; `✅[^it] ✅[^lab]` added. First classed M; changed after review, as line 44 of the concept doc |
| `rust/async/async-traits-and-closures-deep-dive.md:89` | S | With `+ Send` in the trait, no impl may ever return a non-`Send` future | Same paragraph: the `Rc` impl failed (✅[^lab]); the lint text in §3.3 (✅[^lab]) says the bound cannot be relaxed; `✅[^lab]` added |
| `rust/async/async-traits-and-closures-deep-dive.md:105` | S | A boxed-future method is dispatchable | The label cites `✅[^tr]`; the same paragraph's lab uses it as `dyn` |
| `rust/async/async-traits-and-closures-deep-dive.md:130` | A | Use `Box<dyn Fn(..) -> BoxFuture<..>>` for a stored async callback | Advice ("not run") |
| `rust/async/async-traits-and-closures-deep-dive.md:132` | R | Whether a closure's future is `Send` depends on captures and what it holds across `.await` | General claim; the lab shows only the `Arc` case |
| `rust/async/async-traits-and-closures-deep-dive.md:145` | R | The `Send` in `BoxFuture` is what made the spawn legal | Causal; no counter-case run |
| `rust/async/async-traits-and-closures-deep-dive.md:176` | A (+R) | Choosing a signature | Advice; the clause "paying one allocation per call" got the ⚠️ |
| `rust/project-structure/cargo-config-and-cross-compilation.md:129` | A | Use a private `CARGO_HOME` and offline mode to test config | Advice |
| `rust/project-structure/cargo-config-build-cache-deep-dive.md:66` | A | Do not set both target-dir variables | The label carries the advice |
| `rust/project-structure/cargo-config-build-cache-deep-dive.md:80` | S | Flags do not add up across sources | The previous sentence's source says the first source found is used, and the lab saw one set only; `✅[^cfg] ✅[^lab]` added |
| `rust/project-structure/cargo-config-build-cache-deep-dive.md:156` | A | Put shared flags in the `target` table too, or in one place | Fix |
| `rust/traits-and-generics/const-evaluation-and-const-generics.md:48` | A | Use a `static` when the value must exist once | Advice |
| `rust/traits-and-generics/const-evaluation-and-const-generics.md:64` | S | The compile-time version ships the finished table and no code to build it | Items 2 and 3 of the same list (lab assembly); `✅[^lab]` added |
| `rust/traits-and-generics/const-evaluation-and-const-generics.md:81` | R | The table stays in the binary even if unused; heavy tables lengthen builds | Not checked; a linker may drop an unused static |
| `rust/traits-and-generics/const-evaluation-deep-dive.md:79` | M | `for` fails because it desugars to `IntoIterator`/`Iterator::next`, which are not const | Mechanism not cited |
| `rust/traits-and-generics/const-evaluation-deep-dive.md:85` | S | `const` on a function is a permission, not a promise | The label cites `✅[^ce]`, whose rule is in the paragraph above |
| `rust/traits-and-generics/const-evaluation-deep-dive.md:130` | R | A `static` has one address, so the table exists once | The `const`-copy reason is ✅[^ci] in the paragraph above, but the `static` claim has no source |
| `rust/traits-and-generics/const-evaluation-deep-dive.md:172` | S | 1,024 bytes either way; the run-time version adds code, a writable section and a once-check | The table directly above (lab assembly) and the lab code's `get_or_init` inside `crc32()`; `✅[^lab]` added |
| `rust/traits-and-generics/const-evaluation-deep-dive.md:243` | A (+R) | Costs and benefits of compile-time work | Trade-off list; its clause "longer builds for heavy tables" got the ⚠️, as the concept doc's line 81 (added after review; the A count keeps this line) |

## R list: what a run would need

| file:line | Run | Needs |
|---|---|---|
| `localization-and-resources.md:75` | Print `new RegionInfo("fr")` (expect an exception) and `new RegionInfo("fr-FR").ISOCurrencySymbol` | The localization lab's .NET 10 SDK |
| `localization-deep-dive.md:116` | Warm the thread pool, set both cultures in a request or job, then print the culture from `Task.Run`, `ThreadPool.QueueUserWorkItem` and after `await` | The same lab |
| `localization-deep-dive.md:145` | With `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1`, set `PredefinedCulturesOnly=false` and check whether `fr` resources are returned; `docker inspect` an Alpine `runtime-deps` image for the variable | The same lab; the image needs a download |
| `localization-deep-dive.md:156` | Request with `Accept-Language: fr-CA` and `fr-CA` supported; print a formatted price | The same lab's request-localization app |
| `openapi-deep-dive.md:100` | Partly answered already: the T-200 re-run's `t200-dl/out/03-dev-openapi-v1.json` (run time) and `05-A-no-property-OapiLab.json` (build time) list the same 10 paths (reported by the review, not re-checked here). Still open: that the timing matters only for code reading ApiExplorer | A short run reading ApiExplorer before `StartAsync` from a hosted service or a startup filter |
| `node-diagnostics-channel-and-reports-deep-dive.md:133` (both claims) | After the 128 MiB exit 137 run, read `docker inspect -f '{{.State.OOMKilled}}'` (expect `true`); keep the container (no `--rm`) | The original Node.js 24.22.1 image digest |
| `node-permission-model-deep-dive.md:129` | Re-run lab case c04 with `--permission` and the three grants (plus the app folder); expect no `ERR_ACCESS_DENIED` | The same image |
| `node-permission-model-deep-dive.md:139` | `npx "--node-options=--permission --allow-fs-read=<project>" hello-bin`; expect it to run | The same lab fixture, offline |
| `require-esm-and-cjs-interop.md:71` | `require` and `import` the dual package on an older Node.js (for example 18 or 20.18) | An older Node.js image (download) |
| `async-traits-and-async-closures.md:67`, `:84`, deep dive `:121`, `:176` | A counting `#[global_allocator]` around N calls through the `dyn` adapter; read the assembly for the indirect call | rustc 1.100.1, std only |
| `async-traits-and-closures-deep-dive.md:73` | Keep the future of `load(&self, ..)` after dropping `self`; expect a borrow error | rustc 1.100.1 |
| `async-traits-and-closures-deep-dive.md:132` | An `async move` closure holding an `Rc` across `.await`, passed to `exec::spawn`; expect a `Send` error | rustc 1.100.1, the lab's executor |
| `async-traits-and-closures-deep-dive.md:145` | Replace `BoxFuture` with a boxed future without `Send`; expect `exec::spawn` to fail to compile | The same |
| `const-evaluation-and-const-generics.md:81` (and deep dive `:243`'s build clause, which needs build timing, not allowed while other labs run) | Build release with an unused `static TABLE`; check whether its symbol and bytes remain | rustc 1.100.1 |
| `const-evaluation-deep-dive.md:130` | Print the address of `TABLE` from two functions (expect equal), and of a `const` table used by reference | rustc 1.100.1 |

## Doc changes

| Doc | Type | Footer before → after | Status |
|---|---|---|---|
| `dotnet/app-model/localization-and-resources.md` | knowledge-doc | 52 ✅ / 0 ⚠️ → 52 / 1 | verified → draft |
| `dotnet/io/processes-and-signals.md` | knowledge-doc | 196 / 0 → 196 / 1 | verified → draft |
| `ef-core/applying-migrations.md` | knowledge-doc | 173 / 0 → 175 / 2 | verified → draft |
| `js-runtime/require-esm-and-cjs-interop.md` | knowledge-doc | 46 / 0 → 46 / 3 | verified → draft |
| `rust/async/async-traits-and-async-closures.md` | knowledge-doc | 55 / 0 → 57 / 2 | verified → draft |
| `rust/traits-and-generics/const-evaluation-and-const-generics.md` | knowledge-doc | 61 / 0 → 62 / 1 | verified → draft |
| `dotnet/app-model/localization-deep-dive.md` | deep-dive | none | verified → draft |
| `dotnet/data/ado-net-deep-dive.md` | deep-dive | none | verified → draft |
| `js-runtime/node-diagnostics-channel-and-reports-deep-dive.md` | deep-dive | none | verified → draft |
| `js-runtime/node-permission-model-deep-dive.md` | deep-dive | none | verified → draft |
| `js-runtime/require-esm-and-cjs-interop-deep-dive.md` | deep-dive | none | verified → draft |

The topic indexes' Status column changed to match (`dotnet/app-model`, `dotnet/data`, `dotnet/io`, `ef-core`, `js-runtime`, `rust/async`, `rust/traits-and-generics`). The three typed docs whose lines were all A (`openapi.md`, `node-diagnostics-channel-and-reports.md`, `node-permission-model.md`) and `cargo-config-and-cross-compilation.md` did not change. Other deep dives touched were already draft. `dotnet/io/index.md` also got `last-updated: 2026-12-04`.

## Review

Three review agents (Claude, general-purpose, read-only) ran `review-knowledge-doc` on the changed files, one group each (.NET and EF Core; Node.js; Rust), with every changed file read in full. Validator: PASS (the 5 old warnings in other topics); `pnpm run verify-before-commit`: PASS (128 scenarios). URL check: `out-validate-docs-urls.txt`, 6,844 URLs, exit 1 from two FAILs in docs this change does not touch: the known `bun.report` placeholder in `bun/fundamentals/configuration-and-environment.md` and an HTTP 402 from metacpan.org in `postgresql/testing-database-code-deep-dive.md`. The changed docs had no FAIL; 31 of their URLs got HTTP 429 (rate limited, not checked by this run). The change adds no URL. Checks a, b, c, d, f, h, i: no finding (the change only appends markers and changes status, counts and one index date). Check g: nothing erased.

**Fixed after review:**
- `applying-migrations.md:91`, `async-traits-and-async-closures.md:44`, `async-traits-and-closures-deep-dive.md:87`: M → S (rows above).
- `node-diagnostics-channel-and-reports-deep-dive.md:133`: the second claim's `✅[^lab]` became ⚠️.
- `node-permission-model-deep-dive.md:129`: the ⚠️ moved from after the advice to after the grant set.
- `const-evaluation-deep-dive.md:243`: ⚠️ on the build-time clause.
- `dotnet/io/index.md`: `last-updated` 2026-12-03 → 2026-12-04.

**Lines outside the 68 that the review found** (the input filter dropped them: a note on the same line, or a capital "Analysis"):

| file:line | Class | Claim | Action |
|---|---|---|---|
| `rust/async/async-traits-and-closures-deep-dive.md:121` | R | Each call allocates one box for the future (the line also holds a T-201 update note) | ⚠️ added; same run as concept `:67` |
| `rust/traits-and-generics/const-evaluation-deep-dive.md:116` | S | The E0080 wording matches the MIR `assert` message; the `0` is `255 + 1` wrapped (the line also holds a T-200 settled note) | `✅[^t200]` added; the two tables above state it |
| `js-runtime/require-esm-and-cjs-interop-deep-dive.md:128` | A | "Analysis, ours, from the cases above": a procedure for requiring an ESM-only package | None; its premises are in the cases and the §2 version table |
| `js-runtime/node-diagnostics-channel-and-reports-deep-dive.md:148` | A | "Analysis, ours, following the docs' advice": who wrote the example | None |
| `js-runtime/node-permission-model-deep-dive.md:168` | M | Containers are one form of OS isolation (the line holds a correction note) | **Not changed**: the same claim is in `node-permission-model.md:75`, a verified typed doc; marking both would turn it draft. Left for the coordinator |

**Left open, outside T-202's lines (for the coordinator):**
1. Exit 137 as a kernel OOM kill keeps ✅ in five places while `node-diagnostics-channel-and-reports-deep-dive.md:133` is now ⚠️: the same deep dive's `:17` and `:161`, and the verified how-to `node-diagnostics-channel-and-reports.md` `:17`, `:49`, `:71`. The reviewer reports that the lab recorded only `exit: 137`, and that the "SIGKILL from the kernel OOM killer" text is the script's own `echo` (`run-oom-container.sh:30`). The `OOMKilled` run in the R list would settle all six.
2. `localization-deep-dive.md:198` (✅) says invariant images cannot create cultures, the same gap as the ⚠️ at `:145` (`PredefinedCulturesOnly=false`).
3. `ado-net-deep-dive.md:17` (Summary) states as settled what `:57` now marks ⚠️.
4. `const-evaluation-and-const-generics.md:48` (A) advises a `static` on the premise that `const-evaluation-deep-dive.md:130` marks ⚠️; the Reference's Static items page, not cited today, could settle both.
5. `async-traits-and-closures-deep-dive.md:130` (A, "not run") and its §5 row `:161` state that a `Box<dyn Fn(..) -> BoxFuture<..>>` works, with no marker; a short compile would settle it.
6. `applying-migrations.md:213` (A here): one reviewer reads "avoids the race" as a fact backed by row 212's run (database already present, 3 of 3 exit 0), so S with `✅[^lab-ss-race]`; kept A because the label says "not run".
7. Minor S gaps: `applying-migrations.md:207` "unless the application configures the warning to throw" has no footnote of its own; `applying-migrations.md:140`'s `✅[^lab-pg11-kill]` covers the 11.0.0 side, while the 10.0.4 side is in `[^lab-pg-kill]`.
8. `cargo-config-build-cache-deep-dive.md:66`: "the pages do not state an order" is an unmarked negative claim about the cited pages, outside the label.

## Files

| File | Content |
|---|---|
| `README.md` | This record |
| `input-lines.txt` | The 68 input lines (file:line:text at main before T-202) |
| `out-validate-docs-urls.txt` | `pnpm run validate-docs-urls` output after the change |

## Follow-up on 2026-12-04

The coordinator asked for the exit 137 run and for the consistency items. Item numbers refer to "Left open" above.

| Item | Change | Footer or status |
|---|---|---|
| Left open 1 (exit 137) | Lab re-run `research/js-runtime/node-diagnostics-channel-2026-12-04/t200-rerun/`: m03 and m02 both `OOMKilled` `true`, exit 137, no Node.js output, no report. `node-diagnostics-channel-and-reports-deep-dive.md:133` is now ✅ (both claims, Settled note), with `[^docker-oom]` for what the flag means. `✅[^lab-oom]` was added at the deep dive's `:17`, `:161` and `:168` (the review found `:168`) and at the how-to's `:17`, `:49` and `:71` (`:71` also gained `[^docker-oom]`). The original lab README notes that the "137 = kernel OOM killer" text was the script's `echo` | How-to 42 → 46 ✅, 0 ⚠️, stays verified. The deep dive stays draft: the review found an unmarked inference at `:159` (that `exec`, `execFile` and `fork` publish `child_process`), which now has a ⚠️ |
| Lines outside, `node-permission-model-deep-dive.md:168` | ⚠️ added, and the same at `node-permission-model.md:75` | `node-permission-model.md` 65 ✅ / 0 → 65 / 1, verified → draft |
| Left open 2 | `localization-deep-dive.md:198` scoped to `PredefinedCulturesOnly` at its default, as its source states ("Updated on" note). `:145` keeps its ⚠️ | Deep dive already draft |
| Left open 3 | The general clause of the `ado-net-deep-dive.md:17` Summary ("… are provider features") gained ⚠️, as `:57` has | Already draft |
| Left open 4 | `const-evaluation-and-const-generics.md:48` gained a sentence citing the Rust Reference's Static items page (`[^si]`); the same source settled `const-evaluation-deep-dive.md:130` | Concept doc 62 → 63 ✅, 1 ⚠️, draft |
| Left open 7 | `applying-migrations.md:207` gained `✅[^ef-warn]` (new source). `:140` was corrected: the masked diffs show the setup connection's log lines, `app1`'s exit code (1 → 137) and the kill command changing too, not only `app1`'s lines ("Corrected on" note; `✅[^lab-pg-kill]` and line citations added). Row `:211`, which said "only the server log's wording differed" for the same runs, was corrected the same way | 175 → 178 ✅, 2 ⚠️, draft |
| Left open 8 | `cargo-config-build-cache-deep-dive.md:66` gained `✅[^cfg] ✅[^env]`; the full page text is saved for the absence check | Already draft |
| Left open 5, 6 | Not changed (async compile checks; the disputed `applying-migrations.md:213`): for the tracker, as asked | — |

Excerpts: `research/_audit/t201-sources-2026-12-04/t202/`.

**Follow-up review and checks.** Two read-only review agents (Claude, general-purpose) ran `review-knowledge-doc` on the changed files, every file read in full; their findings are fixed above, except those listed in the commit's report. Validator: PASS (5 old warnings). `verify-before-commit`: PASS (128 scenarios). URL check `out-validate-docs-urls-followup.txt`: 6,845 URLs, exit 1 from four FAILs in docs this change does not touch (the `bun.report` placeholder, metacpan.org HTTP 402, two csrc.nist.gov HTTP 503); no FAIL or warning in the changed docs. That run started before the `[^docker-oom]` URLs were added; `curl -L` gave HTTP 200 for both, and for the `[^si]` and `[^ef-warn]` pages.
