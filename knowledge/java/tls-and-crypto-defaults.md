---
schema: knowledge-doc/v1
type: how-to
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "SunJSSE and java.net.http.HttpClient of JDK 25"]
last-updated: 2026-12-04
last-verified: 2026-12-04
derived-from: [java/tls-trust-and-handshakes.md]
tags: [security, tls, jsse, keystore, truststore, pkcs12, keytool, httpclient, javax.net.debug]
---

# TLS, keystores and crypto defaults for service clients

## Summary
**TL;DR:** To let a Java service call an HTTPS or TLS endpoint signed by a private certificate authority, put that authority's certificate in a PKCS12 truststore, start the JVM with `-Djavax.net.ssl.trustStore` and `-Djavax.net.ssl.trustStorePassword`, and confirm the negotiated protocol. When it fails, `-Djavax.net.debug=ssl:handshake` and the exception text map to one of a handful of causes, each reproduced on Temurin 25. ✅[^jsse][^l05]

**Use this when:** a client fails with `PKIX path building failed`, `No subject alternative names matching …`, `No appropriate protocol`, `trustAnchors parameter must be non-empty` or `problem accessing trust store`; or when adding a private CA to a service image.

**Not this doc:** every case with its debug log and the JDK 25 defaults table → [the deep dive](tls-trust-and-handshakes.md).

## Goal & prerequisites
**End state:** the service's `HttpClient` (or any client that uses the default `SSLContext`) trusts the private CA, negotiates TLS 1.3 or 1.2, and nothing in `jdk.tls.disabledAlgorithms` was lowered.

**Needs:** a JDK with `keytool` (JDK 25 here); the CA certificate in PEM form (`ca.pem`); the host names and IP addresses that clients use; a place outside the source tree for the truststore.

**Abbreviations.** TLS: Transport Layer Security. JSSE: Java Secure Socket Extension. JVM: Java Virtual Machine. CA: certificate authority. PKIX: Public-Key Infrastructure using X.509. PKCS12: Public-Key Cryptography Standards #12. SAN: Subject Alternative Name. PEM: Privacy-Enhanced Mail, the Base64 text form of a certificate.

**Analogy:** the truststore is the list of passport offices a border guard accepts; adding your CA adds one office to the list.

## Steps
1. **Check the server certificate's names.** Its SAN must list each name or address clients connect to; `keytool -gencert … -ext san=dns:localhost` gave a certificate that failed for `https://127.0.0.1:8443/`. ✅[^kt][^l10]
2. **Create the truststore** from the CA certificate. PKCS12 is the default and recommended type: ✅[^mig][^l02]
   ```sh
   keytool -importcert -noprompt -alias my-ca -file ca.pem -keystore trust.p12 -storepass "$TRUST_PASS"
   ```
   Optional: add `-J-Dkeystore.pkcs12.certProtectionAlgorithm=NONE` to store the certificate unencrypted, so the store reads without a password. It holds no private key. ✅[^l16][^l17]
3. **Start the JVM with it:** ✅[^jsse][^l05]
   ```sh
   java -Djavax.net.ssl.trustStore=/etc/app/trust.p12 -Djavax.net.ssl.trustStorePassword="$TRUST_PASS" -jar app.jar
   ```
   This replaces `cacerts`: the service then trusts only the CAs in `trust.p12`. To trust public CAs too, import `ca.pem` into a copy of `cacerts` instead. ✅[^jsse] An `HttpClient` built without its own `SSLContext` uses this default context, and reads it when the client is built, so set the properties at launch. ✅[^hc]
4. **Leave the protocol and algorithm defaults alone.** JDK 25 enables `TLSv1.3` and `TLSv1.2` for clients and disables `TLSv1` and `TLSv1.1` through `jdk.tls.disabledAlgorithms`. ✅[^l02][^jsse] Narrow, do not widen: `-Djdk.tls.client.protocols=TLSv1.2` worked against the lab server. ✅[^l11]
5. **Debug a failure** with `-Djavax.net.debug=ssl:handshake` and find the last message before the `Fatal (…)` line. ✅[^jsse][^l12]

