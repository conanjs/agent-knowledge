---
schema: deep-dive/v1
topic: js-runtime/node-security
status: verified
applies-to: ["Node.js 22.x (< 22.24.0), 24.x (< 24.24.0), 26.x (< 26.15.0); lab measured on Node.js 24.22.1 and 24.24.0"]
last-updated: 2026-12-25
last-verified: 2026-12-25
synthesized-into:
  - { path: js-runtime/node-security/node-q4-2026-security-matrix.md, on: 2026-12-25 }
tags: [nodejs, security, tls, mtls, x509, ipv6, sni, session-resumption, openssl]
ranked-sources: true
---

# Node.js TLS Identity Verification, Renegotiation, and Session Resumption Bypasses

## Summary

**TL;DR:** Across three consecutive security releases in Q4 2026 (October 21, November 11, and December 9, 2026), Node.js patched a cluster of TLS authentication and authorization bypasses spanning hostname verification (`CVE-2026-143943`, completing the October IP-spelling lineage `CVE-2026-106072`/`105483`/`106069`), TLS 1.2 mTLS renegotiation (`CVE-2026-143942`), client and server session resumption (`CVE-2026-144277`, `CVE-2026-143947`), HTTP/HTTPS agent reuse (`CVE-2026-144276`, `CVE-2026-123877`), post-handshake socket destruction (`CVE-2026-144283`), and certificate-less SNI trust stores (`CVE-2026-143938`, `CVE-2026-143940`). Every defect shares one structural pattern: a security decision computed at one layer (OpenSSL, `TLSWrap`, `TLSSocket`, or `https.Agent`) is cached, skipped, or left stale when protocol state transitions across handshakes, resumptions, or parser handoffs. All issues are fixed in Node.js `v22.24.0`, `v24.24.0`, and `v26.15.0`.

**Use this when:** Auditing Node.js TLS/mTLS servers, multi-tenant SNI gateways, external TLS session caches (`newSession`/`resumeSession`), custom certificate pinning (`checkServerIdentity`), or IPv6 HTTPS clients on Node.js 22.x, 24.x, or 26.x; investigating upgrade impact (such as session-cache envelope format changes in `v24.24.0`); or designing defense-in-depth TLS authentication policies.

**Depth:** End-to-end analysis from RFC/WHATWG specifications through exact JavaScript (`lib/tls.js`, `lib/internal/tls/wrap.js`, `lib/internal/tls/secure-context.js`, `lib/https.js`, `lib/_http_server.js`, `lib/internal/http2/core.js`) and C++ (`src/crypto/crypto_tls.cc`, `src/crypto/crypto_context.cc`) diffs across `v24.22.0`, `v24.22.1`, `v24.22.3`, and `v24.24.0`, backed by six self-contained empirical reproduction labs run in Docker against `node:24.22.1-bookworm-slim` and `node:24.24.0-bookworm-slim`.

## 1. Mental model

Think of a Node.js TLS connection as an airport terminal with **three separate checkpoints**—an outer cryptographic border guard (OpenSSL), a terminal badge desk (`TLSWrap` in C++ and `TLSSocket` in JavaScript), and boarding-gate agents (`https.Agent`, HTTP/1.1 `llhttp`, and HTTP/2 `nghttp2`). Each vulnerability in the Q4 2026 cluster is a **stale-badge or misrouted-lane failure** at the handoff between checkpoints:

- **Stale badge on re-screening (`CVE-2026-143942`):** A passenger enters with a valid badge, gets stamped `authorized = true`, then steps back through a side door (TLS 1.2 renegotiation) wearing a forged badge. The desk records the forgery in `authorizationError`, yet never wipes the earlier `authorized = true` stamp off their wrist.
- **Wrong passport lane (`CVE-2026-143943`):** An IPv6 literal wrapped in URL brackets (`[::1]`) fails the IP-lane check (`net.isIP('[::1]') === 0`), so the inspector sends it down the DNS-name lane—accepting a forged `DNS:[::1]` passport while turning away the real `IP Address:::1` passport.
- **Unbound fast-track pass (`CVE-2026-144277`, `CVE-2026-143947`, `CVE-2026-144276`):** Fast-track passes (TLS session tickets, external session IDs, and pooled keep-alive sockets) skip full identity inspection by design. Whenever a pass omits **which verification policy** or **which SNI tenant** approved it—or omits **whether inspection actually passed**—re-presenting the pass later grants full entry without re-checking credentials.
- **Torn-up ticket after the gate already opened (`CVE-2026-144283`):** The server's HTTP parser attaches to the TLS socket *before* application `'secureConnection'` listeners run. Calling `socket.destroy()` in an application listener tears up the ticket asynchronously, while buffered request bytes from the same read have already walked onto the plane (`'request'` / `'stream'`).

### Concrete artifact: Node.js TLS session envelope (`v24.22.1` vs `v24.24.0`)

A tangible artifact that makes this trust boundary visible is the binary prefix Node.js prepends to serialized OpenSSL `SSL_SESSION` DER blobs inside `lib/internal/tls/wrap.js` ✅[^6]:

```text
v24.22.1 client session (CVE-2026-144277 vulnerable — no authorization bit):
  "\0nodejs:tls:session:1\0" | uint16BE(servernameLen) | utf8(servername) | raw_DER_SSL_SESSION
  (Server external cache 'newSession': raw_DER_SSL_SESSION with NO prefix and NO servername)

v24.24.0 client session (CVE-2026-144277 fixed — version 2 + flags byte):
  "\0nodejs:tls:session:2\0" | uint8(flags: bit0 = authorized) | uint16BE(servernameLen) | utf8(servername) | raw_DER_SSL_SESSION

v24.24.0 server external cache session (CVE-2026-143947 fixed — SNI-bound envelope):
  "\0nodejs:tls:server-session:2\0" | uint8(flags = 0) | uint16BE(servernameLen) | utf8(servername) | raw_DER_SSL_SESSION
```

In `v24.22.1`, a client connection with `rejectUnauthorized: false` that failed `checkServerIdentity` still emitted a `session:1` blob stamped with the claimed `servername`, and an external server cache stored raw OpenSSL DER bytes with no SNI binding at all ✅[^1][^6]. Upgrading the envelope to version 2 (`flags` bit + `server-session:2` SNI tag) turns both fast-track paths into self-describing capability tokens that fail closed on mismatch ✅[^6].

## 2. Concept architecture

Every Node.js TLS connection traverses four layered state machines. The Q4 2026 security fixes harden the exact seams between these layers rather than OpenSSL's core cryptography:

```mermaid
flowchart TD
    subgraph ClientSide["Client Stack (lib/https.js, lib/tls.js, lib/internal/tls/wrap.js)"]
        C1["http.request / https.request"] -->|"CVE-2026-144276: addRequest tag<br/>CVE-2026-123877: getTlsOptionKey"| C2["https.Agent pool & _sessionCache"]
        C2 --> C3["tls.connect / TLSSocket"]
        C3 -->|"CVE-2026-144277: session:2 authorized bit"| C4["wrapSessionState / getSessionForReuse"]
        C3 -->|"CVE-2026-143943 + Oct 2026 lineage"| C5["tls.checkServerIdentity()"]
    end

    subgraph Wire["TLS 1.2 / TLS 1.3 Wire Protocol"]
        W1["ClientHello (SNI, Session ID / PSK Ticket)"]
        W2["Renegotiation ClientHello (TLS 1.2 only)"]
        W3["Finished + Coalesced HTTP App Data"]
    end

    subgraph ServerNative["Server Native Layer (src/crypto/crypto_tls.cc & crypto_context.cc)"]
        S1["EarlyClientHelloCallback"] -->|"CVE-2026-123872: PinServerName<br/>CVE-2026-143937: PSK resumption disable"| S2["BindSessionsToServerName()"]
        S2 -->|"CVE-2026-143947: server-session:2 SNI check"| S3["loadSession() / resumeSession"]
        S3 -->|"CVE-2026-123867, 143938, 143940:<br/>UseSecureContext + useOwnCA + AddCRLs"| S4["CertCbDone() -> SSL_set1_verify_cert_store"]
        S4 --> S5["TLSWrap::ClearOut()"]
    end

    subgraph ServerJS["Server JS Layer (wrap.js, _http_server.js, http2/core.js)"]
        J1["onServerSocketSecure()"] -->|"CVE-2026-143942: reset authorized=false"| J2["emit('secureConnection')"]
        J2 -->|"Listener 1: _connectionListener / H2"| J3["HTTP/1.1 parserOnIncoming & H2 emitStream"]
        J2 -->|"Listener 2: App auth gate socket.destroy()"| J4["CVE-2026-144283: IsClosing + destroyed check"]
        J4 -.->|"Stops dispatch in v24.24.0"| J3
    end

    C3 --> W1 --> S1
    C3 --> W2 --> S1
    C3 --> W3 --> S5
    S5 --> J1
```

