const net = require('net');
const port = Number(process.argv[2]);
const t0 = process.hrtime.bigint();
const ms = () => (Number(process.hrtime.bigint() - t0) / 1e6).toFixed(3);
const s = net.connect(port, '127.0.0.1', () => s.write('GET /lab/events HTTP/1.1\r\nHost: localhost\r\nAccept: text/event-stream\r\n\r\n'));
let n = 0;
s.on('data', (b) => console.log(`[${ms()} ms] TCP read #${++n} (${b.length} bytes): ${JSON.stringify(b.toString()).replace(/HTTP\/1\.1 200 OK.*?\\r\\n\\r\\n/, 'HTTP/1.1 200 OK…<headers>…\\r\\n\\r\\n')}`));
s.on('end', () => { console.log(`[${ms()} ms] end`); s.destroy(); });
