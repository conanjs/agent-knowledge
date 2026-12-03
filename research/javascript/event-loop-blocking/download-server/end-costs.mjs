// end-costs.mjs: the one-off work some body readers do AFTER the last byte arrived, timed alone (no network), on the
// main thread of Node.js, Bun or Deno. Explains the long gap at the end of fetch().arrayBuffer() / text() / json().
//   concat-256m       Buffer.concat of 4,096 chunks of 64 KiB (what undici's readAllBytes does)
//   u8copy-256m       new Uint8Array(buffer).buffer of that result (undici's arrayBuffer() step)
//   decode-ascii      new TextDecoder().decode() of data/payload.json (100 MB of ASCII JSON)
//   decode-binary-64m TextDecoder decode of 64 MiB of random bytes (invalid UTF-8: replacement characters)
//   parse             JSON.parse of the decoded payload (388,132 records)
//   clone             structuredClone of the parsed array (serialize + deserialize: what postMessage costs in total)
// Each step runs once per process (memory stays under about 1 GB); the probe heartbeat runs meanwhile, so the gap it
// reports for each step is the step's blocking time as another callback would see it.
// Run: docker run … <image> <runtime> /lab/download-server/end-costs.mjs   (see ec.sh)
import { startHeartbeat, runtimeInfo, emit } from '../lib/probe.mjs';
import fs from 'node:fs';
import { Buffer } from 'node:buffer';

const LAB = globalThis.process?.env?.DLS_LAB || '/lab';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r2 = (x) => Math.round(x * 100) / 100;
const steps = [];
async function step(name, fn) {
  await sleep(50);
  const hb = startHeartbeat({ intervalMs: 1, longGapMs: 10 });
  await sleep(20);
  const t = performance.now(); const out = fn(); const ms = performance.now() - t;
  await new Promise((r) => setTimeout(r, 2)); // flush the open gap (see client.mjs)
  const s = hb.stop();
  steps.push({ step: name, ms: r2(ms), probeMaxGap: s.gapMax });
  return out;
}

let chunks = Array.from({ length: 4096 }, (_, i) => Buffer.alloc(65536, i & 255));
let joined = await step('concat-256m', () => Buffer.concat(chunks, 4096 * 65536));
chunks = null;
let ab = await step('u8copy-256m', () => new Uint8Array(joined).buffer);
joined = null; ab = null;
const jsonBytes = fs.readFileSync(`${LAB}/download-server/data/payload.json`);
let text = await step('decode-ascii', () => new TextDecoder().decode(jsonBytes));
let rnd = new Uint8Array(64 * 1024 * 1024);
for (let o = 0; o < rnd.length; o += 65536) crypto.getRandomValues(rnd.subarray(o, o + 65536));
let bin = await step('decode-binary-64m', () => new TextDecoder().decode(rnd));
rnd = null; bin = null;
let obj = await step('parse', () => JSON.parse(text));
text = null;
let copy = await step('clone', () => structuredClone(obj));
emit({ kind: 'end-costs', runtime: runtimeInfo(), records: obj.length, cloned: copy.length, steps });
obj = null; copy = null;
