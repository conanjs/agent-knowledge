---
schema: deep-dive/v1
topic: python/standard-library
status: draft
applies-to: ["CPython 3.12.7 and 3.13.0 (pyenv-win, Windows 11 x64, OpenSSL 3.0.15) and Ubuntu 24.04 system Python 3.12.3 (WSL, OpenSSL 3.0.13), loopback lab of 2026-12-04", "Python 3.12 to 3.15 documentation (socket, ssl, urllib.request, pickle, What's New) as served on 2026-12-04; 3.14 and 3.15 not run"]
last-updated: 2026-12-04
synthesized-into:
  - { path: python/standard-library/sockets-and-network-clients.md, on: 2026-12-04 }
  - { path: python/standard-library/pickle-serialization.md, on: 2026-12-04 }
tags: [python, socket, tcp, ssl, tls, certificates, verify-x509-strict, urllib, http-client, http-server, timeouts, pickle, reduce, getstate, setstate, pickle-protocol, out-of-band-buffers, deserialization]
ranked-sources: true
---

# Sockets, network clients and pickle, measured on loopback

## Summary
**TL;DR:** A TCP (Transmission Control Protocol) socket is a byte stream, not a message channel: 1,000,000 bytes sent with one `sendall()` arrived in 16 or 17 `recv()` calls, and messages need framing ✅[^lab]. `urllib.request` raised `HTTPError` for a 404, `URLError` for a refused connection, but a bare `TimeoutError` when the server is slow to answer ✅[^lab]. From 3.13, `ssl.create_default_context()` adds `VERIFY_X509_STRICT`, which rejected two test certificates that 3.12 accepted ✅[^wn313] ✅[^lab]. `pickle` writes protocol 4 by default up to 3.13 and protocol 5 from 3.14 ✅[^lab] ✅[^pickle], and loading a pickle can run any code the pickle names ✅[^pickle] ✅[^lab].
**Use this when:** you write a socket client or server, call HTTP from the standard library, debug a certificate error after moving to 3.13, or store or send Python objects with `pickle`.
**Depth:** sockets (stream reads, end of stream, timeouts, refused connections, framing, `makefile`), HTTP clients (`urllib.request` and `http.client` against a local `http.server`: status, redirect, error types, POST, timeout), TLS clients (default context, trust, hostname checks, the 3.13 strict flags shown with a CA without `keyUsage` and a leaf without an Authority Key Identifier), and `pickle` (protocols, what pickles, shared references, `__reduce__` and state, a load-time payload and a restricted unpickler, `copyreg`, out-of-band buffers), each run twice on three interpreters, plus the 3.14 and 3.15 changes from the docs.

## 1. Mental model

A socket is a telephone line that carries a stream of sound, not letters: what one side says in one breath can reach the other side in several pieces, and silence (`b""`) means the other side hung up ✅[^socket]. `urllib.request` is a secretary who places the call, follows "please call this other number" (redirects), and reports either the answer or a complaint ✅[^urllib]. `ssl` checks the caller's ID card against a list of issuers you trust and checks the name on the card ✅[^ssl]. `pickle` is a recipe card for rebuilding objects: it says "call this function with these arguments", and the reader obeys, which is why a card from a stranger is dangerous ✅[^pickle].

## 2. Concept architecture

| Actor | Role | Source |
|---|---|---|
| `socket` | Raw sockets; `create_connection()` and `create_server()` helpers; timeouts | ✅[^socket] |
| `http.client` | One HTTP connection; returned a 404 as an ordinary response, with no exception | ✅[^lab] |
| `urllib.request` | Openers and handlers on top of `http.client`: redirects, proxies, errors as exceptions | ✅[^urllib] |
| `ssl` | Wraps a socket in TLS (Transport Layer Security); `SSLContext` holds trust, hostname checking and verify flags | ✅[^ssl] |
| `pickle` | Serializes objects to a byte stream of opcodes; functions and classes by name | ✅[^pickle] |

## 3. How it works

### 3.1 Sockets
1. `recv()` returns an empty bytes object when the peer has disconnected ✅[^socket]. `send()` may send only part of the data; `sendall()` keeps sending until done or an error, and then you cannot tell how much was sent ✅[^socket].
2. `settimeout(None)` blocks, `0` makes the socket non-blocking, and a positive value raises a timeout after that many seconds; the module default is `None` ✅[^socket]. `socket.timeout` is a deprecated alias of `TimeoutError` since 3.10 ✅[^socket].
3. `create_connection()` tries every address `getaddrinfo()` returns and, with `all_errors=True` (3.11), raises an `ExceptionGroup` of every attempt ✅[^socket]. `create_server()` sets `SO_REUSEADDR` on POSIX ✅[^socket].
4. Exiting a `with` block equals `close()`; sockets are closed when garbage-collected, but explicit closing is recommended; `shutdown()` before `close()` ends the connection promptly ✅[^socket].
5. `makefile()` needs a blocking socket; after a timeout its buffer may be inconsistent ✅[^socket].

