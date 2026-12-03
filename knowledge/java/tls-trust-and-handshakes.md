---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "SunJSSE and java.net.http.HttpClient of JDK 25"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: java/tls-and-crypto-defaults.md, on: 2026-12-04 }
tags: [security, tls, jsse, keystore, truststore, pkcs12, keytool, httpclient, javax.net.debug, jdk-25]
---

# TLS trust and handshakes for Java service clients

## Summary
**TL;DR:** A Java client trusts a server only if the server's certificate chain ends at a certificate in its truststore, and by default that is the JDK's own `cacerts`, so a private certificate authority fails with `PKIX path building failed`. The lab on Temurin 25 made a throwaway authority with `keytool`, ran an HTTPS server, and reproduced the failures a service sees most: unknown issuer, missing or wrongly protected truststore, a name not in the certificate, and a disabled protocol, each with its exact message and the `javax.net.debug` lines that show where the handshake stopped. ✅[^jsse][^l04][^l05]

**Use this when:** a Java service's HTTPS or database call fails during the TLS handshake; when choosing how to ship a private authority's certificate; or when checking what TLS versions, algorithms and keystore format a JDK 25 runtime uses by default.

**Depth:** the JDK 25 defaults (keystore type, crypto policy, disabled algorithms, enabled protocols, `cacerts`); building a certificate authority, a server certificate and a truststore with `keytool`; 12 client runs with `java.net.http.HttpClient`; three `ssl:handshake` debug logs read line by line; the PKCS12 certificate-encryption detail behind the "no password" failure.

**Abbreviations.** TLS: Transport Layer Security. JSSE: Java Secure Socket Extension, the JDK's TLS implementation. JDK: Java Development Kit. CA: certificate authority. PKIX: Public-Key Infrastructure using X.509, the certificate-path rules Java validates against. PKCS12: Public-Key Cryptography Standards #12, a keystore file format. SAN: Subject Alternative Name, the certificate extension that lists the host names a certificate is valid for. EKU: Extended Key Usage. JCE: Java Cryptography Extension. AES: Advanced Encryption Standard. EC: elliptic curve.

## 1. Mental model

**Analogy:** the truststore is the list of passport offices a border guard accepts. The server shows a passport (its certificate) stamped by an office (the CA). If that office is not on the guard's list, the passport is refused however valid it looks; if the name in the passport does not match the traveller (the host name), it is refused too.

| Store | Holds | Used by | JDK 25 default |
|---|---|---|---|
| Keystore | your own private key and certificate chain | the side that proves who it is: the server, or a client doing mutual TLS | none; set `javax.net.ssl.keyStore` or build an `SSLContext` |
| Truststore | certificates of CAs you trust, no private keys | the side that checks the peer: the client | `javax.net.ssl.trustStore` if set, else `jssecacerts`, else `java-home/lib/security/cacerts` |

✅[^jsse] `cacerts` in the image is a PKCS12 store with 117 entries. ✅[^l02]

## 2. The JDK 25 defaults, as printed

`TlsLab defaults` printed these values from the running JDK. ✅[^l02]

| Setting | Value | Source |
|---|---|---|
| `KeyStore.getDefaultType()` and Security property `keystore.type` | `pkcs12` | The migration guide recommends PKCS12 and calls it the default type ✅[^mig] |
| `crypto.policy` | `unlimited`; `Cipher.getMaxAllowedKeyLength("AES")` = 2147483647 | The unlimited-strength policy files ship with the JDK and are on by default ✅[^mig] |
| `jdk.tls.disabledAlgorithms` | `SSLv3, TLSv1, TLSv1.1, DTLSv1.0, RC4, DES, MD5withRSA, DH keySize < 1024, EC keySize < 224, 3DES_EDE_CBC, anon, NULL, ECDH, TLS_RSA_*, rsa_pkcs1_sha1 usage HandshakeSignature, ecdsa_sha1 usage HandshakeSignature, dsa_sha1 usage HandshakeSignature` | The JSSE guide lists the same default ✅[^jsse] |
| `jdk.certpath.disabledAlgorithms` | `MD2, MD5, SHA1 jdkCA & usage TLSServer, RSA keySize < 1024, DSA keySize < 1024, EC keySize < 224, SHA1 usage SignedJAR & denyAfter 2019-01-01` | — |
| Supported protocols | `TLSv1.3, TLSv1.2, TLSv1.1, TLSv1, SSLv3, SSLv2Hello` | — |
| Enabled client protocols | `TLSv1.3, TLSv1.2` | TLS 1.3 has been on by default since JDK 11 ✅[^mig] |
| Default cipher suites | 31, starting `TLS_AES_256_GCM_SHA384, TLS_AES_128_GCM_SHA256, TLS_CHACHA20_POLY1305_SHA256` | — |

