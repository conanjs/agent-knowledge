# Lab 2 Client (ctypes + libssl.so.3): Performs a real TLS 1.2 mTLS handshake with
# validClient (CN=alice@example.com), then swaps to rogueClient (CN=admin@example.com)
# and triggers TLS 1.2 renegotiation (SSL_renegotiate + SSL_do_handshake).
import ctypes
import os
import socket
import sys
import time

cert_dir = sys.argv[1]
port = int(sys.argv[2])

ready_file = os.path.join(cert_dir, "ready")
for _ in range(100):
    if os.path.exists(ready_file):
        break
    time.sleep(0.05)

libssl = ctypes.CDLL("libssl.so.3")
libcrypto = ctypes.CDLL("libcrypto.so.3")

libssl.TLS_client_method.restype = ctypes.c_void_p
libssl.SSL_CTX_new.argtypes = [ctypes.c_void_p]
libssl.SSL_CTX_new.restype = ctypes.c_void_p
libssl.SSL_CTX_ctrl.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_long, ctypes.c_void_p]
libssl.SSL_CTX_ctrl.restype = ctypes.c_long
libssl.SSL_CTX_set_options.argtypes = [ctypes.c_void_p, ctypes.c_uint64]
libssl.SSL_CTX_set_options.restype = ctypes.c_uint64
libssl.SSL_new.argtypes = [ctypes.c_void_p]
libssl.SSL_new.restype = ctypes.c_void_p
libssl.SSL_set_fd.argtypes = [ctypes.c_void_p, ctypes.c_int]
libssl.SSL_set_fd.restype = ctypes.c_int
libssl.SSL_use_certificate_file.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
libssl.SSL_use_certificate_file.restype = ctypes.c_int
libssl.SSL_use_PrivateKey_file.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
libssl.SSL_use_PrivateKey_file.restype = ctypes.c_int
libssl.SSL_connect.argtypes = [ctypes.c_void_p]
libssl.SSL_connect.restype = ctypes.c_int
libssl.SSL_write.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
libssl.SSL_write.restype = ctypes.c_int
libssl.SSL_read.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
libssl.SSL_read.restype = ctypes.c_int
libssl.SSL_renegotiate.argtypes = [ctypes.c_void_p]
libssl.SSL_renegotiate.restype = ctypes.c_int
libssl.SSL_do_handshake.argtypes = [ctypes.c_void_p]
libssl.SSL_do_handshake.restype = ctypes.c_int
libssl.SSL_set_session.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
libssl.SSL_set_session.restype = ctypes.c_int
libssl.SSL_ctrl.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_long, ctypes.c_void_p]
libssl.SSL_ctrl.restype = ctypes.c_long
libssl.SSL_get_error.argtypes = [ctypes.c_void_p, ctypes.c_int]
libssl.SSL_get_error.restype = ctypes.c_int
libcrypto.ERR_get_error.restype = ctypes.c_ulong
libcrypto.ERR_error_string.argtypes = [ctypes.c_ulong, ctypes.c_char_p]
libcrypto.ERR_error_string.restype = ctypes.c_char_p

SSL_FILETYPE_PEM = 1
SSL_CTRL_SET_MIN_PROTO_VERSION = 123
SSL_CTRL_SET_MAX_PROTO_VERSION = 124
SSL_CTRL_SET_TLSEXT_HOSTNAME = 55
TLSEXT_NAMETYPE_host_name = 0
TLS1_2_VERSION = 0x0303
SSL_OP_NO_TICKET = 0x00004000

ctx = libssl.SSL_CTX_new(libssl.TLS_client_method())
assert ctx
libssl.SSL_CTX_ctrl(ctx, SSL_CTRL_SET_MIN_PROTO_VERSION, TLS1_2_VERSION, None)
libssl.SSL_CTX_ctrl(ctx, SSL_CTRL_SET_MAX_PROTO_VERSION, TLS1_2_VERSION, None)
libssl.SSL_CTX_set_options(ctx, SSL_OP_NO_TICKET)

sock = socket.create_connection(("127.0.0.1", port))
ssl = libssl.SSL_new(ctx)
assert ssl
libssl.SSL_set_fd(ssl, sock.fileno())
libssl.SSL_ctrl(ssl, SSL_CTRL_SET_TLSEXT_HOSTNAME, TLSEXT_NAMETYPE_host_name, ctypes.c_char_p(b"mtls.example"))

# 1. Load trusted client certificate (CN=alice@example.com)
assert libssl.SSL_use_certificate_file(ssl, os.path.join(cert_dir, "valid-client.crt").encode(), SSL_FILETYPE_PEM) == 1
assert libssl.SSL_use_PrivateKey_file(ssl, os.path.join(cert_dir, "valid-client.key").encode(), SSL_FILETYPE_PEM) == 1

ret = libssl.SSL_connect(ssl)
if ret != 1:
    err = libcrypto.ERR_get_error()
    raise RuntimeError(f"SSL_connect failed: {ret} / {libcrypto.ERR_error_string(err, None)}")

def roundtrip(msg: bytes) -> str:
    n = libssl.SSL_write(ssl, msg, len(msg))
    assert n == len(msg), f"SSL_write returned {n}"
    buf = ctypes.create_string_buffer(4096)
    r = libssl.SSL_read(ssl, buf, 4096)
    assert r > 0, f"SSL_read returned {r}"
    return buf.raw[:r].decode().strip()

print("[Client] Response 1:", roundtrip(b"REQ-1-BEFORE-RENEG\n"))

# 2. Swap to rogue untrusted certificate (CN=admin@example.com) and renegotiate (full handshake)
assert libssl.SSL_use_certificate_file(ssl, os.path.join(cert_dir, "rogue-client.crt").encode(), SSL_FILETYPE_PEM) == 1
assert libssl.SSL_use_PrivateKey_file(ssl, os.path.join(cert_dir, "rogue-client.key").encode(), SSL_FILETYPE_PEM) == 1
assert libssl.SSL_renegotiate(ssl) == 1
ret = libssl.SSL_do_handshake(ssl)
if ret != 1:
    err = libcrypto.ERR_get_error()
    raise RuntimeError(f"Renegotiate SSL_do_handshake failed: {ret} / {libcrypto.ERR_error_string(err, None)}")

print("[Client] Response 2:", roundtrip(b"REQ-2-AFTER-ROGUE-RENEG\n"))
sock.close()