### 3.2 HTTP clients
1. `urlopen()` returns an object with `url`, `headers` and `status`, an `http.client.HTTPResponse` for HTTP ✅[^urllib]. Its `timeout` applies to blocking operations such as the connection attempt ✅[^urllib].
2. `URLError` is raised on protocol errors; `HTTPDefaultErrorHandler` raises `HTTPError` for unhandled HTTP error codes; exceptions raised while reading or parsing a response are not wrapped in `URLError` ✅[^urllib].
3. A request with `data` is a `POST`, otherwise a `GET`, unless `method` says otherwise ✅[^urllib]. The opener adds a `User-Agent` header to every request ✅[^urllib].
4. `HTTPRedirectHandler` follows 301, 302, 303, 307 and 308 ✅[^urllib]. Proxies come from `<scheme>_proxy` environment variables; `ProxyHandler({})` disables them ✅[^urllib].
5. The docs recommend the third-party Requests package for a higher-level client ✅[^urllib]. 3.13 removed `urlopen()`'s `cafile`, `capath` and `cadefault` (use `context`) ✅[^urllib]; 3.14 removed `URLopener` and `FancyURLopener` ✅[^wn314].

### 3.3 TLS clients
1. `create_default_context()` for server authentication sets `CERT_REQUIRED` and loads either the given CA (certificate authority) files or the default certificates; `PROTOCOL_TLS_CLIENT` enables `check_hostname` ✅[^ssl]. With hostname checking, `wrap_socket()` needs `server_hostname` ✅[^ssl].
2. From 3.13 the default verify flags include `VERIFY_X509_PARTIAL_CHAIN` and `VERIFY_X509_STRICT` ✅[^ssl] ✅[^wn313]. `VERIFY_X509_STRICT` disables workarounds for broken certificates, so the context may reject pre-RFC 5280 or malformed certificates; clear it with `ctx.verify_flags &= ~ssl.VERIFY_X509_STRICT` ✅[^ssl].
3. A failed check raises `SSLCertVerificationError` with `verify_code` and `verify_message` ✅[^ssl]. The settings of the default context may become stricter at any time without deprecation ✅[^ssl].

### 3.4 pickle
1. Protocols 0 to 5; protocol 4 arrived in 3.4, protocol 5 (out-of-band data) in 3.8; the default became 5 in 3.14 ✅[^pickle] ✅[^wn314].
2. Functions and classes are pickled by fully qualified name, not by value, so lambdas cannot be pickled ✅[^pickle].
3. A memo makes shared and recursive objects pickle by reference ✅[^pickle].
4. `__reduce__()` returns a string or a tuple of two to six items: a callable, its arguments, then optional state, list items, dict items and a state setter ✅[^pickle]. `__getstate__()` gives the state to store and `__setstate__()` receives it; `object` has a default `__getstate__()` since 3.11 ✅[^pickle].
5. Unpickling can execute arbitrary code; overriding `Unpickler.find_class()` restricts which globals load ✅[^pickle].
6. With protocol 5, a `buffer_callback` that returns a false value keeps a buffer out of band, and `loads(..., buffers=)` supplies it back ✅[^pickle].
7. 3.14 adds exception notes to pickling errors that point at the source ✅[^wn314]; 3.15 adds "support for pickling private methods and nested classes" ✅[^wn315] (both not run on 3.14/3.15). Ordinary nested classes already pickle on 3.12 and 3.13: `Outer.Inner` round-tripped in P02 ✅[^lab], so the 3.15 entry is about private, name-mangled (`__name`) methods and classes (§6). (Corrected on 2026-12-04: this item said 3.15 "adds pickling of private methods and nested classes", which read as if nested classes could not be pickled before.)

## 4. Worked examples

All lines are copied from `out/win-3.13.0-run1.txt` unless another file is named. Run 2 was identical on every interpreter except N01 on Ubuntu (17 reads instead of 16) ✅[^lab].

### 4.1 Sockets (N01 to N05)

