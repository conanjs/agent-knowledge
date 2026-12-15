---
schema: knowledge-doc/v1
type: concept
topic: rust/project-structure
status: verified
applies-to: ["Rust and Cargo 1.100.1, edition 2024; Windows 11 x64 native lab of 2026-12-15, one run per scenario", "A loader written with the standard library only (the lab's `envcfg` crate); compared with config 0.15.27, figment 0.10.19, envy 0.4.2, clap 4.6.10 (features derive, env) and secrecy 0.10.3", "axum 0.8.9 and sqlx 0.9.1 on PostgreSQL 17.12 for the two programs that were started"]
derived-from: [rust/project-structure/service-structure-deep-dive.md]
last-verified: 2026-12-15
last-updated: 2026-12-16
tags: [rust, project-structure, configuration, environment-variables, twelve-factor, startup-validation, fail-fast, per-owner-config, composition-root, secrets, redaction, secrecy, oncelock, global-static, set-var, edition-2024, config-crate, figment, envy, clap-env]
ranked-sources: true
---

# Configuration of one Rust service: a struct per owner, loaded once

## Summary
**TL;DR:** The twelve-factor method keeps the values that differ between deployments (addresses, limits, keys) in environment variables ✅[^12f]. In a service cut into crates, each *owner* (the crate of a business area such as orders, or a technical crate such as the database pool) declares a small typed struct with the variables it needs, their defaults and their rules; each program composes the sections it uses into one root struct; `main` copies the process environment once, loads the root, and refuses to start if anything is wrong. In a lab this reported 5 problems of 4 owners in one error, and the real program printed its problems and exited with code 2 without opening a port ✅[^s6]. The other ways each cost something that could be shown: a variable read when a request arrives let the program start and answer 500 later; a global `static` made the second of two tests fail; and `config`, `figment`, `envy` and `clap` each reported 1 of 3 problems ✅[^s6] ✅[^rerun].
**Use this when:** you add the first environment variable to a service with several crates; a deployment started and then failed on a missing setting; a secret appeared in a log; two tests fight over a setting; you wonder whether a configuration crate is needed.
**Not this doc:** the principle across languages (TypeScript, Python, Go) → `operations/config-at-startup.md`; layering files, variables and command-line flags with `figment`, `config` and `clap` → `rust/ecosystem/cli-tui-and-configuration.md`; secrets in general → rule RB-S7 in `rust/best-practices/untrusted-input-and-secrets.md`; why the service is cut into these crates → [service-structure-deep-dive.md](service-structure-deep-dive.md).

## Problem
A service starts cleanly on Friday. On Monday the first payment webhook arrives, a handler asks the environment for `PAYMENTS_WEBHOOK_SECRET`, and the answer is that nobody set it. Or the start does fail, with one message about one variable; after the fix and a redeploy the next one fails, and so on for an hour. Meanwhile a debug line prints the whole configuration, database password included; two tests that need different limits pass alone and fail together; and nobody can say which code reads `TIMEOUT`, so nobody dares to rename it.

## Mental model
**Analogy:** a branch receives a settings sheet on opening day. The manager reads it once at the door, checks every line, and lists *all* the mistakes in one go, not only the first. Then the sheet is cut into strips, and each department gets its own strip. Nobody walks back to the door later to look something up, and no department sees another's strip.

**Artifact:** the variables of the lab service, by owner (two lab switches and two more worker variables are left out). The prefix names the owner ✅[^lab]:
```text
HTTP_LISTEN, HTTP_BODY_LIMIT_BYTES             api      HttpConfig          listen is required
WS_BUFFER                                      api      WsConfig            default 16
DB_URL, DB_MAX_CONNECTIONS, DB_ACQUIRE_TIMEOUT_MS   db   db::Config          the URL is required and a secret
ORDERS_MAX_QUANTITY                            orders   orders::Config      default 100, at least 1
PAYMENTS_CHARGE_ATTEMPTS                       payments payments::Config    default 2, between 1 and 5
ACMEPAY_BASE_URL, ACMEPAY_API_KEY, ACMEPAY_TIMEOUT_MS   acmepay   acmepay::Config   URL and key required, the key a secret
REDIS_URL, REDIS_STREAM, REDIS_GROUP           redisbus redisbus::Config    the URL is required
INVENTORY_LOW_STOCK_BELOW                      inventory inventory::Config  default 3
WORKER_RELAY_EVERY_MS, WORKER_JOB_EVERY_MS     worker   LoopConfig          defaults 500 and 60000

root of the api program:     AppConfig    { http, ws, db, orders, payments, acmepay }
root of the worker program:  WorkerConfig { loops, db, redis, inventory }
```

