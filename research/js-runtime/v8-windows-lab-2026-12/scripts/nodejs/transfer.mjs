import { MessageChannel } from 'node:worker_threads';
import { Buffer } from 'node:buffer';
const { port1, port2 } = new MessageChannel();
const got = [];
port2.on('message', (m) => {
  got.push(m);
  if (got.length === 3) {
    console.log('received clone:', got[0].byteLength, '| received transfer:', got[1].byteLength,
      '| received 5-byte pooled Buffer: length', got[2].length, 'backing ArrayBuffer', got[2].buffer.byteLength);
    port1.close();
  }
});
const a = new ArrayBuffer(1 << 20);
port1.postMessage(a);
console.log('cloned 1 MiB ArrayBuffer, sender byteLength after post:', a.byteLength);
const b = new ArrayBuffer(1 << 20);
port1.postMessage(b, [b]);
console.log('transferred 1 MiB ArrayBuffer, sender byteLength after post:', b.byteLength);
const pooled = Buffer.from('hello');
port1.postMessage(pooled);
