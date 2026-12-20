// Three states of the loop, one after the other, to read the timeout that libuv passes to the kernel's
// poll call (epoll_pwait on Linux) from strace output.
//   case 1: only a 300 ms timer is pending          -> expect a timeout near 300
//   case 2: a setImmediate is pending (and a timer) -> expect 0
//   case 3: only a listening server, no timer       -> expect -1 (sleep until an event)
// For case 3 an outside process must connect to the port, or the process sleeps forever.
const net = require('node:net');
const fs = require('node:fs');
const mark = (s) => fs.writeSync(2, `MARK ${s}\n`);
const port = Number(process.argv[2] || 47002);

mark('case 1 begins: only a 300 ms timer pending');
setTimeout(() => {
  mark('case 1 ends: the 300 ms timer fired');
  mark('case 2 begins: a setImmediate pending, plus a new 300 ms timer');
  setImmediate(() => mark('case 2: the setImmediate callback ran'));
  setTimeout(() => {
    mark('case 2 ends: the second 300 ms timer fired');
    const server = net.createServer((s) => {
      mark("case 3 ends: 'connection' callback (an outside client connected)");
      s.destroy();
      server.close();
    });
    server.listen(port, '127.0.0.1', () => {
      mark('case 3 begins: only a listening server, no timer, no immediate');
      fs.writeSync(1, 'listening\n');
    });
  }, 300);
}, 300);
