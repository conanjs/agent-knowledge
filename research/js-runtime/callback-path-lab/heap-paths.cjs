// "Stored links": while a callback waits, what keeps it alive? Takes a V8 heap snapshot and prints the shortest
// chain of references from the garbage collector's roots to each waiting callback.
const v8 = require('node:v8'); const net = require('node:net');

function snapshot() {
  return new Promise((resolve) => { const chunks = []; v8.getHeapSnapshot().on('data', (c) => chunks.push(c)).on('end', () => resolve(JSON.parse(Buffer.concat(chunks).toString()))); });
}
function analyse(snap, targets) {
  const m = snap.snapshot.meta; const NF = m.node_fields.length; const EF = m.edge_fields.length;
  const nType = m.node_fields.indexOf('type'), nName = m.node_fields.indexOf('name'), nEdges = m.node_fields.indexOf('edge_count');
  const eType = m.edge_fields.indexOf('type'), eName = m.edge_fields.indexOf('name_or_index'), eTo = m.edge_fields.indexOf('to_node');
  const nodeTypes = m.node_types[nType], edgeTypes = m.edge_types[eType];
  const { nodes, edges, strings } = snap; const count = nodes.length / NF;
  const firstEdge = new Uint32Array(count + 1); for (let i = 0, e = 0; i < count; i++) { firstEdge[i] = e; e += nodes[i * NF + nEdges]; firstEdge[i + 1] = e; }
  const name = (i) => strings[nodes[i * NF + nName]]; const type = (i) => nodeTypes[nodes[i * NF + nType]];
  const parent = new Int32Array(count).fill(-1); const viaEdge = new Int32Array(count).fill(-1); parent[0] = 0;
  const queue = [0];
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    for (let e = firstEdge[i]; e < firstEdge[i + 1]; e++) {
      const t = edgeTypes[edges[e * EF + eType]]; if (t === 'weak' || t === 'shortcut') continue;
      const to = edges[e * EF + eTo] / NF; if (parent[to] !== -1) continue;
      parent[to] = i; viaEdge[to] = e; queue.push(to);
    }
  }
  const edgeLabel = (e) => { const t = edgeTypes[edges[e * EF + eType]]; const n = edges[e * EF + eName]; return (t === 'element' || t === 'hidden') ? `[${n}]` : strings[n]; };
  const short = (s) => (s.length > 60 ? s.slice(0, 57) + '…' : s);
  for (const [label, fnName] of targets) {
    let target = -1; for (let i = 0; i < count; i++) if (type(i) === 'closure' && name(i) === fnName) { target = i; break; }
    console.log(`\n--- ${label}`);
    if (target === -1 || parent[target] === -1) { console.log(`   ${fnName}: ${target === -1 ? 'no such function in the heap' : 'NOT reachable from any root (garbage)'}`); continue; }
    const path = []; for (let i = target; i !== 0; i = parent[i]) path.push(i); path.reverse();
    let indent = '   ';
    for (const i of path) { console.log(`${indent}${viaEdge[i] >= 0 && parent[i] !== 0 ? '.' + short(String(edgeLabel(viaEdge[i]))) + ' → ' : ''}${short(name(i)) || '(unnamed)'}  [${type(i)}]`); indent += ' '; }
  }
}

setTimeout(function waitingTimerCallback() {}, 600000);
(async function asyncFunctionAtAwait() { await new Promise(() => {}); })();           // awaits a promise nobody can settle
(async function asyncFunctionAwaitingTimer() { await new Promise((resolveKeptByTimer) => setTimeout(resolveKeptByTimer, 600000)); })();
const server = net.createServer(function connectionListener(socket) {
  socket.on('data', function waitingDataListener() {});
  setImmediate(async () => {
    console.log('libuv tcp handles (C structs): ' + process.report.getReport().libuv.filter((h) => h.type === 'tcp').map((h) => `${h.address} fd ${h.fd}`).join(', '));
    analyse(await snapshot(), [
      ["a socket 'data' listener, connection open and idle", 'waitingDataListener'],
      ["the server's 'connection' listener", 'connectionListener'],
      ['a setTimeout callback, 10 minutes away', 'waitingTimerCallback'],
      ['an async function paused at `await` of a promise that a timer will resolve', 'asyncFunctionAwaitingTimer'],
      ['an async function paused at `await` of a promise nobody can settle', 'asyncFunctionAtAwait'],
    ]);
    process.exit(0);
  });
});
server.listen(0, '127.0.0.1', () => { const c = net.connect(server.address().port, '127.0.0.1'); c.on('error', () => {}); });