### Trust-boundary breakdown

1. **Identity classification boundary (`lib/tls.js`):** RFC 5280 §4.2.1.6 defines distinct Subject Alternative Name (SAN) types—`dNSName` (tag `[2]`) and `iPAddress` (tag `[7]`, 4 octets for IPv4 or 16 octets for IPv6) ✅[^16]. RFC 6125 restricts DNS-ID matching strictly to domain names, never IP address literals ✅[^15]. Meanwhile, the WHATWG URL Standard specifies that `URL.prototype.hostname` serializes IPv6 addresses enclosed in square brackets (`[::1]`) and defines a set of *forbidden host code points* that the URL host parser rejects or treats as delimiters ✅[^17]. Whenever `checkServerIdentity()` disagrees with `net.isIP()` or the OS resolver about whether a string is an IP address or where the hostname ends, an attacker can cross from the IP SAN lane into the DNS SAN lane (`CVE-2026-106072`, `CVE-2026-105483`, `CVE-2026-106069`, `CVE-2026-143943`) ✅[^1][^3].
2. **Handshake lifecycle boundary (`lib/internal/tls/wrap.js` & `src/crypto/crypto_tls.cc`):** TLS 1.2 (RFC 5246) permits mid-connection renegotiation, running a second full handshake over an already-open `TLSSocket` ✅[^13]. TLS 1.3 (RFC 8446 §4.1.2 / §4.6.2) explicitly forbids renegotiation ✅[^14]. In Node.js, OpenSSL fires `SSL_CB_HANDSHAKE_DONE` after *each* TLS 1.2 handshake, invoking `onServerSocketSecure()` again on the same `TLSSocket` instance ✅[^6]. Any per-handshake state not reset (`socket.authorized`) or not pinned from the initial `ClientHello` (`servername`) leaks across renegotiation (`CVE-2026-143942`, `CVE-2026-123872`) ✅[^1][^2].
3. **Session resumption & pooling boundary (`wrap.js`, `crypto_tls.cc`, `https.js`):** Both TLS 1.2 Session IDs/Tickets and TLS 1.3 `NewSessionTicket` PSKs (RFC 8446 §4.6.1) allow subsequent connections to skip certificate exchange and `checkServerIdentity()` ✅[^14][^6]. Similarly, `https.Agent` reuses keep-alive sockets and caches TLS sessions keyed by `Agent.prototype.getName()` ✅[^8]. Security holds **only** if every cached artifact encodes its full trust policy: verified status (`CVE-2026-144277`), SNI hostname (`CVE-2026-143947`), PSK/mTLS realm (`CVE-2026-143937`), CA/CRL/option tuple (`CVE-2026-123877`), and per-request `checkServerIdentity` exemption (`CVE-2026-144276`) ✅[^1][^2].
4. **SNI context composition boundary (`secure-context.js`, `crypto_context.cc`, `crypto_tls.cc`):** `server.addContext(host, ctx)` allows per-hostname overrides without repeating the server certificate (e.g., overriding only `ca`, `ca: []`, or `crl`). Because OpenSSL attaches the default `SSL_CTX` first and `CertCbDone()` selectively overlays the SNI `SecureContext`, skipping the overlay when `SSL_CTX_get0_certificate()` is null or when `ca: []` adds zero certs causes the tenant to fail open to the default trust store (`CVE-2026-123867`, `CVE-2026-143938`, `CVE-2026-143940`) ✅[^1][^2][^11][^12].
5. **Transport-to-application parser handoff (`crypto_tls.cc`, `_http_server.js`, `http2/core.js`):** `https.Server` registers `_connectionListener` on `'secureConnection'` inside its constructor before user code can attach its own `'secureConnection'` listener ✅[^8]. Because `socket.destroy()` schedules native handle teardown asynchronously while decrypted application bytes from the same `TLSWrap::ClearOut()` read are already queued into `llhttp` or `nghttp2`, omitting `IsClosing()` / `socket.destroyed` checks lets rejected peers execute `'request'` and `'stream'` handlers (`CVE-2026-144283`) ✅[^1][^9][^10][^11].

## 3. How it works

All source citations and diffs below are verified directly against Node.js `v24.22.0`, `v24.22.1`, `v24.22.3`, and `v24.24.0`.

### 3.1 Hostname & IPv6 SAN verification (`CVE-2026-143943` and Oct 2026 lineage)

**Root cause lineage in `lib/tls.js`:**

1. **Pre-October 2026 (`v24.22.0`):** `tls.checkServerIdentity(hostname, cert)` computed `const hostnameASCII = domainToASCII(hostname)` and checked `if (net.isIP(hostname))` only against the raw string ✅[^3][^5]. Non-canonical IPv4 spellings accepted by `domainToASCII()` (via WHATWG URL parsing) and OS resolvers—hex (`0x7f.0.0.1`), shorthand (`127.1`), decimal integer (`2130706433`), fullwidth Unicode digits (`１２７.0.0.1`), and leading-zero octal (`0127.0.0.1`, parsed as `87.0.0.1` by WHATWG vs `127.0.0.1` by macOS)—all had `net.isIP(hostname) === 0` ✅[^3]. Node skipped IP SAN matching and matched `hostnameASCII` (`127.0.0.1`) against DNS SANs (`DNS:127.0.0.1`), accepting a DNS-only cert for an IP endpoint (`CVE-2026-106072`, `CVE-2026-105483`, `CVE-2026-106069`) ✅[^3].
2. **October 21 fix (`v24.22.1`):** Node added `const hostnameASCIIIsIP = net.isIP(hostnameASCIIWithoutFQDN)` and rejected whenever `!hostnameIsIP && hostnameASCIIIsIP` with `'Host is a non-canonical IP address'` ✅[^3][^5].
3. **Why bracketed IPv6 bypassed the October fix (`CVE-2026-143943`):** `new URL('https://[::1]/').hostname` returns `'[::1]'` (WHATWG URL Standard IPv6 serializer retains `[` and `]`) ✅[^17]. Calling `domainToASCII('[::1]')` also returns `'[::1]'`. Neither `net.isIP('[::1]')` nor `net.isIP(domainToASCII('[::1]'))` is non-zero—both return `0`! Consequently:
   - The October guard `!hostnameIsIP && hostnameASCIIIsIP` evaluated to `true && 0` (false).
   - `if (hostnameIsIP)` evaluated to false, **skipping IP SAN matching completely**.
   - Execution fell into the DNS branch: `splitHost('[::1]')` produced `['[::1]']`. Because `[`, `:`, `1`, and `]` are all printable ASCII (`\u0021-\u007F`), `check(['[::1]'], '[::1]', true)` returned `true` for a certificate carrying `DNS:[::1]`—while a valid certificate carrying only `IP Address:::1` hit `reason = 'Cert does not contain a DNS name'` and was rejected ✅[^1][^5].
4. **Companion delimiter-truncation hardening in `v24.24.0`:** Because `domainToASCII()` delegates to the URL host parser, strings containing WHATWG forbidden host code points such as `/` (`'agent1/.bank.example'`) were silently truncated by `domainToASCII()` to `'agent1'`, validating a certificate for `DNS:agent1` against a completely different requested host ✅[^5].

**Exact patch in `lib/tls.js` (`v24.22.1` → `v24.24.0`) ✅[^5]:**

```diff
+const forbiddenHostCodePoint = /[\u0000\u0009\u000A\u000D\u0020#%/:<>?@[\]\\^|]/;
+
 exports.checkServerIdentity = function checkServerIdentity(hostname, cert) {
   ...
   hostname = unfqdn(hostname);
   const hostnameASCIIWithoutFQDN = unfqdn(hostnameASCII);
-  const hostnameIsIP = net.isIP(hostname);
+
+  // URL hostnames retain brackets around IPv6 literals.
+  let hostnameIP = hostname;
+  if (hostname[0] === '[' && hostname[hostname.length - 1] === ']') {
+    const unbracketed = hostname.slice(1, -1);
+    if (net.isIP(unbracketed) === 6) {
+      hostnameIP = unbracketed;
+    }
+  }
+  const hostnameIsIP = net.isIP(hostnameIP);
   const hostnameASCIIIsIP = net.isIP(hostnameASCIIWithoutFQDN);
+
+  if (!hostnameIsIP && forbiddenHostCodePoint.test(hostname)) {
+    return new ERR_TLS_CERT_ALTNAME_INVALID(
+      'Host contains a forbidden host code point', hostname, cert);
+  }
   ...
   if (hostnameIsIP) {
-    valid = ips.includes(canonicalizeIP(hostname));
+    valid = ips.includes(canonicalizeIP(hostnameIP));
```

