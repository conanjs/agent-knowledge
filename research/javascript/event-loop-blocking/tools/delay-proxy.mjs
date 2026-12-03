#!/usr/bin/env node
// delay-proxy.mjs (tracker T-169): a user-level TCP proxy that adds a fixed one-way delay, for page downloads over a
// "delayed link" without root (no pf/dummynet, no netem on macOS).
//
//   node tools/delay-proxy.mjs <listenPort> <targetPort> <one-way delay ms>
//
// Listens on 127.0.0.1:<listenPort>; each accepted connection is forwarded to 127.0.0.1:<targetPort>. Every chunk read in
// either direction is held <delay> ms and then written on, in order, unchanged. Backpressure: the reading side is paused
// while the writing side's buffer is full ('drain' not yet seen) or while more than QUEUE_CAP bytes wait in the delay queue,
// so memory stays bounded. With delay 0 a chunk is written at once (the proxy's own cost, no timer).
// A half-close (FIN) is passed on after the chunks queued before it. stdout: one JSON line at start.
//
// What it does NOT model (a user-level proxy sees bytes, not packets): packet loss, the TCP handshake (the client's connect
// completes at once against the proxy), TCP congestion and receive windows over the delayed path (each leg is plain loopback),
// and bandwidth (set the server's own send rate for that).
import net from 'node:net';

const [listenPort, targetPort, delayArg] = process.argv.slice(2).map(Number);
if (!(listenPort > 0) || !(targetPort > 0) || !(delayArg >= 0)) {
  console.error('usage: node delay-proxy.mjs <listenPort> <targetPort> <one-way delay ms>'); process.exit(2);
}
const DELAY = delayArg;
const QUEUE_CAP = 32 * 1024 * 1024;   // bytes waiting in one direction's delay queue before the reader is paused

function pump(src, dst) {
  const q = [];   // [dueTime, chunk]
  let qBytes = 0; let waitingDrain = false; let srcEnded = false; let timer = null; let paused = false;
  const setPause = () => {
    const want = waitingDrain || qBytes > QUEUE_CAP;
    if (want && !paused) { src.pause(); paused = true; } else if (!want && paused) { src.resume(); paused = false; }
  };
  const flush = () => {
    timer = null;
    const now = performance.now();
    while (q.length && !waitingDrain && q[0][0] <= now) {
      const [, c] = q.shift(); qBytes -= c.length;
      if (dst.destroyed) return;
      if (!dst.write(c)) { waitingDrain = true; dst.once('drain', () => { waitingDrain = false; flush(); }); }
    }
    if (!q.length && srcEnded && !waitingDrain) { if (!dst.destroyed) dst.end(); }
    else if (q.length && !waitingDrain && !timer) timer = setTimeout(flush, Math.max(1, Math.ceil(q[0][0] - performance.now())));
    setPause();
  };
  src.on('data', (c) => {
    q.push([performance.now() + DELAY, c]); qBytes += c.length;
    if (DELAY === 0) flush(); else if (!timer && !waitingDrain) timer = setTimeout(flush, Math.max(1, Math.ceil(q[0][0] - performance.now())));
    setPause();
  });
  // the FIN travels after the bytes queued before it, so it is delayed like them
  src.on('end', () => { srcEnded = true; if (DELAY === 0) flush(); else setTimeout(flush, Math.max(1, Math.ceil(DELAY))); });
}

const server = net.createServer({ allowHalfOpen: true, noDelay: true }, (client) => {
  const up = net.connect({ port: targetPort, host: '127.0.0.1', allowHalfOpen: true, noDelay: true });
  const kill = () => { client.destroy(); up.destroy(); };
  client.on('error', kill); up.on('error', kill);
  client.on('close', () => { if (!up.destroyed && client.readableEnded === false) up.destroy(); });
  up.on('close', () => { if (!client.destroyed && up.readableEnded === false) client.destroy(); });
  pump(client, up); pump(up, client);
});
server.listen(listenPort, '127.0.0.1', () => {
  console.log(JSON.stringify({ kind: 'delay-proxy', listen: `127.0.0.1:${listenPort}`, target: `127.0.0.1:${targetPort}`,
    oneWayDelayMs: DELAY, queueCapBytes: QUEUE_CAP, node: process.version, pid: process.pid, startedAt: new Date().toISOString() }));
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
