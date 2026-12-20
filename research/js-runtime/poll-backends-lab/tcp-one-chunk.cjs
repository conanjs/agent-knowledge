// A TCP server that receives one chunk and then closes. Run under strace (Linux) to see the system calls.
// Each MARK line is written with one write(2, ...) system call, so it shows up in the strace output
// and tells which part of the script the next system calls belong to.
const net = require('node:net');
const fs = require('node:fs');
const mark = (s) => fs.writeSync(2, `MARK ${s}\n`);
const port = Number(process.argv[2] || 47001);

function fds() {
  // Linux only: what each file descriptor of this process is, as the kernel names it.
  try {
    return fs.readdirSync('/proc/self/fd').map((n) => {
      try { return `${n}=${fs.readlinkSync('/proc/self/fd/' + n)}`; } catch { return `${n}=?`; }
    }).join(' ');
  } catch { return '(no /proc/self/fd on this system)'; }
}

mark(`start pid=${process.pid} node=${process.version} uv=${process.versions.uv} ${process.platform}/${process.arch}`);
const server = net.createServer((socket) => {
  mark(`'connection' callback: socket._handle.fd=${socket._handle.fd}`);
  socket.on('data', (chunk) => {
    mark(`'data' callback: ${chunk.length} bytes "${chunk}"`);
    mark(`fds: ${fds()}`);
    socket.end(() => { mark("socket.end() callback"); server.close(() => mark("server 'close' callback")); });
  });
});
mark('before listen()');
server.listen(port, '127.0.0.1', () => {
  mark(`'listening' callback: server._handle.fd=${server._handle.fd}`);
  // Tells the run script that the client may connect now.
  fs.writeSync(1, 'listening\n');
});
mark('after listen() returned (main script ends here; the loop starts)');
