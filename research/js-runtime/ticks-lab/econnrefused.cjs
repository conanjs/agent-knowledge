const net = require('node:net');
const s = net.connect(9, '127.0.0.1');   // nothing listens on port 9; if something does, pick a closed port
setImmediate(() => console.log('immediate (check phase)'));
setTimeout(() => console.log('timeout 0 (timers phase)'), 0);
process.nextTick(() => console.log('nextTick'));
s.on('error', (e) => console.log('error event:', e.code));
