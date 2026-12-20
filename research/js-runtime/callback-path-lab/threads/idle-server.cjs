// An idle Node.js server: started the libuv thread pool once (one fs call), then waits.
require('node:fs').readFile(__filename, () => {});
require('node:net').createServer(() => {}).listen(0, '127.0.0.1', () => console.log('pid', process.pid));
