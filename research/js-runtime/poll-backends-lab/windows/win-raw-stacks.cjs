// Prints the native stack that process.report gives inside five callbacks, unfiltered (first 30 frames),
// to see which libuv and Node.js function names a Windows build can show.
const net = require('node:net');
const fs = require('node:fs');
function raw(label) {
  const st = process.report.getReport().nativeStack;
  console.log(`--- ${label}: ${st.length} frames, innermost first`);
  for (const f of st.slice(0, 30)) console.log(`   ${f.pc}  ${f.symbol}`);
}
setTimeout(() => {
  raw('inside a setTimeout callback');
  setImmediate(() => {
    raw('inside a setImmediate callback');
    fs.readFile(__filename, () => {
      raw('inside an fs.readFile callback');
      const server = net.createServer((sock) => {
        sock.once('data', () => {
          raw("inside a socket 'data' callback");
          sock.end(() => { raw('inside the socket.end() callback'); server.close(); });
        });
      });
      server.listen(0, '127.0.0.1', () => {
        const c = net.connect(server.address().port, '127.0.0.1', () => c.write('x'));
        c.resume();
      });
    });
  });
}, 5);
