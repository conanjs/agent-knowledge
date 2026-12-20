// One asynchronous file read, to see under strace -f which thread makes the open/read system calls
// and whether io_uring is used.
const fs = require('node:fs');
const mark = (s) => fs.writeSync(2, `MARK ${s}\n`);
mark(`start pid=${process.pid} UV_USE_IO_URING=${process.env.UV_USE_IO_URING ?? '(unset)'}`);
fs.writeFileSync('/tmp/pbl-read-file.txt', 'twelve bytes');
mark('before fs.readFile');
fs.readFile('/tmp/pbl-read-file.txt', 'utf8', (err, text) => {
  mark(`fs.readFile callback: ${err ? err.code : JSON.stringify(text)}`);
  mark('before fs.stat');
  fs.stat('/tmp/pbl-read-file.txt', (err2, st) => {
    mark(`fs.stat callback: ${err2 ? err2.code : 'size=' + st.size}`);
  });
});
mark('after fs.readFile returned');