```text
N01 server recv() calls for 1,000,000 bytes 16 total 1000000 max chunk 65536
N01 client got b'bye' then b'' (b'' = peer closed)
N01 fileno after with -1
N02 gettimeout 0.3 recv on silent peer ('builtins.TimeoutError: timed out',)
N02 settimeout(0) recv ('builtins.BlockingIOError: [WinError 10035] A non-blocking socket operation could not be completed immediately',)
N03 connect to closed port ('builtins.ConnectionRefusedError: [WinError 10061] No connection could be made because the target machine actively refused it',)
N04 framed messages received ['hello', '', 'worldworldworld']
N05 lines back b'ONE\n' b'TWO\n'
```

N04 sends each message as a 4-byte big-endian length followed by the bytes, and the reader loops `recv()` until it has exactly that many; the empty message survived ✅[^lab]. On Ubuntu the N02 and N03 texts are `[Errno 11] Resource temporarily unavailable` and `[Errno 111] Connection refused`, with the same exception classes ✅[^lab].

### 4.2 HTTP clients (N10 to N16)

```text
N10 status 200 type HTTPResponse ctype application/json body {'ok': True, 'ua': 'Python-urllib/3.13'}
N11 redirect followed: final url path /json status 200
N12 HTTPError code 404 is URLError True body b'{"error": "no such path"}' headers ctype application/json
N13 server saw {'method': 'POST', 'ctype': 'application/x-www-form-urlencoded', 'body': 'a=1'}
N14 timeout 0.5 s on a 1.5 s response ('builtins.TimeoutError: timed out',)
N15 refused port ('urllib.error.URLError: <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it>',)
N16 http.client 404: no exception, status 404 Not Found body b'{"error": "no such path"}'
```

So the same opener raised three different exception types: `HTTPError` (a `URLError`) for the 404, `URLError` for the refused connection, and a plain `TimeoutError` for the slow answer ✅[^lab]. Catch `TimeoutError` (or `OSError`) as well as `URLError`.

### 4.3 TLS clients (N20 to N30)

The test chain: `ca.pem` with `keyUsage` (Certificate Sign, CRL Sign) signs `aki.pem` and `noaki.pem` (a leaf with no key identifiers); `ca-noku.pem`, made with OpenSSL `req` defaults, has no `keyUsage` and signs `noku-leaf.pem` (`out/certs-extensions-run1.txt`) ✅[^lab].

| Probe | 3.12.7 Windows | 3.13.0 Windows | 3.12.3 Ubuntu |
|---|---|---|---|
| N20 `minimum_version` | `TLSv1_2` ✅[^lab] | `TLSv1_2` ✅[^lab] | `MINIMUM_SUPPORTED` ✅[^lab] |
| N20 strict and partial-chain flags | off, off ✅[^lab] | on, on ✅[^lab] | off, off ✅[^lab] |
| N21 default trust store, test leaf | `SSLCertVerificationError` 20 `unable to get local issuer certificate` ✅[^lab] | same ✅[^lab] | same ✅[^lab] |
| N22 `cafile=ca.pem`, `server_hostname="localhost"` | ok, `TLSv1.3` ✅[^lab] | ok, `TLSv1.3` ✅[^lab] | ok, `TLSv1.3` ✅[^lab] |
| N23 wrong `server_hostname` | 62 `Hostname mismatch, certificate is not valid for 'wrong.invalid'.` ✅[^lab] | same ✅[^lab] | same ✅[^lab] |
| N24 no `server_hostname` | `ValueError: check_hostname requires server_hostname` ✅[^lab] | same ✅[^lab] | same ✅[^lab] |
| N25 leaf without Authority Key Identifier | ok ✅[^lab] | 85 `Missing Authority Key Identifier` ✅[^lab] | ok ✅[^lab] |
| N26 same, strict flag cleared | ok ✅[^lab] | ok ✅[^lab] | ok ✅[^lab] |
| N28 `urlopen("https://localhost:<port>/")`, default context | `URLError` with `CERTIFICATE_VERIFY_FAILED` ✅[^lab] | same ✅[^lab] | same ✅[^lab] |
| N29 CA without `keyUsage` | ok ✅[^lab] | 92 `CA cert does not include key usage extension` ✅[^lab] | ok ✅[^lab] |
| N30 same, strict flag cleared | ok ✅[^lab] | ok ✅[^lab] | ok ✅[^lab] |

