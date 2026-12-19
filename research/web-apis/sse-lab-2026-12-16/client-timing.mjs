// Prints, for one GET, the milliseconds since the request at which each raw chunk arrived, and its bytes.
// Usage: node client-timing.mjs <url> [accept-encoding]
import http from 'node:http';
const [url, enc] = process.argv.slice(2);
const t0 = Date.now();
const headers = { Accept: 'text/event-stream' };
if (enc) headers['Accept-Encoding'] = enc;
http.get(url, { headers }, (res) => {
  console.log(`+${Date.now() - t0}ms status ${res.statusCode} content-encoding=${res.headers['content-encoding'] ?? '-'} transfer-encoding=${res.headers['transfer-encoding'] ?? '-'}`);
  res.on('data', (c) => console.log(`+${Date.now() - t0}ms chunk ${c.length} bytes${enc ? '' : ' ' + JSON.stringify(c.toString())}`));
  res.on('end', () => console.log(`+${Date.now() - t0}ms end`));
  res.on('error', (e) => console.log(`+${Date.now() - t0}ms error ${e.message}`));
}).on('error', (e) => console.log(`+${Date.now() - t0}ms request error ${e.message}`));
