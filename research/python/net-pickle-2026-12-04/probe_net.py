"""Socket, urllib/http.client and ssl client probes (tracker item T-86). Loopback only, no timing.

Run: python -I probe_net.py <cert-dir>
<cert-dir> holds the CAs and leaves made by make_certs.sh.
Each output line starts with a probe id so outputs from several interpreters can be diffed.
"""
import http.client
import http.server
import json
import os
import socket
import ssl
import sys
import threading
import time
import urllib.error
import urllib.request

CERTS = sys.argv[1]


def p(pid, *args):
    print(pid, *args, flush=True)


def outcome(fn):
    try:
        return ("ok", fn())
    except Exception as e:  # noqa: BLE001 - every outcome is reported
        return (f"{type(e).__module__}.{type(e).__qualname__}: {e}",)


p("N00", sys.version.split()[0], sys.platform, ssl.OPENSSL_VERSION)
p("N00", "socket.timeout is TimeoutError", socket.timeout is TimeoutError,
  "getdefaulttimeout", socket.getdefaulttimeout())

# N01 echo over loopback: create_server / create_connection, partial recv, b'' at close
srv = socket.create_server(("127.0.0.1", 0))
port = srv.getsockname()[1]
got = {}


def serve_once():
    conn, _ = srv.accept()
    with conn:
        chunks = []
        while True:
            b = conn.recv(65536)
            if not b:
                break
            chunks.append(len(b))
        got["chunks"] = chunks
        conn.sendall(b"bye")


t = threading.Thread(target=serve_once)
t.start()
with socket.create_connection(("127.0.0.1", port), timeout=5) as c:
    c.sendall(b"x" * 1_000_000)
    c.shutdown(socket.SHUT_WR)          # tell the server we are done sending
    reply = c.recv(100)
    tail = c.recv(100)
t.join()
p("N01", "server recv() calls for 1,000,000 bytes", len(got["chunks"]), "total", sum(got["chunks"]),
  "max chunk", max(got["chunks"]))
p("N01", "client got", reply, "then", tail, "(b'' = peer closed)")
p("N01", "fileno after with", c.fileno())
srv.close()

# N02 timeouts: a server that accepts but never answers
srv = socket.create_server(("127.0.0.1", 0))
port = srv.getsockname()[1]
with socket.create_connection(("127.0.0.1", port), timeout=0.3) as c:
    p("N02", "gettimeout", c.gettimeout(), "recv on silent peer", outcome(lambda: c.recv(1)))
    c.settimeout(0)
    p("N02", "settimeout(0) recv", outcome(lambda: c.recv(1)))
srv.close()

# N03 connection refused: a port that was bound and released
tmp = socket.create_server(("127.0.0.1", 0))
dead = tmp.getsockname()[1]
tmp.close()
p("N03", "connect to closed port", outcome(lambda: socket.create_connection(("127.0.0.1", dead), timeout=5)))
p("N03", "ConnectionRefusedError MRO", [k.__name__ for k in ConnectionRefusedError.__mro__])

# N04 length-prefixed framing over one stream
srv = socket.create_server(("127.0.0.1", 0))
port = srv.getsockname()[1]


def recv_exactly(sock, n):
    buf = bytearray()
    while len(buf) < n:
        b = sock.recv(n - len(buf))
        if not b:
            raise ConnectionError("peer closed mid-message")
        buf += b
    return bytes(buf)


msgs = []


def serve_frames():
    conn, _ = srv.accept()
    with conn:
        while True:
            try:
                n = int.from_bytes(recv_exactly(conn, 4), "big")
            except ConnectionError:
                return
            msgs.append(recv_exactly(conn, n).decode())


t = threading.Thread(target=serve_frames)
t.start()
with socket.create_connection(("127.0.0.1", port)) as c:
    for m in ("hello", "", "world" * 3):
        data = m.encode()
        c.sendall(len(data).to_bytes(4, "big") + data)
t.join()
srv.close()
p("N04", "framed messages received", msgs)

# N05 makefile line reading
srv = socket.create_server(("127.0.0.1", 0))
port = srv.getsockname()[1]


def serve_lines():
    conn, _ = srv.accept()
    with conn, conn.makefile("rwb") as f:
        for line in f:
            f.write(line.upper())
            f.flush()


t = threading.Thread(target=serve_lines)
t.start()
with socket.create_connection(("127.0.0.1", port)) as c, c.makefile("rwb") as f:
    f.write(b"one\ntwo\n")
    f.flush()
    p("N05", "lines back", f.readline(), f.readline())
    c.shutdown(socket.SHUT_WR)
t.join()
srv.close()


# N10 to N16: HTTP over loopback with http.server, urllib.request and http.client
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype="application/json", extra=()):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/json":
            self._send(200, json.dumps({"ok": True, "ua": self.headers["User-Agent"]}).encode())
        elif self.path == "/redirect":
            self._send(302, b"", extra=[("Location", "/json")])
        elif self.path == "/slow":
            time.sleep(1.5)
            try:
                self._send(200, b"late")
            except ConnectionError:
                pass  # the client gave up after its timeout
        else:
            self._send(404, b'{"error": "no such path"}')

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        self._send(200, json.dumps({"method": self.command, "ctype": self.headers["Content-Type"],
                                    "body": body.decode()}).encode())


httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
threading.Thread(target=httpd.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{httpd.server_address[1]}"
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # never use a proxy for loopback

with opener.open(base + "/json", timeout=5) as r:
    p("N10", "status", r.status, "type", type(r).__name__, "ctype", r.headers["Content-Type"],
      "body", json.loads(r.read()))
with opener.open(base + "/redirect", timeout=5) as r:
    p("N11", "redirect followed: final url path", r.url.removeprefix(base), "status", r.status)
try:
    opener.open(base + "/missing", timeout=5)
except urllib.error.HTTPError as e:
    p("N12", "HTTPError code", e.code, "is URLError", isinstance(e, urllib.error.URLError),
      "body", e.read(), "headers ctype", e.headers["Content-Type"])
    e.close()
req = urllib.request.Request(base + "/echo", data=b"a=1")
p("N13", "Request with data: get_method", req.get_method())
with opener.open(req, timeout=5) as r:
    p("N13", "server saw", json.loads(r.read()))
p("N14", "timeout 0.5 s on a 1.5 s response", outcome(lambda: opener.open(base + "/slow", timeout=0.5)))
p("N15", "refused port", outcome(lambda: opener.open(f"http://127.0.0.1:{dead}/", timeout=5)))
conn = http.client.HTTPConnection("127.0.0.1", httpd.server_address[1], timeout=5)
conn.request("GET", "/missing")
r = conn.getresponse()
p("N16", "http.client 404: no exception, status", r.status, r.reason, "body", r.read())
conn.close()
httpd.shutdown()


# N20 to N30: TLS client checks against loopback servers (leaf certificates signed by a test CA)
def tls_server(certname):
    sctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    sctx.load_cert_chain(os.path.join(CERTS, certname + ".pem"), os.path.join(CERTS, certname + ".key"))
    ls = socket.create_server(("127.0.0.1", 0))

    def loop():
        while True:
            try:
                raw, _ = ls.accept()
            except OSError:
                return
            try:
                with sctx.wrap_socket(raw, server_side=True) as s:
                    s.recv(1024)
                    s.sendall(b"HTTP/1.0 200 OK\r\nContent-Length: 4\r\n\r\npong")
            except (ssl.SSLError, OSError):
                pass

    threading.Thread(target=loop, daemon=True).start()
    return ls


def tls_client(ctx, port, hostname):
    with socket.create_connection(("127.0.0.1", port), timeout=5) as raw:
        with ctx.wrap_socket(raw, server_hostname=hostname) as s:
            s.sendall(b"ping")
            return s.recv(100).split(b"\r\n")[0], s.version()


def verr(fn):
    try:
        return ("ok", fn())
    except ssl.SSLCertVerificationError as e:
        return ("SSLCertVerificationError", e.verify_code, e.verify_message)
    except Exception as e:  # noqa: BLE001
        return (f"{type(e).__module__}.{type(e).__qualname__}: {e}",)


aki = tls_server("aki")
noaki = tls_server("noaki")
noku = tls_server("noku-leaf")
ap, np_ = aki.getsockname()[1], noaki.getsockname()[1]
CA = os.path.join(CERTS, "ca.pem")

ctx = ssl.create_default_context()
p("N20", "default context: verify_mode", ctx.verify_mode.name, "check_hostname", ctx.check_hostname,
  "minimum_version", ctx.minimum_version.name)
p("N20", "VERIFY_X509_STRICT set", bool(ctx.verify_flags & ssl.VERIFY_X509_STRICT),
  "VERIFY_X509_PARTIAL_CHAIN set", bool(ctx.verify_flags & ssl.VERIFY_X509_PARTIAL_CHAIN))
p("N21", "system trust store vs test CA leaf", verr(lambda: tls_client(ctx, ap, "localhost")))
trusted = ssl.create_default_context(cafile=CA)
p("N22", "cafile=test CA, server_hostname=localhost", verr(lambda: tls_client(trusted, ap, "localhost")))
p("N23", "cafile=test CA, wrong server_hostname", verr(lambda: tls_client(trusted, ap, "wrong.invalid")))
p("N24", "check_hostname without server_hostname", verr(lambda: tls_client(trusted, ap, None)))
p("N25", "leaf without Authority Key Identifier, default flags", verr(lambda: tls_client(trusted, np_, "localhost")))
relaxed = ssl.create_default_context(cafile=CA)
relaxed.verify_flags &= ~ssl.VERIFY_X509_STRICT
p("N26", "same leaf, VERIFY_X509_STRICT cleared", verr(lambda: tls_client(relaxed, np_, "localhost")))
https = lambda c: urllib.request.build_opener(urllib.request.ProxyHandler({}),  # noqa: E731
                                              urllib.request.HTTPSHandler(context=c))
p("N27", "urlopen https, context=trusted", verr(lambda: https(trusted).open(f"https://localhost:{ap}/", timeout=5).read()))
p("N28", "urlopen https, default context", verr(lambda: urllib.request.build_opener(urllib.request.ProxyHandler({}))
                                                 .open(f"https://localhost:{ap}/", timeout=5).read()))
CA_NOKU = os.path.join(CERTS, "ca-noku.pem")
noku_trusted = ssl.create_default_context(cafile=CA_NOKU)
p("N29", "CA without keyUsage, default flags", verr(lambda: tls_client(noku_trusted, noku.getsockname()[1], "localhost")))
noku_relaxed = ssl.create_default_context(cafile=CA_NOKU)
noku_relaxed.verify_flags &= ~ssl.VERIFY_X509_STRICT
p("N30", "same CA, VERIFY_X509_STRICT cleared", verr(lambda: tls_client(noku_relaxed, noku.getsockname()[1], "localhost")))
noku.close()
aki.close()
noaki.close()
