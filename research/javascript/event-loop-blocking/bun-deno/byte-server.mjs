// byte-server.mjs port=<n>: serves GET /bytes?n=<bytes> as application/octet-stream from one reused 1 MiB buffer.
// A separate process from the measured client, so its CPU (central processing unit) time does not show up there.
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno). Runs in Bun, Deno and Node.js (node:http).
import http from 'node:http';
const argv = globalThis.Deno ? Deno.args : process.argv.slice(2);
const args = Object.fromEntries(argv.map((a) => a.split('=')));
const chunk = new Uint8Array(1 << 20).fill(120);
http.createServer((req, res) => {
  const n = Number(new URL(req.url, 'http://x').searchParams.get('n') ?? 1 << 20);
  res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(n) });
  let left = n;
  const pump = () => {
    while (left > 0) { const k = Math.min(left, chunk.length); left -= k; if (!res.write(k === chunk.length ? chunk : chunk.subarray(0, k))) return res.once('drain', pump); }
    res.end();
  };
  pump();
}).listen(Number(args.port ?? 8099), '127.0.0.1', () => console.error(`byte-server listening on ${args.port ?? 8099}`));