"Supported" is wider than "enabled": TLS 1.1 is implemented but disabled by the Security property, which is why forcing it fails (§5.4).

## 3. Building a test CA, server certificate and truststore with keytool

The lab did this with `keytool` only, in a git-ignored folder, with a random password that never reached the committed output. ✅[^l01]

1. `keytool -genkeypair -alias ca -dname CN=Lab-CA -ext bc:c -keyalg EC -validity 2 -keystore ca.p12` made the CA. `bc:c` marks it as a CA through the BasicConstraints extension. `keytool` printed `Generating 384-bit EC (secp384r1) key pair and self-signed certificate (SHA384withECDSA) with a validity of 2 days`. ✅[^kt][^l01]
2. `-genkeypair -alias server -dname CN=localhost` made the server's key pair in `server.p12`.
3. `keytool -certreq` (server) piped into `keytool -gencert -alias ca -ext san=dns:localhost -ext eku=serverAuth` signed it, and `-importcert` put the CA certificate and then the signed reply into `server.p12`: `Certificate reply was installed in keystore`. ✅[^kt][^l01]
4. `keytool -importcert -noprompt -alias lab-ca -file ca.pem -keystore trust.p12` made the client's truststore: `Keystore type: PKCS12`, one `trustedCertEntry`. ✅[^l01]

The server (`com.sun.net.httpserver.HttpsServer` on port 8443) loaded `server.p12` into a `KeyManagerFactory` and printed `READY on 8443`. ✅[^l03]

## 4. The client

Each case ran `java [options] TlsLab.java client <url>`: one `HttpClient` with a 5-second connect timeout and no `SSLContext` of its own. An `HttpClient` built that way uses the default `SSLContext`, and it reads system-wide defaults when it is built. ✅[^hc] The default `SSLContext` takes its truststore from the `javax.net.ssl.*` properties. ✅[^jsse]

## 5. What each failure looks like

| # | Setup | Result | File |
|---|---|---|---|
| 1 | No options: default truststore, which lacks the lab CA | `javax.net.ssl.SSLHandshakeException: (certificate_unknown) PKIX path building failed: … unable to find valid certification path to requested target` | ✅[^l04] |
| 2 | `-Djavax.net.ssl.trustStore=trust.p12 -Djavax.net.ssl.trustStorePassword=…` | `OK status=200 protocol=TLSv1.3 cipher=TLS_AES_256_GCM_SHA384` | ✅[^l05] |
| 3 | The same truststore, **no password** | `javax.net.ssl.SSLException: (internal_error) Unhandled exception`, caused by `InvalidAlgorithmParameterException: the trustAnchors parameter must be non-empty` | ✅[^l06] |
| 4 | Wrong password | `java.io.UncheckedIOException` … `NoSuchAlgorithmException: Error constructing implementation (algorithm: Default, provider: SunJSSE …)`, caused by `KeyManagementException: problem accessing trust store` | ✅[^l07] |
| 5 | `trustStore` names a missing file | the same PKIX failure as case 1 | ✅[^l08] |
| 6 | `-Djdk.tls.client.protocols=TLSv1.1` | `SSLHandshakeException: No appropriate protocol (protocol is disabled or cipher suites are inappropriate)` | ✅[^l09] |
| 7 | `https://127.0.0.1:8443/`; the certificate lists only `dns:localhost` | `CertificateException: No subject alternative names matching IP address 127.0.0.1 found` | ✅[^l10] |
| 8 | `-Djdk.tls.client.protocols=TLSv1.2` | `OK … protocol=TLSv1.2 cipher=TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384` | ✅[^l11] |
| 9 | Truststore written with `-J-Dkeystore.pkcs12.certProtectionAlgorithm=NONE`, no password | `OK status=200 protocol=TLSv1.3` | ✅[^l17] |