Reading: a home-made test CA from `openssl req -x509` with default options worked on 3.12 and failed on 3.13 because 3.13 turns on strict checking ✅[^lab] ✅[^wn313]. Adding `keyUsage=critical,keyCertSign,cRLSign` to the CA and key identifiers to the leaf made it pass with the default flags ✅[^lab]. The Ubuntu `MINIMUM_SUPPORTED` reading leaves the floor to OpenSSL's security level, not to a protocol setting: on Ubuntu's 3.12.3 with OpenSSL 3.0.13 the default context reported `security_level` 2; against a server limited to TLS 1.1 its handshake failed with `TLSV1_ALERT_PROTOCOL_VERSION`; lowering only the client's security level to 0 (`set_ciphers("DEFAULT:@SECLEVEL=0")`) let it connect over TLS 1.1, and lowering only `minimum_version` to `TLSv1` did not; a TLS 1.2 server worked with the default context ✅[^t200-x5]. So the effective floor there is TLS 1.2. `/etc/ssl/openssl.cnf` has no `MinProtocol`, `CipherString`, `SECLEVEL` or `system_default` line and `OPENSSL_CONF` is unset, and Ubuntu's OpenSSL changelog records, in its older `3.0.5-2ubuntu1` and `3.0.7-1ubuntu1` entries, security level 2 as the compiled-in default, with level 2 changed to prohibit TLS versions below 1.2 ✅[^t200-x5]. (Corrected on 2026-12-04, T-200: this read "probably leaves the floor to the system OpenSSL configuration", marked unverified, "analysis, ours; Ubuntu's OpenSSL settings were not inspected"; the floor comes from the security level built into Ubuntu's OpenSSL, not from its configuration file.)

### 4.4 pickle (P00 to P09)

```text
P00 3.13.0 DEFAULT_PROTOCOL 4 HIGHEST_PROTOCOL 5
P01 protocol 0 bytes 109 head b'(dp0\nVid\np1\n' round trip equal True
P01 protocol 3 bytes 68 head b'\x80\x03}q\x00(X\x02\x00\x00\x00i' round trip equal True
P01 protocol 5 bytes 54 head b'\x80\x05\x95+\x00\x00\x00\x00\x00\x00\x00}' round trip equal True
P01 dumps() with no protocol starts with b'\x80\x04'
P02 lambda ("builtins.AttributeError: Can't get local object '<lambda>.<locals>.<lambda>'",)
P02 nested class Outer.Inner ('ok', 'Outer.Inner')
P02 open file ("builtins.TypeError: cannot pickle 'BufferedReader' instances",)
P02 socket ("builtins.TypeError: cannot pickle 'socket' object",)
P02 function pickle text ["SHORT_BINUNICODE '__main__'", "SHORT_BINUNICODE 'top_level'", 'STACK_GLOBAL']
P03 shared list still one object True cycle preserved True
P04 __getstate__/__setstate__ db://x socket
P04 __reduce__ (<class '__main__.Temp'>, (21.5,)) 21.5
P05 >>> this line was printed by pickle.loads <<<
P05 restricted unpickler ("_pickle.UnpicklingError: global 'builtins.print' is forbidden",)
P06 copyreg reducer applied on load 40
P07 in-band size 1000013 out-of-band pickle size 4 buffers 1 round trip equal True
P07 loads without buffers ('_pickle.UnpicklingError: pickle stream refers to out-of-band data but no *buffers* argument was given',)
P09 object holding a socket ("builtins.TypeError: cannot pickle 'socket' object",)
```

- The function pickle holds only the module and the name (`'__main__'`, `'top_level'`), not the code ✅[^lab].
- P04's `Conn` drops its socket in `__getstate__()` and opens a new one in `__setstate__()` ✅[^lab].
- P05: `Payload.__reduce__()` returns `(print, (...))`; `pickletools.genops` shows `STACK_GLOBAL` for `builtins.print` then `REDUCE`, and `pickle.loads` printed the line. The restricted unpickler refused it and still loaded plain data ✅[^lab].
- P06: `copyreg.pickle(Legacy, ...)` registered a reducer that multiplied the value by 10, and the loaded object had `v == 40` ✅[^lab].
- P07: with `buffer_callback`, a 1,000,000-byte buffer left a 4-byte pickle ✅[^lab].
- On Ubuntu 3.12.3 the lambda error says `Can't pickle local object` instead of `Can't get local object` ✅[^lab]; the type, `AttributeError`, is the same.

## 5. Reference & invariants

- `recv()` returning `b""` means the peer closed; any other read size is not a message boundary ✅[^socket] ✅[^lab].
- `urlopen()` raises `HTTPError` for an error status it does not handle; `http.client` returned the same 404 as a response ✅[^urllib] ✅[^lab].
- `check_hostname` needs `server_hostname` ✅[^ssl] ✅[^lab].
- Default pickle protocol: 4 on 3.8 to 3.13, 5 from 3.14 ✅[^pickle] ✅[^lab].
- Never `pickle.loads()` data you do not trust ✅[^pickle].

## 6. Trade-offs, pitfalls & misconceptions

| Pitfall | What happens | Source |
|---|---|---|
| Treating one `recv()` as one message | 16 or 17 reads for one `sendall()` of 1,000,000 bytes, varying between runs | ✅[^lab] |
| Catching only `URLError` around `urlopen()` | A slow server raised a bare `TimeoutError` | ✅[^urllib] ✅[^lab] |
| A test CA from `openssl req -x509` defaults | Rejected on 3.13 (`CA cert does not include key usage extension`) | ✅[^lab] |
| Fixing it with `CERT_NONE` | Turns off all verification; clearing only `VERIFY_X509_STRICT` was enough in the lab, but fixing the certificate is better | ✅[^ssl] ✅[^lab] |
| Sharing pickles with older Pythons after 3.14 | Default protocol 5 is unreadable before 3.8; pass `protocol=4` if needed | ✅[^pickle] |
| Unpickling data from a network peer | Runs code named in the stream (P05) | ✅[^pickle] ✅[^lab] |
| Pickling an object that holds a socket or file | `TypeError: cannot pickle 'socket' object` (P09); drop it in `__getstate__()` | ✅[^lab] |
| Renaming or moving a pickled class or function | Loading needs the same module and name (pickled by name) | ✅[^pickle] |
| Reading the 3.15 entry "pickling private methods and nested classes" as "nested classes did not pickle before" | `Outer.Inner` pickled on 3.12 and 3.13 (P02); the change comes from gh-77188, titled "Objects referencing private-mangled names do not roundtrip properly under pickling" | ✅[^wn315] ✅[^lab] ✅[^gh77188] |

## Verification status
- Verified: 125 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/net-pickle-2026-12-04/` — `probe_net.py` (N00 to N30), `probe_pickle.py` (P00 to P09), `make_certs.sh`, `run.sh`, `wsl_run.sh`; two runs on 2026-12-04 01:38 local time on CPython 3.12.7 and 3.13.0 (pyenv-win, Windows 11 Pro 10.0.26300 x64, OpenSSL 3.0.15) and Ubuntu 24.04's 3.12.3 (WSL, OpenSSL 3.0.13), `-I`; loopback servers only; raw outputs in `out/`. Rank 1 (primary measurement). Backs: Summary, §2 to §6. [^lab]
- Lab: `research/linux/threads-and-futexes-2026-12-04/t200-rerun/run-all.out.txt` lines 199–326 — T-200 re-run of 2026-12-04 on WSL Ubuntu-24.04's `python3` 3.12.3 with OpenSSL 3.0.13 (`libssl3t64 3.0.13-0ubuntu3.15`, line 12), script `x5_tls_floor.py`: `openssl.cnf` lines (201–202), the OpenSSL changelog (271, 293–295), default-context settings (300–304), and handshakes on loopback against a TLS 1.1-only server (c1 312–313, c2 315–316, c3 320–321) and a TLS 1.2 server (c4 323–324). Rank 1 (primary measurement). Backs: §4.3. [^t200-x5]
- [`socket` — Low-level networking interface](https://docs.python.org/3/library/socket.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §1, §3.1, §5. [^socket]
- [`ssl` — TLS/SSL wrapper for socket objects](https://docs.python.org/3/library/ssl.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §1, §3.3, §5, §6. [^ssl]
- [`urllib.request` — Extensible library for opening URLs](https://docs.python.org/3/library/urllib.request.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §1, §3.2, §5, §6. [^urllib]
- [`pickle` — Python object serialization](https://docs.python.org/3/library/pickle.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §1, §3.4, §5, §6. [^pickle]
- [What's New In Python 3.13](https://docs.python.org/3/whatsnew/3.13.html) — Python Software Foundation, 2024, retrieved 2026-12-04. Rank 1. Backs: the strict verify flags in `create_default_context()`. [^wn313]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: default pickle protocol 5, exception notes on pickling errors, `URLopener` removed. [^wn314]
- [What's new in Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026, retrieved 2026-12-04. Rank 1. Backs: pickling private methods and nested classes. [^wn315]
- [Objects referencing private-mangled names do not roundtrip properly under pickling (gh-77188)](https://github.com/python/cpython/issues/77188) — CPython issue tracker, 2018, read 2026-12-04. Rank 6. Backs: §6, what the 3.15 pickle entry is about. [^gh77188]

## Related
- `python/standard-library/sockets-and-network-clients.md` — the typed concept doc on sockets, HTTP and TLS clients.
- `python/standard-library/pickle-serialization.md` — the typed concept doc on `pickle`.
- `python/standard-library/standard-library-tour.md` — the other standard modules, including `json`.
- `python/python-versions-and-support.md` — which Python versions are still supported.
