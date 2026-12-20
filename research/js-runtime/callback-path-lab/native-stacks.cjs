// Prints the native (C and C++) call stack of the main thread from inside several JavaScript callbacks,
// to show who called the callback. Uses process.report (a diagnostic report), no flags needed.
const net = require('node:net');
const fs = require('node:fs');

function stack(label) {
  const r = process.report.getReport();
  const frames = r.nativeStack.map((f) => f.symbol.replace(/ \[.*$/, '').replace(/\(.*$/, '').trim());
  // Keep libuv frames, Node's own C++ frames, and one marker for "V8 runs JavaScript".
  const keep = [];
  let v8Shown = false;
  for (const f of frames) {
    if (/^uv_|^uv__|^node::(?!.*report|.*Report)/.test(f) || f === 'main' || f === 'start') { keep.push(f); v8Shown = false; }
    else if (!v8Shown && /^v8::|^Builtins_|^_?Builtins/.test(f)) { keep.push('… V8 (running JavaScript) …'); v8Shown = true; }
  }
  // Drop the frames of process.report itself (top of the stack).
  while (keep.length && /TriggerNodeReport|GetReport|report::|… V8/.test(keep[0])) keep.shift();
  console.log(`--- ${label}: innermost first, thread ${r.header.threadId ?? 'main'}`);
  for (const f of keep) console.log('   ' + f);
}

function handles(label) {
  const hs = process.report.getReport().libuv;
  const by = {};
  for (const h of hs) { if (h.type === 'loop') continue; const k = `${h.type}${h.is_active ? ' (active)' : ''}`; by[k] = (by[k] || 0) + 1; }
  console.log(`--- libuv handles ${label}: ` + Object.entries(by).map(([k, v]) => `${v} × ${k}`).join(', '));
}

handles('at start of the script');
setTimeout(() => {
  stack('inside a setTimeout callback');
  setImmediate(() => {
    stack('inside a setImmediate callback');
    fs.readFile(__filename, () => {
      stack('inside an fs.readFile callback');
      const server = net.createServer((sock) => {
        sock.once('data', () => {
          stack("inside a socket 'data' callback");
          setImmediate(() => {});
          handles('with a setImmediate pending');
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
  // A Unix socket path that does not exist: connect() fails at once, libuv reports it later.
  net.connect('/tmp/no-such-socket-for-lab.sock').once('error', (e) => {
    stack(`inside 'error' of a Unix socket connect (${e.code})`);
    // A TCP port nobody listens on: on macOS the refusal arrives later, through poll.
    net.connect(9, '127.0.0.1').once('error', (e2) => stack(`inside 'error' of a TCP connect (${e2.code})`));
  });
}