Unbracketing is restricted strictly to valid IPv6 literals (`net.isIP(unbracketed) === 6`), so `[127.0.0.1]` is not treated as an IP and is rejected by `forbiddenHostCodePoint` (`[` and `]`) ✅[^5].

### 3.2 TLS 1.2 renegotiation mTLS bypass (`CVE-2026-143942` & `CVE-2026-123872`)

On a Node.js TLS server, `TLSWrap::InitSSL()` installs `SSL_set_info_callback(ssl_.get(), SSLInfoCallback)` ✅[^11]. Every time OpenSSL completes a handshake (`SSL_CB_HANDSHAKE_DONE`)—both the initial handshake and any subsequent TLS 1.2 renegotiation—Node invokes `onhandshakedone`, which calls `onServerSocketSecure()` in `lib/internal/tls/wrap.js` ✅[^6].

In `v24.22.1` (and `v24.22.3`), `onServerSocketSecure()` checked `this._handle.verifyError()`:
- On **Handshake 1** (trusted client cert `CN=alice@example.com` signed by `ca`), `verifyError` was `null` and `hasPeerCertificate()` was `true`, so Node set `this.authorized = true`.
- On **Handshake 2** (TLS 1.2 renegotiation where the client swaps to an attacker-minted self-signed cert `CN=admin@example.com`), `verifyError` returned `{ code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }`. When the server was configured with `requestCert: true, ca, rejectUnauthorized: false` (the standard pattern for optional mTLS or custom app-level authorization), Node set `this.authorizationError = verifyError.code`, did not destroy the socket because `this._rejectUnauthorized` was `false`, and **never reset `this.authorized` back to `false`** ✅[^1][^6].
- Subsequent handlers inspecting `socket.authorized && socket.getPeerCertificate().subject.CN` observed `authorized === true` alongside the newly presented `CN=admin@example.com` ✅[^1].

**Exact patch in `lib/internal/tls/wrap.js` (`v24.22.3` → `v24.24.0`) ✅[^6]:**

```diff
 function onServerSocketSecure() {
+  // Reset auth on every handshake or renegotiate:
+  this.authorized = false;
+  this.authorizationError = null;
   if (this._requestCert) {
     const verifyError = this._handle.verifyError();
     if (verifyError) {
       this.authorizationError = verifyError.code;
```

Resetting both `this.authorized = false` and `this.authorizationError = null` at function entry also ensures that if a renegotiation later upgrades from an untrusted certificate to a valid certificate, stale `authorizationError` does not persist either ✅[^6].

This fix complements the November 11 patch for **`CVE-2026-123872`** in `src/crypto/crypto_tls.cc`: `EarlyClientHelloCallback` now parses the raw `server_name` extension via `ServerName()` and calls `TLSWrap::PinServerName()`, which locks `servername_` on the first `ClientHello` and rejects any subsequent renegotiation `ClientHello` requesting a different SNI with `SSL_AD_ILLEGAL_PARAMETER` ✅[^2][^11].

### 3.3 Client & server TLS session resumption bypasses (`CVE-2026-144277`, `CVE-2026-143947`)

#### Client session wrap after failed `checkServerIdentity` (`CVE-2026-144277`)

In `onConnectSecure()` (`lib/internal/tls/wrap.js`), Node intentionally skips `checkServerIdentity()` whenever `this.isSessionReused()` is `true`—relying on the assumption that hostname verification already succeeded on the initial handshake that minted the session ✅[^6]:

```js
if (!verifyError && !this.isSessionReused()) {
  const cert = this.getPeerCertificate(true);
  verifyError = options.checkServerIdentity(
    getSessionServerIdentity(options),
    cert,
  );
}
```

In `v24.22.1`, the earlier fix for `CVE-2026-48934` wrapped client sessions with `kTLSSessionStatePrefix = '\0nodejs:tls:session:1\0'` plus the requested `servername`, but **did not record `socket.authorized`**—and wrapped the session inside `onnewsessionclient()` even before `onConnectSecure()` had evaluated `checkServerIdentity()` ✅[^1][^6]. Thus, if a client first connected to a host with `rejectUnauthorized: false` and received a CA-trusted cert for `wrong.example` while requesting `servername: 'target.example'`, the connection failed `checkServerIdentity` (`authorized = false`), yet still emitted a `session:1` buffer stamped with `target.example`. Passing that buffer to a later `tls.connect({ servername: 'target.example', session, rejectUnauthorized: true })` matched the `servername` check in `getSessionForReuse()`, resumed the TLS 1.3 PSK ticket, bypassed `checkServerIdentity()`, and reported `authorized === true` ✅[^1][^6].

**Exact patch in `lib/internal/tls/wrap.js` (`v24.22.3` → `v24.24.0`) ✅[^6]:**

```diff
-const kTLSSessionStatePrefix = Buffer.from('\0nodejs:tls:session:1\0');
+const kTLSSessionStatePrefix = Buffer.from('\0nodejs:tls:session:2\0');
+const kTLSServerSessionStatePrefix =
+  Buffer.from('\0nodejs:tls:server-session:2\0');
```

- `wrapSessionStateForIdentity(session, servername, prefix, authorized)` encodes a 1-byte `flags` field (`authorized ? 1 : 0`) immediately before the 2-byte `servernameLength` ✅[^6].
- `onnewsessionclient()` buffers the raw `session` in `owner[kPendingSession]` until `onConnectSecure()` finishes, then wraps it with the final `this.authorized` boolean; `TLSSocket.prototype.getSession()` also passes `this.authorized` ✅[^6].
- `getSessionForReuse()` refuses any wrapped session where `!wrappedSession.authorized && options?.rejectUnauthorized !== false`, forcing a fresh handshake and full `checkServerIdentity()` verification ✅[^6].

#### Server external session cache cross-SNI mTLS bypass (`CVE-2026-143947`)

When a server implements external session persistence via `'newSession'` and `'resumeSession'` events (common for multi-process TLS 1.2 clusters backed by Redis or in-memory maps), OpenSSL invokes `EarlyClientHelloCallback` **before** SNI context selection (`CertCbDone`) ✅[^1][^11].

In `v24.22.1` and `v24.22.3`:
1. `onnewsession()` emitted the raw OpenSSL DER `SSL_SESSION` bytes to `'newSession'` with no SNI metadata ✅[^6].
2. On a subsequent connection to `tenant-b.example`, `loadSession()` passed the cached `tenant-a.example` `SSL_SESSION` straight to `owner._handle.loadSession(session)` ✅[^1][^6].
3. Although November 11's `BindSessionsToServerName()` (`CVE-2026-123872`) hashed `session_id_context + '\0' + servername` into `SSL_set_session_id_context()` for internal/ticket resumption, OpenSSL's external `GetSessionCallback` path loaded the raw session before SNI policy enforcement without checking whether the externally returned session belonged to the pinned SNI—allowing a client authenticated under Tenant A's CA to resume onto Tenant B and be reported as `authorized === true` ✅[^1][^6][^11].

**Exact patch in `lib/internal/tls/wrap.js` (`v24.22.3` → `v24.24.0`) ✅[^6]:**
- `loadSession()` snapshots the SNI pinned by native `EarlyClientHelloCallback` (`const servername = owner.servername ?? ''; owner[kSessionServername] = servername;`) ✅[^6].
- `onnewsession()` wraps the outgoing `session` buffer with `kTLSServerSessionStatePrefix` (`'\0nodejs:tls:server-session:2\0'`) and `owner[kSessionServername] ?? ''` before emitting `'newSession'` ✅[^6].
- `loadSession()`'s `onSession` callback filters every externally returned buffer through `getServerSessionForReuse(session, servername)`, which rejects both unbound (legacy/raw) buffers and buffers whose embedded `servername !== servername`, passing `undefined` to `owner._handle.loadSession()` so OpenSSL falls back to a full handshake verified against Tenant B's CA ✅[^6].

### 3.4 `http.request()` with `https.Agent` & agent key collisions (`CVE-2026-144276`, `CVE-2026-123877`)