## How it works
**4 actors:**
- **The platform** — its job: start the process with `NAME=value` pairs, via the process environment.
- **`main`** — its job: copy those pairs once and decide whether the program may start, via `Vars::from_process_env()`, the one place where the service's code reads the process environment (the lab adds a single late read in a handler on purpose, to show its cost in section 3).
- **Each owner** — its job: say which variables it needs, with types, defaults and rules, via a `Config` struct and its `load` function.
- **The root configuration** — its job: call every owner's `load`, gather every problem, and return all sections or none, via `AppConfig::load` and `WorkerConfig::load`.

### 1. An owner declares its section
```rust
// crates/orders/src/lib.rs (lab)
pub struct Config { pub max_quantity: u32 }

impl Config {
    pub fn load(r: &mut envcfg::Reader<'_>) -> Option<Self> {
        let max = r.or_default("ORDERS_MAX_QUANTITY", 100_u32);       // absent: 100; malformed: a problem
        r.check("ORDERS_MAX_QUANTITY", max.is_none_or(|n| n >= 1), "at least 1");
        Some(Self { max_quantity: max? })
    }
}
```
The name, the type, the default and the rule sit next to the code that uses the value, so a search for `ORDERS_MAX_QUANTITY` finds one place ✅[^lab]. `Reader` does not stop at a problem: it records it and goes on, which is why `load` returns an `Option` and not an error. `envcfg` is the lab's own crate, written with the standard library only, so a business-area crate that depends on it gains no other dependency ✅[^s1].

### 2. Each program composes the sections it uses
```rust
// crates/api/src/config.rs (lab, condensed)
pub fn load(vars: &Vars) -> Result<Self, ConfigErrors> {
    let mut r = Reader::new(vars);
    let http = HttpConfig::load(&mut r);
    let db = db::Config::load(&mut r);
    let orders = orders::Config::load(&mut r);
    // … ws, payments, acmepay in the same way
    r.finish()?;                    // every problem of every section, or none
    // … all sections are Some here: build AppConfig
}
```
The two programs have different roots. Given the same broken set of variables, `api` reported 5 problems and `worker` 2, because `worker` composes none of the three sections the other problems belong to: the HTTP (Hypertext Transfer Protocol) section, the orders section and the payment provider's ✅[^s6]. A variable both need, such as `DB_URL`, still has one owner: the `db` crate, whose section both roots include ✅[^lab].

### 3. `main` reads once and refuses to start
```rust
// crates/api/src/main.rs (lab; line breaks condensed)
let vars = Vars::from_process_env();               // the one read of the process environment
let cfg = match AppConfig::load(&vars) {
    Ok(cfg) => cfg,
    Err(problems) => { eprint!("api: not started. {problems}"); return ExitCode::from(2); }
};
```
With `DB_URL` missing and `HTTP_LISTEN` malformed, the real program printed both problems and exited with code 2; no port was opened ✅[^s6]. The lab driver saw the exit within 127 ms of starting the program, and 100 ms of that is the driver's own fixed pause. The same kind of mistake read late behaves differently: a handler that called `std::env::var` for a variable nobody had set was reached by the first request, which got 500 in a process that had started normally; the server's log said `PAYMENTS_WEBHOOK_SECRET: environment variable not found` ✅[^s6]. `std::env::var` returns an error when the variable is not set, so the mistake surfaces only when that line runs ✅[^env-var].

