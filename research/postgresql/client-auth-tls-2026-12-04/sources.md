# Sources for T-129 (retrieved 2026-12-04)

Quotes are short excerpts.

1. **PostgreSQL 18, 20.1 The pg_hba.conf File** — https://www.postgresql.org/docs/18/auth-pg-hba-conf.html
   - "The first record with a matching connection type, client address, requested database, and user name is used"; "If no record matches, access is denied."
   - "There is no 'fall-through' or 'backup'".
   - `local`, `host`, `hostssl`, `hostnossl`, `hostgssenc`, `hostnogssenc`; methods `trust` … `oauth`; `md5` deprecated.
   - `clientcert`: both options need a trusted certificate; "verify-full additionally enforces that the cn … matches the username or an applicable mapping".
   - Read "on start-up and when the main server process receives a SIGHUP signal"; `pg_reload_conf()`.
   - `pg_hba_file_rules` "can be helpful for pre-testing changes"; non-null `error` marks a bad line.
   - Address keywords `all`, `samehost`, `samenet`.
2. **PostgreSQL 18, 20.5 Password Authentication** — https://www.postgresql.org/docs/18/auth-password.html
   - `scram-sha-256` "the most secure of the currently provided methods".
   - `md5` with a SCRAM-stored password: "SCRAM-based authentication will automatically be chosen instead".
   - "Support for MD5-encrypted passwords is deprecated and will be removed in a future release".
   - Storage set by `password_encryption` "at the time the password is set"; stored in `pg_authid`.
   - Upgrade: set `password_encryption = 'scram-sha-256'`, "make all users set new passwords", change `pg_hba.conf` to `scram-sha-256`.
   - `password` sends clear text.
3. **PostgreSQL 18, 20.12 Certificate Authentication** — https://www.postgresql.org/docs/18/auth-cert.html
   - Only for SSL connections; the certificate's CN is "compared to the requested database user name"; `cert` "is effectively trust authentication with clientcert=verify-full"; user name maps allow a different CN.
4. **PostgreSQL 18, 20.15 OAuth Authorization/Authentication** — https://www.postgresql.org/docs/18/auth-oauth.html
   - Bearer tokens (RFC 6750) "sent in clear-text … OAuth should only be used over SSL connections".
   - `issuer` and `scope` required; `validator` must match `oauth_validator_libraries`; `map`, `delegate_ident_mapping`.
   - Client support must be enabled when PostgreSQL is built; libpq applications are the OAuth clients.
5. **PostgreSQL 18, 32.19 SSL Support (libpq)** — https://www.postgresql.org/docs/18/libpq-ssl.html
   - Table 32.1: eavesdropping and MITM protection per `sslmode`; default `prefer`, "not recommended in secure deployments"; `verify-full` "recommended in most security-sensitive environments".
   - No server certificate verification by default; root certificates in `~/.postgresql/root.crt`; `sslrootcert`.
   - "if a root CA file exists, the behavior of sslmode=require will be the same as that of verify-ca".
   - Host name matched against SAN, or CN when no `dNSName` SAN.
   - Client certificate `~/.postgresql/postgresql.crt` / `.key`; key file must deny group and world access (or root-owned 0640).
