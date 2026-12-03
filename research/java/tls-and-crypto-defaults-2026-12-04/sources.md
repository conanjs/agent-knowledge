# Sources (retrieved 2026-12-04)

Fetched with `curl` (HTTP 200 each); the pages stay in the git-ignored `cache/src/`.

| Page | Backs |
|---|---|
| https://docs.oracle.com/en/java/javase/25/security/java-secure-socket-extension-jsse-reference-guide.html | Truststore search order (`javax.net.ssl.trustStore`, then `jssecacerts`, then `cacerts`); a missing file named by the property; blank password when none is given; `jdk.tls.disabledAlgorithms` default list, and re-enabling only by editing the Security property; `jdk.tls.client.protocols`; `javax.net.debug` options (`ssl`, `handshake`, `trustmanager`, …) and the `javax.net.ssl` `System.Logger` when no value is given. |
| https://docs.oracle.com/en/java/javase/25/docs/specs/man/keytool.html | `-genkeypair`, `-certreq`, `-gencert`, `-importcert`, `-exportcert`; the `BC`, `SAN` and `EKU` extensions. |
| https://docs.oracle.com/en/java/javase/25/migrate/security-updates.html | PKCS12 is the recommended and default keystore type; the unlimited JCE policy files are included and active by default (`crypto.policy`); TLS 1.3 enabled by default since JDK 11. |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.net.http/java/net/http/HttpClient.html | A client uses the default `SSLContext` unless the builder sets one; system-wide defaults are read when the client is built. |
| https://docs.oracle.com/en/java/javase/25/docs/specs/security/standard-names.html | Protocol names `TLSv1.2`, `TLSv1.3` used in `jdk.tls.client.protocols`. |
