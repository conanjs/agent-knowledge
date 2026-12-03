// prepare.mjs: generates the download-server lab's payloads once (not a timing run).
//   data/payload.json     about 100 MB of JSON: an array of records (numbers, strings, a nested object, an array)
//   data/payload.json.gz  the same file gzip-compressed (level 6), served with Content-Encoding: gzip
// Run: docker run --rm --network none -v "$LAB":/lab -w /lab node:24.22.1-bookworm-slim node download-server/prepare.mjs
// data/ is git-ignored. The output is deterministic (fixed pseudo-random seed), so every pass serves the same bytes.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('./data/', import.meta.url));
fs.mkdirSync(DATA, { recursive: true });
const TARGET = Number(process.env.DLS_JSON_BYTES || 100_000_000);

let seed = 42;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const words = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega shipment parcel route depot invoice customer order status pending delivered returned'.split(' ');
const pick = () => words[Math.floor(rnd() * words.length)];

const parts = ['['];
let size = 1; let i = 0;
while (size < TARGET) {
  const rec = {
    id: i, user: `user-${i}`, email: `u${i}@example.test`, active: rnd() < 0.5,
    score: Math.round(rnd() * 1e6) / 1000, tags: [pick(), pick(), pick()],
    address: { street: `${Math.floor(rnd() * 9999)} ${pick()} street`, city: `city-${Math.floor(rnd() * 500)}`, zip: String(10000 + Math.floor(rnd() * 89999)) },
    note: Array.from({ length: 8 }, pick).join(' '),
  };
  const s = (i ? ',' : '') + JSON.stringify(rec);
  parts.push(s); size += s.length; i++;
}
parts.push(']');
const json = Buffer.from(parts.join(''), 'utf8');
fs.writeFileSync(DATA + 'payload.json', json);
const gz = zlib.gzipSync(json, { level: 6 });
fs.writeFileSync(DATA + 'payload.json.gz', gz);
console.log(JSON.stringify({ kind: 'prepare', records: i, jsonBytes: json.length, gzBytes: gz.length }));