### 4. Each part receives its own section, as a parameter
The composition root hands `cfg.orders` to the use case, `&cfg.db` to `db::connect` and `cfg.acmepay` to the provider client; no part receives the whole `AppConfig` ✅[^lab]. A test of a business area therefore builds its section as a literal (`Config { charge_attempts: 2 }` in the unit tests of `payments`) and needs no environment at all ✅[^lab].

### 5. Secrets redact themselves
The same key in three field types, printed in the lab ✅[^s6]:

| Field type | `{:?}` output in the lab | `{}` |
|---|---|---|
| `String` | `api_key: "sk_test_lab_0123456789"` | The value |
| `envcfg::Secret` (a hand-written wrapper) | `api_key: [REDACTED]` | `[REDACTED]` |
| `secrecy::SecretString` | `api_key: SecretBox<str>([REDACTED])` | Does not compile: E0277, no `Display` |

The wrapper gives the value only through `expose()`, which is easy to search for; `secrecy` gives it through `expose_secret()` and also wipes the memory when the value is dropped ✅[^secrecy]. Because the secrets are typed, the program can log its whole configuration at start: the line showed `url: [REDACTED]` and `api_key: [REDACTED]` ✅[^s6]. An empty secret is reported as "empty", and the loader never puts a secret's value into a problem message ✅[^lab] ✅[^s6].

### 6. Tests pass a list, not the process environment
`AppConfig::load` takes `&Vars`, and `Vars::from_pairs` builds one from a literal list, so the loader is tested without touching the process ✅[^s6]. Setting real variables from a test is no shortcut in edition 2024: `std::env::set_var` is an `unsafe fn` there ✅[^ed2024], and a test that called it without an `unsafe` block did not compile: ``error[E0133]: call to unsafe function `set_var` is unsafe and requires unsafe block`` ✅[^s6]. Its safety section says that on operating systems other than Windows the only sound use in a multi-threaded program is not to call it at all, because other threads may be reading the environment ✅[^set-var].

## Worked example
One set of broken variables, given to the loader as a literal list, and what came back in one error ✅[^s6]:

| Variable | Given | Reported | Rule owned by |
|---|---|---|---|
| `HTTP_LISTEN` | `localhost:eighty` | `invalid value "localhost:eighty": invalid socket address syntax` | `api` (`HttpConfig`) |
| `DB_URL` | not set | `missing` | `db` |
| `ORDERS_MAX_QUANTITY` | `0` | `must be at least 1` | `orders` |
| `ACMEPAY_API_KEY` | empty | `empty` | `acmepay` |
| `ACMEPAY_TIMEOUT_MS` | `soon` | `invalid value "soon": invalid digit found in string` | `acmepay` |

The header line read `5 configuration problem(s):`. For the `worker` root the same list produced `2 configuration problem(s):`, `DB_URL: missing` and `REDIS_URL: missing` ✅[^s6]. One deployment attempt showed the operator everything to fix.

## Edge cases
| Case | What happens | Why, or what to do |
|---|---|---|
| A variable read where it is used | The program starts; the first request that needs it fails with 500 ✅[^s6] | Nothing checked it at the start. Move it into its owner's `Config` |
| A global `static` holding the configuration | Of two tests needing limits 10 and 1000, run one after the other on one thread, the second failed in the shared process and passed alone ✅[^s6] | A `OnceLock` can be written only once ✅[^oncelock]; the first test's value stays. Pass the section as a parameter: both tests passed ✅[^s6] |
| `std::env::set_var` in a test | E0133 without `unsafe` ✅[^s6] | The function is unsafe ✅[^set-var]. Build `Vars` from a list |
| A variable two programs need | Both report it when it is missing ✅[^s6] | One owner crate, composed into both roots |
| A misspelt variable name with a default | The default is used silently | This loader reads only the names it knows. Not run here; a loader could list unknown names under known prefixes |
| A secret with a default value | — | Give secrets no default: a forgotten variable should stop the start, as `DB_URL` did ✅[^s6] |
| A value must change without a restart | Not covered by this design | The configuration is read once on purpose; a value that changes at run time is data, not configuration |

