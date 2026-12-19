// E8: the how-to's example server (knowledge/web-apis/server-sent-events/serve-a-resumable-sse-stream.md).
// A bounded in-memory history stands in for a shared event log; one event is published every second.
import http from 'node:http';

const HISTORY_MAX = Number(process.env.HISTORY_MAX ?? 1000); // bounded: the oldest events fall off
const history = [];                // [{ id, data }]
const clients = new Set();
let nextId = 1;
const HEARTBEAT_MS = Number(process.env.HEARTBEAT_MS ?? 15000);

const frame = (e) => `id: ${e.id}\ndata: ${JSON.stringify(e.data)}\n\n`;

function publish(data) {
  const e = { id: nextId++, data };
  history.push(e);
  if (history.length > HISTORY_MAX) history.shift();
  for (const res of clients) {
    if (res.writableLength > 64 * 1024) { res.destroy(); continue; } // a client that stopped reading
    res.write(frame(e));
  }
}
setInterval(() => publish({ at: new Date().toISOString() }), 1000);

const server = http.createServer((req, res) => {
  if (req.url.split('?')[0] !== '/events') { res.writeHead(404); return res.end(); }
  const last = Number(req.headers['last-event-id'] ?? new URL(req.url, 'http://x').searchParams.get('last_event_id') ?? NaN);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
  });
  res.write(`retry: ${2000 + Math.floor(Math.random() * 3000)}\n: connected\n\n`); // sends the headers now
  if (Number.isFinite(last)) {
    const oldest = history[0]?.id ?? nextId;
    if (last + 1 < oldest) res.write('event: resync\ndata: {}\n\n');             // gap too old to replay
    else for (const e of history) if (e.id > last) res.write(frame(e));          // replay
  }
  clients.add(res);
  const heartbeat = setInterval(() => res.write(': hb\n\n'), HEARTBEAT_MS);
  req.on('close', () => { clearInterval(heartbeat); clients.delete(res); });
});
server.listen(8793, () => console.log('resumable SSE on 8793'));

const drain = () => {                    // close each stream at a random time within 10 s
  server.close();                        // stop accepting new streams
  for (const res of clients) setTimeout(() => res.end(), Math.random() * 10000);
  setTimeout(() => process.exit(0), 10500);
};
process.on('SIGTERM', drain);
process.on('SIGINT', drain);