### 5.1 Unknown issuer (case 1)

The JDK's `cacerts` holds public CAs only, and the JSSE guide makes keeping it current the user's job. ✅[^jsse] A private CA's certificate must therefore reach the client some other way: a truststore of your own, or an `SSLContext` built in code.

### 5.2 Truststore without a password (cases 3 and 9)

The JSSE guide says that with no `javax.net.ssl.trustStorePassword` the password is taken to be the empty string. ✅[^jsse] The image's `java.security` documents `keystore.pkcs12.certProtectionAlgorithm` with the default `PBEWithHmacSHA256AndAES_256`, and `NONE` to leave certificates unencrypted. ✅[^l16] So `keytool` encrypted the CA certificate inside `trust.p12` with the store password; read without it, the store yielded no certificate and the trust manager had no anchors (case 3). The same certificate in a store written with `certProtectionAlgorithm=NONE` was read without a password and the request succeeded (case 9). ✅[^l06][^l17] Either pass the password, or write truststores with unencrypted certificates; a truststore holds no secrets.

### 5.3 Missing file (case 5)

The JSSE guide says that when the property names a file that does not exist, no truststore is used, or, in another section, that an empty one is. ✅[^jsse] The lab did not get case 3's "trustAnchors … must be non-empty" error; it got case 1's PKIX error. ✅[^l08] Either way the request fails, and the message does not name the missing file, so check the path first when a configured truststore "does not work".

### 5.4 Disabled protocol (case 6)

TLS 1.1 is in `jdk.tls.disabledAlgorithms` (§2), and `jdk.tls.client.protocols` sets the client's protocols to exactly the list given. ✅[^jsse][^l02] With TLS 1.1 as the only protocol, no protocol was left: the debug log has no `ClientHello` at all, only `Fatal (INTERNAL_ERROR): problem wrapping app data` with `No appropriate protocol` (lines 246–248), so the client failed before sending a byte. ✅[^l14] The guide's way back is to edit the Security property in `java.security`, or set it before JSSE initializes, after asking a security architect. ✅[^jsse]

### 5.5 Host name not in the certificate (case 7)

The certificate's SAN listed `dns:localhost`; connecting by IP address failed the host-name check after the chain itself was trusted. ✅[^l10] Issue certificates with every name and address clients use (`-ext san=dns:…,ip:…` in `keytool`). ✅[^kt]

## 6. Reading `-Djavax.net.debug=ssl:handshake`

`ssl` turns on JSSE debugging and `handshake` prints each handshake message; with no value, JSSE logs to the `System.Logger` named `javax.net.ssl`. ✅[^jsse]

| Log | Line | What it shows |
|---|---|---|
| default truststore (5,163 lines) | 4721 `Produced ClientHello`; 5033 `Consuming server Certificate handshake message`; 5120 `Fatal (CERTIFICATE_UNKNOWN): PKIX path building failed` | The client sent its hello and received the certificate; validation failed on the client ✅[^l12] |
| custom truststore | 453 `"server version" : "TLSv1.2"`; 543 `Negotiated protocol version: TLSv1.3`; then both `Finished` messages | The `ServerHello`'s legacy version field says TLS 1.2; the negotiated version is 1.3 ✅[^l13] |
| TLS 1.1 forced | 246–248, no `ClientHello` | Failure before any message was sent ✅[^l14] |

The default-truststore log also shows the search order of §1: `Inaccessible trust store: /opt/java/openjdk/lib/security/jssecacerts` (line 237), then `trustStore is: /opt/java/openjdk/lib/security/cacerts`, `trustStore type is: pkcs12` and `Reloaded 117 trust certs`, followed by one `adding as trusted certificates` block (line 245) that lists them, which is why the file is long. ✅[^l12] `ssl:handshake` printed no keystore password in any of the three files: the lab's script checked every `out/` file for it. ✅[^lab]

## 7. Takeaways for a service

1. Ship private CA certificates as a PKCS12 truststore and point `javax.net.ssl.trustStore` at it, with its password; or write the truststore with unencrypted certificates.
2. Do not lower `jdk.tls.disabledAlgorithms` to reach an old server; fix the server.
3. Put every host name and address clients use into the certificate's SAN.
4. Debug with `-Djavax.net.debug=ssl:handshake` and look for the last message before `Fatal`.

