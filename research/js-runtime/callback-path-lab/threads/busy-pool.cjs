// The main thread is idle; six CPU-heavy jobs run on libuv's 4 pool threads.
console.log('pid', process.pid);
const crypto = require('node:crypto');
setTimeout(() => { for (let i = 0; i < 6; i++) crypto.pbkdf2('secret', 'salt', 12_000_000, 64, 'sha512', () => {}); }, 300);
