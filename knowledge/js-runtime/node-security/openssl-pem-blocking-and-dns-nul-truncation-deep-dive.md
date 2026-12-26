---
schema: deep-dive/v1
topic: js-runtime/node-security
status: verified
applies-to: ["Node.js 22.x (< 22.24.0), 24.x (< 24.24.0), 26.x (< 26.15.0); lab measured on Node.js 24.22.0, 24.22.1 and 24.24.0"]
last-updated: 2026-12-25
last-verified: 2026-12-25
synthesized-into:
  - { path: js-runtime/node-security/node-q4-2026-security-matrix.md, on: 2026-12-25 }
tags: [nodejs, security, openssl, pem, event-loop-blocking, dos, dns, c-ares, nul-byte, ffi-boundary]
ranked-sources: true
---

# OpenSSL PEM Passphrase Blocking and c-ares DNS NUL-Byte Truncation in Node.js

## Summary

**TL;DR:** Two high-severity Q4 2026 Node.js vulnerabilities — **CVE-2026-143948** (fixed December 9, 2026 in v22.24.0 / v24.24.0 / v26.15.0) and **CVE-2026-105482** (fixed October 21, 2026 in v22.23.4 / v24.22.1 / v26.12.1) — share the same structural root cause: a semantic mismatch across the JavaScript-to-C FFI boundary. In CVE-2026-143948, `deps/ncrypto` passed a `nullptr` password callback into OpenSSL's `PEM_bytes_read_bio()`, letting untrusted `PUBLIC KEY` / `RSA PUBLIC KEY` / `CERTIFICATE` PEM inputs with legacy RFC 1421 `Proc-Type: 4,ENCRYPTED` and `DEK-Info` headers trigger OpenSSL's interactive `PEM_def_callback()`, freezing the entire Node.js event loop on a synchronous TTY/stdin read. In CVE-2026-105482, `dns.resolve*()` and `dns.reverse()` validated hostnames only as JS strings (length-prefixed UTF-16 allowing embedded `\0`) before handing `name.c_str()` to NUL-terminated C APIs (`c-ares` / `uv_inet_pton`), letting `attacker.example\0.trusted.example` bypass JS domain allowlists and resolve `attacker.example` over DNS.

**Use this when:** Investigating or remediating Q4 2026 Node.js security releases, auditing native C/C++ bindings (OpenSSL, c-ares, libuv) for blocking fallbacks or C-string truncation, reproducing why a single PEM payload hangs an HTTP/RPC server (or why a smoke test under `/dev/null` or touched `process.stdin` fails to reproduce the hang), or hardening hostname allowlists and untrusted public-key parsers.

**Depth:** End-to-end call-chain walkthroughs across JS, V8, Node.js C++ bindings, OpenSSL (`pem_lib.c`, `evp_key.c`, `ui_openssl.c`), and c-ares (`ares_query.c`); exact before/after source diffs; cross-OS stdio/TTY blocking mechanics (idle pipe, `/dev/null`, `/dev/tty`, Windows `conin$`, POSIX `O_NONBLOCK`); reproducible isolated labs measured on Node.js v24.22.0, v24.22.1, and v24.24.0; full affected/fixed matrices and FFI-boundary invariants.

## 1. Mental model

Both CVE-2026-143948 and CVE-2026-105482 are **FFI contract violations** where JavaScript and a C library assume opposite defaults at the boundary between managed memory and OS/C primitives:

1. **CVE-2026-143948 (Interactive C default inside a non-interactive event loop):** Think of an automated airport passport kiosk that delegates barcode scanning to an older clerk's desk software. When a passenger scans a boarding pass stamped "LOCKED — ASK FOR PIN", the desk software was built for a human sitting at a keyboard: instead of returning an error code, it prints `"Enter PIN:"` and halts the entire terminal lane forever waiting for someone to type on a keyboard that no passenger can reach.
   - **Concrete artifact:** A 190-byte `PUBLIC KEY` PEM string carrying `Proc-Type: 4,ENCRYPTED` and `DEK-Info: AES-128-CBC,00112233445566778899AABBCCDDEEFF`. Passed into `crypto.createPublicKey()` (or even async `crypto.verify(..., cb)`), it makes OpenSSL's `PEM_def_callback()` print `Enter PEM pass phrase:` and call blocking C `fgets()` on `stdin` (or `/dev/tty` / `conin$`) directly on the Node.js main thread ✅ [^1] [^4] [^6] [^8].

2. **CVE-2026-105482 (Length-prefixed string crossing into a NUL-terminated C string):** Think of a customs form where the inspector reads the full two-line destination printed on the page (`attacker.example [STOP] .trusted.example`) and approves it because the page ends with `.trusted.example`. The shipping clerk who actually dispatches the crate is trained to stop reading at the first `[STOP]` stamp, so the crate is silently shipped to `attacker.example` with no alarm raised.
   - **Concrete artifact:** The 33-character JavaScript string `'attacker.example\u0000.trusted.example'`. In JavaScript, `host.endsWith('.trusted.example')` evaluates to `true`; inside `src/cares_wrap.cc`, `wrap->Send(name.c_str())` hands a `const char*` to c-ares's `ares_query_dnsrec()`, which stops at byte index 16 (`0x00`) and emits a valid RFC 1035 DNS A-record query on the wire for `attacker.example` ✅ [^2] [^18] [^19] [^22] [^24].

## 2. Concept architecture

Both bugs live in the thin C++ bridge layer between JavaScript validation (`lib/`) and mature C libraries (`deps/openssl`, `deps/cares`, `deps/uv`).

### CVE-2026-143948 call stack and blocking path

```mermaid
flowchart TD
    JS["JS caller: createPublicKey / verify (sync or async) / Verify#verify / publicEncrypt / publicDecrypt / encapsulate"] --> Keys["src/crypto/crypto_keys.cc: KeyObjectData::GetPublicOrPrivateKeyFromJs() (MAIN THREAD)"]
    Keys --> PEM["deps/ncrypto/ncrypto.cc: TryParsePublicKeyPEM() -> TryParsePublicKeyInner()"]
    PEM -->|"v24.22.1: cb = nullptr"| ReadBio["OpenSSL pem_lib.c: PEM_bytes_read_bio() -> pem_bytes_read_bio_flags()"]
    PEM -->|"v24.24.0: cb = PasswordCallback, u = nullptr"| ReadBioFixed["OpenSSL PEM_do_header() calls PasswordCallback() -> returns -1 immediately"]
    ReadBio --> Header["PEM_get_EVP_CIPHER_INFO(header) detects Proc-Type: 4,ENCRYPTED + DEK-Info (ignores PEM label)"]
    Header --> DoHeader["PEM_do_header(): cb == NULL -> PEM_def_callback()"]
    DoHeader --> UI["evp_key.c: EVP_read_pw_string_min() -> ui_openssl.c: open_console() + read_string_inner()"]
    UI -->|"POSIX: /dev/tty or blocking stdin pipe"| HangPOSIX["fputs('Enter PEM pass phrase:', tty_out) + blocking fgets(tty_in) -> EVENT LOOP FROZEN"]
    UI -->|"Windows: attached console conin$/conout$"| HangWin["fputs to conout$ + blocking fgets(conin$) -> EVENT LOOP FROZEN even if stdin ignored"]
    ReadBioFixed --> Err["PEM_R_BAD_PASSWORD_READ -> NOT_RECOGNIZED -> immediate JS Error (no I/O)"]
```

