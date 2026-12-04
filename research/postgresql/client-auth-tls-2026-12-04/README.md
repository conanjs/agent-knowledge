# Client authentication and TLS lab, 2026-12-04 (T-129)

Probes behind `[^lab]` in `knowledge/postgresql/client-authentication-and-tls.md` and
`knowledge/postgresql/client-authentication-deep-dive.md`.

**Setup:** Windows 11 Pro x64, Docker Engine 29.9.2 (Linux engine). One container `c1-t129-pg` from the official
image `postgres:18` (`postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`), started
with `--add-host pg-server:127.0.0.1` so the client can reach the server under the certificate's name. `SELECT
version()`: `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu`; OpenSSL 3.5.9; the client is the
image's `psql` (libpq 19.0, see the T-132 lab). Every login is a TCP connection; `pg_hba.conf` keeps a first line
`local all postgres trust` so the lab can manage the server over the Unix socket.

**Certificates:** a throwaway CA (`CN=c1-lab-ca`), a server certificate (`CN=pg-server`, no Subject Alternative
Name) and a client certificate (`CN=alice`), all valid for 2 days, generated with `openssl` **inside the container**
in `/certs` and destroyed with it. No key or certificate exists on the host or in this folder. Passwords (`alice-pw`
and so on) are lab-only values; `out-setup.txt` prints only the hash type of each role, not the hash.

**Downloads:** none beyond the `postgres:18` image (669,597,069 bytes unpacked, shared by all c1 labs).

| File | What it is |
|---|---|
| `lab.sh` | Runs inside the container as root: `setup` (versions, defaults, certificates, `ssl=on`, roles `alice`, `bob` with SCRAM and `carol` with an MD5 hash), `hba` (H1–H4), `md5` (M1–M4), `ssl` (S1–S5), `clientcert` (K1–K3), `reload` (R1–R2), `oauth` (O1–O2) |
| `run.sh` | The exact commands: start the container, run every part, save the server log, remove the container and its volume |
| `out-<part>.txt` | One file per part: each case prints `pg_hba_file_rules`, then `label -> user ssl=… version` or the client's error |
| `out-server-log.txt` | The whole server log (`docker logs`), with the server-side reason for each refusal |
| `out-env.txt` | The image digest |

## Results

| Case | Setup | Result |
|---|---|---|
| H1 / H2 | `host all all all scram-sha-256` before / after `host all bob all reject` | bob logs in / is rejected |
| H3 | scram line then a `trust` line for alice; wrong password | fails, the trust line is not tried |
| H4 | only a line for `10.0.0.0/8` | `no pg_hba.conf entry` |
| M1 | `scram-sha-256` line | alice (SCRAM hash) in; carol (MD5 hash) `password authentication failed` |
| M2 / M3 | `md5` line | both in; alice passes `require_auth=scram-sha-256`, carol only `require_auth=md5` |
| M4 | `password_encryption` is `scram-sha-256` by default; reset carol's password | stored as SCRAM, logs in on the scram line |
| S1 | `ssl=on`, no root certificate on the client | `disable`, `allow`: no TLS; `prefer` (and the default), `require`: TLSv1.3; `verify-ca`, `verify-full`: refused, `root.crt` missing |
| S2 | `sslrootcert=/certs/ca.crt` | `verify-full` with `host=pg-server` in; with `host=localhost` refused (name mismatch); `verify-ca` with `localhost` in |
| S3 | a wrong `~/.postgresql/root.crt`, `sslmode=require` | `certificate verify failed`: `require` verified the chain |
| S4 | only `hostssl` lines | `sslmode=disable` gets `no pg_hba.conf entry … no encryption` |
| S5 | server `ssl=off` | `prefer` connects without TLS; `require` refused |
| K1 | `hostssl … cert` | alice with her certificate in; bob with alice's certificate refused; no certificate refused |
| K2 | `scram-sha-256 clientcert=verify-full` | needs both; bob with alice's certificate: client sees `password authentication failed`, server log says `CN mismatch` |
| K3 | `scram-sha-256 clientcert=verify-ca` | bob with alice's certificate in; no certificate refused |
| R1 / R2 | a reload of a file with an invalid line / the fixed file | log: `pg_hba.conf was not reloaded`, old rules stay (alice still in); fixed file applied (alice rejected) |
| O1 / O2 | an `oauth` line without `oauth_validator_libraries` / without `scope` | `pg_hba_file_rules` shows the error for that line |

## Run

```bash
bash run.sh     # about 40 seconds
```

## Not run

- OAuth logins: they need an identity provider (an issuer) and a validator module; only the configuration checks ran.
- A client on another host or container, `samehost`/`samenet`, `ident`/`peer`, LDAP, RADIUS, GSSAPI.
- `sslrootcert=system`, `sslnegotiation=direct`, certificate revocation lists, user name maps (`pg_ident.conf`).
- PostgreSQL 19.0: only the approved `postgres:18` image was used.
