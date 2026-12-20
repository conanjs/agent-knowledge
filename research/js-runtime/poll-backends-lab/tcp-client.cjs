// Connects, sends one chunk, waits for the server to close.
const net = require('node:net');
const port = Number(process.argv[2] || 47001);
const c = net.connect(port, '127.0.0.1', () => c.write('hello'));
c.resume();
c.on('close', () => console.log('client: closed'));
