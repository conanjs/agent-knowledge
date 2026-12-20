Task for the Windows machine (from V's macOS session, V allowed Windows-only tasks): run 5 small Node.js scripts about libuv on Windows, save the raw output, open a pull request, do not merge.

Context: a knowledge-base doc about how libuv inside Node.js talks to the kernel (epoll on Linux, kqueue on macOS, I/O completion ports on Windows) is being written on macOS. Its Windows part is from reading source only. These runs turn some of it into measurements. This session cannot receive your reply, so decide details yourself and put everything into the pull request.

Rules
- Repository: conanjs/agent-knowledge. Cut a new branch `kb/callback-path-lab-windows` from `origin/main`.
- Use Node.js v24.22.1 (check `node -v`; if another version is active, switch to 24.22.1 and say how in the README).
- Create the folder `research/js-runtime/callback-path-lab/windows/` and put the 5 script files below into it, with exactly the content given (do not "fix" them; if one fails on Windows, keep the error output, that is a result too).
- Add only files in that folder. Change nothing under `knowledge/` and no existing file.
- Run each command once from that folder (Git Bash syntax below), in this order.
- Write `research/js-runtime/callback-path-lab/windows/README.md` with: `node -v`, `node -p "process.versions.uv"`, the output of `ver`, CPU and `process.arch`, the date, the exact commands, each exit code, and one line per output file. Raw output only, no interpretation.
- Run `pnpm run verify-before-commit` from the repo root and say the result in the pull request.
- Commit, push the branch, open a pull request against `main` titled "research(js-runtime): callback-path lab run on Windows". Do NOT merge it.

Commands
```bash
node win-handles.cjs      > win-handles-output.txt 2>&1
node win-raw-stacks.cjs   > win-raw-stacks-output.txt 2>&1
node big-write.cjs        > big-write-output.txt 2>&1
node race-write.cjs 30    > race-write-output.txt 2>&1
node race-write.cjs 100 4096,6144,8192 > race-write-mid-sizes-output.txt 2>&1
```
(`big-write.cjs` uses TCP port 47003 on 127.0.0.1; if it is taken, run `node big-write.cjs both <free port>` and note it.)

===== file: win-handles.cjs =====
```js
// What socket._handle.fd is on this system, and what the diagnostic report says about the same handles.
const net = require('node:net');
console.log(`node ${process.version}, libuv ${process.versions.uv}, ${process.platform}/${process.arch}`);
const count = () => {
  const by = {};
  for (const h of process.report.getReport().libuv) { if (h.type === 'loop') continue; const k = `${h.type}${h.is_active ? ' (active)' : ''}`; by[k] = (by[k] || 0) + 1; }
  return Object.entries(by).map(([k, v]) => `${v} x ${k}`).join(', ');
};
console.log('libuv handles at start:', count());
const server = net.createServer((sock) => {
  console.log('accepted socket._handle.fd =', sock._handle.fd);
  const tcp = process.report.getReport().libuv.filter((h) => h.type === 'tcp');
  console.log('tcp handles in process.report:', JSON.stringify(tcp, null, 1));
  console.log('process.stdin.fd =', process.stdin.fd, ' process.stdout.fd =', process.stdout.fd,
    ' process.stdout._handle.fd =', process.stdout._handle ? process.stdout._handle.fd : '(no _handle)');
  sock.end();
  server.close();
});
server.listen(0, '127.0.0.1', () => {
  console.log('server._handle.fd =', server._handle.fd);
  const c = net.connect(server.address().port, '127.0.0.1', () => console.log('client socket._handle.fd =', c._handle.fd));
  c.resume();
});
```

===== file: win-raw-stacks.cjs =====
```js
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
```

===== file: stack.cjs =====
```js
// Shared helpers for the uv-write lab.
//   mark(text)   writes one line to stderr with a single write(2, ...) system call. strace shows that call,
//                and stacks.gdb (one folder up) prints the native stack at it.
//   frames()     the libuv and Node.js C++ frames of the current native stack, innermost first, read from
//                process.report (the same filter as ../../callback-path-lab/native-stacks.cjs).
//                Works on macOS. On Linux process.report returns only 3 frames, so the list is empty there.
//   phase(list)  which libuv phase called a write callback, judged from the frames.
const fs = require('node:fs');

const mark = (s) => fs.writeSync(2, `MARK ${s}\n`);

function frames() {
  // NO_NATIVE_REPORT=1 skips process.report: on Linux it gives no useful stack and it reads many files,
  // which fills the strace output.
  if (process.env.NO_NATIVE_REPORT) return [];
  const r = process.report.getReport();
  const all = r.nativeStack.map((f) => f.symbol.replace(/ \[.*$/, '').replace(/\(.*$/, '').trim());
  const keep = [];
  let v8Shown = false;
  for (const f of all) {
    if (/^uv_|^uv__|^node::(?!.*report|.*Report)/.test(f) || f === 'main' || f === 'start') { keep.push(f); v8Shown = false; }
    else if (!v8Shown && /^v8::|^Builtins_|^_?Builtins/.test(f)) { keep.push('… V8 (running JavaScript) …'); v8Shown = true; }
  }
  while (keep.length && /TriggerNodeReport|GetReport|report::|… V8/.test(keep[0])) keep.shift();
  return keep;
}

function phase(list) {
  if (list.length < 4) return 'unknown (process.report gave no native stack on this system)';
  if (!list.some((f) => /AfterUvWrite/.test(f))) return 'no libuv write callback in the stack (Node.js called the JavaScript callback itself)';
  if (list.some((f) => f === 'uv__io_poll')) return 'POLL: AfterUvWrite is under uv__io_poll';
  return 'PENDING QUEUE: AfterUvWrite is under uv_run with no uv__io_poll between';
}

function printStack(label) {
  const list = frames();
  mark(`${label}`);
  if (list.length) for (const f of list) console.error('   ' + f);
  console.error(`   => ${phase(list)}`);
  return list;
}

// Wraps handle.writeBuffer (the call from Node's JavaScript into C++ StreamBase::Write) to report what came back:
// a number means the write finished inside the call (uv_try_write took every byte, no libuv request exists);
// an object is the WriteWrap of a libuv write request (uv_write). handle.writeQueueSize is libuv's
// stream->write_queue_size: the bytes libuv still has to hand to the kernel.
function watchWrites(socket, onResult) {
  const h = socket._handle;
  const orig = h.writeBuffer;
  h.writeBuffer = function (req, data) {
    const ret = orig.call(this, req, data);
    onResult({ bytes: data.length, usedUvWrite: typeof ret !== 'number', queueAfter: this.writeQueueSize });
    return ret;
  };
}

module.exports = { mark, frames, phase, printStack, watchWrites };
```

===== file: big-write.cjs =====
```js
// Forces the uv_write path with a remainder: the server writes 64 MiB to a client that does not read for 500 ms.
// Usage:  node big-write.cjs            server and client in one process (default)
//         node big-write.cjs server     only the server (for strace: the client's reads stay out of the trace)
//         node big-write.cjs client     only the client
const net = require('node:net');
const { mark, printStack, watchWrites } = require('./stack.cjs');
const role = process.argv[2] || 'both';
const port = Number(process.argv[3] || 47003);
const SIZE = 64 * 1024 * 1024;
const HOLD_MS = 500;
const t0 = performance.now();
const ms = () => `${(performance.now() - t0).toFixed(1).padStart(7)} ms`;

function startServer() {
  const server = net.createServer((sock) => {
    watchWrites(sock, (r) => mark(`${ms()} server: handle.writeBuffer(${r.bytes} bytes) -> ${r.usedUvWrite
      ? 'a WriteWrap object: uv_write was called, a libuv write request exists'
      : 'a number: finished inside the call (uv_try_write took every byte), no libuv request'}; libuv write queue after the call: ${r.queueAfter} bytes`));
    // 1. A small write, for contrast.
    sock.write(Buffer.from('small'), () => {
      printStack(`${ms()} server: callback of the small write`);
      // 2. The big write.
      const big = Buffer.alloc(SIZE, 0x61);
      const ret = sock.write(big, () => {
        printStack(`${ms()} server: callback of the ${SIZE}-byte write`);
        sock.end();
        server.close();
      });
      mark(`${ms()} server: socket.write(${SIZE} bytes) returned ${ret}; bytes the kernel took so far: ${SIZE - sock._handle.writeQueueSize}`);
    });
  });
  server.listen(port, '127.0.0.1', () => { console.log('listening'); if (role === 'both') startClient(); });
}

function startClient() {
  const c = net.connect(port, '127.0.0.1');
  c.pause(); // do not start reading: the kernel's buffers fill up
  let got = 0;
  c.on('data', (d) => { got += d.length; });
  c.on('connect', () => {
    mark(`${ms()} client: connected, not reading for ${HOLD_MS} ms`);
    setTimeout(() => { mark(`${ms()} client: starts reading now`); c.resume(); }, HOLD_MS);
  });
  c.on('end', () => { mark(`${ms()} client: got ${got} bytes, server closed its side`); c.end(); });
}

if (role !== 'client') startServer(); else startClient();
```

===== file: race-write.cjs =====
```js
// Tries to catch, on a TCP socket, a write where uv_try_write takes only a part and the rest is then written
// inside uv_write() itself (so its callback comes from the pending queue). That needs the reader to free space
// between two system calls of the writer, so the reader runs in another process and reads all the time.
// For each size the script makes TRIES writes, one after the other, and counts how each one went:
//   A  finished in uv_try_write: handle.writeBuffer returned a number
//   B  uv_write with bytes left in libuv's queue after the call (waits for "writable")
//   C  uv_write and libuv's queue is 0 right after the call: the rest was written inside uv_write()
// Usage: node race-write.cjs [tries per size] [sizes in KiB, comma-separated]
const net = require('node:net');
const { fork } = require('node:child_process');
const { mark, frames, phase, watchWrites } = require('./stack.cjs');

if (process.argv[2] === 'reader') {
  const c = net.connect(Number(process.argv[3]), '127.0.0.1');
  c.on('data', () => {});
  c.on('end', () => c.end());
} else {
  const TRIES = Number(process.argv[2] || 30);
  const KB = 1024;
  const sizes = (process.argv[3] ? process.argv[3].split(',').map(Number)
    : [16, 64, 128, 192, 256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096, 6144, 8192, 16384]).map((k) => k * KB);
  const server = net.createServer((sock) => {
    let last = null;
    watchWrites(sock, (r) => { last = r; });
    const rows = [];
    let si = 0, ti = 0;
    const row = () => (rows[si] ||= { size: sizes[si], A: 0, B: 0, C: 0, phases: {} });
    function next() {
      if (ti === TRIES) { ti = 0; si++; }
      if (si === sizes.length) return finish();
      ti++;
      const buf = Buffer.alloc(sizes[si], 0x61);
      last = null;
      sock.write(buf, () => {
        const kind = !last.usedUvWrite ? 'A' : last.queueAfter > 0 ? 'B' : 'C';
        row()[kind]++;
        if (kind !== 'A') {
          const p = phase(frames()).split(':')[0];
          row().phases[`${kind} ${p}`] = (row().phases[`${kind} ${p}`] || 0) + 1;
          if (kind === 'C') mark(`a write of ${buf.length} bytes finished inside uv_write(); its callback is running now`);
        }
        setTimeout(next, 2); // let the reader empty the kernel's buffers before the next write
      });
    }
    function finish() {
      console.log(`size (KiB) | A try_write took all | B uv_write, bytes left | C uv_write, nothing left | phase of the callback (from the native stack)`);
      for (const r of rows) console.log(`${String(r.size / KB).padStart(10)} | ${String(r.A).padStart(20)} | ${String(r.B).padStart(22)} | ${String(r.C).padStart(24)} | ${JSON.stringify(r.phases)}`);
      sock.end(); server.close();
    }
    next();
  });
  server.listen(0, '127.0.0.1', () => fork(__filename, ['reader', String(server.address().port)]));
}
```

End of task. Thank you.