Key architectural fact: `KeyObjectData::GetPublicOrPrivateKeyFromJs()` is invoked on the **V8 main thread** for both synchronous crypto calls (`createPublicKey`, `Verify#verify`, `publicEncrypt`, `publicDecrypt`) **and** the argument-extraction phase (`AdditionalConfig()`) of asynchronous `CryptoJob` calls (`crypto.verify(..., cb)`, `crypto.encapsulate(..., cb)`) before any work is queued to the libuv thread pool ✅ [^9] [^10] [^11].

### CVE-2026-105482 representation boundary

```mermaid
flowchart LR
    subgraph JS["JavaScript / V8 (length-prefixed UTF-16)"]
        Str["'attacker.example\\u0000.trusted.example' (length = 33)"]
        Allow["Allowlist: host.endsWith('.trusted.example') => true"]
        Val220["v24.22.0: validateString(name) (PASSES)"]
        Val221["v24.22.1: validateStringWithoutNullBytes(name) (THROWS ERR_INVALID_ARG_VALUE)"]
        Str --> Allow --> Val220
        Str --> Val221
    end
    subgraph CPP["src/cares_wrap.cc (C++ binding)"]
        Utf8["node::Utf8Value -> ToStringView() (33 bytes, keeps 0x00)"]
        Idna["ada::idna::to_ascii() -> std::string (keeps 0x00)"]
        Cstr["wrap->Send(name.c_str()) -> raw const char*"]
        Val220 --> Utf8 --> Idna --> Cstr
    end
    subgraph C["C libraries (NUL-terminated char*)"]
        Ares["c-ares ares_query_dnsrec(): reads until first 0x00 => 'attacker.example'"]
        Pton["ReverseTraits / SetLocalAddress: uv_inet_pton() reads until first 0x00"]
        Cstr --> Ares
        Cstr --> Pton
    end
```

Notice the architectural split inside `node:dns` that caused the incomplete fix:
- `dns.lookup()` (in `lib/dns.js` and `lib/internal/dns/promises.js`) calls OS `getaddrinfo()` via `uv_getaddrinfo`, and was patched for embedded NUL bytes in **CVE-2026-48930** (June 18, 2026: v22.23.0 / v24.17.0 / v26.3.1) ✅ [^2] [^3] [^21].
- `dns.resolve*()` and `dns.reverse()` (built by `createResolverClass()` in `lib/internal/dns/utils.js` using separate `resolver()` factories in `lib/internal/dns/promises.js` and `lib/internal/dns/callback_resolver.js`) bypass `getaddrinfo` entirely and dispatch directly into `ChannelWrap` (`c-ares` / `uv_inet_pton`). Both `resolver()` factories — plus `ResolverBase#setLocalAddress()` in `lib/internal/dns/utils.js` — still called plain `validateString()` until **CVE-2026-105482** (October 21, 2026: v22.23.4 / v24.22.1 / v26.12.1) ✅ [^2] [^12] [^13] [^14] [^15] [^16] [^17].

## 3. How it works

### 3.1 CVE-2026-143948: OpenSSL PEM passphrase blocking

#### Step 1 — `ncrypto` omitted the password callback for public keys

