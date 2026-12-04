---
schema: knowledge-doc/v1
type: concept
topic: python/standard-library
status: draft
applies-to: ["CPython 3.12 and 3.13 (run on loopback: 3.12.7, 3.13.0, Ubuntu 3.12.3)", "CPython 3.14 and 3.15 (from the docs, not run)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [python/standard-library/network-clients-and-pickle-deep-dive.md]
tags: [python, socket, tcp, framing, timeouts, urllib, http-client, ssl, tls, certificates, verify-x509-strict]
ranked-sources: true
---

# Sockets and network clients in the standard library

## Summary
**TL;DR:** A TCP (Transmission Control Protocol) socket delivers a byte stream, so a reader must frame messages itself and treat `b""` as "the peer closed" ✅[^socket] ✅[^lab]. `urllib.request` turns HTTP error statuses into `HTTPError`, connection failures into `URLError`, and can let a read timeout through as a bare `TimeoutError` ✅[^urllib] ✅[^lab]. `ssl.create_default_context()` verifies the certificate and the host name, and from 3.13 also applies `VERIFY_X509_STRICT`, which rejects some home-made test certificates ✅[^ssl] ✅[^lab].
**Use this when:** you write a socket client or server, call an HTTP endpoint without third-party packages, choose timeouts and exception handlers, or see `CERTIFICATE_VERIFY_FAILED` after moving to 3.13.
**Not this doc:** the raw output of every probe and the interpreter differences → `python/standard-library/network-clients-and-pickle-deep-dive.md`; `asyncio` streams → `python/concurrency/asyncio-coroutines-and-tasks.md`; sending objects with `pickle` → `python/standard-library/pickle-serialization.md`.

## Problem
Network code passes a quick test and fails in use:
- A reader that assumes one `recv()` per message breaks when the data arrives in pieces: one `sendall()` of 1,000,000 bytes over loopback arrived in 16 reads, and in 17 in one Ubuntu run ✅[^lab].
- A client with no timeout can wait forever, because the module default timeout is `None` (blocking) ✅[^socket].
- `except URLError:` around `urlopen()` missed a slow server, which raised `TimeoutError` ✅[^lab].
- A test setup that worked on 3.12 failed on 3.13 with `CA cert does not include key usage extension` ✅[^lab].

## Mental model
**Analogy:** a socket is a phone line that carries a stream of sound, not letters. You agree on how to mark where a sentence ends (a length prefix or a newline), and silence means the other side hung up. TLS adds a check of the caller's ID card against issuers you trust and the name you expected.

**Artifact** (length-prefixed framing, as run in N04 ✅[^lab]):
```python
def send_msg(sock, data: bytes):
    sock.sendall(len(data).to_bytes(4, "big") + data)

def recv_exactly(sock, n: int) -> bytes:
    buf = bytearray()
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:                       # b"" = peer closed
            raise ConnectionError("peer closed mid-message")
        buf += chunk
    return bytes(buf)

def recv_msg(sock) -> bytes:
    return recv_exactly(sock, int.from_bytes(recv_exactly(sock, 4), "big"))
```

## How it works
1. **Stream reads.** `recv()` returns what has arrived, up to the size asked; an empty result means the client disconnected ✅[^socket]. `send()` may send only part of the data; `sendall()` sends it all or raises, and then the amount sent is unknown ✅[^socket].
2. **Opening and closing.** `socket.create_connection((host, port), timeout)` tries each resolved address in turn ✅[^socket]; `socket.create_server()` binds and listens, setting `SO_REUSEADDR` on POSIX ✅[^socket]. Leaving a `with` block closes the socket (its `fileno()` became `-1`) ✅[^socket] ✅[^lab]; `shutdown()` before `close()` ends the connection promptly ✅[^socket].
3. **Timeouts.** `settimeout(None)` blocks, `0` is non-blocking, a positive number raises a timeout ✅[^socket]. On a silent peer `recv()` raised `TimeoutError: timed out` after 0.3 s, and in non-blocking mode `BlockingIOError` ✅[^lab]. `socket.timeout` is an alias of `TimeoutError` since 3.10 ✅[^socket] ✅[^lab].
4. **Refused connections.** Connecting to a closed loopback port raised `ConnectionRefusedError`, a subclass of `ConnectionError` and `OSError` ✅[^lab].
5. **`urllib.request`.** `urlopen()` returns a response with `status`, `headers` and `url` ✅[^urllib]; a redirect from `/redirect` to `/json` was followed and `url` showed `/json` ✅[^lab]. Data in a `Request` makes it a `POST` ✅[^urllib], sent as `application/x-www-form-urlencoded` in the lab ✅[^lab]. The default `User-Agent` was `Python-urllib/3.13` on 3.13.0 ✅[^lab].
6. **`urllib` errors.** A 404 raised `HTTPError` (a `URLError`) whose `code`, `headers` and `read()` still give the response ✅[^lab]; a refused port raised `URLError`; a response slower than the timeout raised `TimeoutError` ✅[^lab], in line with the docs' note that errors while reading a response are not wrapped in `URLError` ✅[^urllib].
7. **`http.client`.** The lower-level `HTTPConnection` returned the same 404 as an ordinary response with `status` 404 ✅[^lab].
8. **Proxies.** Openers read `<scheme>_proxy` environment variables; `ProxyHandler({})` turns that off ✅[^urllib].
9. **TLS.** `create_default_context()` requires a valid certificate and checks the host name; `wrap_socket()` then needs `server_hostname` ✅[^ssl]; without it the lab got `ValueError: check_hostname requires server_hostname` ✅[^lab]. Trust a private CA (certificate authority) with `create_default_context(cafile=...)` ✅[^ssl] ✅[^lab]; pass the context to `urllib` with `HTTPSHandler(context=ctx)` (or `urlopen(..., context=ctx)`) ✅[^urllib] ✅[^lab].
10. **3.13 strict verification.** From 3.13 the default context adds `VERIFY_X509_PARTIAL_CHAIN` and `VERIFY_X509_STRICT` ✅[^wn313] ✅[^lab]. Strict mode rejected a CA made with `openssl req -x509` defaults (no `keyUsage`) and a leaf without an Authority Key Identifier, both accepted by 3.12 ✅[^lab].

## Worked example
A client calls a local HTTPS service whose certificate comes from a private test CA, on 3.13.0 (N22 to N29 ✅[^lab]):

1. `urlopen("https://localhost:<port>/")` with the default context fails: `URLError` with `CERTIFICATE_VERIFY_FAILED ... unable to get local issuer certificate`, because the test CA is not in the system trust store.
2. `ctx = ssl.create_default_context(cafile="ca-noku.pem")`: the handshake now fails with `SSLCertVerificationError` 92, `CA cert does not include key usage extension`, because 3.13's strict flag checks the CA.
3. Clearing the flag (`ctx.verify_flags &= ~ssl.VERIFY_X509_STRICT`) makes the handshake succeed, but the better fix is the certificate: a CA with `keyUsage=critical,keyCertSign,cRLSign` signing a leaf with Subject and Authority Key Identifiers passed with the default flags, returning `b'HTTP/1.0 200 OK'` over `TLSv1.3`.
4. With the right CA but `server_hostname="wrong.invalid"`, verification fails with code 62, `Hostname mismatch`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Peer closes while you read | `recv()` returns `b""` | End of stream ✅[^socket] ✅[^lab] |
| Empty message with length framing | Delivered as `''` (N04) | The length prefix says 0 ✅[^lab] |
| Non-blocking `recv()` with nothing to read | `BlockingIOError`, `WinError 10035` on Windows, `Errno 11` on Ubuntu | Same class, OS-specific text ✅[^lab] |
| `urlopen()` and a 404 | `HTTPError`; the body is readable from the exception | `HTTPError` is raised for error codes ✅[^urllib] ✅[^lab] |
| `urlopen()` timeout while waiting for the response | `TimeoutError`, not `URLError` | Read errors are not wrapped ✅[^urllib] ✅[^lab] |
| Default context's `minimum_version` | `TLSv1_2` on Windows builds, `MINIMUM_SUPPORTED` on Ubuntu 3.12.3; on Ubuntu the effective floor is still TLS 1.2, set by OpenSSL's security level 2 | Build-specific ✅[^lab], although the docs say client contexts use TLS 1.2 as the minimum since 3.10 ✅[^ssl]; on Ubuntu a server limited to TLS 1.1 was refused until the client's security level was lowered to 0, while lowering `minimum_version` alone did not help ✅[^t200-x5]. (Updated on 2026-12-04, T-200: the cell ended "the effective floor on Ubuntu was not checked", marked unverified.) |
| 3.14 `URLopener`, `FancyURLopener` | Removed; use `urlopen()` and `build_opener()` (not run on 3.14) | ✅[^wn314] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `socket` with your own framing | Full control of the protocol | You handle partial reads, timeouts and closing ✅[^socket] |
| `urllib.request` | Standard library; redirects, proxies, HTTPS context | Three exception types to catch; the docs point to Requests for a higher-level interface ✅[^urllib] ✅[^lab] |
| `http.client` | Every status is a response; one connection you control | No redirect following: the docs' own example gets a `302 Found` back as the response, and the module has no code that reads `Location` ✅[^httpclient]. No proxy settings from the environment, but `set_tunnel()` runs the connection through an HTTP CONNECT proxy whose address you pass to the constructor ✅[^httpclient]. Corrected on 2026-12-04 (T-201): this read "No redirect or proxy handling", cited to the lab and marked unverified, "not run: only the 404 case"; the docs and source of 3.12.7 and 3.13.0 show the tunnel method, so "no proxy handling" was too strong |

## Takeaways
- Always set a timeout on client sockets and on `urlopen()`. [rule-candidate]
- Frame every message on a TCP stream (length prefix or delimiter) and loop on `recv()`. [rule-candidate]
- Around `urlopen()`, catch `HTTPError`, then `URLError`, then `TimeoutError`/`OSError`. [rule-candidate]
- Keep `check_hostname` on and pass `server_hostname`; fix a private CA's extensions instead of clearing `VERIFY_X509_STRICT`. [rule-candidate]

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/net-pickle-2026-12-04/` — `probe_net.py` N00 to N30 and `make_certs.sh`, two runs on 2026-12-04 on CPython 3.12.7 and 3.13.0 (Windows 11 x64, OpenSSL 3.0.15) and Ubuntu 24.04's 3.12.3 (WSL, OpenSSL 3.0.13), `-I`, loopback servers only; raw outputs in `out/`. Rank 1 (primary measurement). Backs: Summary, Problem, Mental model, How it works, Worked example, Edge cases, Trade-offs. [^lab]
- Lab: `research/linux/threads-and-futexes-2026-12-04/t200-rerun/run-all.out.txt` lines 299–326 — T-200 re-run of 2026-12-04 on WSL Ubuntu-24.04's `python3` 3.12.3 with OpenSSL 3.0.13, script `x5_tls_floor.py`: default context `security_level` 2 (line 302); handshakes against a TLS 1.1-only server with the default context (312–313), with only the security level lowered to 0 (315–316), with only `minimum_version` lowered (320–321), and against a TLS 1.2 server (323–324). Rank 1 (primary measurement). Backs: Edge cases. [^t200-x5]
- [`socket` — Low-level networking interface](https://docs.python.org/3/library/socket.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: stream reads, `send`/`sendall`, helpers, timeouts, closing. [^socket]
- [`ssl` — TLS/SSL wrapper for socket objects](https://docs.python.org/3/library/ssl.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: default context, `server_hostname`, verify flags. [^ssl]
- [`urllib.request` — Extensible library for opening URLs](https://docs.python.org/3/library/urllib.request.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: `urlopen` return value and errors, POST, proxies, `context`. [^urllib]
- [`http.client` — HTTP protocol client (Doc/library/http.client.rst at v3.13.0)](https://github.com/python/cpython/blob/v3.13.0/Doc/library/http.client.rst) — Python Software Foundation, 2024, read 2026-12-04; identical at v3.12.7, and the 3.15.2 page on docs.python.org still documents `set_tunnel`. Rank 1. Backs: Trade-offs: `set_tunnel` for HTTP CONNECT through a proxy (lines 350–357, 369–376), the `302 Found` example returned as a response (lines 612–624); `Lib/http/client.py` at the same tags has no `Location`, redirect-status or environment-proxy code (search recorded in the excerpt). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/python-2-http-client.txt`. [^httpclient]
- [What's New In Python 3.13](https://docs.python.org/3/whatsnew/3.13.html) — Python Software Foundation, 2024, retrieved 2026-12-04. Rank 1. Backs: strict verify flags. [^wn313]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: `URLopener` removed. [^wn314]
- `python/standard-library/network-clients-and-pickle-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a source of facts).

## Related
- `python/standard-library/network-clients-and-pickle-deep-dive.md` — every probe with its raw output and the interpreter differences.
- `python/standard-library/pickle-serialization.md` — serializing objects sent over these connections.
- `python/concurrency/asyncio-coroutines-and-tasks.md` — the `asyncio` side of network I/O.
