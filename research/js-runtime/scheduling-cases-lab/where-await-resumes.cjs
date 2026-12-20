// Where does the code after `await` run? Prints the native stack (libuv and Node.js C++ frames, innermost first).
const fs = require('node:fs'); const net = require('node:net'); const http = require('node:http');
function stack(label) {
  const frames = process.report.getReport().nativeStack.map((f) => f.symbol.replace(/ \[.*$/, '').replace(/\(.*$/, '').trim());
  const keep = []; let v8run = false;
  for (const f of frames) {
    if (/report|Report/.test(f)) continue;
    if (/^uv_|^uv__|^node::|^start$/.test(f) || /Microtask|PerformCheckpoint/.test(f)) { keep.push(f); v8run = false; }
    else if (!v8run && /^v8::|^Builtins_/.test(f)) { keep.push('… V8 running JavaScript …'); v8run = true; }
  }
  while (keep.length && /^… V8/.test(keep[0])) keep.shift();
  console.log(`--- ${label}`); for (const f of keep) console.log('   ' + f);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

process.nextTick(() => stack('a process.nextTick callback queued by the main script (CommonJS)'));
(async () => {
  await null;
  stack('after `await null` in the main script');
  await sleep(5);
  stack('after `await` of a promise that a setTimeout callback resolves');
  await fs.promises.readFile(__filename);
  stack('after `await fs.promises.readFile()`');
  await new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      stack("inside an http 'request' handler");
      process.nextTick(() => stack("a process.nextTick callback queued by the 'request' handler"));
      res.end('ok'); server.close();
    });
    server.listen(0, '127.0.0.1', () => http.get({ port: server.address().port, host: '127.0.0.1', agent: false }, (r) => { r.resume(); r.on('end', resolve); }));
  });
})();