## Trade-offs
The other ways, and what each showed in the lab ✅[^s6]:

| Way | Gains | Costs |
|---|---|---|
| `std::env::var` where the value is used | Nothing to design | Late failure (500 on the first request); names spread over the code |
| A global `static` (`OnceLock`, `LazyLock`) read by any code | No parameters to pass | Tests cannot use two values in one process; the dependency on the setting is invisible in signatures |
| One flat struct for the whole service | One place to look | Every crate must depend on the crate that defines it, and each business area then sees every other part's settings |
| A struct per owner, composed per program (this document) | All problems at once; each owner keeps its names and rules; each program loads only its sections | A small loader to write and keep; one line per variable |
| `envy` 0.4.2: `envy::prefixed("APP_").from_env::<T>()` | serde does the parsing; `from_iter` reads a list of pairs for tests ✅[^envy] | Reported 1 of 3 problems: `invalid socket address syntax`, without the variable's name |
| `config` 0.15.27: `Environment::with_prefix("APP").prefix_separator("_").separator("__")` | Nested sections from names such as `APP_ORDERS__MAX_QUANTITY` (without `prefix_separator`, the separator after the prefix would also be `__`); `source` takes a map for tests ✅[^config-env]; files can be layered | Reported 1 of 3 problems, and not the same one on every run |
| `figment` 0.10.19: `Env::prefixed("APP_").split("__")` | Nested sections by splitting each name at the pattern ✅[^figment-env]; the error names key and source | Reported 1 of 3 problems (its error count was 1) |
| `clap` 4.6.10: `#[arg(env = …)]`, one `Args` struct per owner joined with `#[command(flatten)]` ✅[^clap-derive] | Flags and variables declared together; `--help` lists them | Reported 1 of 3 problems; every owner crate would have to depend on clap |

The broken environment had three problems: a malformed listen address, a malformed quantity and a missing database URL. In 6 reruns each of the four again reported exactly one: `figment`, `envy` and `clap` the listen address every time, `config` the listen address in 3 runs and the quantity in 3, and none the missing URL ✅[^rerun]. This is the behaviour of these versions on this input, not a statement about what the crates can be made to do.

The four crates remain good parsers underneath when a service needs files or command-line flags layered over the variables (`rust/ecosystem/cli-tui-and-configuration.md`); the per-owner structs and the read-once rule do not depend on which parser fills them.

A common first sketch of this design is "one object that reads and holds all environment variables; each part takes and validates what it needs; every variable belongs to a group". Checked against the lab:

| Part of the sketch | Verdict | Correction |
|---|---|---|
| One object reads and holds all variables | Holds, as a value | It is built once in `main` and cut into sections. It is not a global that other code reaches into ✅[^s6] |
| Each part takes and validates what it needs | Half | Each owner *declares and validates* its section, and all sections load together at the start. No part fetches a value at the moment it needs it ✅[^s6] |
| Every variable belongs to a group | Holds | The group is the owning crate, shown by the prefix. Twelve-factor's warning against grouping is about named sets such as development and production, which it replaces with variables managed independently per deployment ✅[^12f] |

Reading and validating once at the start, then passing typed values, is the practice `operations/config-at-startup.md` describes across languages. Grouping by owner is not prescribed by any source cited here: it follows from the crate boundaries, since a business-area crate can declare only what it needs itself.

## Takeaways
- Read the process environment in one place, once, and stop the start on any problem, listing all of them ✅[^s6]. [rule-candidate]
- Every variable has one owner crate, which declares its name, type, default and rule; the name starts with the owner's prefix ✅[^lab]. [rule-candidate]
- A program's root configuration is the composition of the sections it wires; a part receives its own section as a parameter ✅[^lab].
- A secret has a type whose `Debug` output is redacted ✅[^s6]. [rule-candidate]
- Tests build configuration from literals; they do not call `std::env::set_var` ✅[^set-var]. [rule-candidate]

## Verification status
- Verified: 47 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-15

