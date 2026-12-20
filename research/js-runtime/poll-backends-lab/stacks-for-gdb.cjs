// The same callbacks as ../callback-path-lab/native-stacks.cjs, but instead of asking Node.js for the native
// stack (process.report prints only 3 frames on Linux arm64), each callback writes one MARK line with a single
// write(2, ...) system call. A debugger (gdb) stops the process at each such system call and prints the stack.
const net = require('node:net');
const fs = require('node:fs');
const stack = (label) => fs.writeSync(2, `MARK ${label}\n`);

setTimeout(() => {
  stack('inside a setTimeout callback');
  setImmediate(() => {
    stack('inside a setImmediate callback');
    fs.readFile(__filename, () => {
      stack('inside an fs.readFile callback');
      const server = net.createServer((sock) => {
        sock.once('data', () => {
          stack("inside a socket 'data' callback");
          sock.end(() => { stack('inside the socket.end() callback (shutdown finished)'); server.close(); errors(); });
        });
      });
      server.listen(0, '127.0.0.1', () => {
        const c = net.connect(server.address().port, '127.0.0.1', () => c.write('x'));
        c.resume();
      });
    });
  });
}, 5);

function errors() {
  net.connect('/tmp/no-such-socket-for-lab.sock').once('error', (e) => {
    stack(`inside 'error' of a Unix socket connect (${e.code})`);
    net.connect(9, '127.0.0.1').once('error', (e2) => stack(`inside 'error' of a TCP connect (${e2.code})`));
  });
}
