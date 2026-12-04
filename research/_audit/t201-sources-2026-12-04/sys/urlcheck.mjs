const urls = process.argv.slice(2);
for (const u of urls) {
  let st = 'ERR';
  for (const method of ['HEAD', 'GET']) {
    try { const r = await fetch(u, { method, redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 validate-knowledge' } }); st = r.status; if (r.status < 400) break; } catch (e) { st = 'ERR ' + e.name; }
  }
  console.log(st, u);
}
