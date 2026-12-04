#!/usr/bin/env python3
"""T-200 X5: the effective TLS floor of ssl.create_default_context() on this Python.

Prints the default context's settings, then runs TLS handshakes on 127.0.0.1 between a server
this script starts and a client context. The certificate is a throwaway self-signed `localhost`
certificate made with the system `openssl` in a temporary directory and deleted at the end.

  c1  server limited to TLS 1.1 with @SECLEVEL=0; client = default context
  c2  same server; client = default context with only the security level lowered (@SECLEVEL=0)
  c3  same server; client = default context with only minimum_version lowered to TLSv1
  c4  control: server limited to TLS 1.2 (default ciphers); client = default context
"""
import os, shutil, socket, ssl, subprocess, sys, tempfile, threading


def show(label, value):
    print(f"{label}: {value}", flush=True)


def err(e):
    return f"{type(e).__module__}.{type(e).__name__}: {e}"


show("X5 ssl.OPENSSL_VERSION", ssl.OPENSSL_VERSION)
ctx = ssl.create_default_context()
show("X5 default context minimum_version", repr(ctx.minimum_version))
show("X5 default context maximum_version", repr(ctx.maximum_version))
show("X5 default context security_level", ctx.security_level)
show("X5 default context OP_NO_TLSv1, OP_NO_TLSv1_1 set",
     (bool(ctx.options & ssl.OP_NO_TLSv1), bool(ctx.options & ssl.OP_NO_TLSv1_1)))
show("X5 SSLContext(PROTOCOL_TLS_CLIENT) minimum_version",
     repr(ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT).minimum_version))

tmp = tempfile.mkdtemp(prefix="t200-x5-")
cert, key = os.path.join(tmp, "cert.pem"), os.path.join(tmp, "key.pem")
cmd = ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert,
       "-days", "1", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"]
p = subprocess.run(cmd, capture_output=True, text=True)
show("X5 cert command", " ".join(c if c not in (key, cert) else os.path.basename(c) for c in cmd))
show("X5 cert command exit", p.returncode)


def server_ctx(version, seclevel0):
    s = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    if seclevel0:
        s.set_ciphers("DEFAULT:@SECLEVEL=0")
    s.minimum_version = version
    s.maximum_version = version
    s.load_cert_chain(cert, key)
    return s


def handshake(tag, sctx, cctx):
    lsock = socket.create_server(("127.0.0.1", 0))
    port = lsock.getsockname()[1]
    out = {}

    def serve():
        lsock.settimeout(5)
        try:
            conn, _ = lsock.accept()
            with sctx.wrap_socket(conn, server_side=True) as s:
                out["server"] = f"ok {s.version()}"
        except Exception as e:  # noqa: BLE001  (record whatever the server got)
            out["server"] = err(e)
        finally:
            lsock.close()

    th = threading.Thread(target=serve)
    th.start()
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=5) as raw:
            with cctx.wrap_socket(raw, server_hostname="localhost") as s:
                client = f"ok {s.version()}"
    except Exception as e:  # noqa: BLE001
        client = err(e)
    th.join(10)
    show(f"X5 {tag} client", client)
    show(f"X5 {tag} server", out.get("server"))


def client_default():
    return ssl.create_default_context(cafile=cert)


s11 = server_ctx(ssl.TLSVersion.TLSv1_1, True)
show("X5 c1 setup", "server TLSv1_1 only, @SECLEVEL=0; client create_default_context(cafile)")
handshake("c1", s11, client_default())

c2 = client_default()
c2.set_ciphers("DEFAULT:@SECLEVEL=0")
show("X5 c2 setup", f"same server; client default + set_ciphers('DEFAULT:@SECLEVEL=0'): "
                    f"security_level {c2.security_level}, minimum_version {c2.minimum_version!r}")
handshake("c2", s11, c2)

c3 = client_default()
c3.minimum_version = ssl.TLSVersion.TLSv1
show("X5 c3 setup", f"same server; client default + minimum_version=TLSv1: "
                    f"security_level {c3.security_level}, minimum_version {c3.minimum_version!r}")
handshake("c3", s11, c3)

show("X5 c4 setup", "server TLSv1_2 only, default ciphers; client create_default_context(cafile)")
handshake("c4", server_ctx(ssl.TLSVersion.TLSv1_2, False), client_default())

shutil.rmtree(tmp)
show("X5 temporary certificate directory removed", not os.path.exists(tmp))
