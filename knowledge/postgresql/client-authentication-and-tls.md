---
schema: knowledge-doc/v1
type: how-to
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18.7 (postgres:18 image), psql on libpq 19.0, OpenSSL 3.5.9, measured 2026-12-04", "PostgreSQL 18 documentation: 20.1, 20.5, 20.12, 20.15 and libpq 32.19 (read 2026-12-04)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [postgresql/client-authentication-deep-dive.md]
tags: [postgresql, pg_hba, authentication, scram-sha-256, md5, tls, sslmode, client-certificate]
ranked-sources: true
---

# Lock down PostgreSQL client authentication: SCRAM, TLS and verify-full

## Summary
**TL;DR:** Order `pg_hba.conf` from the most specific line to the broadest, because the server uses the first matching line and never tries another ✅[^hba] ✅[^lab]; store every password as SCRAM-SHA-256 before switching lines to `scram-sha-256` ✅[^pw] ✅[^lab]; accept TCP only over TLS with `hostssl`, and make clients use `sslmode=verify-full` with the CA certificate, since the default `prefer` connected in clear text when the server had TLS off ✅[^libpqssl] ✅[^lab]. Check `pg_hba_file_rules` before every reload: a file with an error is not loaded, and the old rules stay ✅[^hba] ✅[^lab].
**Use this when:** you set up or harden a PostgreSQL server's client authentication, migrate from MD5 passwords, or configure an application's connection string for TLS.
**Not this doc:** why each case behaves as it does, the full `sslmode` matrix, client-certificate variants and OAuth → `postgresql/client-authentication-deep-dive.md`; roles and row-level security → `postgresql/operations-and-migrations.md`.

## Goal & prerequisites
**End state:** every TCP login uses TLS and a SCRAM-SHA-256 password; no `trust` or `md5` line remains for TCP; clients verify the server's certificate and host name.

**Needs:** PostgreSQL 18 (measured on 18.7) ✅[^lab]; superuser access over the local socket; a server certificate whose SAN or CN is the host name clients use ✅[^libpqssl], and its CA certificate; clients on libpq or a driver that supports SCRAM ✅[^pw]. Spelled-out terms: SCRAM = Salted Challenge Response Authentication Mechanism; TLS = Transport Layer Security; SAN = Subject Alternative Name; CN = Common Name; CA = certificate authority.

## Steps
1. **Find roles still stored as MD5.**
   ```sql
   SELECT rolname FROM pg_authid WHERE rolpassword LIKE 'md5%';
   ```
   Stored passwords live in `pg_authid` ✅[^pw]; an MD5 verifier begins with `md5` and a SCRAM one with `SCRAM-SHA-256` ✅[^lab].
2. **Store new passwords as SCRAM.** Keep `password_encryption = 'scram-sha-256'` (the default in the lab ✅[^lab]); it applies when a password is set ✅[^pw]. Changing it, per session or server-wide with a reload, left an already stored verifier unchanged ✅[^rerun], so existing MD5 passwords need step 3.
   ```sql
   SHOW password_encryption;            -- scram-sha-256
   ```
