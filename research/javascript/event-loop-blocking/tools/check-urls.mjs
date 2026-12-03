// check-urls.mjs <file.md> …: KB-3 check for a few docs. GET each external URL (fragment removed), up to 4 tries with a
// growing pause on 429/5xx or a network error, one request at a time, 1.5 s apart for the same host. Prints one line per URL.
import fs from 'node:fs';
const urls = new Map();
for (const f of process.argv.slice(2)) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) {
  const u = m[1].split('#')[0]; if (!urls.has(u)) urls.set(u, f.split('/').pop());
}
const last = new Map(); let bad = 0;
for (const [u, f] of urls) {
  const host = new URL(u).host; let status = 'ERR', note = '';
  for (let i = 0; i < 4; i++) {
    const wait = (last.get(host) ?? 0) + 1500 + i * 4000 - Date.now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last.set(host, Date.now());
    try { const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'kb-link-check/1.0' } }); status = r.status; await r.body?.cancel(); }
    catch (e) { status = 'ERR'; note = e.cause?.code || e.name; }
    if (status !== 'ERR' && status !== 429 && status < 500) break;
  }
  if (status === 'ERR' || status >= 400) bad++;
  console.log(`${status}\t${f}\t${u}${note ? '\t' + note : ''}`);
}
console.log(`checked ${urls.size} URLs, ${bad} not OK`);
