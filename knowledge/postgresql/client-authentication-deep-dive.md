---
schema: deep-dive/v1
topic: postgresql
status: draft
applies-to: ["PostgreSQL 18.7 (postgres:18 image), psql on libpq 19.0, OpenSSL 3.5.9, measured 2026-12-04", "PostgreSQL 18 documentation: 20.1, 20.5, 20.12, 20.15 and libpq 32.19 (read 2026-12-04)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: postgresql/client-authentication-and-tls.md, on: 2026-12-04 }
tags: [postgresql, pg_hba, authentication, scram-sha-256, md5, tls, ssl, sslmode, client-certificate, oauth, security]
ranked-sources: true
---

# PostgreSQL client authentication and TLS: deep dive

## Summary
**TL;DR:** The server picks exactly one `pg_hba.conf` line per connection, the first whose connection type, address, database and user match, and never tries a later line if that one fails ✅[^hba] ✅[^lab]. Passwords should be stored and checked as SCRAM-SHA-256 (Salted Challenge Response Authentication Mechanism); MD5 storage is deprecated in 18 and a role whose password is stored as MD5 cannot log in through a `scram-sha-256` line ✅[^pw] ✅[^lab]. On the client, only `sslmode=verify-full` checks both the certificate chain and the host name; the default `prefer` silently connected without TLS when the server had TLS off ✅[^libpqssl] ✅[^lab].
**Use this when:** writing or reviewing `pg_hba.conf`, moving from MD5 to SCRAM, choosing `sslmode` for an application, setting up client certificates, or planning the OAuth method added in 18.
**Depth:** how a line is chosen and what happens after; the methods `trust`, `reject`, `scram-sha-256`, `md5`, `cert` and `oauth`; password storage and the MD5-to-SCRAM path; the six `sslmode` values against a self-signed CA, including the silent downgrade; `clientcert=verify-ca` and `verify-full`; reloads and `pg_hba_file_rules`. Measured in 16 cases on 18.7. Not run: OAuth logins, LDAP, GSSAPI, `ident`/`peer`, user name maps.

## 1. Mental model

**Analogy:** a building with a guard holding a printed list of rules. The guard reads the list from the top and applies the **first** rule that fits the visitor (door, origin, floor, name), then asks for whatever that rule demands: nothing (`trust`), a refusal (`reject`), a password, or a badge. If the visitor fails that check, the guard does not read further. Separately, the **tunnel** to the building (TLS, Transport Layer Security) may or may not be armoured; the visitor's own setting (`sslmode`) decides whether they insist on armour, and whether they check that the building at the far end is really the one they meant.

| Term | Plain meaning | Example |
|---|---|---|
| `pg_hba.conf` (host-based authentication) | The server's ordered list of who may connect how ✅[^hba] | `hostssl all all 10.0.0.0/8 scram-sha-256` |
| SCRAM-SHA-256 | A password exchange that never sends the password and stores only a salted verifier ✅[^pw] | `rolpassword` starting `SCRAM-SHA-256$` |
| `sslmode` | The client's TLS policy, from `disable` to `verify-full` ✅[^libpqssl] | `sslmode=verify-full sslrootcert=ca.crt` |
| CA (certificate authority) | The issuer whose certificate the client trusts ✅[^libpqssl] | `CN=c1-lab-ca` |
| CN (Common Name) | The name field in a certificate ✅[^cert] | `CN=alice` |
| MITM (man in the middle) | Someone between client and server posing as the server ✅[^libpqssl] | A proxy with its own certificate |

**Artifact** (lab ✅[^lab]):
```text
pg_hba.conf                                   bob (correct password)
  2 host all all all scram-sha-256            -> bob ssl=false            (line 2 matched first; line 3 never read)
  3 host all bob all reject
server ssl=off, client sslmode=prefer         -> alice ssl=false          (no error, no TLS)
server ssl=on,  sslmode=verify-full, host=localhost, cert CN=pg-server
                                              -> server certificate for "pg-server" does not match host name "localhost"
```

## 2. Concept architecture

Three actors:
- **Client (libpq)** — its job: decide whether to ask for TLS and whether to verify the server, via `sslmode`, `sslrootcert`, `sslcert`/`sslkey` ✅[^libpqssl].
- **Server (postmaster and backend)** — its job: offer TLS, pick one `pg_hba.conf` line and run its method, via `ssl=on` and the loaded rules ✅[^hba].
- **Credential store** — its job: hold what the method checks, via `pg_authid` (password verifiers) ✅[^pw], the CA file (client certificates) ✅[^cert], or an OAuth validator module ✅[^oauth].

```
client                                 ══ network ══                     server
sslmode → ask for TLS? ───────────────────────────────────────►  ssl=on? → TLS handshake (server cert)
verify chain (verify-ca) / name (verify-full)  ◄───────────────
startup: user, database ──────────────────────────────────────►  pg_hba.conf: first line matching
                                                                  type (host/hostssl/hostnossl), address,
                                                                  database, user  → method
                                                    ◄──────────  method: trust | reject | scram | md5 | cert | oauth
answer (password exchange / client cert) ─────────────────────►  check against pg_authid / CA / validator
                                                    ◄──────────  success, or FATAL (no next line tried)
```

## 3. How it works

### 3.1 Choosing the line
- Lines are read top to bottom; the first one matching connection type, client address, database and user is used; no match means refusal ✅[^hba]. Measured: a broad `scram-sha-256` line above `host all bob all reject` let bob in; swapping them rejected bob with `pg_hba.conf rejects connection` ✅[^lab].
- No fall-through: if the chosen line's check fails, later lines are not considered ✅[^hba]. Measured: a wrong password on a `scram-sha-256` line failed even with a `trust` line for the same user below it ✅[^lab].
- Connection types: `local` (Unix socket), `host` (TCP with or without TLS), `hostssl` (TCP with TLS only), `hostnossl` (TCP without TLS), plus the GSSAPI-encryption variants ✅[^hba]. Measured: with only `hostssl` lines, `sslmode=disable` got `no pg_hba.conf entry … no encryption` ✅[^lab].
- A `hostssl` line is ignored, with a warning, when TLS is off on the server ✅[^hba].

### 3.2 Passwords: storage and method
- How a password is stored is decided by `password_encryption` when the password is set ✅[^pw]; the default was `scram-sha-256` in the lab ✅[^lab]. Changing the setting does not rewrite stored verifiers ✅[^rerun]: in a T-200 re-run on the same image, a role's SCRAM verifier stayed byte-for-byte equal to its snapshot after `SET password_encryption = 'md5'` in a session and after `ALTER SYSTEM SET password_encryption = 'md5'` with a reload; `ALTER ROLE … PASSWORD` then stored it as MD5, and resetting the setting to `scram-sha-256` left that MD5 verifier unchanged until the password was set again (Updated on 2026-12-04 from the T-200 re-run, case Q3: this read "Changing the setting does not rewrite stored verifiers (analysis, ours, from the same sentence) ⚠️ unverified"; a server restart was not tried).
- MD5-encrypted passwords are deprecated and will be removed ✅[^pw]. Measured on 18.7: setting one printed `WARNING: setting an MD5-encrypted password` with a deprecation detail; `md5_password_warnings` was `on` ✅[^lab].
- A `scram-sha-256` line refused carol, whose password was stored as MD5, with `password authentication failed` ✅[^lab].
- An `md5` line uses SCRAM automatically when the stored password is SCRAM ✅[^pw]. Measured: alice (SCRAM) logged in on the `md5` line with a client that allowed only SCRAM (`require_auth=scram-sha-256`); carol (MD5) passed only with `require_auth=md5` ✅[^lab].
- Migration: set `password_encryption = 'scram-sha-256'`, have every user set a new password, then change the lines to `scram-sha-256` ✅[^pw]. Measured: after `ALTER ROLE carol PASSWORD …` the verifier was SCRAM and carol logged in on the `scram-sha-256` line ✅[^lab].
- The `password` method sends the password in clear text ✅[^pw].

### 3.3 TLS on the client: `sslmode`
| `sslmode` | Protects against eavesdropping | Against MITM | Measured: server `ssl=on`, no root certificate | Measured: server `ssl=off` |
|---|---|---|---|---|
| `disable` | no ✅[^libpqssl] | no ✅[^libpqssl] | connected, no TLS ✅[^lab] | — |
| `allow` | maybe ✅[^libpqssl] | no ✅[^libpqssl] | connected, **no TLS** ✅[^lab] | — |
| `prefer` (default ✅[^libpqssl]) | maybe ✅[^libpqssl] | no ✅[^libpqssl] | TLSv1.3 ✅[^lab] | connected, **no TLS** ✅[^lab] |
| `require` | yes ✅[^libpqssl] | no ✅[^libpqssl] | TLSv1.3 ✅[^lab] | refused: `server does not support SSL` ✅[^lab] |
| `verify-ca` | yes ✅[^libpqssl] | depends on CA policy ✅[^libpqssl] | refused: `root.crt` does not exist ✅[^lab] | — |
| `verify-full` | yes ✅[^libpqssl] | yes ✅[^libpqssl] | refused: `root.crt` does not exist ✅[^lab] | — |

- libpq does not verify the server certificate by default; `prefer` exists for backward compatibility and is not recommended; `verify-full` is recommended for security-sensitive use ✅[^libpqssl].
- With `sslrootcert` pointing at the CA, `verify-full` connected to `host=pg-server` and refused `host=localhost` (`does not match host name`), while `verify-ca` accepted `localhost` ✅[^lab]. The host name is checked against the Subject Alternative Name, or the CN when no DNS name SAN exists ✅[^libpqssl]; the lab certificate had only a CN ✅[^lab].
- If a root CA file exists, `require` behaves like `verify-ca` ✅[^libpqssl]. Measured: a wrong `~/.postgresql/root.crt` made `require` fail with `certificate verify failed` ✅[^lab].

### 3.4 Client certificates
- `cert` works only over TLS, compares the certificate's CN with the requested user, and equals `trust` plus `clientcert=verify-full` ✅[^cert]. Measured: alice with her certificate logged in without a password; bob with alice's certificate got `certificate authentication failed`; no certificate got `connection requires a valid client certificate` ✅[^lab].
- On another method, `clientcert=verify-ca` needs any trusted certificate and `verify-full` also needs the CN to match the user ✅[^hba]. Measured: with `scram-sha-256 clientcert=verify-full`, bob with alice's certificate and bob's correct password was told `password authentication failed`; only the server log said `certificate validation (clientcert=verify-full) failed for user "bob": CN mismatch` ✅[^lab]. With `verify-ca`, bob got in with alice's certificate ✅[^lab].
- A user name map can allow a CN different from the role name ✅[^cert]; not measured.
- The client's key file must deny group and world access (or be root-owned with 0640) ✅[^libpqssl].

### 3.5 Reloading and checking the file
- The file is read at start-up and on SIGHUP, for example `pg_reload_conf()` ✅[^hba].
- `pg_hba_file_rules` shows the file as it is on disk, with an `error` column for bad lines, useful for checking a change before reloading ✅[^hba] ✅[^lab].
- Measured: reloading a file with an invalid method logged `invalid authentication method "bogus_method"` and `pg_hba.conf was not reloaded`; the old rules stayed in force (alice still got in although the new file rejected her) until the file was fixed and reloaded ✅[^lab]. The 20.1 page does not describe this behaviour ✅[^hba].

### 3.6 OAuth (new method in 18)
- `oauth` authorizes, and optionally authenticates, with an OAuth 2.0 bearer token from a third-party identity provider; the token is sent in clear text, so the method should be used only over TLS ✅[^oauth] ✅[^hba].
- `issuer` and `scope` are required; a validator module from `oauth_validator_libraries` validates tokens; without `map`, the token's user must equal the role name; `delegate_ident_mapping=1` hands mapping to the validator ✅[^oauth].
- Client support must be enabled when PostgreSQL is built ✅[^oauth].
- Measured, configuration only: with `oauth_validator_libraries` empty, `pg_hba_file_rules` reported `oauth_validator_libraries must be set for authentication method oauth`; without `scope`, `requires argument "scope" to be set` ✅[^lab]. No OAuth login was run.

## 4. Worked examples

All on 18.7, one container, TCP to `127.0.0.1` or `pg-server` ✅[^lab]:

| Case | `pg_hba.conf` (after `local all postgres trust`) | Client | Result |
|---|---|---|---|
| H1 | `host all all all scram-sha-256` / `host all bob all reject` | bob, right password | in |
| H2 | the two lines swapped | bob | `pg_hba.conf rejects connection` |
| H3 | `host all alice all scram-sha-256` / `host all alice all trust` | alice, wrong password | `password authentication failed` |
| M1 | `host all all all scram-sha-256` | carol (MD5 verifier) | `password authentication failed` |
| M2 | `host all all all md5` | alice (SCRAM), carol (MD5) | both in |
| S1 | `host … scram-sha-256`, server `ssl=on` | `sslmode=allow` | in, `ssl=false` |
| S5 | same, server `ssl=off` | `sslmode=prefer` | in, `ssl=false` |
| S2 | same, `ssl=on` | `verify-full`, `host=localhost`, CA given | refused, name mismatch |
| K1 | `hostssl all all all cert` | bob with alice's certificate | `certificate authentication failed` |
| K2 | `hostssl … scram-sha-256 clientcert=verify-full` | bob with alice's certificate | client: password failed; log: CN mismatch |
| R1 | file with `bogus_method`, reloaded | alice | old rules kept, alice in |

## 5. Reference & invariants

| Invariant | Source |
|---|---|
| First matching line wins; no fall-through on failure | ✅[^hba] ✅[^lab] |
| No matching line: refused | ✅[^hba] ✅[^lab] |
| `hostssl` matches only TLS connections; `hostnossl` only non-TLS | ✅[^hba] |
| `md5` line + SCRAM verifier → SCRAM exchange | ✅[^pw] ✅[^lab] |
| `scram-sha-256` line + MD5 verifier → refused | ✅[^lab] |
| `password_encryption` applies when a password is set; changing it does not rewrite stored verifiers | ✅[^pw] ✅[^rerun] |
| Default `sslmode` is `prefer`; no server verification by default | ✅[^libpqssl] ✅[^lab] |
| Only `verify-full` checks the host name | ✅[^libpqssl] ✅[^lab] |
| `cert` = trust + `clientcert=verify-full`, TLS only | ✅[^cert] |
| A reload of a file with errors leaves the old rules in place | ✅[^lab] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief or pitfall | What is true |
|---|---|
| "A `reject` line anywhere blocks that user" | Only if no earlier line matches ✅[^hba] ✅[^lab] |
| "If the password fails, the next line is tried" | Never ✅[^hba] ✅[^lab] |
| A `trust` line for `host all all all` left from setup | Anyone who can connect gets in as any role they wish, with no password ✅[^hba]. Corrected on 2026-12-04: this cell was marked as unverified analysis ("analysis, ours, from the method's definition"); section 20.1 states it for `trust` directly |
| Switching lines to `scram-sha-256` before resetting MD5 passwords | Those users are locked out ✅[^pw] ✅[^lab] |
| "The default `sslmode` encrypts" | Only if the server offers TLS; with `ssl=off` it connected in clear text, no error ✅[^lab] |
| "`allow` means TLS when possible" | It tried without TLS first and connected in clear text against a TLS server ✅[^lab] |
| "`require` stops a man in the middle" | It does not verify the server ✅[^libpqssl]; it does when a root CA file is present ✅[^libpqssl] ✅[^lab] |
| `verify-ca` against a shared CA | Any server with a certificate from that CA passes; `verify-full` also checks the name ✅[^libpqssl] ✅[^lab] |
| A `clientcert=verify-full` CN mismatch | Reported to the client as a password failure; the reason is only in the server log ✅[^lab] |
| A typo in `pg_hba.conf`, then reload | The old rules stay, and the change silently does not apply; check `pg_hba_file_rules` and the log ✅[^lab] |
| OAuth over a non-TLS connection | The bearer token travels in clear text ✅[^oauth] |
| Windows servers | Changes to `pg_hba.conf` apply to new connections immediately ✅[^hba]; not measured |

## References
- `research/postgresql/client-auth-tls-2026-12-04/` ([README](../../research/postgresql/client-auth-tls-2026-12-04/README.md)) — lab of 2026-12-04: `postgres:18` (18.7, digest `sha256:64c8b0d3…`), OpenSSL 3.5.9, throwaway certificates made inside the container; `lab.sh`, `run.sh`; outputs `out-setup.txt`, `out-hba.txt`, `out-md5.txt`, `out-ssl.txt`, `out-clientcert.txt`, `out-reload.txt`, `out-oauth.txt`, `out-server-log.txt`. [^lab]
- `research/postgresql/client-auth-tls-2026-12-04/t200-rerun/` ([README](../../research/postgresql/client-auth-tls-2026-12-04/t200-rerun/README.md)) — lab re-run of 2026-12-04 for T-200, case Q3, on the same `postgres:18` image (18.7, `sha256:64c8b0d3…`), `--network none`: `run.sh`, `q3.sh`; raw output `out/q3.txt` (SCRAM, equal to the snapshot, under the default, a session `SET … md5` and `ALTER SYSTEM … md5` with a reload, lines 6, 9, 17; MD5 after `ALTER ROLE … PASSWORD`, line 23; MD5 still equal after the reset, line 31; SCRAM after the next `ALTER ROLE`, line 34). Only the verifier type and an equality flag are printed, never a hash. [^rerun]
- [PostgreSQL 18: 20.1 The pg_hba.conf File](https://www.postgresql.org/docs/18/auth-pg-hba-conf.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §1, §2, §3.1, §3.4–§3.6, §5, §6. [^hba]
- [PostgreSQL 18: 20.5 Password Authentication](https://www.postgresql.org/docs/18/auth-password.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §1, §2, §3.2, §5, §6. [^pw]
- [PostgreSQL 18: 20.12 Certificate Authentication](https://www.postgresql.org/docs/18/auth-cert.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: §1, §2, §3.4, §5. [^cert]
- [PostgreSQL 18: 20.15 OAuth Authorization/Authentication](https://www.postgresql.org/docs/18/auth-oauth.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: §2, §3.6, §6. [^oauth]
- [PostgreSQL 18: 32.19 SSL Support](https://www.postgresql.org/docs/18/libpq-ssl.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §1, §2, §3.3, §3.4, §5, §6. [^libpqssl]

## Related
- `postgresql/client-authentication-and-tls.md` — the how-to distilled from this deep dive.
- `postgresql/operations-and-migrations.md` — roles and row-level security.