3. **Reset each MD5 password** (the user, or an admin with the user's new password):
   ```sql
   ALTER ROLE carol PASSWORD 'new-secret';
   ```
   After this the role's verifier was SCRAM ✅[^lab]. Until then, keep an `md5` line for that role: an `md5` line still uses SCRAM for roles already converted ✅[^pw] ✅[^lab].
4. **Turn on TLS on the server** (certificate and key readable only by the server's OS user):
   ```sql
   ALTER SYSTEM SET ssl_cert_file = '/certs/server.crt';
   ALTER SYSTEM SET ssl_key_file  = '/certs/server.key';
   ALTER SYSTEM SET ssl_ca_file   = '/certs/ca.crt';     -- only needed for client certificates
   ALTER SYSTEM SET ssl = on;
   SELECT pg_reload_conf();
   ```
   `ssl` went from `off` to `on` with a reload in the lab ✅[^lab].
5. **Write `pg_hba.conf` from specific to broad, TLS only for TCP:**
   ```text
   # TYPE   DATABASE  USER      ADDRESS        METHOD
   local    all       postgres                 peer
   host     all       bob       all            reject          # specific denials first
   hostssl  all       all       10.0.0.0/8     scram-sha-256
   ```
   The first matching line wins and a failure does not fall through ✅[^hba] ✅[^lab]; `hostssl` matches only TLS connections ✅[^hba], and a client without TLS then gets `no pg_hba.conf entry … no encryption` ✅[^lab]. With no matching line, access is denied ✅[^hba]. (The lab used `local all postgres trust` inside a disposable container.)
6. **Check the file before reloading:**
   ```sql
   SELECT line_number, type, database, user_name, address, auth_method, options, error
   FROM pg_hba_file_rules ORDER BY line_number;
   ```
   The view reads the file on disk and fills `error` for bad lines ✅[^hba] ✅[^lab]. Reload only when no row has an error:
   ```sql
   SELECT pg_reload_conf();
   ```
7. **Configure clients for `verify-full`:**
   ```text
   host=db.internal dbname=app user=app sslmode=verify-full sslrootcert=/etc/app/pg-ca.crt
   ```
   `verify-full` checks the chain and the host name; the default `prefer` verifies nothing ✅[^libpqssl]. Without a root certificate the client refused to connect ✅[^lab].
8. **Optional: require a client certificate as well.** Add `clientcert=verify-full` to the `hostssl` line, or use the `cert` method to log in by certificate alone ✅[^hba] ✅[^cert], and give clients `sslcert` and `sslkey` with the key file not readable by group or others ✅[^libpqssl].

## Verify
| Check | Command | Expected |
|---|---|---|
| No MD5 verifiers | `SELECT count(*) FROM pg_authid WHERE rolpassword LIKE 'md5%';` | `0` |
| Rules loaded without errors | `SELECT count(*) FROM pg_hba_file_rules WHERE error IS NOT NULL;` | `0` ✅[^hba] |
| The reload applied | server log after `pg_reload_conf()` | no `pg_hba.conf was not reloaded` line ✅[^lab] |
| This session uses TLS | `SELECT ssl, version FROM pg_stat_ssl WHERE pid = pg_backend_pid();` | `t`, `TLSv1.3` ✅[^lab] |
| Plain TCP is refused | `psql "host=db.internal user=app sslmode=disable"` | `no pg_hba.conf entry for host … no encryption` ✅[^lab] |
| Wrong host name is refused | `psql "host=<IP or other name> … sslmode=verify-full sslrootcert=ca.crt"` | `server certificate for "<name>" does not match host name` ✅[^lab] |
| MD5 is no longer used | `psql "… require_auth=scram-sha-256"` | logs in ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A `reject` line has no effect | An earlier, broader line matched first ✅[^hba] ✅[^lab] | Move the specific line above the broad one |
| `password authentication failed` for one user after switching to `scram-sha-256` | The role's password is still stored as MD5 ✅[^lab] | Reset the password (step 3) ✅[^pw] |
| `WARNING: setting an MD5-encrypted password` | `password_encryption` is `md5` in that session or server ✅[^lab] | Set it back to `scram-sha-256` and reset the password ✅[^pw] |
| An edited rule is not enforced after reload | The file had an error and was not reloaded; the old rules are in force ✅[^lab] | Read `pg_hba_file_rules.error`, fix, reload ✅[^hba] |
| `root certificate file "~/.postgresql/root.crt" does not exist` | `verify-ca` or `verify-full` without a CA certificate ✅[^lab] | Set `sslrootcert` ✅[^libpqssl] |
| `server certificate … does not match host name` | The client's `host` is not in the certificate's SAN or CN ✅[^libpqssl] ✅[^lab] | Connect by the certified name, or reissue the certificate with that SAN |
| `server does not support SSL, but SSL was required` | Server `ssl=off` ✅[^lab] | Step 4 |
| `password authentication failed` though the password is right, on a `clientcert=verify-full` line | The certificate's CN is not the user; the log says `CN mismatch` ✅[^lab] | Use the user's own certificate, or a user name map ✅[^cert] |
| `connection requires a valid client certificate` | No client certificate sent ✅[^lab] | Set `sslcert` and `sslkey` ✅[^libpqssl] |
| `sslmode=require` fails with `certificate verify failed` | A root CA file exists, so `require` verifies the chain ✅[^libpqssl] ✅[^lab] | Point `sslrootcert` at the right CA, and move to `verify-full` |

## Rollback
- `pg_hba.conf`: restore the previous file and run `SELECT pg_reload_conf();` ✅[^hba].
- TLS: `ALTER SYSTEM RESET ssl;` then `SELECT pg_reload_conf();` (the lab turned `ssl` off and on with a reload ✅[^lab]); clients on `require` then fail ✅[^lab]; `verify-ca` and `verify-full` also insist on TLS ✅[^libpqssl], so they fail too (not run against `ssl=off`). Corrected on 2026-12-04: this read "clients on `verify-full` or `require` then fail", marked as lab-verified; the lab ran only `require` against `ssl=off`.
- Passwords cannot be turned back into MD5 without resetting them under `password_encryption = 'md5'`, which 18 deprecates ✅[^pw] ✅[^lab].

## Takeaways
- Put specific `reject` and per-user lines above broad lines in `pg_hba.conf`. [rule-candidate]
- Use `hostssl` and `scram-sha-256` for every TCP line; no `trust` or `md5` for TCP. [rule-candidate]
- Give applications `sslmode=verify-full` and `sslrootcert`; never rely on the default `prefer`. [rule-candidate]
- Check `pg_hba_file_rules` and the server log after every reload of `pg_hba.conf`.
- Reset MD5 passwords before removing the last `md5` line.

## Verification status
- Verified: 63 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/postgresql/client-auth-tls-2026-12-04/` ([README](../../research/postgresql/client-auth-tls-2026-12-04/README.md)) — lab of 2026-12-04: `postgres:18` (18.7), OpenSSL 3.5.9, throwaway certificates inside the container; outputs `out-hba.txt`, `out-md5.txt`, `out-ssl.txt`, `out-clientcert.txt`, `out-reload.txt`, `out-server-log.txt`. [^lab]
- `research/postgresql/client-auth-tls-2026-12-04/t200-rerun/` ([README](../../research/postgresql/client-auth-tls-2026-12-04/t200-rerun/README.md)) — lab re-run of 2026-12-04 for T-200, case Q3, same image: `out/q3.txt` (the SCRAM verifier unchanged after a session `SET password_encryption = 'md5'` and after `ALTER SYSTEM` with a reload, lines 9, 17; MD5 only after `ALTER ROLE … PASSWORD`, line 23). [^rerun]
- `postgresql/client-authentication-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [PostgreSQL 18: 20.1 The pg_hba.conf File](https://www.postgresql.org/docs/18/auth-pg-hba-conf.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, Steps 5–6, 8, Verify, Troubleshooting, Rollback. [^hba]
- [PostgreSQL 18: 20.5 Password Authentication](https://www.postgresql.org/docs/18/auth-password.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, Goal & prerequisites, Steps 1–3, Troubleshooting, Rollback. [^pw]
- [PostgreSQL 18: 20.12 Certificate Authentication](https://www.postgresql.org/docs/18/auth-cert.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Step 8, Troubleshooting. [^cert]
- [PostgreSQL 18: 32.19 SSL Support](https://www.postgresql.org/docs/18/libpq-ssl.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, Goal & prerequisites, Steps 7–8, Troubleshooting, Rollback. [^libpqssl]

## Related
- `postgresql/client-authentication-deep-dive.md` — the full matrix, client-certificate variants, OAuth and the reload behaviour.
- `postgresql/operations-and-migrations.md` — roles, privileges and row-level security.
