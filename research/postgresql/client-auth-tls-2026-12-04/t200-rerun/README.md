# T-200 re-run, lab L4 case Q3: does changing `password_encryption` rewrite stored verifiers? (PostgreSQL 18.7, 2026-12-04)

## What and why

T-200 plan `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L4 PostgreSQL 18.7", case Q3. `knowledge/postgresql/client-authentication-deep-dive.md` §3.2 (line 72 at main 3db1bd7) says: "Changing the setting does not rewrite stored verifiers (analysis, ours, from the same sentence) ⚠️ unverified". The original lab (`../out-md5.txt`) changed passwords but never changed `password_encryption` while a verifier was stored.

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash, Docker Desktop, Docker Engine 29.9.2 |
| Image | `postgres:18`, `postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`, 669,597,069 bytes (`out/start.txt:2`), the original lab's digest (`../out-env.txt:1`) |
| Server | `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5)` (`out/smoke.txt:1`) |
| Container | `t200-l4-auth`, `--network none` (`out/start.txt:3`); this folder mounted read-only at `/lab` |
| Downloads | None |

## Run-time estimate (written before the main run)

Under 1 minute: container start ~10 s, Q3 a few seconds. No download. Durations are not findings here.

## How to run

From this folder, in Git Bash: `sh run.sh <stage> > out/<stage>.txt 2>&1` for `start`, `smoke`, `q3`, `clean`. `q3.sh` runs inside the container over the Unix socket as `postgres`. It prints only the verifier type of `q3_role` and whether `pg_authid.rolpassword` equals a snapshot (`q3_snap`), never the hash. The password is a lab-only value.

Steps: 3.1 create `q3_role` with the default setting and snapshot its verifier; 3.2 `SET password_encryption = 'md5'` in a session; 3.3 `ALTER SYSTEM SET password_encryption = 'md5'`, `pg_reload_conf()`, new session; 3.4 `ALTER ROLE q3_role PASSWORD` (same password); 3.5 re-snapshot, `ALTER SYSTEM RESET password_encryption`, reload, new session; 3.6 `ALTER ROLE … PASSWORD` again.

## Results

| Step | Setting in that session | Stored verifier | Equal to snapshot | Raw output |
|---|---|---|---|---|
| 3.1 default | `scram-sha-256` | SCRAM-SHA-256 | true | `out/q3.txt:6` |
| 3.2 session `SET … md5` | `md5` | SCRAM-SHA-256 | true | `out/q3.txt:9` |
| 3.3 `ALTER SYSTEM` + reload | `md5` | SCRAM-SHA-256 | true | `out/q3.txt:17` |
| 3.4 `ALTER ROLE … PASSWORD` | `md5` | md5 (with `WARNING: setting an MD5-encrypted password`) | false | `out/q3.txt:19, 23` |
| 3.5 reset + reload (new snapshot of the md5 verifier) | `scram-sha-256` | md5 | true | `out/q3.txt:31` |
| 3.6 `ALTER ROLE … PASSWORD` | `scram-sha-256` | SCRAM-SHA-256 | false | `out/q3.txt:34` |

**Reading.** Changing `password_encryption`, per session or server-wide with a reload, in either direction, left the stored verifier byte-for-byte unchanged; only setting the password again stored it in the new format. Not tried: a server restart instead of a reload, and `CREATE ROLE … PASSWORD` with an already-hashed string.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper |
| `q3.sh` | Q3, run inside the container |
| `out/start.txt`, `out/smoke.txt`, `out/q3.txt`, `out/clean.txt` | Raw outputs |
