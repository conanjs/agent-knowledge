// S3: what server.close() does with an in-flight request, an idle keep-alive connection and an open WebSocket.
import express from 'express';
import { createServer } from 'node:http';
import { createHub } from '../src/platform/ws/hub.ts';

const PORT = 56513;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const app = express();
app.get('/healthz', (_req, res) => void res.json({ ok: true }));
app.get('/slow', (_req, res) => void setTimeout(() => res.json({ done: true }), 300));
const server = createServer(app);
const hub = createHub({ maxBufferedBytes: 1 << 20 });
hub.attach(server, '/ws');
await new Promise<void>((r) => server.listen(PORT, '127.0.0.1', r));

const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`); // Node's built-in client
const received: string[] = [];
let closeCode: number | undefined;
ws.onmessage = (e) => received.push(String(e.data));
ws.onclose = (e) => (closeCode = e.code);
await new Promise((r) => (ws.onopen = r));
await fetch(`http://127.0.0.1:${PORT}/healthz`).then((r) => r.text()); // leaves an idle keep-alive connection

const t0 = performance.now();
const at = () => `${String(Math.round(performance.now() - t0)).padStart(4)} ms`;
const connections = () => new Promise<number>((r) => server.getConnections((_e, n) => r(n)));
console.log(`${at()}  before: connections=${await connections()} (1 WebSocket, 1 idle keep-alive)`);
const slow = fetch(`http://127.0.0.1:${PORT}/slow`).then(async (r) => console.log(`${at()}  in-flight GET /slow answered: ${r.status} ${await r.text()} (response header connection: ${r.headers.get('connection')})`));
await sleep(50);

let closed = false;
server.close(() => {
  closed = true;
  console.log(`${at()}  server.close() callback ran`);
});
console.log(`${at()}  server.close() called; connections=${await connections()}`);
await fetch(`http://127.0.0.1:${PORT}/healthz`).then(
  (r) => console.log(`${at()}  new request: ${r.status}`),
  (e) => console.log(`${at()}  new request: refused (${e.cause?.code ?? e.message})`),
);
await slow;
await sleep(300);
console.log(`${at()}  closed=${closed} connections=${await connections()}`);
hub.broadcast('still here');
await sleep(50);
console.log(`${at()}  broadcast after close(): the WebSocket client received ${received.length} message`);
server.closeIdleConnections();
await sleep(100);
console.log(`${at()}  after server.closeIdleConnections(): closed=${closed} connections=${await connections()}`);
server.closeAllConnections();
await sleep(100);
console.log(`${at()}  after server.closeAllConnections(): closed=${closed} connections=${await connections()} websocket readyState=${ws.readyState} (1 = OPEN)`);
await hub.shutdown();
await sleep(100);
console.log(`${at()}  after hub.shutdown(): closed=${closed} connections=${await connections()} websocket close code=${closeCode}`);
