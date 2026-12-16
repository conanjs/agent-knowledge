// Pasted into the console of http://localhost:8790/page (the desktop app's built-in browser), one block at a time.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (url, ms) => new Promise(done => { const ev = []; const t0 = performance.now(); const es = new EventSource(url);
  const r = (k, x) => ev.push(`${Math.round(performance.now()-t0)}ms ${k} rs=${es.readyState}${x ? ' ' + x : ''}`);
  es.onopen = () => r('open'); es.onmessage = e => r('message', `data=${JSON.stringify(e.data)} lastEventId=${e.lastEventId}`); es.onerror = () => r('error');
  setTimeout(() => { r('final'); es.close(); done(ev); }, ms); });

// E1
({ ua: navigator.userAgent, defaultRetry: await run('/sse/once', 13000), retry500: await run('/sse/once?retry=500', 4000) });

// E2a: seven streams to one origin, then a same-origin fetch, then close #1
{ const list = []; for (let i = 1; i <= 7; i++) list.push(new EventSource('/sse/hold?n=' + i));
  await sleep(2500); const states = list.map(e => e.readyState);
  const c = new AbortController(); setTimeout(() => c.abort(), 3000); const t = performance.now();
  const same = await fetch('/page', { signal: c.signal }).then(r => r.status, e => e.name); const sameMs = performance.now() - t;
  list[0].close(); await sleep(1500); const after = list.map(e => e.readyState); list.forEach(e => e.close());
  ({ states, same, sameMs, after }); }

// E2b: six streams on localhost, then another host name
{ const list = []; for (let i = 1; i <= 6; i++) list.push(new EventSource('/sse/hold?m=' + i)); await sleep(2000);
  const t = performance.now(); const r = await fetch('http://127.0.0.1:8790/page', { mode: 'no-cors' }); const ms = performance.now() - t;
  const es2 = new EventSource('http://127.0.0.1:8790/sse/hold?other=1'); await sleep(1500);
  const out = { type: r.type, ms, otherEs: es2.readyState }; list.forEach(e => e.close()); es2.close(); out; }

// E5
{ const out = {}; for (const u of ['/sse/status?code=204', '/sse/status?code=500', '/sse/status?code=503', '/sse/wrongtype', '/sse/unterminated']) out[u] = await run(u, 7000); out; }
