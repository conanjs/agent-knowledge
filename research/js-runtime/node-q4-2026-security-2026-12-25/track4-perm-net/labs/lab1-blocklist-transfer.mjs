import net from 'node:net';
import { Worker } from 'node:worker_threads';

function probe(port) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port });
    let data = '';
    let connected = false;
    let errorCode = null;
    const timer = setTimeout(() => {
      sock.destroy();
      resolve({ connected, data, errorCode, timedOut: true });
    }, 1500);

    sock.on('connect', () => {
      connected = true;
    });
    sock.on('data', (chunk) => {
      data += chunk.toString('utf8');
    });
    sock.on('error', (err) => {
      errorCode = err.code;
    });
    sock.on('close', () => {
      clearTimeout(timer);
      resolve({ connected, data, errorCode, timedOut: false });
    });
  });
}

const blockList = new net.BlockList();
blockList.addAddress('127.0.0.1', 'ipv4');

let mainConnections = 0;
const server = net.createServer({ blockList }, (sock) => {
  mainConnections++;
  sock.end('REACHED_MAIN_HANDLER');
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

console.log(`node=${process.version} platform=${process.platform} arch=${process.arch}`);
console.log(`before_transfer.blockList.rules=${JSON.stringify(server.blockList?.rules)}`);

const beforeResult = await probe(port);
// Small settle window to confirm no delayed connection event fires on main thread.
await new Promise((r) => setTimeout(r, 100));
console.log(`before_transfer.mainConnections=${mainConnections}`);
console.log(`before_transfer.clientProbe=${JSON.stringify(beforeResult)}`);

const workerCode = `
const { parentPort } = require('node:worker_threads');
const net = require('node:net');

let workerConnections = 0;
let transferredServer = null;

parentPort.on('message', (msg) => {
  if (msg.type === 'server') {
    transferredServer = msg.server;
    const hasBlockList = transferredServer.blockList !== undefined;
    const isBlockList = net.BlockList.isBlockList(transferredServer.blockList);
    const rules = hasBlockList ? transferredServer.blockList.rules : null;

    transferredServer.on('connection', (sock) => {
      workerConnections++;
      sock.end('REACHED_WORKER_HANDLER');
    });

    const finalize = () => {
      parentPort.postMessage({
        type: 'ready',
        port: transferredServer.address()?.port,
        hasBlockList,
        isBlockList,
        rules,
      });
    };

    if (transferredServer.listening) {
      finalize();
    } else {
      transferredServer.once('listening', finalize);
    }
  } else if (msg.type === 'stats') {
    transferredServer.close(() => {
      parentPort.postMessage({ type: 'stats', workerConnections });
    });
  }
});
`;

const worker = new Worker(workerCode, { eval: true });

const readyMsg = await new Promise((resolve, reject) => {
  worker.once('error', reject);
  worker.on('message', (msg) => {
    if (msg.type === 'ready') resolve(msg);
  });
  worker.postMessage({ type: 'server', server }, [server]);
});

console.log(`after_transfer.workerHasBlockList=${readyMsg.hasBlockList}`);
console.log(`after_transfer.workerIsBlockList=${readyMsg.isBlockList}`);
console.log(`after_transfer.workerRules=${JSON.stringify(readyMsg.rules)}`);

const afterResult = await probe(readyMsg.port);
await new Promise((r) => setTimeout(r, 100));

const statsMsg = await new Promise((resolve) => {
  worker.on('message', (msg) => {
    if (msg.type === 'stats') resolve(msg);
  });
  worker.postMessage({ type: 'stats' });
});

await worker.terminate();

console.log(`after_transfer.workerConnections=${statsMsg.workerConnections}`);
console.log(`after_transfer.clientProbe=${JSON.stringify(afterResult)}`);
console.log(
  `verdict=${statsMsg.workerConnections > 0 ? 'VULNERABLE_BYPASS_BLOCKLIST_DROPPED' : 'PATCHED_BLOCKLIST_ENFORCED'}`
);
