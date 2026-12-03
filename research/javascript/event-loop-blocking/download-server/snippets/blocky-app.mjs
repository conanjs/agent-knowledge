// blocky-app.mjs: a test target for ping.mjs: answers /ping on port 8123 and busy-waits 200 ms once per second.
import http from 'node:http';
http.createServer((req, res) => res.end('ok')).listen(8123, '127.0.0.1');
setInterval(() => { const end = performance.now() + 200; while (performance.now() < end); }, 1000);
setTimeout(() => process.exit(0), 3500);
