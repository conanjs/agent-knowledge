# Lab: TLS trust, keystores and crypto defaults on Temurin 25 (T-118)

Run on 2026-12-04 (local, UTC+7; 2026-12-03 20:53 UTC) on Windows 11 Pro with Docker Desktop (Linux engine 29.9.2, linux/amd64). Server and client run in one container, `c3-tls`, removed by `--rm`.

## Download

| Name | Version | Size | Note |
|---|---|---|---|
| `eclipse-temurin:25-jdk` | Temurin 25.0.5.1+2, digest `sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` | 587,433,082 bytes on disk | The same pull as the T-117 lab (`../deserialization-filters-2026-12-04/README.md`). Nothing else downloaded. |

## Secrets

`run.sh` makes a random keystore password in the container shell (`head -c 18 /dev/urandom | base64`) and the keystores in `cache/keys/` (git-ignored). Commands written to `out/` show the password as `***`, and the script ends by checking that the password appears in no `out/` file (`no password in out/` in its console output). No private key, keystore or password is committed.

## Files

- `TlsLab.java`: source-file program. `defaults` prints the JDK's crypto and TLS defaults; `server <p12> <port>` is an HTTPS server (`com.sun.net.httpserver.HttpsServer`); `client <url>` sends one GET with `java.net.http.HttpClient` and the default `SSLContext`, then prints the negotiated protocol and cipher suite or the exception chain.
- `run.sh`: makes a throwaway CA (`-ext bc:c`) and a server certificate for `san=dns:localhost`, starts the server on port 8443, and runs each client case into `out/`.
- `sources.md`: the pages read.

## Command

```sh
MSYS_NO_PATHCONV=1 docker run --rm --name c3-tls -v "$(cygpath -w "$PWD"):/lab" eclipse-temurin:25-jdk sh /lab/run.sh
MSYS_NO_PATHCONV=1 docker run --rm --name c3-tls2 eclipse-temurin:25-jdk sh -c 'echo "$ sed -n 1300,1347p $JAVA_HOME/conf/security/java.security"; sed -n 1300,1347p $JAVA_HOME/conf/security/java.security' > out/16-java-security-pkcs12-comments.txt
```

## Outputs (`out/`)

| File | Case | Result |
|---|---|---|
| `00-java-version.txt` | `java -version` | Temurin-25.0.5.1+2 |
| `01-keytool.txt` | CA, server key pair, signed chain, truststore, and `trust-plain.p12` written with `-J-Dkeystore.pkcs12.certProtectionAlgorithm=NONE` | `Generating 384-bit EC (secp384r1) key pair … (SHA384withECDSA)`; `Keystore type: PKCS12` |
| `02-defaults.txt` | defaults | `KeyStore.getDefaultType() = pkcs12`, `crypto.policy = unlimited`, AES max key length 2147483647, `jdk.tls.disabledAlgorithms` value, client protocols `[TLSv1.3, TLSv1.2]`, 31 cipher suites, `cacerts` PKCS12 with 117 entries |
| `03-server.txt` | server start | `READY on 8443` |
| `04-default-truststore.txt` | default truststore | `SSLHandshakeException: (certificate_unknown) PKIX path building failed … unable to find valid certification path to requested target` |
| `05-custom-truststore.txt` | `-Djavax.net.ssl.trustStore` + password | `OK status=200 protocol=TLSv1.3 cipher=TLS_AES_256_GCM_SHA384` |
| `06-custom-truststore-nopass.txt` | truststore, no password | `InvalidAlgorithmParameterException: the trustAnchors parameter must be non-empty` |
| `07-wrong-password.txt` | wrong password | `KeyManagementException: problem accessing trust store` under `NoSuchAlgorithmException: Error constructing implementation (algorithm: Default …)` |
| `08-missing-truststore.txt` | truststore file missing | the same PKIX failure as `04` |
| `09-tls11-forced.txt` | `-Djdk.tls.client.protocols=TLSv1.1` | `SSLHandshakeException: No appropriate protocol (protocol is disabled or cipher suites are inappropriate)` |
| `10-ip-not-in-san.txt` | `https://127.0.0.1:8443/` | `CertificateException: No subject alternative names matching IP address 127.0.0.1 found` |
| `11-tls12-forced.txt` | `-Djdk.tls.client.protocols=TLSv1.2` | `OK … protocol=TLSv1.2 cipher=TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384` |
| `12-debug-default-truststore.txt` | `-Djavax.net.debug=ssl:handshake`, default truststore (5,163 lines, full) | `Produced ClientHello` (line 4721), `Consuming server Certificate` (5033), `Fatal (CERTIFICATE_UNKNOWN): PKIX path building failed` (5120) |
| `13-debug-custom-truststore.txt` | the same, custom truststore | ServerHello `"server version" : "TLSv1.2"` (453), then `Negotiated protocol version: TLSv1.3` (543), both `Finished` messages |
| `14-debug-tls11.txt` | the same, TLSv1.1 forced | no `ClientHello`; `Fatal (INTERNAL_ERROR): problem wrapping app data` with `No appropriate protocol` (lines 246–248) |
| `17-plain-truststore-nopass.txt` | `trust-plain.p12`, no password | `OK status=200 protocol=TLSv1.3` |
| `15-java-security-pkcs12.txt` | `keystore.*` lines of the image's `java.security` | `keystore.type=pkcs12`; the `keystore.pkcs12.*` properties are commented out |
| `16-java-security-pkcs12-comments.txt` | their comments | certificate protection default `PBEWithHmacSHA256AndAES_256`; `NONE` leaves certificates unencrypted |