In `deps/ncrypto/ncrypto.cc` (Node.js v24.22.1), `EVPKeyPointer::TryParsePublicKeyPEM()` attempts three PEM encapsulation labels in order — `"PUBLIC KEY"` (SPKI), `"RSA PUBLIC KEY"` (PKCS#1), and `"CERTIFICATE"` (X.509 fallback) — by calling `TryParsePublicKeyInner()` for each label ✅ [^4]:

```cpp
// deps/ncrypto/ncrypto.cc (v24.22.1, L4049-L4066)
EVPKeyPointer::ParseKeyResult TryParsePublicKeyInner(const BIOPointer& bp,
                                                     const char* name,
                                                     auto&& parse) {
  if (!bp.resetBio()) {
    return EVPKeyPointer::ParseKeyResult(EVPKeyPointer::PKParseError::FAILED);
  }
  unsigned char* der_data;
  long der_len;  // NOLINT(runtime/int)

  // This skips surrounding data and decodes PEM to DER.
  {
    MarkPopErrorOnReturn mark_pop_error_on_return;
    if (PEM_bytes_read_bio(
            &der_data, &der_len, nullptr, name, bp.get(), nullptr, nullptr) !=
        1)
      return EVPKeyPointer::ParseKeyResult(
          EVPKeyPointer::PKParseError::NOT_RECOGNIZED);
  }
```

By contrast, other PEM readers in the same file already supplied callbacks: `PEM_read_bio_X509_AUX()` at L1731 passed `NoPasswordCallback`, and `PEM_read_bio_PrivateKey()` at L4339 passed `PasswordCallback` ✅ [^4]. Only `TryParsePublicKeyInner()` passed `cb = nullptr` (the 6th argument to `PEM_bytes_read_bio`) ✅ [^4].

#### Step 2 — Why OpenSSL decrypts even a `"PUBLIC KEY"` PEM block

RFC 1421 (Privacy-Enhanced Mail) defines encryption headers (`Proc-Type: 4,ENCRYPTED` and `DEK-Info: <cipher>,<iv-hex>`) at the **PEM encapsulation envelope layer**, independent of the encapsulated ASN.1 object type ✅ [^23]. OpenSSL's generic `PEM_bytes_read_bio()` in `deps/openssl/openssl/crypto/pem/pem_lib.c` (L250-L299) implements this layer blindly without restricting encryption to private-key labels ✅ [^6]:

```c
// deps/openssl/openssl/crypto/pem/pem_lib.c (v24.22.1, L266-L280)
    do {
        PEM_FREE(nm, flags, 0);
        PEM_FREE(header, flags, 0);
        PEM_FREE(data, flags, len);
        if (!PEM_read_bio_ex(bp, &nm, &header, &data, &len, flags)) {
            if (ERR_GET_REASON(ERR_peek_error()) == PEM_R_NO_START_LINE)
                ERR_add_error_data(2, "Expecting: ", name);
            return 0;
        }
    } while (!check_pem(nm, name));
    if (!PEM_get_EVP_CIPHER_INFO(header, &cipher))
        goto err;
    if (!PEM_do_header(&cipher, data, &len, cb, u))
        goto err;
```

1. `PEM_read_bio_ex()` reads the `-----BEGIN PUBLIC KEY-----` block, separating the label (`nm = "PUBLIC KEY"`), the RFC 1421 header lines (`header`), and the Base64-decoded payload (`data`).
2. `check_pem(nm, name)` matches `"PUBLIC KEY"` (or `"RSA PUBLIC KEY"` or `"CERTIFICATE"`).
3. `PEM_get_EVP_CIPHER_INFO(header, &cipher)` (L527-L593) parses `Proc-Type: 4,ENCRYPTED\n` and `DEK-Info: AES-128-CBC,<32-hex-chars>\n`, resolving `EVP_get_cipherbyname("AES-128-CBC")` into a non-NULL `cipher.cipher` ✅ [^6].
4. `PEM_do_header(&cipher, data, &len, cb, u)` (L468-L473) sees `cipher->cipher != NULL` and checks `callback`:

```c
// deps/openssl/openssl/crypto/pem/pem_lib.c (v24.22.1, L468-L478)
    if (cipher->cipher == NULL)
        return 1;
    if (callback == NULL)
        keylen = PEM_def_callback(buf, PEM_BUFSIZE, 0, u);
    else
        keylen = callback(buf, PEM_BUFSIZE, 0, u);
    if (keylen < 0) {
        ERR_raise(ERR_LIB_PEM, PEM_R_BAD_PASSWORD_READ);
        return 0;
    }
```

#### Step 3 — `PEM_def_callback()` -> `UI_OpenSSL()` -> synchronous TTY/stdin read

When `callback == NULL` and `u == NULL`, `PEM_def_callback()` (`pem_lib.c` L29-L61) sets `prompt = "Enter PEM pass phrase:"` and calls `EVP_read_pw_string_min(buf, 0, num, prompt, 0)` ✅ [^6]. In `deps/openssl/openssl/crypto/evp/evp_key.c` (L51-L76), `EVP_read_pw_string_min()` builds an OpenSSL `UI` session and executes `UI_process(ui)` ✅ [^7].

Inside `deps/openssl/openssl/crypto/ui/ui_openssl.c`:
1. **`open_console()` (L372-L407)** chooses the input/output streams by OS ✅ [^8]:
   - **POSIX (Linux/macOS):** Tries `fopen("/dev/tty", "r")` and `fopen("/dev/tty", "w")`. If the process has a controlling terminal, OpenSSL opens `/dev/tty` **even if `stdin` was redirected to `/dev/null`**. If `/dev/tty` cannot be opened (e.g., daemon, container without `-t`, `child_process.spawn()` without TTY), it falls back to `tty_in = stdin` and `tty_out = stderr` ✅ [^8].
   - **Windows (`_WIN32`):** Opens `conout$` for output (falling back to `stderr`). If `GetConsoleMode(STD_INPUT_HANDLE)` succeeds, `tty_in = stdin` (and `is_a_tty = 1`); otherwise it tries `fopen("conin$", "r")` before falling back to `stdin` ✅ [^8]. Thus, if the process shares an attached Win32 console, OpenSSL opens `conin$`/`conout$` even when `stdin` is piped or ignored!
2. **`read_string()` (L233-L237)** writes `Enter PEM pass phrase:` to `tty_out` via `fputs()` + `fflush()` and calls `read_string_inner()` ✅ [^8].
3. **`read_string_inner()` (L279-L366)** installs OpenSSL's own signal handlers (`pushsig()`), disables terminal echo (`noecho_console()`), and performs a **synchronous C blocking read**: `fgets(result, maxsize, tty_in)` on POSIX (or `ReadConsoleA`/`ReadConsoleW` on Windows TTY) ✅ [^8].

Because this blocking syscall executes synchronously inside a V8 native C++ callback on the main event-loop thread, control never returns to V8 or `libuv` until either a newline/EOF arrives on `tty_in`, `tty_in` errors (e.g., `EAGAIN` on an `O_NONBLOCK` fd), or the process is killed (`SIGKILL`) ✅ [^1] [^8].

#### Step 4 — The fix in Node.js v24.24.0 (`PasswordCallback`, not `NoPasswordCallback`)

The exact diff in `deps/ncrypto/ncrypto.cc` between v24.22.1 and v24.24.0 passes `PasswordCallback` with `u = nullptr` ✅ [^4] [^5]:

```diff
--- a/deps/ncrypto/ncrypto.cc (v24.22.1, L4061-L4065)
+++ b/deps/ncrypto/ncrypto.cc (v24.24.0, L4099-L4108)
@@ -4061,4 +4099,10 @@
-    if (PEM_bytes_read_bio(
-            &der_data, &der_len, nullptr, name, bp.get(), nullptr, nullptr) !=
-        1)
+    if (PEM_bytes_read_bio(&der_data,
+                           &der_len,
+                           nullptr,
+                           name,
+                           bp.get(),
+                           PasswordCallback,
+                           nullptr) != 1)
```

Look closely at `PasswordCallback` vs `NoPasswordCallback` in `deps/ncrypto/ncrypto.cc` (v24.24.0, L870-L885) ✅ [^5]:

```cpp
int NoPasswordCallback(char* buf, int size, int rwflag, void* u) {
  return 0;  // 0-byte empty password -> PEM_do_header runs EVP_BytesToKey + decrypt
}

int PasswordCallback(char* buf, int size, int rwflag, void* u) {
  auto passphrase = static_cast<const Buffer<char>*>(u);
  if (size <= 0) return -1;
  if (passphrase != nullptr) {
    ...
    return len;
  }
  return -1;  // Negative length -> PEM_do_header immediately fails with PEM_R_BAD_PASSWORD_READ
}
```

Passing `PasswordCallback` with `u = nullptr` returns `-1`, which causes `PEM_do_header()` (`pem_lib.c` L474) to abort immediately with `PEM_R_BAD_PASSWORD_READ` without calling `PEM_def_callback()`, without touching `stdin`/`/dev/tty`, and without running `EVP_BytesToKey` key derivation ✅ [^5] [^6]. `TryParsePublicKeyInner()` pops the error via `MarkPopErrorOnReturn` and returns `PKParseError::NOT_RECOGNIZED`; `GetPublicOrPrivateKeyFromJs()` (`src/crypto/crypto_keys.cc` L974-L976) then falls through to `TryParsePrivateKey()`, whose `PEM_read_bio_PrivateKey(..., PasswordCallback, nullptr)` also immediately rejects the input without prompting, surfacing `ERR_OSSL_CRYPTO_INTERRUPTED_OR_CANCELLED` (`error:07880109:common libcrypto routines::interrupted or cancelled`) to JavaScript in a few milliseconds ✅ [^5] [^9].

---

### 3.2 CVE-2026-105482: c-ares DNS NUL-byte truncation

#### Step 1 — Length-prefixed JS string passes `validateString()` and survives `ada::idna::to_ascii()`

JavaScript strings are length-prefixed sequences of 16-bit UTF-16 code units; U+0000 (`'\0'`) is an ordinary character, not a terminator. Standard string allowlist checks — such as `hostname.endsWith('.trusted.example')` or suffix regexes `/\.trusted\.example$/` — inspect the entire 33-character string `'attacker.example\0.trusted.example'` and return `true`.

In Node.js v24.22.0:
- `lib/internal/dns/promises.js` (L330-L336) validated `name` in `resolver(bindingName)` with `validateString(name, 'name')` only ✅ [^12].
- `lib/internal/dns/callback_resolver.js` (L53-L63) validated `name` in `resolver(bindingName)` with `validateString(name, 'name')` only ✅ [^14].
- `lib/internal/dns/utils.js` (L168-L175) validated `ipv4` and `ipv6` in `ResolverBase#setLocalAddress()` with `validateString()` only ✅ [^16].

All 13 `resolve*()` methods (`resolve`, `resolve4`, `resolve6`, `resolveAny`, `resolveCaa`, `resolveCname`, `resolveMx`, `resolveNaptr`, `resolveNs`, `resolvePtr`, `resolveSoa`, `resolveSrv`, `resolveTlsa`, `resolveTxt`) and `reverse()` are generated by `createResolverClass(resolver)` in `lib/internal/dns/utils.js` (L301-L324), so all of them passed the embedded-NUL string straight into `internalBinding('cares_wrap')` ✅ [^16].

#### Step 2 — The exact C++/C truncation point in `src/cares_wrap.cc`

In `src/cares_wrap.cc` (v24.22.0, L1783-L1811), `Query<Wrap>()` converts the V8 string to UTF-8 and runs IDNA ASCII conversion, then calls `wrap->Send(name.c_str())` ✅ [^18]:

```cpp
// src/cares_wrap.cc (v24.22.0, L1795-L1804)
  node::Utf8Value utf8name(args.GetIsolate(), string);
  auto plain_name = utf8name.ToStringView();
  std::string name = ada::idna::to_ascii(plain_name);

  // Ensure c-ares did not fall back to loopback resolver.
  channel->EnsureServers();

  channel->ModifyActivityQueryCount(1);
  int err = wrap->Send(name.c_str());
```

1. `node::Utf8Value` copies all 33 UTF-8 bytes including `0x00`, and `ToStringView()` exposes the full `(data, 33)` length.
2. `ada::idna::to_ascii(plain_name)` preserves the embedded `0x00` inside the returned `std::string`.
3. `name.c_str()` decays the length-prefixed `std::string` into a **NUL-terminated `const char*`**, discarding the length!
4. For all `resolve*()` queries, `Traits::Send()` calls `wrap->AresQuery(name, ARES_CLASS_IN, ARES_REC_TYPE_*)` (`src/cares_wrap.h` L254-L268), which passes `const char* name` to `ares_query_dnsrec()` (`deps/cares/src/lib/ares_query.c` L117-L137) ✅ [^18] [^19] [^22]. `c-ares` parses `name` as a C string, stopping at the first `'\0'` byte, and encodes an RFC 1035 DNS wire question solely for `attacker.example` ✅ [^22] [^24].
5. For `dns.reverse()`, `ReverseTraits::Send()` (`src/cares_wrap.cc` L1735-L1761) passes `const char* name` to `uv_inet_pton(AF_INET, name, &address_buffer)` / `uv_inet_pton(AF_INET6, name, &address_buffer)` ✅ [^18]. Because `uv_inet_pton` reads a NUL-terminated C string, `'203.0.113.42\0.ignored'` parses cleanly as `203.0.113.42` and dispatches a PTR query for `42.113.0.203.in-addr.arpa` via `ares_gethostbyaddr()` ✅ [^18].
6. Similarly, `SetLocalAddress()` (`src/cares_wrap.cc` L2186-L2236) passes `*ip0` / `*ip1` (`const char*`) to `uv_inet_pton()`, silently ignoring anything after `'\0'` ✅ [^18].

#### Step 3 — The fix in Node.js v24.22.1 (`validateStringWithoutNullBytes`)

The October 21, 2026 patch replaced `validateString` with `validateStringWithoutNullBytes` (defined in `lib/internal/validators.js` L171-L176) across all three JS entry points ✅ [^13] [^15] [^17] [^20]:

```js
// lib/internal/validators.js (v24.22.1, L171-L176)
const validateStringWithoutNullBytes = hideStackFrames((value, name) => {
  validateString(value, name);
  if (StringPrototypeIncludes(value, '\u0000')) {
    throw new ERR_INVALID_ARG_VALUE(name, value, 'must be a string without null bytes');
  }
});
```

```diff
--- a/lib/internal/dns/promises.js (v24.22.0, L332)
+++ b/lib/internal/dns/promises.js (v24.22.1, L332)
@@ -330,3 +330,3 @@
 function resolver(bindingName) {
   function query(name, options) {
-    validateString(name, 'name');
+    validateStringWithoutNullBytes(name, 'name');
```

```diff
--- a/lib/internal/dns/callback_resolver.js (v24.22.0, L61)
+++ b/lib/internal/dns/callback_resolver.js (v24.22.1, L61)
@@ -59,3 +59,3 @@
-    validateString(name, 'name');
+    validateStringWithoutNullBytes(name, 'name');
     validateFunction(callback, 'callback');
```

```diff
--- a/lib/internal/dns/utils.js (v24.22.0, L168-L175)
+++ b/lib/internal/dns/utils.js (v24.22.1, L169-L176)
   setLocalAddress(ipv4, ipv6) {
-    validateString(ipv4, 'ipv4');
+    validateStringWithoutNullBytes(ipv4, 'ipv4');
     if (ipv6 !== undefined) {
-      validateString(ipv6, 'ipv6');
+      validateStringWithoutNullBytes(ipv6, 'ipv6');
     }
```

Because `createResolverClass()` routes every `resolve*()` method and `reverse()` through `resolver()` in both callback and promise APIs, checking `StringPrototypeIncludes(value, '\u0000')` before `internalBinding('cares_wrap')` guarantees that no embedded-NUL string ever reaches `name.c_str()` ✅ [^13] [^15] [^17] [^20].

## 4. Worked examples

Both labs were executed offline (`--network none` in Docker containers and local loopback UDP) against official Node.js container images (`node:24.22.0-bookworm-slim`, `node:24.22.1-bookworm-slim`, `node:24.24.0-bookworm-slim`) and local Windows Node.js `v24.22.1`.

### 4.1 Lab 1: Reproducing CVE-2026-143948 (v24.22.1 vs v24.24.0)

**Setup:** A parent harness (`labs/lab1-pem-harness.mjs`) spawns a child process (`labs/lab1-pem-child.mjs`) with an 1800 ms watchdog timer. The child starts a 150 ms `setInterval` heartbeat and invokes the target crypto API inside `try { ... } catch` on a crafted PEM block:

```text
-----BEGIN PUBLIC KEY-----
Proc-Type: 4,ENCRYPTED
DEK-Info: AES-128-CBC,00112233445566778899AABBCCDDEEFF

AAAAAAAAAAAAAAAAAAAAAA==
-----END PUBLIC KEY-----
```

**Observed results on Linux (`node:24.22.1-bookworm-slim` vs `node:24.24.0-bookworm-slim`, `--network none`):**

| Case | API & PEM Tag | `stdin` Config | Node `v24.22.1` (Vulnerable) | Node `v24.24.0` (Patched) |
|---|---|---|---|---|
| A1 | `createPublicKey` (`PUBLIC KEY`) | idle pipe (default `spawn`) | **HUNG** (killed at 1813 ms, 0 ticks, stderr `"Enter PEM pass phrase:"`) | **Rejected** in 6 ms (`ERR_OSSL_CRYPTO_INTERRUPTED_OR_CANCELLED`, stderr `""`) |
| A2 | `createPublicKey` (`RSA PUBLIC KEY`) | idle pipe | **HUNG** (killed at 1806 ms, 0 ticks, stderr `"Enter PEM pass phrase:"`) | **Rejected** in 6 ms (stderr `""`) |
| A3 | `createPublicKey` (`CERTIFICATE`) | idle pipe | **HUNG** (killed at 1807 ms, 0 ticks, stderr `"Enter PEM pass phrase:"`) | **Rejected** in 7 ms (stderr `""`) |
| A4 | `crypto.verify(..., cb)` (async!) | idle pipe | **HUNG** (killed at 1805 ms, 0 ticks, stderr `"Enter PEM pass phrase:"`) | **Rejected** in 9 ms (stderr `""`) |
| A5 | `Verify#verify()` (sync) | idle pipe | **HUNG** (killed at 1807 ms, 0 ticks, stderr `"Enter PEM pass phrase:"`) | **Rejected** in 5 ms (stderr `""`) |
| A6 | `crypto.publicEncrypt()` | idle pipe | **HUNG** (killed at 1806 ms, 0 ticks, stderr `"Enter PEM pass phrase:"`) | **Rejected** in 6 ms (stderr `""`) |
| A7 | `crypto.publicDecrypt()` | idle pipe | **HUNG** (killed at 1810 ms, 0 ticks, stderr `"Enter PEM pass phrase:"`) | **Rejected** in 5 ms (stderr `""`) |
| A8 | `crypto.encapsulate(..., cb)` (async!) | idle pipe | **HUNG** (killed at 1812 ms, 0 ticks, stderr `"Enter PEM pass phrase:"`) | **Rejected** in 6 ms (stderr `""`) |
| B1 | `createPublicKey` (`PUBLIC KEY`) | `ignore` (`/dev/null`) | Returned in 14 ms, **but stderr still emitted `"Enter PEM pass phrase:"`** | Rejected in 4 ms (stderr `""`) |
| B2 | `createPublicKey` (`PUBLIC KEY`) | closed pipe (`stdin.end()`) | Returned in 7 ms, **but stderr still emitted `"Enter PEM pass phrase:"`** | Rejected in 6 ms (stderr `""`) |
| B3 | `createPublicKey` (`PUBLIC KEY`) | idle pipe + `process.stdin.isTTY` read | Returned in 3 ms (`O_NONBLOCK` -> `EAGAIN`), **stderr still emitted prompt** | Rejected in 2 ms (stderr `""`) |
| C1 | `createPublicKey` (`PUBLIC KEY`) | parent writes `"dummy-passphrase\n"` at 600 ms | **Blocked 552 ms with 0 heartbeat ticks**, unblocked immediately on newline (stderr `"Enter PEM pass phrase:"`) | Rejected in 8 ms (stderr `""`) |

**Key empirical proof from Case C1:** During the 552 ms wait before the parent wrote a newline to `stdin`, the child's 150 ms `setInterval` heartbeat recorded `ticks=0` (when 3 ticks would have fired on an unblocked loop), proving that `fgets(stdin)` froze the entire libuv event loop.

**Windows console observation (`v24.22.1` on `win32/x64` under an interactive terminal):** Even Cases B1 (`stdio: 'ignore'`), B2 (`stdin.end()`), and C1 (writing to `child.stdin`) **all hung indefinitely** (killed at ~1820–1855 ms) with `stderr: ""`, because OpenSSL's `open_console()` (`ui_openssl.c` L385-L396) opened the inherited Win32 console (`conin$` / `conout$`) directly, completely bypassing the redirected `stdin`/`stderr` pipes ✅ [^8].

---

### 4.2 Lab 2: Reproducing CVE-2026-105482 (v24.22.0 vs v24.22.1)

**Setup:** `labs/lab2-dns-nul-lab.mjs` starts a local RFC 1035 mock UDP DNS responder on `127.0.0.1:<ephemeral-port>` (no external network traffic), records the exact wire-format QNAME bytes of every incoming DNS query, and points `dns.promises.Resolver` and `dns.Resolver` at it via `setServers(['127.0.0.1:<port>'])`.

The attack payload is `const payload = 'attacker.example\u0000.trusted.example'` (length 33):
- `payload.endsWith('.trusted.example')` → `true`
- `/\.trusted\.example$/.test(payload)` → `true`

**Observed results (`node:24.22.0-bookworm-slim` vs `node:24.22.1-bookworm-slim`, `--network none`):**

| Test Case | Node `v24.22.0` (Vulnerable) | Node `v24.22.1` (Patched) |
|---|---|---|
| Control: `promises.Resolver#resolve4("app.trusted.example")` | **RESOLVED** `["198.51.100.10"]`, wire QNAME `"app.trusted.example"` | **RESOLVED** `["198.51.100.10"]`, wire QNAME `"app.trusted.example"` |
| Attack 1: `promises.Resolver#resolve4("attacker.example\0.trusted.example")` | **RESOLVED** `["203.0.113.42"]`, wire QNAME **`"attacker.example"`** (hex `61747461636b65722e6578616d706c65`, 16 bytes — silently truncated!) | **REJECTED** `ERR_INVALID_ARG_VALUE (TypeError): The argument 'name' must be a string without null bytes...`, **0 packets sent** |
| Attack 2: `promises.Resolver#resolveTxt("attacker.example\0.trusted.example")` | **RESOLVED** `[["wire-qname=attacker.example"]]`, wire QNAME **`"attacker.example"`** (QTYPE 16) | **REJECTED** `ERR_INVALID_ARG_VALUE`, **0 packets sent** |
| Attack 3: callback `dns.Resolver#resolve4("attacker.example\0.trusted.example")` | **RESOLVED** `["203.0.113.42"]`, wire QNAME **`"attacker.example"`** (QTYPE 1) | **REJECTED** `ERR_INVALID_ARG_VALUE`, **0 packets sent** |
| Attack 4: `promises.Resolver#reverse("203.0.113.42\0.ignored")` | **RESOLVED** `["attacker-ptr.example"]`, wire QNAME **`"42.113.0.203.in-addr.arpa"`** (QTYPE 12) | **REJECTED** `ERR_INVALID_ARG_VALUE`, **0 packets sent** |
| Attack 5: `Resolver#setLocalAddress("127.0.0.1\0.ignored")` | **ACCEPTED** silently without error | **REJECTED** `ERR_INVALID_ARG_VALUE` (`The argument 'ipv4' must be a string without null bytes`) |
| Contrast: `dns.promises.lookup("attacker.example\0.trusted.example")` | **REJECTED** `ERR_INVALID_ARG_VALUE` (already patched in v24.17.0 by CVE-2026-48930) | **REJECTED** `ERR_INVALID_ARG_VALUE` |

## 5. Reference & invariants

### 5.1 Affected and fixed versions

| CVE | Severity | Advisory Date | Affected Release Lines | Fixed Releases | Primary Root-Cause File(s) |
|---|---|---|---|---|---|
| **CVE-2026-143948** | High | 2026-12-09 | Node.js 22.x, 24.x, 26.x (and EOL lines) | `v22.24.0`, `v24.24.0`, `v26.15.0` ✅ [^1] | `deps/ncrypto/ncrypto.cc` (`TryParsePublicKeyInner`) ✅ [^4] [^5] |
| **CVE-2026-105482** | High | 2026-10-21 | Node.js 22.x, 24.x, 26.x (and EOL lines) | `v22.23.4`, `v24.22.1`, `v26.12.1` ✅ [^2] | `lib/internal/dns/promises.js`, `lib/internal/dns/callback_resolver.js`, `lib/internal/dns/utils.js` ✅ [^13] [^15] [^17] |
| **CVE-2026-48930** *(precursor)* | Medium | 2026-06-18 | Node.js 22.x, 24.x, 26.x | `v22.23.0`, `v24.17.0`, `v26.3.1` ✅ [^3] | `lib/dns.js`, `lib/internal/dns/promises.js` (`lookup`), `net`/`tls` host options ✅ [^2] [^21] |

### 5.2 Affected API surfaces

#### CVE-2026-143948 (any API passing PEM strings/buffers through `KeyObjectData::GetPublicOrPrivateKeyFromJs()`)

| Node.js API | Sync or Async | Where `TryParsePublicKeyInner()` Runs | Trigger PEM Labels |
|---|---|---|---|
| `crypto.createPublicKey(key)` | Sync | Main thread (`KeyObjectHandle::Init`) ✅ [^9] | `PUBLIC KEY`, `RSA PUBLIC KEY`, `CERTIFICATE` ✅ [^4] |
| `crypto.verify(alg, data, key, sig[, cb])` | Sync & Async | Main thread (`SignTraits::AdditionalConfig`) ✅ [^10] | Same three labels ✅ [^4] |
| `Verify#verify(key, sig)` | Sync | Main thread (`Verify::VerifyFinal`) ✅ [^10] | Same three labels ✅ [^4] |
| `crypto.publicEncrypt(key, buf)` | Sync | Main thread (`PublicKeyCipher::Cipher`) ✅ [^1] [^9] | Same three labels ✅ [^4] |
| `crypto.publicDecrypt(key, buf)` | Sync | Main thread (`PublicKeyCipher::Cipher`) ✅ [^1] [^9] | Same three labels ✅ [^4] |
| `crypto.encapsulate(key[, cb])` | Sync & Async | Main thread (`KEMEncapsulateTraits::AdditionalConfig`) ✅ [^11] | Same three labels ✅ [^4] |

*Note:* `new crypto.X509Certificate(pem)` calls `PEM_read_bio_X509_AUX(..., NoPasswordCallback, nullptr)` (`deps/ncrypto/ncrypto.cc` L1731) and `crypto.createPrivateKey(pem)` calls `PEM_read_bio_PrivateKey(..., PasswordCallback, ...)` (L4339), so neither falls back to `PEM_def_callback()` ✅ [^4].

#### CVE-2026-105482 (all `ChannelWrap` / `c-ares` resolver methods)

| API Family | Methods Affected (< v22.23.4 / v24.22.1 / v26.12.1) | Underlying C Sink |
|---|---|---|
| `node:dns` & `node:dns/promises` forward resolution | `resolve`, `resolve4`, `resolve6`, `resolveAny`, `resolveCaa`, `resolveCname`, `resolveMx`, `resolveNaptr`, `resolveNs`, `resolvePtr`, `resolveSoa`, `resolveSrv`, `resolveTlsa`, `resolveTxt` (default & `new Resolver()`) ✅ [^12] [^14] [^16] | `ares_query_dnsrec(ch, name.c_str(), ...)` ✅ [^18] [^19] [^22] |
| `node:dns` & `node:dns/promises` reverse resolution | `reverse(ip)` (default & `new Resolver()`) ✅ [^12] [^14] [^16] | `uv_inet_pton(AF_INET/6, name.c_str(), ...)` -> `ares_gethostbyaddr()` ✅ [^18] |
| `Resolver` configuration | `resolver.setLocalAddress(ipv4, ipv6)` ✅ [^16] [^17] | `uv_inet_pton(AF_INET/6, *ip0, ...)` ✅ [^18] |

### 5.3 Process I/O condition matrix for CVE-2026-143948 (on vulnerable Node.js)

| Deployment / Process Stdio Environment | OpenSSL `open_console()` Target (`ui_openssl.c`) | Behavior on Vulnerable Node.js |
|---|---|---|
| `child_process.spawn()` default (`stdio: 'pipe'`), `process.stdin` untouched (Linux/macOS) | `/dev/tty` unavailable → blocking `stdin` pipe + `stderr` ✅ [^8] | **Indefinite event-loop hang** until stdin closes/writes or `SIGKILL`; emits `"Enter PEM pass phrase:"` to `stderr` ✅ [^1] [^8] |
| Interactive terminal / PTY (`docker run -it`, SSH, local dev, Windows console) | `/dev/tty` (POSIX) or `conin$`/`conout$` (Windows) ✅ [^8] | **Indefinite event-loop hang** even if `stdin` was redirected to `/dev/null` or `stdio: 'ignore'` ✅ [^8] |
| `systemd` service (`StandardInput=null`) or `docker run` (no `-i`, no `-t`) | `/dev/tty` unavailable → `stdin` = `/dev/null` (immediate EOF) ✅ [^8] | Does not hang (returns error immediately), **but still invokes `PEM_def_callback()` and prints `"Enter PEM pass phrase:"` to `stderr`** ✅ [^6] [^8] |
| Process supervisor keeping `stdin` open as an idle pipe (PM2, some CI runners, IDE task runners, parent-spawned workers) | `/dev/tty` unavailable → blocking `stdin` pipe ✅ [^8] | **Indefinite event-loop hang** on a single HTTP/API request ✅ [^1] [^8] |
| POSIX process that already accessed `process.stdin` (setting `O_NONBLOCK` on fd 0) with no `/dev/tty` | Non-blocking `stdin` pipe → `fgets()` fails with `EAGAIN` | Returns error immediately, **still prints `"Enter PEM pass phrase:"` to `stderr`** (fragile accident, not a mitigation) |

### 5.4 Security invariants across the JS-to-C FFI boundary

1. **Never pass `nullptr` for interactive/default C callbacks in server runtimes:** Every OpenSSL PEM/STORE/PKCS12 read call in a non-interactive runtime MUST supply an explicit non-prompting password callback that returns `-1` when no passphrase was configured ✅ [^5] [^6].
2. **Reject embedded `U+0000` before any C-string decay:** Every JS string destined for a `const char*` C API (`c-ares`, `libuv`, POSIX syscalls, OpenSSL names/paths) MUST be validated with `validateStringWithoutNullBytes()` (or passed alongside an explicit byte length to a length-aware C API) ✅ [^13] [^15] [^20].
3. **Validate in the exact representation consumed by the sink:** Application-level allowlists (SSRF guards, DNS/SMTP/webhook domain filters, PEM pre-checks) must reject control characters (including `\0`) and enforce canonical parsing before passing inputs to lower layers.

## 6. Trade-offs, pitfalls & misconceptions

- **Misconception: "`try/catch` or `Promise.race` with a timeout protects my server from malformed PEM keys."**
  False. In CVE-2026-143948, OpenSSL blocks inside a synchronous C `fgets()` / `ReadConsole()` call on the main event-loop thread. No JS exception is thrown while blocked, and `setTimeout()` / `AbortSignal.timeout()` callbacks cannot fire because `libuv` never returns to the timer phase. Even the asynchronous callback forms `crypto.verify(..., cb)` and `crypto.encapsulate(..., cb)` hang the main thread because key parsing runs synchronously in `AdditionalConfig()` before queuing the libuv worker job.

- **Pitfall: False negatives when testing CVE-2026-143948 in CI or Docker.**
  Running a reproducer directly via `docker run node:24.22.1 node test.mjs` (without `-i` or a `spawn()` child pipe) attaches `stdin` to `/dev/null`, so `fgets()` hits immediate EOF and returns an error in ~10 ms. Worse, adding a diagnostic line like `console.log(process.stdin.isTTY)` at the top of a Linux reproducer lazily puts fd 0 into `O_NONBLOCK`, causing `fgets()` to fail with `EAGAIN` and masking the hang! Yet the same Node binary will hang permanently in production if spawned with an open idle `stdin` pipe or attached to a console/TTY. Checking whether `"Enter PEM pass phrase:"` appeared on `stderr` reliably detects the vulnerable code path even when `stdin` is at EOF.

- **Subtlety: Why `PasswordCallback` (`return -1`) is strictly better than `NoPasswordCallback` (`return 0`).**
  `NoPasswordCallback` returns `0`, which tells OpenSSL "the user supplied an empty 0-byte passphrase". `PEM_do_header()` then still derives an MD5 key via `EVP_BytesToKey()` and attempts symmetric decryption of attacker-supplied ciphertext. Passing `PasswordCallback` with `u = nullptr` returns `-1`, short-circuiting `PEM_do_header()` immediately before key derivation or decryption.

- **Misconception: "Patching CVE-2026-48930 (`dns.lookup` / `net` / `tls`) protected all Node.js DNS APIs from NUL truncation."**
  False until October 21, 2026 (`v22.23.4` / `v24.22.1` / `v26.12.1`). Because `node:dns` splits OS resolution (`dns.lookup` -> `uv_getaddrinfo`) from direct DNS protocol resolution (`dns.resolve*` / `dns.reverse` -> `c-ares`), the June 2026 fix only guarded `lookup()` and `net`/`tls` host options. Applications performing SSRF/DNS validation with `dns.resolve4()`, `dns.resolve6()`, `dns.resolveTxt()`, `dns.resolveMx()`, or `dns.reverse()` remained vulnerable to silent NUL-byte truncation for four additional months.

- **Pitfall: Domain allowlists using `endsWith()` or unanchored/permissive regexes.**
  In JavaScript, `host.endsWith('.trusted.example')`, `/\.trusted\.example$/`, and `host.split('.').slice(-2).join('.') === 'trusted.example'` all return `true` for `'attacker.example\0.trusted.example'`. Even on patched Node.js versions, defense-in-depth host validators should enforce a strict hostname grammar (e.g., ASCII LDH labels `/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i`, or parse via `new URL('http://' + host)` which rejects `\0` with `ERR_INVALID_URL`).

- **Temporary mitigation if immediate Node.js upgrade is delayed:**
  - *For CVE-2026-143948:* Before passing untrusted PEM strings to `node:crypto`, reject any input containing `Proc-Type:` or `DEK-Info:` headers (case-insensitive) or non-Base64 header lines between `-----BEGIN ...-----` and `-----END ...-----`. Note that redirecting `stdin` to `/dev/null` is **not** a complete workaround when a controlling `/dev/tty` or Windows console is attached, and still leaks prompts to `stderr`.
  - *For CVE-2026-105482:* Reject any hostname or IP string containing `\0` (or any ASCII control character `[\x00-\x1f\x7f]`) at application boundaries prior to calling `dns.resolve*()`, `dns.reverse()`, or `Resolver#setLocalAddress()`.

## References

- [Wednesday, December 9, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: CVE-2026-143948 advisory details, severity, affected APIs, and fixed versions. [^1]
- [Wednesday, October 21, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: CVE-2026-105482 advisory details, incomplete fix of CVE-2026-48930, and fixed versions. [^2]
- [Thursday, June 18, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/june-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: Precursor CVE-2026-48930 release versions (v22.23.0 / v24.17.0 / v26.3.1). [^3]
- [Node.js `deps/ncrypto/ncrypto.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/ncrypto/ncrypto.cc) — Node.js Project, 2026. Rank 1. Backs: Vulnerable `TryParsePublicKeyInner()` passing `nullptr` to `PEM_bytes_read_bio()`, `TryParsePublicKeyPEM()` labels, `NoPasswordCallback`, and `PasswordCallback`. [^4]
- [Node.js `deps/ncrypto/ncrypto.cc` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/deps/ncrypto/ncrypto.cc) — Node.js Project, 2026. Rank 1. Backs: Patched `TryParsePublicKeyInner()` passing `PasswordCallback` with `u = nullptr`, and `TryParsePrivateKey()` fallthrough. [^5]
- [OpenSSL `crypto/pem/pem_lib.c` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/openssl/openssl/crypto/pem/pem_lib.c) — OpenSSL / Node.js, 2026. Rank 1. Backs: `PEM_bytes_read_bio()`, `pem_bytes_read_bio_flags()`, `PEM_get_EVP_CIPHER_INFO()`, `PEM_do_header()`, and `PEM_def_callback()`. [^6]
- [OpenSSL `crypto/evp/evp_key.c` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/openssl/openssl/crypto/evp/evp_key.c) — OpenSSL / Node.js, 2026. Rank 1. Backs: `EVP_read_pw_string_min()` dispatching to `UI_process()`. [^7]
- [OpenSSL `crypto/ui/ui_openssl.c` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/openssl/openssl/crypto/ui/ui_openssl.c) — OpenSSL / Node.js, 2026. Rank 1. Backs: `open_console()` (`/dev/tty`, `stdin`, `conin$`/`conout$`), `read_string()`, and synchronous `fgets()` / `ReadConsole()` in `read_string_inner()`. [^8]
- [Node.js `src/crypto/crypto_keys.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/crypto/crypto_keys.cc) — Node.js Project, 2026. Rank 1. Backs: `KeyObjectData::GetPublicOrPrivateKeyFromJs()`, `KeyObjectHandle::Init()`, and `NOT_RECOGNIZED` fallthrough to `TryParsePrivateKey()`. [^9]
- [Node.js `src/crypto/crypto_sig.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/crypto/crypto_sig.cc) — Node.js Project, 2026. Rank 1. Backs: `Verify::VerifyFinal()` and main-thread `SignTraits::AdditionalConfig()` calling `GetPublicOrPrivateKeyFromJs()`. [^10]
- [Node.js `src/crypto/crypto_kem.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/crypto/crypto_kem.cc) — Node.js Project, 2026. Rank 1. Backs: Main-thread `KEMEncapsulateTraits::AdditionalConfig()` invoked from `KEMEncapsulateJob::New()`. [^11]
- [Node.js `lib/internal/dns/promises.js` (v24.22.0)](https://github.com/nodejs/node/blob/v24.22.0/lib/internal/dns/promises.js) — Node.js Project, 2026. Rank 1. Backs: Vulnerable promise `resolver()` calling `validateString(name, 'name')`. [^12]
- [Node.js `lib/internal/dns/promises.js` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/dns/promises.js) — Node.js Project, 2026. Rank 1. Backs: Patched promise `resolver()` calling `validateStringWithoutNullBytes(name, 'name')`. [^13]
- [Node.js `lib/internal/dns/callback_resolver.js` (v24.22.0)](https://github.com/nodejs/node/blob/v24.22.0/lib/internal/dns/callback_resolver.js) — Node.js Project, 2026. Rank 1. Backs: Vulnerable callback `resolver()` calling `validateString(name, 'name')`. [^14]
- [Node.js `lib/internal/dns/callback_resolver.js` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/dns/callback_resolver.js) — Node.js Project, 2026. Rank 1. Backs: Patched callback `resolver()` calling `validateStringWithoutNullBytes(name, 'name')`. [^15]
- [Node.js `lib/internal/dns/utils.js` (v24.22.0)](https://github.com/nodejs/node/blob/v24.22.0/lib/internal/dns/utils.js) — Node.js Project, 2026. Rank 1. Backs: `createResolverClass()` method map and vulnerable `setLocalAddress()`. [^16]
- [Node.js `lib/internal/dns/utils.js` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/dns/utils.js) — Node.js Project, 2026. Rank 1. Backs: Patched `setLocalAddress()` using `validateStringWithoutNullBytes()`. [^17]
- [Node.js `src/cares_wrap.cc` (v24.22.0)](https://github.com/nodejs/node/blob/v24.22.0/src/cares_wrap.cc) — Node.js Project, 2026. Rank 1. Backs: `Query<Wrap>()` (`Utf8Value` -> `ada::idna::to_ascii` -> `wrap->Send(name.c_str())`), `ReverseTraits::Send()`, and `SetLocalAddress()`. [^18]
- [Node.js `src/cares_wrap.h` (v24.22.0)](https://github.com/nodejs/node/blob/v24.22.0/src/cares_wrap.h) — Node.js Project, 2026. Rank 1. Backs: `QueryWrap::AresQuery()` passing `const char* name` to `ares_query_dnsrec()`. [^19]
- [Node.js `lib/internal/validators.js` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/validators.js) — Node.js Project, 2026. Rank 1. Backs: `validateStringWithoutNullBytes()` implementation throwing `ERR_INVALID_ARG_VALUE`. [^20]
- [Node.js `lib/dns.js` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/lib/dns.js) — Node.js Project, 2026. Rank 1. Backs: `dns.lookup()` already calling `validateStringWithoutNullBytes(hostname, 'hostname')` after CVE-2026-48930. [^21]
- [c-ares `src/lib/ares_query.c` (bundled in Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/cares/src/lib/ares_query.c) — c-ares / Node.js, 2026. Rank 1. Backs: `ares_query_dnsrec()` / `ares_query_nolock()` taking NUL-terminated `const char *name`. [^22]
- [RFC 1421: Privacy Enhancement for Internet Electronic Mail: Part I](https://www.rfc-editor.org/rfc/rfc1421) — IETF, 1993. Rank 1. Backs: PEM `Proc-Type` and `DEK-Info` encapsulation headers. [^23]
- [RFC 1035: Domain Names - Implementation and Specification](https://www.rfc-editor.org/rfc/rfc1035) — IETF, 1987. Rank 1. Backs: DNS wire-format question section encoding used in Lab 2. [^24]

**Local lab artifacts:**
- `research/js-runtime/node-q4-2026-security-2026-12-25/track3-crypto-dns/labs/lab1-pem-harness.mjs` — Parent watchdog harness for CVE-2026-143948 across stdio modes and crypto APIs.
- `research/js-runtime/node-q4-2026-security-2026-12-25/track3-crypto-dns/labs/lab1-pem-child.mjs` — Child worker testing crafted PEM inputs with 150 ms event-loop heartbeat.
- `research/js-runtime/node-q4-2026-security-2026-12-25/track3-crypto-dns/labs/out/lab1-v24.22.1-linux.txt` — Captured Linux v24.22.1 vulnerable lab output (A1–A8 hung, B1–B3 prompt-leaked, C1 552 ms event-loop freeze).
- `research/js-runtime/node-q4-2026-security-2026-12-25/track3-crypto-dns/labs/out/lab1-v24.24.0-linux.txt` — Captured Linux v24.24.0 patched lab output (all 12 cases rejected in 2–9 ms, empty stderr).
- `research/js-runtime/node-q4-2026-security-2026-12-25/track3-crypto-dns/labs/out/lab1-v24.22.1-win32.txt` — Captured Windows v24.22.1 console-attached hang output (`conin$`/`conout$` bypass).
- `research/js-runtime/node-q4-2026-security-2026-12-25/track3-crypto-dns/labs/lab2-dns-nul-lab.mjs` — Local loopback mock UDP DNS lab for CVE-2026-105482.
- `research/js-runtime/node-q4-2026-security-2026-12-25/track3-crypto-dns/labs/out/lab2-v24.22.0-linux.txt` — Captured Linux v24.22.0 vulnerable lab output (wire QNAME truncated to `attacker.example`).
- `research/js-runtime/node-q4-2026-security-2026-12-25/track3-crypto-dns/labs/out/lab2-v24.22.1-linux.txt` — Captured Linux v24.22.1 patched lab output (all attacks rejected with `ERR_INVALID_ARG_VALUE`, 0 packets sent).

## Related

- [Node.js Q4 2026 Security Releases: CVE Triage and Root-Cause Matrix](./node-q4-2026-security-matrix.md) — Unified reference matrix synthesized from the four Q4 2026 security deep dives.

- [What Runs on the Event Loop Thread](../event-loop-blocking/what-runs-on-the-event-loop-thread.md) — Background on synchronous C++/native work vs libuv worker pool offloading.
- [Event Loop Ticks, nextTick, and Timers](../event-loop-ticks-nexttick-and-timers-deep-dive.md) — Why blocking native syscalls freeze timers and I/O poll phases.
- [URL Parser Differential (Node.js vs Git)](../url-parser-differential-node-git.md) — Another parser-differential vulnerability pattern across component boundaries.
