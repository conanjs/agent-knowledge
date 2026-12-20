// Shared helpers for the uv-write lab.
//   mark(text)   writes one line to stderr with a single write(2, ...) system call. strace shows that call,
//                and stacks.gdb (one folder up) prints the native stack at it.
//   frames()     the libuv and Node.js C++ frames of the current native stack, innermost first, read from
//                process.report (the same filter as ../../callback-path-lab/native-stacks.cjs).
//                Works on macOS. On Linux process.report returns only 3 frames, so the list is empty there.
//   phase(list)  which libuv phase called a write callback, judged from the frames.
const fs = require('node:fs');

const mark = (s) => fs.writeSync(2, `MARK ${s}\n`);

function frames() {
  // NO_NATIVE_REPORT=1 skips process.report: on Linux it gives no useful stack and it reads many files,
  // which fills the strace output.
  if (process.env.NO_NATIVE_REPORT) return [];
  const r = process.report.getReport();
  const all = r.nativeStack.map((f) => f.symbol.replace(/ \[.*$/, '').replace(/\(.*$/, '').trim());
  const keep = [];
  let v8Shown = false;
  for (const f of all) {
    if (/^uv_|^uv__|^node::(?!.*report|.*Report)/.test(f) || f === 'main' || f === 'start') { keep.push(f); v8Shown = false; }
    else if (!v8Shown && /^v8::|^Builtins_|^_?Builtins/.test(f)) { keep.push('… V8 (running JavaScript) …'); v8Shown = true; }
  }
  while (keep.length && /TriggerNodeReport|GetReport|report::|… V8/.test(keep[0])) keep.shift();
  return keep;
}

function phase(list) {
  if (list.length < 4) return 'unknown (process.report gave no native stack on this system)';
  if (!list.some((f) => /AfterUvWrite/.test(f))) return 'no libuv write callback in the stack (Node.js called the JavaScript callback itself)';
  if (list.some((f) => f === 'uv__io_poll')) return 'POLL: AfterUvWrite is under uv__io_poll';
  return 'PENDING QUEUE: AfterUvWrite is under uv_run with no uv__io_poll between';
}

function printStack(label) {
  const list = frames();
  mark(`${label}`);
  if (list.length) for (const f of list) console.error('   ' + f);
  console.error(`   => ${phase(list)}`);
  return list;
}

// Wraps handle.writeBuffer (the call from Node's JavaScript into C++ StreamBase::Write) to report what came back:
// a number means the write finished inside the call (uv_try_write took every byte, no libuv request exists);
// an object is the WriteWrap of a libuv write request (uv_write). handle.writeQueueSize is libuv's
// stream->write_queue_size: the bytes libuv still has to hand to the kernel.
function watchWrites(socket, onResult) {
  const h = socket._handle;
  const orig = h.writeBuffer;
  h.writeBuffer = function (req, data) {
    const ret = orig.call(this, req, data);
    onResult({ bytes: data.length, usedUvWrite: typeof ret !== 'number', queueAfter: this.writeQueueSize });
    return ret;
  };
}

module.exports = { mark, frames, phase, printStack, watchWrites };
