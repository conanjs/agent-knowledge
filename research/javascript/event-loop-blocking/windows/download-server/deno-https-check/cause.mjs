import https from 'node:https'; import fs from 'node:fs';
const cert = fs.readFileSync('certs/cert.pem'), key = fs.readFileSync('certs/key.pem');
const srv = https.createServer({ cert, key }, (q, r) => r.end('ok')).listen(0, '127.0.0.1', async () => {
  const url = `https://127.0.0.1:${srv.address().port}/`;
  try { const r = await fetch(url); console.log('fetch ok', r.status, await r.text()); } catch (e) { console.log('fetch failed:', String(e), '| cause:', String(e.cause), e.cause?.code ?? ''); }
  srv.close();
});