## Verify
| Check | Command | Expected |
|---|---|---|
| Truststore content | `keytool -list -keystore trust.p12 -storepass …` | `Keystore type: PKCS12`, your CA as `trustedCertEntry` ✅[^l01] |
| A request succeeds | one GET; print `response.sslSession().get().getProtocol()` and `getCipherSuite()` | `status=200 protocol=TLSv1.3 cipher=TLS_AES_256_GCM_SHA384` ✅[^l05] |
| The right store was loaded | `-Djavax.net.debug=ssl:handshake` | `trustStore is: <your path>` and `trustStore type is: pkcs12`; with no property, `Inaccessible trust store: …/jssecacerts` then `trustStore is: …/cacerts` ✅[^l12] |
| The handshake finished | the same log | `Negotiated protocol version: TLSv1.3`, then `Finished` from both sides ✅[^l13] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `SSLHandshakeException: (certificate_unknown) PKIX path building failed: … unable to find valid certification path to requested target` | The CA is not in the truststore in use, the default `cacerts` included ✅[^l04] | Steps 2–3; check the `trustStore is:` line |
| The same PKIX error with `-Djavax.net.ssl.trustStore` set | The file path does not exist; the message does not say so ✅[^l08] | Fix the path |
| `InvalidAlgorithmParameterException: the trustAnchors parameter must be non-empty` | A PKCS12 truststore read without its password: the certificate inside is encrypted with it, and the password defaults to empty ✅[^jsse][^l06][^l16] | Add `-Djavax.net.ssl.trustStorePassword`, or rebuild the store with `certProtectionAlgorithm=NONE` ✅[^l17] |
| `KeyManagementException: problem accessing trust store` under `Error constructing implementation (algorithm: Default …)` | Wrong truststore password ✅[^l07] | Fix the password |
| `CertificateException: No subject alternative names matching IP address 127.0.0.1 found` (or a DNS name) | The name used is not in the certificate's SAN ✅[^l10] | Reissue the certificate with that name; do not switch off host-name checks |
| `SSLHandshakeException: No appropriate protocol (protocol is disabled or cipher suites are inappropriate)`, and no `ClientHello` in the debug log | Only disabled protocols are enabled, for example `jdk.tls.client.protocols=TLSv1.1` ✅[^l09][^l14] | Remove the restriction; upgrade the server. Re-enabling means editing `jdk.tls.disabledAlgorithms`, which the JSSE guide says to clear with a security architect ✅[^jsse] |

## Rollback
Remove the `-Djavax.net.ssl.trustStore` and `-Djavax.net.ssl.trustStorePassword` options: the JVM returns to `jssecacerts` if present, else `cacerts`. ✅[^jsse]

## Takeaways
- Ship private CAs in a PKCS12 truststore passed with `javax.net.ssl.trustStore` and its password; never edit the JDK's `cacerts` in place. [rule-candidate]
- Never lower `jdk.tls.disabledAlgorithms` to reach an old server. [rule-candidate]
- Issue certificates with every name and address clients use in the SAN.
- Read `-Djavax.net.debug=ssl:handshake` from the `Fatal` line backwards.

## Verification status
- Verified: 23 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Java Secure Socket Extension (JSSE) Reference Guide](https://docs.oracle.com/en/java/javase/25/security/java-secure-socket-extension-jsse-reference-guide.html) — Oracle, Java SE 25 Security Developer's Guide. Backs: Steps 3–5, Troubleshooting, Rollback. [^jsse]
- [keytool](https://docs.oracle.com/en/java/javase/25/docs/specs/man/keytool.html) — Oracle, JDK 25 Tool Specifications. Backs: Step 1. [^kt]
- [Security Updates](https://docs.oracle.com/en/java/javase/25/migrate/security-updates.html) — Oracle, JDK 25 Migration Guide. Backs: Step 2, PKCS12 default. [^mig]
- [HttpClient](https://docs.oracle.com/en/java/javase/25/docs/api/java.net.http/java/net/http/HttpClient.html) — Oracle, Java SE 25 API. Backs: Step 3, default `SSLContext`. [^hc]
- [out/01-keytool.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/01-keytool.txt) — Temurin 25.0.5.1+2 in `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec`, 2026-12-04. Backs: Verify row 1. [^l01]
- [out/02-defaults.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/02-defaults.txt) — the same image. Backs: Steps 2, 4. [^l02]
- [out/04-default-truststore.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/04-default-truststore.txt) — the same image. [^l04]
- [out/05-custom-truststore.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/05-custom-truststore.txt) — the same image. [^l05]
- [out/06-custom-truststore-nopass.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/06-custom-truststore-nopass.txt) — the same image. [^l06]
- [out/07-wrong-password.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/07-wrong-password.txt) — the same image. [^l07]
- [out/08-missing-truststore.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/08-missing-truststore.txt) — the same image. [^l08]
- [out/09-tls11-forced.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/09-tls11-forced.txt) — the same image. [^l09]
- [out/10-ip-not-in-san.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/10-ip-not-in-san.txt) — the same image. [^l10]
- [out/11-tls12-forced.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/11-tls12-forced.txt) — the same image. [^l11]
- [out/12-debug-default-truststore.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/12-debug-default-truststore.txt) — the same image. [^l12]
- [out/13-debug-custom-truststore.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/13-debug-custom-truststore.txt) — the same image. [^l13]
- [out/14-debug-tls11.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/14-debug-tls11.txt) — the same image. [^l14]
- [out/16-java-security-pkcs12-comments.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/16-java-security-pkcs12-comments.txt) — the image's `java.security`. [^l16]
- [out/17-plain-truststore-nopass.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/17-plain-truststore-nopass.txt) — the same image. [^l17]
- `knowledge/java/tls-trust-and-handshakes.md` — the deep dive this doc was synthesized from.

## Related
- [TLS trust and handshakes for Java service clients](tls-trust-and-handshakes.md): every case, the defaults table and the debug logs.
- [Async timeouts and cancellation](async-timeouts-and-cancellation.md): `HttpClient` timeouts.
