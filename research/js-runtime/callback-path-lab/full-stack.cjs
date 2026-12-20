// "Nested calls": the whole call stack of the main thread at the moment a socket 'data' listener runs,
// from the program's entry down to the listener: C (libuv), C++ (Node.js), then JavaScript frames.
const net = require('node:net');

function fullStack(label) {
  const r = process.report.getReport();
  const native = r.nativeStack.map((f) => f.symbol.replace(/ \[.*$/, '').replace(/\(.*$/, '').trim());
  // native frames are innermost first: drop the report's own frames and everything V8 ran above Node's last C++ frame
  const lastNode = native.findIndex((f) => /^node::(?!.*[Rr]eport)/.test(f) && !/GetReport|TriggerNodeReport|WriteReport/.test(f));
  const below = native.slice(lastNode).filter((f) => /^uv_|^uv__|^node::|^start$|^main$/.test(f)).reverse();
  // JavaScript frames from a fresh Error (the report's own list leaves out the outermost JavaScript frame)
  Error.stackTraceLimit = 50;
  const js = new Error('x').stack.split('\n').slice(1).map((l) => l.trim().replace(/^at /, '').replace(/\((?:node:)?(?:internal\/)?(?:.*[\\/])?([^\\/:]+):(\d+):\d+\)$/, '($1:$2)')).filter((l) => !/^fullStack/.test(l)).reverse();
  console.log(`--- ${label}: outermost first, thread id ${r.header.threadId ?? 0}`);
  let depth = 0;
  for (const f of below) console.log(`${' '.repeat(depth++)}${/^uv/.test(f) ? 'C   ' : f === 'start' ? 'OS  ' : 'C++ '} ${f}`);
  console.log(`${' '.repeat(depth++)}---- V8 enters JavaScript ----`);
  for (const f of js) console.log(`${' '.repeat(depth++)}JS   ${f}`);
}

const server = net.createServer((socket) => {
  socket.on('data', function myDataListener(chunk) {
    fullStack("inside my 'data' listener");
    socket.destroy(); server.close();
  });
});
server.listen(0, '127.0.0.1', () => { const c = net.connect(server.address().port, '127.0.0.1', () => c.write('hello')); c.on('close', () => {}); });
