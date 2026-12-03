"""T-157: how a TCP connection ends when the peer process exits, per close mode, without PostgreSQL.

usage: python close_modes.py [runs]            (runs each server mode x client mode)
       python close_modes.py --server <mode>   (internal: the child server process)

Server modes (the child process sends 24 bytes, then):
  exit      os._exit(1) with the socket still open: the kernel closes it, as for a PostgreSQL backend
  close     socket.close(), then os._exit(1)
  shutdown  socket.shutdown(SHUT_WR), then os._exit(1)
  linger0   SO_LINGER on with timeout 0, socket.close(), then os._exit(1): the documented abortive close
Client modes:
  active    recv() is already waiting when the data arrives
  late      no recv() until 300 ms after the server process has exited
Each line: what recv() returned, in order: bytes received, then EOF (FIN) or the reset error.
"""
import os
import platform
import socket
import struct
import subprocess
import sys
import time

PAYLOAD = b'E-FATAL-message-24bytes\n'


def server(mode):
    ls = socket.socket()
    ls.bind(('127.0.0.1', 0))
    ls.listen(1)
    print(ls.getsockname()[1], flush=True)
    conn, _ = ls.accept()
    conn.recv(1)  # the client's "go"; nothing stays unread in this socket's receive buffer
    conn.sendall(PAYLOAD)
    if mode == 'close':
        conn.close()
    elif mode == 'shutdown':
        conn.shutdown(socket.SHUT_WR)
    elif mode == 'linger0':
        conn.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack('ii', 1, 0))
        conn.close()
    os._exit(1)


def client(smode, cmode):
    p = subprocess.Popen([sys.executable, '-I', __file__, '--server', smode], stdout=subprocess.PIPE, text=True)
    port = int(p.stdout.readline())
    c = socket.create_connection(('127.0.0.1', port))
    c.sendall(b'g')
    if cmode == 'late':
        p.wait()
        time.sleep(0.3)
    got, end = b'', None
    while end is None:
        try:
            b = c.recv(4096)
            if b:
                got += b
            else:
                end = 'EOF'
        except ConnectionResetError as e:
            end = f'reset ({e.errno}, winerror={getattr(e, "winerror", None)})'
    p.wait()
    c.close()
    return f'{len(got)}B then {end}'


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--server':
        server(sys.argv[2])
    else:
        runs = int(sys.argv[1]) if len(sys.argv) > 1 else 5
        print(f'# {platform.platform()} | Python {platform.python_version()} | {time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}')
        for smode in ('exit', 'close', 'shutdown', 'linger0'):
            for cmode in ('active', 'late'):
                results = [client(smode, cmode) for _ in range(runs)]
                summary = {r: results.count(r) for r in dict.fromkeys(results)}
                print(f'server={smode:<8} client={cmode:<6} ' + '; '.join(f'{n}x {r}' for r, n in summary.items()))