**`CVE-2026-144276` (Dec 9):** An earlier fix (`CVE-2026-58040`) exempted requests specifying a custom per-request `checkServerIdentity` callback from keep-alive socket reuse and `https.Agent._sessionCache` resumption by attaching a unique monotonic symbol `options[kPerRequestCheckServerIdentity] = ++perRequestCheckServerIdentityIndex`—which both alters `Agent.prototype.getName()` and sets `reuseSession = false` and `keepSocketAlive() -> false` ✅[^1][^8]. However, prior to `v24.24.0`, that tagging lived **only** inside `https.request()`. Calling `http.request({ protocol: 'https:', agent: httpsAgent, checkServerIdentity })` bypassed `https.request()` and entered `https.Agent.prototype.addRequest()` untagged, silently reusing an existing socket or cached TLS session and **never invoking the caller's `checkServerIdentity` callback** ✅[^1][^8].

**Exact patch in `lib/https.js` (`v24.22.3` → `v24.24.0`) ✅[^8]:**

```diff
 Agent.prototype.createConnection = createConnection;
+Agent.prototype.addRequest = function addRequest(req, options, port, localAddress) {
+  // Tag custom per-request checks before selecting a cached session or socket.
+  if (options?.[kPerRequestCheckServerIdentity] === undefined &&
+      options?.checkServerIdentity !== undefined &&
+      options.checkServerIdentity !== tls.checkServerIdentity &&
+      this.options.checkServerIdentity === undefined) {
+    options = {
+      ...options,
+      [kPerRequestCheckServerIdentity]: ++perRequestCheckServerIdentityIndex,
+    };
+  }
+
+  return FunctionPrototypeCall(HttpAgent.prototype.addRequest, this,
+                               req, options, port, localAddress);
+};
```

**`CVE-2026-123877` (Nov 11, fixed in `v24.22.3`):** `https.Agent.prototype.getName()` previously concatenated `if (options.ca) name += options.ca`. Because `String([]) === ''`, an explicit `ca: []` (trust *zero* CAs) produced the exact same agent/session-cache key as omitting `ca` (trust the full default root store), allowing a stricter request to reuse a TLS 1.3 session authenticated under the default store ✅[^2][^8]. The fix introduced `getTlsOptionKey()`, which type- and length-prefixes every TLS policy option (`a0` for `[]` vs `''` for `undefined`, `v<len>:<base64>` for typed arrays/buffers, and `SafeWeakMap` object IDs `o<id>` for opaque objects/functions) and added `secureContext`, `allowPartialTrustChain`, `ALPNProtocols`, `certificateCompression`, `minDHSize`, `pskCallback`, `requestOCSP`, and `session` to `getName()` ✅[^8].

### 3.5 `socket.destroy()` inside `'secureConnection'` request bypass (`CVE-2026-144283`)

In `https.Server` (`lib/https.js`), the constructor invokes `tls.Server.call(this, opts, _connectionListener)`, registering Node's internal HTTP connection listener as the **first** `'secureConnection'` listener on the server ✅[^8]. Any application listener added via `server.on('secureConnection', (socket) => { if (!check(socket)) socket.destroy(); })` runs **second**.

