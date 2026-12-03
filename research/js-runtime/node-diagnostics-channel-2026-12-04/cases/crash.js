// Holds a timer and a TCP server open, then throws.
const net = require('node:net');
const server = net.createServer().listen(0, '127.0.0.1');
setInterval(() => {}, 1000);
setTimeout(() => { throw new Error('lab uncaught exception'); }, 50);
