// ping.mjs <port> [ms]: run in ANOTHER process. Calls GET /ping on the app every 10 ms (one at a time) and prints how
// long a cheap request waited: the latency other users of the app see while it downloads.
import http from 'node:http';

const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
const ping = () => new Promise((ok, fail) => {
  http.get({ host: '127.0.0.1', port: process.argv[2], path: '/ping', agent }, (res) => { res.resume(); res.on('end', ok); })
    .on('error', fail);
});
const lat = []; const end = Date.now() + Number(process.argv[3] ?? 3000);
while (Date.now() < end) {
  const t = performance.now();
  try { await ping(); } catch { break; }
  const ms = performance.now() - t; lat.push(ms);
  if (ms < 10) await new Promise((r) => setTimeout(r, 10 - ms));
}
lat.sort((a, b) => a - b);
console.log({ n: lat.length, p50: +lat[lat.length >> 1].toFixed(1), max: +lat.at(-1).toFixed(1) });
agent.destroy();