When a client sends an HTTP/1.1 request (or HTTP/2 frames) coalesced in the same TCP read as the final TLS handshake flight (common in TLS 1.3 where the client's `Finished` message and first `Application Data` record share a packet):
1. `TLSWrap::ClearOut()` loops on `SSL_read()`, completes the handshake (firing `'secureConnection'`), and immediately reads the decrypted HTTP bytes in the same tick ✅[^1][^11].
2. Listener 1 (`_connectionListener`) binds `HTTPParser` (`llhttp`) to the socket; Listener 2 (app auth gate) calls `socket.destroy()`, which marks `socket.destroyed = true` and schedules closing the native handle asynchronously ✅[^1].
3. In `v24.22.1`, neither `TLSWrap::ClearOut()`, nor `onParserExecuteCommon()`/`parserOnIncoming()` in `lib/_http_server.js`, nor HTTP/2's `onSessionHeaders()` checked whether the socket was already destroyed/closing—so the parser parsed the full request (headers and body) and emitted `'request'` / `'stream'` to application handlers for the blocked peer ✅[^1][^9][^10][^11]. The same missing check also allowed a pipelined second request in the same read to execute after a `'request'` handler called `socket.destroy()` ✅[^1].

**Exact three-layer patch in `v24.24.0`:**
1. **`src/crypto/crypto_tls.cc` (`TLSWrap::ClearOut()` & `IsClosing()`):** Checks `if (IsClosing()) return;` inside the `while (read > 0)` emit loop (and guards `underlying_stream() == nullptr` in `IsClosing()`) so no further decrypted records are emitted after teardown begins ✅[^11].
2. **`lib/_http_server.js` (`onParserExecuteCommon()` & `parserOnIncoming()`):** Returns early in `onParserExecuteCommon` if `socket.destroyed`; in `parserOnIncoming`, checks `if (socket.destroyed) { req.upgrade = false; return HPE_PAUSED; }` both **before** emitting `'request'` and **after** emitting `'request'` (blocking pipelined requests) ✅[^9].
3. **`lib/internal/http2/core.js` (`emitStream()`):** Replaces `process.nextTick(emit, session, 'stream', ...)` with `emitStream()`, which checks `if (session[kSocket]?.destroyed) { stream.on('error', () => {}); stream.destroy(); return; }` before emitting `'stream'` ✅[^10].

### 3.6 Certificate-less SNI trust-store & PSK resumption hardening (`CVE-2026-143938`, `CVE-2026-143940`, `CVE-2026-143937`)

Three related native fixes complete the server-side SNI and resumption trust boundary in `v24.24.0`:

- **`CVE-2026-143938` (`ca: []` SNI context inherits default mTLS CA):** November 11's `CVE-2026-123867` fix added `SecureContext::has_own_ca_`, set inside `SecureContext::SetCACert()`, so a certificate-less `server.addContext(host, { ca: tenantCA })` replaced the default client CA store ✅[^2][^12]. However, when a caller passed `ca: []` (meaning "trust no client CA"), `addCACerts()` looped zero times, `SetCACert()` never ran, `has_own_ca_` stayed `false`, and OpenSSL kept the default CA ✅[^1][^7][^12]. In `v24.24.0`, `configSecureContext()` calls a new native method `context.useOwnCA()` whenever `certs.length === 0`, setting `has_own_ca_ = true` ✅[^7][^12].
- **`CVE-2026-143940` (CRL-only SNI context skipped in `CertCbDone`):** An SNI context with only `{ crl }` had neither a server certificate nor `has_own_ca_`, so `CertCbDone()` skipped it completely and accepted revoked client certificates ✅[^1][^11]. In `v24.24.0`, `SecureContext::SetCRL()` sets `has_own_crl_ = true`, and `TLSWrap::UseSecureContext()` handles all three cases: cert/CA replacement via `SetCACerts()` and CRL-only overlay via `TLSWrap::AddCRLs()`, which builds a cached combined `X509_STORE` with `X509_V_FLAG_CRL_CHECK | X509_V_FLAG_CRL_CHECK_ALL` without mutating the shared default store ✅[^11][^12].
- **`CVE-2026-143937` (PSK ticket crosses per-socket authentication realms):** November 11's `BindSessionsToServerName()` disabled resumption when `session_id_context` was empty only if `SSL_get_verify_mode() & SSL_VERIFY_PEER` was set, missing servers authenticating peers via `pskCallback` ✅[^1][^11]. In `v24.24.0`, `EnablePskCallback()` sets `flags_.psk_callback_enabled = true`, and `BindSessionsToServerName()` disables tickets and resumption when either `SSL_VERIFY_PEER` or `flags_.psk_callback_enabled` holds ✅[^11].

## 4. Worked examples

All six labs below were executed in Docker using official `node:24.22.0-bookworm-slim`, `node:24.22.1-bookworm-slim`, and `node:24.24.0-bookworm-slim` images (plus `python:3.15` with OpenSSL 3.5.9 `libssl.so.3` for Lab 2's TLS 1.2 renegotiating client). Every certificate and key is generated ephemerally in memory via `node:crypto` (`_x509.mjs`) with zero stored secrets.

### Lab 1: Bracketed IPv6 literal & Oct 2026 IP-spelling lineage (`CVE-2026-143943`, `106072`, `105483`, `106069`)

**Setup:** Mint an ephemeral CA and five leaf certificates (`DNS:[::1]`, `IP Address:::1`, `DNS:127.0.0.1`, `IP Address:87.0.0.1`, and `DNS:agent1`). Evaluate `tls.checkServerIdentity()` directly and over a live loopback TLS handshake with `servername = new URL('https://[::1]/').hostname` (`"[::1]"`, where `net.isIP("[::1]") === 0`).

**Case matrix (measured on `v24.22.0`, `v24.22.1`, `v24.24.0`):**

| Input `hostname` | Presented cert SAN | `v24.22.0` (pre-Oct 21) | `v24.22.1` (post-Oct 21) | `v24.24.0` (post-Dec 9) |
|---|---|---|---|---|
| `"[::1]"` (`new URL().hostname`) | `DNS:[::1]` (attacker) | **ACCEPT** (live handshake `authorized=true`) | **ACCEPT** (live handshake `authorized=true`) | **REJECT** (`IP: [::1] is not in the cert's list: `) |
| `"[::1]"` (`new URL().hostname`) | `IP Address:::1` (legit) | **REJECT** (`not cert's CN`) | **REJECT** (`not cert's CN`) | **ACCEPT** (live handshake `authorized=true`) |
| `"::1"` (counter-case: unbracketed) | `IP Address:::1` (legit) | **ACCEPT** | **ACCEPT** | **ACCEPT** |
| `"0x7f.0.0.1"` / `"127.1"` (`106072`) | `DNS:127.0.0.1` | **ACCEPT** | **REJECT** (`non-canonical IP address`) | **REJECT** (`non-canonical IP address`) |
| `"１２７.0.0.1"` (`105483`) | `DNS:127.0.0.1` | **ACCEPT** | **REJECT** (`non-canonical IP address`) | **REJECT** (`non-canonical IP address`) |
| `"0127.0.0.1"` (`106069`) | `IP Address:87.0.0.1` | **REJECT** (`not cert's CN`) | **REJECT** (`non-canonical IP address`) | **REJECT** (`non-canonical IP address`) |
| `"agent1/.bank.example"` (delimiter) | `DNS:agent1` | **ACCEPT** | **ACCEPT** | **REJECT** (`forbidden host code point`) |

**Captured output (`v24.22.1` vs `v24.24.0`):**

```text
--- v24.22.1 (VULNERABLE to CVE-2026-143943) ---
new URL('https://[::1]/').hostname === "[::1]", net.isIP(urlHost) === 0
1) CVE-2026-143943 (bracketed IPv6 literal):
  [DNS:[::1] cert (attacker)] host="[::1]" => ACCEPT
  [IP:::1 cert (legitimate)] host="[::1]" => REJECT (ERR_TLS_CERT_ALTNAME_INVALID: Host: [::1]. is not cert's CN: legit-ipv6)
3) v24.24.0 forbiddenHostCodePoint hardening:
  [agent1/.bank.example vs DNS:agent1] host="agent1/.bank.example" => ACCEPT
--- Part B: Live TLS handshake with servername = new URL("https://[::1]").hostname ---
  Live handshake with DNS:[::1] cert:   CONNECTED (authorized=true)
  Live handshake with IP:::1 cert:      REJECTED (ERR_TLS_CERT_ALTNAME_INVALID: Host: [::1]. is not cert's CN: legit-ipv6)

--- v24.24.0 (PATCHED) ---
1) CVE-2026-143943 (bracketed IPv6 literal):
  [DNS:[::1] cert (attacker)] host="[::1]" => REJECT (ERR_TLS_CERT_ALTNAME_INVALID: IP: [::1] is not in the cert's list: )
  [IP:::1 cert (legitimate)] host="[::1]" => ACCEPT
3) v24.24.0 forbiddenHostCodePoint hardening:
  [agent1/.bank.example vs DNS:agent1] host="agent1/.bank.example" => REJECT (ERR_TLS_CERT_ALTNAME_INVALID: Host contains a forbidden host code point)
--- Part B: Live TLS handshake with servername = new URL("https://[::1]").hostname ---
  Live handshake with DNS:[::1] cert:   REJECTED (ERR_TLS_CERT_ALTNAME_INVALID: IP: [::1] is not in the cert's list: )
  Live handshake with IP:::1 cert:      CONNECTED (authorized=true)
```

### Lab 2: TLS 1.2 renegotiation mTLS client certificate bypass (`CVE-2026-143942`)

**Setup:** Node.js TLS 1.2 server configured with `requestCert: true, rejectUnauthorized: false, ca: trustedCA`. An OpenSSL 3.5.9 client connects using `validClient` (`CN=alice@example.com`, signed by `trustedCA`), exchanges `REQ-1-BEFORE-RENEG`, then calls `SSL_use_certificate_file` + `SSL_use_PrivateKey_file` with an untrusted `rogueClient` (`CN=admin@example.com`, signed by `rogueCA`), triggers `SSL_renegotiate()` + `SSL_do_handshake()`, and sends `REQ-2-AFTER-ROGUE-RENEG`.

**Captured output (`v24.22.1` vs `v24.24.0`):**

```text
--- v24.22.1 (VULNERABLE) ---
[Server] Initial handshake: protocol=TLSv1.2 authorized=true authErr=null CN=alice@example.com
[Server] On "REQ-1-BEFORE-RENEG": authorized=true authErr=null CN=alice@example.com
[Server] On "REQ-2-AFTER-ROGUE-RENEG": authorized=true authErr=UNABLE_TO_VERIFY_LEAF_SIGNATURE CN=admin@example.com
VERDICT: VULNERABLE (authorized stayed true after renegotiating to untrusted CN=admin@example.com!)

--- v24.24.0 (PATCHED) ---
[Server] Initial handshake: protocol=TLSv1.2 authorized=true authErr=null CN=alice@example.com
[Server] On "REQ-1-BEFORE-RENEG": authorized=true authErr=null CN=alice@example.com
[Server] On "REQ-2-AFTER-ROGUE-RENEG": authorized=false authErr=UNABLE_TO_VERIFY_LEAF_SIGNATURE CN=admin@example.com
VERDICT: PATCHED (authorized reset to false on untrusted renegotiated cert)
```

Notice the stark contradiction on `v24.22.1`: `socket.authorized` remained `true` simultaneously with `socket.authorizationError === "UNABLE_TO_VERIFY_LEAF_SIGNATURE"` and `CN=admin@example.com`.

### Lab 3a: Unverified session resumption skips `checkServerIdentity` (`CVE-2026-144277`)

**Setup:** Server presents a CA-signed cert for `wrong.example`. Connection 1 dials `servername: 'target.example'` with `rejectUnauthorized: false` (TLS 1.3), fails `checkServerIdentity` (`ERR_TLS_CERT_ALTNAME_INVALID`), and captures the post-handshake `'session'` ticket. Connection 2 dials `servername: 'target.example'` with `rejectUnauthorized: true` and passes that captured `session`.

**Captured output (`v24.22.1` vs `v24.24.0`):**

```text
--- v24.22.1 (VULNERABLE) ---
[Conn 1 - rejectUnauthorized:false] protocol=TLSv1.3 authorized=false authErr=ERR_TLS_CERT_ALTNAME_INVALID
[Captured session] length=772, prefix="\u0000nodejs:tls:session:1\u0000\u0000\u000eta"
[Conn 2 - rejectUnauthorized:true] {"connected":true,"protocol":"TLSv1.3","reused":true,"authorized":true,"csiCalled":false,"err":null}
VERDICT: VULNERABLE (resumed unverified session as authorized=true without CSI!)

--- v24.24.0 (PATCHED) ---
[Conn 1 - rejectUnauthorized:false] protocol=TLSv1.3 authorized=false authErr=ERR_TLS_CERT_ALTNAME_INVALID
[Captured session] length=811, prefix="\u0000nodejs:tls:session:2\u0000\u0000\u0000\u000et"
[Conn 2 - rejectUnauthorized:true] {"connected":false,"reused":false,"authorized":false,"csiCalled":true,"err":"ERR_TLS_CERT_ALTNAME_INVALID: Host: target.example. is not in the cert's altnames: DNS:wrong.example"}
VERDICT: PATCHED (unverified session ignored; full handshake rejected mismatched cert)
```

Look at the prefix byte difference: `v24.24.0` writes `"\u0000nodejs:tls:session:2\u0000\u0000\u0000\u000e"`—the `\u0000` right after `session:2\0` is `flags = 0` (`authorized: false`), causing `getSessionForReuse()` to discard the ticket on Connection 2.

### Lab 3b: External TLS session cache resumes mTLS across SNI tenants (`CVE-2026-143947`)

**Setup:** TLS 1.2 mTLS server (`requestCert: true, rejectUnauthorized: true, sessionIdContext: 'multi-tenant-mtls'`, tickets disabled) with `'newSession'`/`'resumeSession'` backed by a `Map`, hosting `tenant-a.example` (trusting `TenantA-Client-CA`) and `tenant-b.example` (trusting `TenantB-Client-CA`). Client holds a cert signed only by `TenantA-Client-CA`. Step 1 authenticates to `tenant-a.example`; Step 2 proves a fresh handshake to `tenant-b.example` is rejected; Step 3 replays the raw TLS 1.2 Session ID onto `tenant-b.example`.

**Captured output (`v24.22.1` vs `v24.24.0`):**

```text
--- v24.22.1 (VULNERABLE) ---
[Server newSession] id=65ada8bb045b... len=470 wrapped=false
[Client -> tenant-a.example] {"accepted":true,"reused":false,"reply":{"sni":"tenant-a.example","reused":false,"authorized":true,"clientCN":"user-a@tenant-a"}}
[Client -> tenant-b.example (fresh)] {"accepted":false,"reply":null,"err":"ECONNRESET: Client network socket disconnected before secure TLS connection was established"}
[Server resumeSession] id=65ada8bb045b... hit=true
[Server secureConnection] sni=false reused=true authorized=true clientCN=user-a@tenant-a
[Client -> tenant-b.example (resuming tenant-a session)] {"accepted":true,"reused":true,"reply":{"sni":false,"reused":true,"authorized":true,"clientCN":"user-a@tenant-a"},"err":null}
VERDICT: VULNERABLE (Tenant A mTLS session resumed onto Tenant B as authorized=true, bypassing Tenant B CA!)

--- v24.24.0 (PATCHED) ---
[Server newSession] id=172e21b03376... len=554 wrapped=true
[Client -> tenant-a.example] {"accepted":true,"reused":false,"reply":{"sni":"tenant-a.example","reused":false,"authorized":true,"clientCN":"user-a@tenant-a"}}
[Client -> tenant-b.example (fresh)] {"accepted":false,"reply":null,"err":"ECONNRESET: Client network socket disconnected before secure TLS connection was established"}
[Server resumeSession] id=172e21b03376... hit=true
[Server tlsClientError] sni=tenant-b.example err=ECONNRESET
[Client -> tenant-b.example (resuming tenant-a session)] {"accepted":false,"reused":false,"reply":null,"err":"ECONNRESET: Client network socket disconnected before secure TLS connection was established"}
VERDICT: PATCHED (cross-SNI external session resumption rejected; Tenant B CA enforced)
```

### Lab 3c: `socket.destroy()` in `'secureConnection'` still dispatches `'request'` (`CVE-2026-144283`)

**Setup:** `https.createServer({ minVersion: 'TLSv1.3', requestCert: true, rejectUnauthorized: false })` attaches an application `'secureConnection'` listener that immediately calls `socket.destroy()` whenever `!socket.authorized`. An unauthenticated TLS 1.3 client writes `POST /admin/delete` with a 13-byte JSON body immediately so it coalesces with the `Finished` flight.

**Captured output (`v24.22.1` vs `v24.24.0`):**

```text
--- v24.22.1 (VULNERABLE) ---
[Server 'secureConnection'] Refusing unauthorized client -> calling socket.destroy()
[Server 'request' handler] RAN FOR BLOCKED CLIENT! method=POST url=/admin/delete body="{\"drop\":true}" socket.destroyed=true
Summary: secureConnection_destroyed=1, requestHandlerRan=1, body="{\"drop\":true}"
VERDICT: VULNERABLE (request handler executed despite socket.destroy() in secureConnection!)

--- v24.24.0 (PATCHED) ---
[Server 'secureConnection'] Refusing unauthorized client -> calling socket.destroy()
Summary: secureConnection_destroyed=5, requestHandlerRan=0, body=""
VERDICT: PATCHED (destroyed socket blocked request parsing and dispatch)
```

### Lab 3d: `http.request()` with `https.Agent` skips per-request `checkServerIdentity` (`CVE-2026-144276`)

**Setup:** Warm a shared `new https.Agent({ ca, keepAlive: true })` with a normal `https.request()`. Then send a second request via `http.request({ protocol: 'https:', agent, checkServerIdentity: () => new Error('PIN_MISMATCH_REJECTED') })`.

**Captured output (`v24.22.1` vs `v24.24.0`):**

```text
--- v24.22.1 (VULNERABLE) ---
[Req 1 - https.request warm-up] {"ok":true,"status":200,"body":"ok:/warm"}
[Req 2 - http.request with https.Agent + failing checkServerIdentity] {"ok":true,"status":200,"body":"ok:/pinned-via-http-request","pinCallbackInvoked":false}
VERDICT: VULNERABLE (http.request reused agent socket/session and SKIPPED checkServerIdentity!)

--- v24.24.0 (PATCHED) ---
[Req 1 - https.request warm-up] {"ok":true,"status":200,"body":"ok:/warm"}
[Req 2 - http.request with https.Agent + failing checkServerIdentity] {"ok":false,"err":"PIN_MISMATCH_REJECTED","pinCallbackInvoked":true}
VERDICT: PATCHED (Agent.prototype.addRequest tagged kPerRequestCheckServerIdentity and rejected)
```

## 5. Reference & invariants

### Q4 2026 Node.js TLS security vulnerability matrix

| CVE | Advisory date | Severity | Subsystem / Symbol | Affected lines | Fixed in | Core mechanism |
|---|---|---|---|---|---|---|
| `CVE-2026-143942` | 2026-12-09 | High | `lib/internal/tls/wrap.js` (`onServerSocketSecure`) | 22.x, 24.x, 26.x | `22.24.0`, `24.24.0`, `26.15.0` | Sticky `socket.authorized = true` across TLS 1.2 renegotiation under `rejectUnauthorized: false` ✅[^1][^6] |
| `CVE-2026-143943` | 2026-12-09 | High | `lib/tls.js` (`checkServerIdentity`) | 22.x, 24.x, 26.x | `22.24.0`, `24.24.0`, `26.15.0` | Bracketed IPv6 (`[::1]`) fails `net.isIP()`; matches `DNS:[::1]` and rejects `IP:::1` ✅[^1][^5] |
| `CVE-2026-105483` | 2026-10-21 | High | `lib/tls.js` (`checkServerIdentity`) | 24.x, 26.x | `24.22.1`, `26.12.1` | Fullwidth Unicode IPv4 digits bypass IP SAN check, match DNS SAN ✅[^3][^5] |
| `CVE-2026-106069` | 2026-10-21 | High | `lib/tls.js` (`checkServerIdentity`) | 22.x, 24.x, 26.x | `22.23.4`, `24.22.1`, `26.12.1` | Octal leading-zero IPv4 (`0127.0.0.1`) WHATWG vs OS resolver mismatch ✅[^3][^5] |
| `CVE-2026-106072` | 2026-10-21 | Medium | `lib/tls.js` (`checkServerIdentity`) | 22.x, 24.x, 26.x | `22.23.4`, `24.22.1`, `26.12.1` | Non-canonical IPv4 (`0x7f.0.0.1`, `127.1`) matches DNS SAN ✅[^3][^5] |
| `CVE-2026-123872` | 2026-11-11 | High | `src/crypto/crypto_tls.cc` (`PinServerName`) | 22.x, 24.x, 26.x | `22.23.5`, `24.22.3`, `26.13.1` | TLS 1.2 renegotiation SNI switch bypasses per-host mTLS ✅[^2][^11] |
| `CVE-2026-143947` | 2026-12-09 | Medium | `lib/internal/tls/wrap.js` (`loadSession`, `onnewsession`) | 22.x, 24.x, 26.x | `22.24.0`, `24.24.0`, `26.15.0` | External session cache (`newSession`/`resumeSession`) resumes mTLS across SNI policies ✅[^1][^6] |
| `CVE-2026-144277` | 2026-12-09 | Medium | `lib/internal/tls/wrap.js` (`wrapSessionState`, `getSessionForReuse`) | 22.x, 24.x, 26.x | `22.24.0`, `24.24.0`, `26.15.0` | Session from failed `checkServerIdentity` (`rejectUnauthorized: false`) resumes as verified ✅[^1][^6] |
| `CVE-2026-144276` | 2026-12-09 | Medium | `lib/https.js` (`Agent.prototype.addRequest`) | 22.x, 24.x, 26.x | `22.24.0`, `24.24.0`, `26.15.0` | `http.request({ protocol: 'https:', agent, checkServerIdentity })` skips reuse exemption ✅[^1][^8] |
| `CVE-2026-144283` | 2026-12-09 | Medium | `crypto_tls.cc`, `_http_server.js`, `http2/core.js` | 22.x, 24.x, 26.x | `22.24.0`, `24.24.0`, `26.15.0` | `socket.destroy()` in `'secureConnection'` still dispatches coalesced HTTP/1.1 & HTTP/2 requests ✅[^1][^9][^10][^11] |
| `CVE-2026-143938` | 2026-12-09 | Medium | `secure-context.js` (`useOwnCA`), `crypto_context.cc` | 22.x, 24.x, 26.x | `22.24.0`, `24.24.0`, `26.15.0` | Certificate-less SNI context with `ca: []` inherits default mTLS CA (incomplete fix for `CVE-2026-123867`) ✅[^1][^7][^12] |
| `CVE-2026-143940` | 2026-12-09 | Medium | `src/crypto/crypto_tls.cc` (`UseSecureContext`, `AddCRLs`) | 22.x, 24.x, 26.x | `22.24.0`, `24.24.0`, `26.15.0` | Certificate-less SNI context with only `{ crl }` skipped in `CertCbDone` ✅[^1][^11] |
| `CVE-2026-143937` | 2026-12-09 | Medium | `src/crypto/crypto_tls.cc` (`BindSessionsToServerName`) | 22.x, 24.x, 26.x | `22.24.0`, `24.24.0`, `26.15.0` | PSK session ticket crosses per-socket `pskCallback` realms on shared `SecureContext` ✅[^1][^11] |
| `CVE-2026-123867` | 2026-11-11 | Medium | `src/crypto/crypto_tls.cc` (`CertCbDone`) | 22.x, 24.x, 26.x | `22.23.5`, `24.22.3`, `26.13.1` | CA-only SNI override fails open to default CA ✅[^2][^11] |
| `CVE-2026-123877` | 2026-11-11 | Medium | `lib/https.js` (`getTlsOptionKey`, `Agent.getName`) | 22.x, 24.x, 26.x | `22.23.5`, `24.22.3`, `26.13.1` | `ca: []` collides with omitted `ca` in `https.Agent` pool & session cache key ✅[^2][^8] |

### Security invariants enforced as of Node.js `v22.24.0` / `v24.24.0` / `v26.15.0`

1. **Disjoint IP vs DNS SAN invariant (RFC 5280 §4.2.1.6, RFC 6125, WHATWG URL):** Any canonical IPv4, unbracketed IPv6, or bracketed IPv6 (`[addr]` where `net.isIP(addr) === 6`) is matched **exclusively** against `iPAddress` SAN entries (`canonicalizeIP()`). Non-canonical IP spellings and any non-IP hostname containing a WHATWG forbidden host code point fail closed with `ERR_TLS_CERT_ALTNAME_INVALID` ✅[^5][^15][^16][^17].
2. **Per-handshake authorization reset invariant:** `onServerSocketSecure()` resets `socket.authorized = false` and `socket.authorizationError = null` before evaluating `verifyError()` and `hasPeerCertificate()` on every handshake and TLS 1.2 renegotiation ✅[^6].
3. **Immutable SNI-per-connection invariant:** Once the initial `ClientHello` pins `servername_` in `TLSWrap::PinServerName()`, later `ClientHello` messages on the same socket (TLS 1.2 renegotiation or TLS 1.3 `HelloRetryRequest`) must carry the identical SNI or abort with `SSL_AD_ILLEGAL_PARAMETER` ✅[^11].
4. **Verified-and-bound session resumption invariant:**
   - A client `session` buffer is reused under `rejectUnauthorized !== false` **only** if it carries the `session:2` prefix, `authorized === true` (`flags & 1`), and an exact `servername` match ✅[^6].
   - A server external-cache buffer returned from `'resumeSession'` is passed to OpenSSL **only** if it carries `server-session:2` and matches the connection's pinned `kSessionServername` ✅[^6].
   - A server `TLSSocket` with an empty `sessionIdContext` disables resumption (`SSL_OP_NO_TICKET` + `resumption_disabled`) whenever `SSL_VERIFY_PEER` or `pskCallback` is enabled ✅[^11].
5. **No post-destroy request dispatch invariant:** Once `socket.destroy()` is called (including inside a `'secureConnection'` or `'request'` listener), `TLSWrap::ClearOut()`, `llhttp`'s `parserOnIncoming()`, and HTTP/2's `emitStream()` halt parsing and refuse to emit `'request'` or `'stream'` ✅[^9][^10][^11].

### Affected configurations and defense-in-depth mitigations

| Vulnerability | Primary trigger configuration | Immediate mitigation (in addition to upgrading to `≥ 22.24.0` / `24.24.0` / `26.15.0`) |
|---|---|---|
| `CVE-2026-143942` | TLS 1.2 enabled + `requestCert: true` + `rejectUnauthorized: false` + app inspects `socket.authorized` | Enforce `minVersion: 'TLSv1.3'` (forbids renegotiation per RFC 8446 ✅[^14]); or check `socket.authorized && !socket.authorizationError` and enforce `rejectUnauthorized: true` wherever optional mTLS is unnecessary |
| `CVE-2026-143943` | Passing `new URL(u).hostname` directly to `tls.connect({ servername })` or `tls.checkServerIdentity()` for IPv6 hosts | Strip brackets before passing IPv6 literals to `tls.connect` / `checkServerIdentity`, or pass the `URL` object directly to `https.request(url)` (which uses `urlToHttpOptions`) |
| `CVE-2026-144277` | Reusing TLS `session` buffers captured from an unverified (`rejectUnauthorized: false`) probe on a later verified (`rejectUnauthorized: true`) connection | Never persist or forward `session` buffers emitted when `socket.authorized !== true` |
| `CVE-2026-143947` | Multi-tenant SNI (`addContext` / `SNICallback`) + external `'newSession'`/`'resumeSession'` cache + mTLS | Include `socket.servername` in the external cache key (e.g., `${sni}:${sessionId.toString('hex')}`) and treat the `data` buffer passed to `'newSession'` as an opaque blob |
| `CVE-2026-144276` | Calling `http.request({ protocol: 'https:', agent: httpsAgent, checkServerIdentity })` | Use `https.request()` consistently, or bind `checkServerIdentity` on a dedicated `https.Agent` instance rather than per-request options |
| `CVE-2026-144283` | Rejecting clients via `socket.destroy()` in `'secureConnection'` on `https.Server` or `http2.createSecureServer` | Re-verify `req.socket.authorized` / peer cert inside the `'request'` / `'stream'` middleware as defense-in-depth, and set `rejectUnauthorized: true` whenever mTLS is mandatory |

## 6. Trade-offs, pitfalls & misconceptions

### Misconception 1: "Node.js defaults to TLS 1.3, so TLS 1.2 renegotiation bugs (`CVE-2026-143942`, `CVE-2026-123872`) do not affect default servers"

**Why it fails:** `tls.DEFAULT_MIN_VERSION` in Node.js 22.x, 24.x, and 26.x is still `'TLSv1.2'` (`lib/tls.js`), while `DEFAULT_MAX_VERSION` is `'TLSv1.3'` ✅[^5][^4]. Even though modern clients negotiate TLS 1.3 by default, an active attacker controls the `ClientHello` and can simply offer `TLSv1.2` as their maximum version—downgrading the connection to TLS 1.2 and gaining full access to client-initiated renegotiation (up to `tls.CLIENT_RENEG_LIMIT = 3` per `CLIENT_RENEG_WINDOW = 600` seconds) ✅[^5]. Only explicitly setting `minVersion: 'TLSv1.3'` (or `--tls-min-v1.3`) eliminates TLS 1.2 renegotiation at the protocol layer.

### Misconception 2: "`new URL('https://[::1]').hostname` and `urlToHttpOptions()` behave identically for IPv6"

**Why it is a trap:** Per the WHATWG URL Standard, `new URL('https://[::1]/').hostname` returns `'[::1]'` **with** square brackets ✅[^17]. When you pass a `URL` directly to `https.request(new URL('https://[::1]/'))`, Node's internal `urlToHttpOptions()` strips the brackets for `hostname` (`'::1'`). However, any library, HTTP client wrapper, or custom `tls.connect()` / `checkServerIdentity()` caller that extracts `url.hostname` manually and forwards it as `host` or `servername` passes `'[::1]'`—triggering `CVE-2026-143943` on every Node.js version prior to `22.24.0` / `24.24.0` / `26.15.0` ✅[^1].

### Pitfall 3: Calling `socket.getSession()` inside `'secureConnect'` under TLS 1.3

In TLS 1.2, the session is finalized before `'secureConnect'`, so `socket.getSession()` immediately returns a resumable session. In TLS 1.3 (RFC 8446 §4.6.1), servers issue resumable PSK tickets **after** the handshake via `NewSessionTicket` messages ✅[^14]. As demonstrated while building Lab 3a, calling `socket.getSession()` synchronously inside `'secureConnect'` under TLS 1.3 captures a non-resumable placeholder; the actual resumable ticket arrives asynchronously in the `'session'` event (which is also why `v24.24.0` had to defer `wrapSessionState()` via `kPendingSession` until `onConnectSecure()` sets `this.authorized`) ✅[^6].

### Pitfall 4: Rolling upgrades and external TLS session caches (`CVE-2026-143947` & `CVE-2026-144277`)

**Operational trade-off:** Upgrading Node.js from `v24.22.x` to `v24.24.0` changes both session wrapper formats:
- Client session wrappers bump from `\0nodejs:tls:session:1\0` to `\0nodejs:tls:session:2\0` (adding the 1-byte `flags` field) ✅[^6].
- Server external cache entries emitted by `'newSession'` change from raw OpenSSL DER bytes to `\0nodejs:tls:server-session:2\0`-prefixed buffers (~84 bytes larger in Lab 3b) ✅[^6].

In a **rolling cluster deployment** sharing a Redis/Memcached external TLS session store between unpatched (`v24.22.x`) and patched (`v24.24.0`) nodes:
- A `v24.24.0` node receiving a raw DER session written by a `v24.22.x` node fails `unwrapSessionState(..., kTLSServerSessionStatePrefix)`, logs `ignore unbound external server session`, and transparently falls back to a full TLS handshake (safe, minor CPU overhead) ✅[^6].
- Conversely, a `v24.22.x` node receiving a `server-session:2`-wrapped buffer written by a `v24.24.0` node passes the prefixed bytes to `d2i_SSL_SESSION`, which fails DER parsing and also falls back to a full handshake.
- **Custom code that parses the `'newSession'` buffer as raw ASN.1/DER `SSL_SESSION` will break on `v24.24.0`:** treat the `'newSession'` buffer strictly as an opaque byte array.

### Pitfall 5: Relying on `rejectUnauthorized: false` + `'secureConnection'` `socket.destroy()` as the sole authorization gate

Two separate December 9 CVEs (`CVE-2026-143942` and `CVE-2026-144283`) specifically exploited servers that set `rejectUnauthorized: false` and perform custom client-certificate authorization in JavaScript ✅[^1]. Setting `rejectUnauthorized: false` shifts verification from fail-closed inside OpenSSL's handshake state machine to fail-open unless every JavaScript callback, renegotiation, and stream listener re-checks authorization. When mTLS is mandatory, keep `rejectUnauthorized: true` and use `ca` (or per-SNI `addContext(host, { ca })`) so OpenSSL aborts unauthorized peers before `'secureConnection'` or HTTP parsing ever runs.

## References

- [Node.js — Wednesday, December 9, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: Summary, §1, §2, §3.1–§3.6, §5, §6. [^1]
- [Node.js — Wednesday, November 11, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: §2, §3.2, §3.4, §3.6, §5. [^2]
- [Node.js — Wednesday, October 21, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: §2, §3.1, §5. [^3]
- [TLS (SSL) — Node.js API Documentation](https://nodejs.org/api/tls.html) — Node.js Project, living. Rank 1. Backs: §6 (`DEFAULT_MIN_VERSION`, `CLIENT_RENEG_LIMIT`, `'newSession'`/`'resumeSession'`). [^4]
- [Node.js `lib/tls.js` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/lib/tls.js) — Node.js Project, 2026. Rank 1. Backs: §3.1, §5, §6 (`checkServerIdentity`, `forbiddenHostCodePoint`, `DEFAULT_MIN_VERSION`). [^5]
- [Node.js `lib/internal/tls/wrap.js` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/lib/internal/tls/wrap.js) — Node.js Project, 2026. Rank 1. Backs: §1, §2, §3.2, §3.3, §5, §6 (`onServerSocketSecure`, `wrapSessionStateForIdentity`, `getSessionForReuse`, `getServerSessionForReuse`, `loadSession`). [^6]
- [Node.js `lib/internal/tls/secure-context.js` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/lib/internal/tls/secure-context.js) — Node.js Project, 2026. Rank 1. Backs: §3.6, §5 (`configSecureContext`, `useOwnCA`). [^7]
- [Node.js `lib/https.js` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/lib/https.js) — Node.js Project, 2026. Rank 1. Backs: §2, §3.4, §3.5, §5 (`Agent.prototype.addRequest`, `getTlsOptionKey`, `Server`). [^8]
- [Node.js `lib/_http_server.js` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/lib/_http_server.js) — Node.js Project, 2026. Rank 1. Backs: §2, §3.5, §5 (`onParserExecuteCommon`, `parserOnIncoming`, `HPE_PAUSED`). [^9]
- [Node.js `lib/internal/http2/core.js` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/lib/internal/http2/core.js) — Node.js Project, 2026. Rank 1. Backs: §2, §3.5, §5 (`emitStream`). [^10]
- [Node.js `src/crypto/crypto_tls.cc` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/src/crypto/crypto_tls.cc) — Node.js Project, 2026. Rank 1. Backs: §2, §3.2, §3.3, §3.5, §3.6, §5 (`PinServerName`, `BindSessionsToServerName`, `TLSWrap::ClearOut`, `UseSecureContext`, `AddCRLs`). [^11]
- [Node.js `src/crypto/crypto_context.cc` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/src/crypto/crypto_context.cc) — Node.js Project, 2026. Rank 1. Backs: §2, §3.6, §5 (`UseOwnCA`, `SetCRL`, `GetStoreWithCRLs`). [^12]
- [RFC 5246: The Transport Layer Security (TLS) Protocol Version 1.2](https://www.rfc-editor.org/rfc/rfc5246) — IETF, 2008. Rank 1. Backs: §2 (TLS 1.2 renegotiation and session ID resumption). [^13]
- [RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3](https://www.rfc-editor.org/rfc/rfc8446) — IETF, 2018. Rank 1. Backs: §2, §5, §6 (renegotiation forbidden, §4.6.1 `NewSessionTicket`). [^14]
- [RFC 6125: Representation and Verification of Domain-Based Application Service Identity within Internet Public Key Infrastructure Using X.509 (PKIX) Certificates in the Context of Transport Layer Security (TLS)](https://www.rfc-editor.org/rfc/rfc6125) — IETF, 2011. Rank 1. Backs: §2, §5 (DNS-ID vs IP address matching rules). [^15]
- [RFC 5280: Internet X.509 Public Key Infrastructure Certificate and Certificate Revocation List (CRL) Profile](https://www.rfc-editor.org/rfc/rfc5280) — IETF, 2008. Rank 1. Backs: §2, §5 (§4.2.1.6 Subject Alternative Name `dNSName` and `iPAddress`). [^16]
- [URL Standard](https://url.spec.whatwg.org/) — WHATWG, living. Rank 1. Backs: §2, §3.1, §5, §6 (IPv6 serializer brackets and forbidden host code points). [^17]
- `research/js-runtime/node-q4-2026-security-2026-12-25/track2-tls/labs/` — Self-contained Docker reproduction scripts (`_x509.mjs`, `lab1-ipv6-csi.mjs`, `lab2-reneg-mtls.mjs`, `lab2-reneg-client.py`, `lab3a-session-csi-bypass.mjs`, `lab3b-external-cache-sni.mjs`, `lab3c-secureconnection-destroy.mjs`, `lab3d-http-request-csi.mjs`) and captured `v24.22.0` / `v24.22.1` / `v24.24.0` outputs in `labs/out/`.

## Related

- [node-q4-2026-security-matrix.md](./node-q4-2026-security-matrix.md) — Unified Q4 2026 Node.js CVE triage and root-cause reference matrix.

- [openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md](./openssl-pem-blocking-and-dns-nul-truncation-deep-dive.md) — Sibling Q4 2026 Node.js security deep dive covering `CVE-2026-143948` (PEM `Proc-Type`/`DEK-Info` stdin/TTY event-loop hang) and `CVE-2026-105482` (`dns.resolve*` NUL truncation).
- [url-parser-differential-node-git.md](../url-parser-differential-node-git.md) — Related parser-differential analysis showing how WHATWG URL normalization diverges from downstream consumers.