The steps are in [TLS, keystores and crypto defaults for service clients](tls-and-crypto-defaults.md).

## References
- [Java Secure Socket Extension (JSSE) Reference Guide](https://docs.oracle.com/en/java/javase/25/security/java-secure-socket-extension-jsse-reference-guide.html) — Oracle, Java SE 25 Security Developer's Guide. Backs: §1 truststore search order; §2 disabled-algorithms default; §5.1 `cacerts` upkeep; §5.2 blank password; §5.3 missing file; §5.4 `jdk.tls.client.protocols` and re-enabling; §6 debug options. [^jsse]
- [keytool](https://docs.oracle.com/en/java/javase/25/docs/specs/man/keytool.html) — Oracle, JDK 25 Tool Specifications. Backs: §3 commands and the `BC`, `SAN`, `EKU` extensions; §5.5. [^kt]
- [Security Updates](https://docs.oracle.com/en/java/javase/25/migrate/security-updates.html) — Oracle, JDK 25 Migration Guide. Backs: §2 PKCS12 default, unlimited policy, TLS 1.3 on since JDK 11. [^mig]
- [HttpClient](https://docs.oracle.com/en/java/javase/25/docs/api/java.net.http/java/net/http/HttpClient.html) — Oracle, Java SE 25 API. Backs: §4 default `SSLContext`, defaults read at build time. [^hc]
- [Java Security Standard Algorithm Names](https://docs.oracle.com/en/java/javase/25/docs/specs/security/standard-names.html) — Oracle, JDK 25. Backs: the protocol names `TLSv1.2` and `TLSv1.3` used in `jdk.tls.client.protocols`.
- [Lab README](../../research/java/tls-and-crypto-defaults-2026-12-04/README.md) — `research/java/tls-and-crypto-defaults-2026-12-04/`: `TlsLab.java`, `run.sh`, `sources.md`; `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), Docker Desktop 29.9.2 linux/amd64, 2026-12-04. Backs: §6 the password check. [^lab]
- [out/01-keytool.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/01-keytool.txt) — `keytool` runs, password masked. Backs: §3. [^l01]
- [out/02-defaults.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/02-defaults.txt) — printed defaults. Backs: §1, §2. [^l02]
- [out/03-server.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/03-server.txt) — server start. Backs: §3. [^l03]
- [out/04-default-truststore.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/04-default-truststore.txt) — case 1. [^l04]
- [out/05-custom-truststore.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/05-custom-truststore.txt) — case 2. [^l05]
- [out/06-custom-truststore-nopass.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/06-custom-truststore-nopass.txt) — case 3. [^l06]
- [out/07-wrong-password.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/07-wrong-password.txt) — case 4. [^l07]
- [out/08-missing-truststore.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/08-missing-truststore.txt) — case 5. [^l08]
- [out/09-tls11-forced.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/09-tls11-forced.txt) — case 6. [^l09]
- [out/10-ip-not-in-san.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/10-ip-not-in-san.txt) — case 7. [^l10]
- [out/11-tls12-forced.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/11-tls12-forced.txt) — case 8. [^l11]
- [out/12-debug-default-truststore.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/12-debug-default-truststore.txt) — debug log, case 1. Backs: §6. [^l12]
- [out/13-debug-custom-truststore.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/13-debug-custom-truststore.txt) — debug log, case 2. Backs: §6. [^l13]
- [out/14-debug-tls11.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/14-debug-tls11.txt) — debug log, case 6. Backs: §5.4, §6. [^l14]
- [out/16-java-security-pkcs12-comments.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/16-java-security-pkcs12-comments.txt) — the image's `java.security`, lines 1300–1347. Backs: §5.2. [^l16]
- [out/17-plain-truststore-nopass.txt](../../research/java/tls-and-crypto-defaults-2026-12-04/out/17-plain-truststore-nopass.txt) — case 9. Backs: §5.2. [^l17]

## Related
- [TLS, keystores and crypto defaults for service clients](tls-and-crypto-defaults.md): the how-to derived from this dive.
- [Async timeouts and cancellation](async-timeouts-and-cancellation.md): what `HttpClient` timeouts do and do not stop.
- [Troubleshooting leaks and hangs](troubleshooting-leaks-and-hangs.md): when a call hangs rather than fails.
