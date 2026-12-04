import crypto from 'node:crypto';
import fs from 'node:fs';
import dns from 'node:dns';
let hashed = 0;
const seen = {};
for (let i = 0; i < 4; i++) {
  crypto.pbkdf2('pw', 'salt', 1_000_000, 64, 'sha512', () => { hashed++; });
}
fs.readFile(new URL(import.meta.url), () => { seen.readFile = hashed; });
dns.lookup('localhost', () => { seen.lookup = hashed; });
process.on('exit', () => {
  const size = process.env.UV_THREADPOOL_SIZE ?? 'unset (4)';
  console.log(`UV_THREADPOOL_SIZE=${size}: fs.readFile waited for a pbkdf2: ${seen.readFile > 0}; dns.lookup waited for a pbkdf2: ${seen.lookup > 0}`);
});
