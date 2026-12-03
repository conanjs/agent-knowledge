// otel-app.mjs: a Deno program with three known 200 ms blocks and some garbage, run with OTEL_DENO=true, to see which
// metrics Deno's built-in OpenTelemetry exports (does any of them show the blocks?). Lab script (area bun-deno).
import { busyWait } from '../lib/probe.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = Deno.serve({ hostname: '127.0.0.1', port: 8098, onListen: () => {} }, () => new Response('ok'));
for (let i = 0; i < 3; i++) {
  await sleep(500);
  busyWait(200);
  let junk = []; for (let j = 0; j < 200000; j++) junk.push({ j }); junk = null;
  await (await fetch('http://127.0.0.1:8098/')).text();
}
await sleep(1500);
await server.shutdown();
console.log(JSON.stringify({ case: 'otel-app', blocks: 3, blockMs: 200 }));