## References
- Lab source and README: [`research/rust/rust-service-structure-2026-12-15/`](../../../research/rust/rust-service-structure-2026-12-15/README.md), 2026-12-15, Windows 11 x64 native, Rust and Cargo 1.100.1: `shop/crates/envcfg`, the `Config` struct of each crate, `shop/crates/api/src/config.rs`, `shop/crates/worker/src/lib.rs`, and `configlab/`. [^lab]
- Lab output `out/s1-structure.txt` (`scripts/s1_structure.sh`): the dependency table (`envcfg` has no dependencies). [^s1]
- Lab output `out/s6-config.txt` (`scripts/s6_config.sh`): the loader on a good and a broken list, the real `api` program with a broken environment, a late read, four configuration crates, secrets, a global static, `set_var`. [^s6]
- Lab output `out/review-rerun.txt` (`scripts/review_rerun.sh`), part R1: the four configuration crates run 6 more times on the same broken environment. [^rerun]
- [III. Config](https://12factor.net/config) — Adam Wiggins, The Twelve-Factor App, 2017. Rank 1. Backs: Summary, Trade-offs (configuration in environment variables; no named environments). [^12f]
- [var in std::env](https://doc.rust-lang.org/std/env/fn.var.html) — Rust project, std 1.100.1. Rank 1. Backs: How it works §3 (the Errors section). [^env-var]
- [set_var in std::env](https://doc.rust-lang.org/std/env/fn.set_var.html) — Rust project, std 1.100.1. Rank 1. Backs: How it works §6, Edge cases, Takeaways (the Safety section). [^set-var]
- [Newly unsafe functions](https://doc.rust-lang.org/edition-guide/rust-2024/newly-unsafe-functions.html) — The Rust Edition Guide, living (read 2026-12-15). Rank 1. Backs: How it works §6 (`set_var` and `remove_var` are unsafe from edition 2024). [^ed2024]
- [OnceLock in std::sync](https://doc.rust-lang.org/std/sync/struct.OnceLock.html) — Rust project, std 1.100.1. Rank 1. Backs: Edge cases (written only once). [^oncelock]
- [SecretBox in secrecy](https://docs.rs/secrecy/0.10.3/secrecy/struct.SecretBox.html) — secrecy maintainers, version 0.10.3 (read 2026-12-15). Rank 1. Backs: How it works §5 (`expose_secret`, wiping on drop). [^secrecy]
- [Crate envy](https://docs.rs/envy/0.4.2/envy/) — envy maintainers, version 0.4.2 (read 2026-12-15). Rank 1. Backs: Trade-offs (`from_env`, `from_iter`, `prefixed`). [^envy]
- [Environment in config](https://docs.rs/config/0.15.27/config/struct.Environment.html) — config-rs maintainers, version 0.15.27 (read 2026-12-15). Rank 1. Backs: Trade-offs (`with_prefix`, `prefix_separator` and its default, `separator`, `source`). [^config-env]
- [Env in figment::providers](https://docs.rs/figment/0.10.19/figment/providers/struct.Env.html) — figment maintainers, version 0.10.19 (read 2026-12-15). Rank 1. Backs: Trade-offs (`prefixed`, `split`). [^figment-env]
- [Derive reference of clap](https://docs.rs/clap/4.6.10/clap/_derive/index.html) — clap maintainers, version 4.6.10 (read 2026-12-15). Rank 1. Backs: Trade-offs (the `env` attribute, `flatten`). [^clap-derive]

## Related
- [service-structure-deep-dive.md](service-structure-deep-dive.md) — the five ways compared, in the context of the whole layout.
- [service-transports-and-integrations.md](service-transports-and-integrations.md) — the adapters whose settings these sections hold.
- [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md) — the crate boundaries that make "owner" well defined.
- `operations/config-at-startup.md` — the same principle for TypeScript, Python and Go.
- `software-design/architecture-styles/modular-monolith.md` — the service shape this configuration belongs to, without Rust.
- `rust/ecosystem/cli-tui-and-configuration.md` — `figment`, `config` and `clap` for layered files, variables and flags.
- `rust/best-practices/untrusted-input-and-secrets.md` — rule RB-S7 on secrets.
