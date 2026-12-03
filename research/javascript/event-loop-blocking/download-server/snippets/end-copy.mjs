// end-copy.mjs: what undici's fetch().arrayBuffer() does after the last byte (Node.js 24.22.1, undici 7.30.1):
// join the chunks once (Buffer.concat), then copy again (new Uint8Array(bytes).buffer). Trimmed from end-costs.mjs.
import { Buffer } from 'node:buffer';

const chunks = Array.from({ length: 4096 }, (_, i) => Buffer.alloc(65536, i & 255)); // 256 MiB in 64 KiB chunks
let t = performance.now();
const joined = Buffer.concat(chunks, 4096 * 65536);
const concatMs = performance.now() - t;
t = performance.now();
const ab = new Uint8Array(joined).buffer;
const copyMs = performance.now() - t;
console.log({ bytes: ab.byteLength, concatMs: Math.round(concatMs), copyMs: Math.round(copyMs) });
