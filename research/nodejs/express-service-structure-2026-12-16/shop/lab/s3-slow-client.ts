// S3: one WebSocket client that stops reading. HUB=naive (never drops) or HUB=bounded (1 MiB per client).
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { createHub } from '../src/platform/ws/hub.ts';

const PORT = 56513;
const bounded = process.env.HUB === 'bounded';
const hub = createHub({ maxBufferedBytes: bounded ? 1 << 20 : Infinity });
const server = createServer();
hub.attach(server, '/ws');
await new Promise<void>((r) => server.listen(PORT, '127.0.0.1', r));

// the slow client: a raw socket that completes the handshake and then never reads
const slow = connect(PORT, '127.0.0.1');
slow.write(`GET /ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
await new Promise((r) => slow.once('data', r));
slow.pause();
// a client that reads
const fast = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
let got = 0;
fast.onmessage = () => got++;
await new Promise((r) => (fast.onopen = r));
const slowSide = [...hub.clients].find((c) => c.bufferedAmount !== undefined && (c as any)._socket.remotePort === slow.localPort)!;

const message = 'x'.repeat(64 * 1024);
const N = 400;
const t0 = performance.now();
let longest = 0;
for (let i = 1; i <= N; i++) {
  const s = performance.now();
  hub.broadcast(message);
  longest = Math.max(longest, performance.now() - s);
  if (i % 100 === 0) console.log(`after ${i} broadcasts: queued for the slow client = ${(slowSide.bufferedAmount / 1048576).toFixed(1)} MiB, slow client state = ${['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'][slowSide.readyState]}`);
  await new Promise((r) => setImmediate(r));
}
const loopMs = performance.now() - t0;
await new Promise((r) => setTimeout(r, 300));
console.log(`hub=${bounded ? 'bounded (1 MiB)' : 'naive (no bound)'}: ${N} broadcasts of 64 KiB in ${loopMs.toFixed(0)} ms, longest single broadcast() ${longest.toFixed(1)} ms`);
console.log(`reading client received ${got} of ${N}; clients dropped = ${hub.stats.dropped}${hub.stats.dropped ? ` (at broadcast ${hub.stats.droppedAtBroadcast})` : ''}; process rss = ${(process.memoryUsage.rss() / 1048576).toFixed(0)} MiB`);
slow.destroy();
fast.close();
await hub.shutdown(200);
server.close();
