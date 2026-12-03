// otel-receiver.mjs: a minimal OTLP/HTTP JSON receiver for Deno's built-in OpenTelemetry (OTLP = OpenTelemetry Protocol).
// Listens on 127.0.0.1:4318 for `seconds` (default 7), then prints one JSON line: every metric name it received, with its
// type and unit, plus the data points of v8js.gc.duration. Lab script (area bun-deno). Deno only (Deno.serve).
const argv = Deno.args; const args = Object.fromEntries(argv.map((a) => a.split('=')));
const metrics = new Map(); const gc = []; let posts = 0;
const ac = new AbortController();
Deno.serve({ hostname: '127.0.0.1', port: 4318, signal: ac.signal, onListen: () => {} }, async (req) => {
  const path = new URL(req.url).pathname; posts++;
  if (path === '/v1/metrics') {
    const body = await req.json();
    for (const rm of body.resourceMetrics ?? []) for (const sm of rm.scopeMetrics ?? []) for (const m of sm.metrics ?? []) {
      const type = Object.keys(m).find((k) => ['sum', 'gauge', 'histogram', 'exponentialHistogram', 'summary'].includes(k));
      metrics.set(m.name, { scope: sm.scope?.name, type, unit: m.unit ?? '' });
      if (m.name === 'v8js.gc.duration') for (const dp of m.histogram?.dataPoints ?? []) gc.push({ type: dp.attributes?.[0]?.value?.stringValue, count: dp.count, sumS: dp.sum, maxS: dp.max, bounds: dp.explicitBounds, buckets: dp.bucketCounts });
    }
  } else await req.arrayBuffer();
  return new Response('{}', { headers: { 'content-type': 'application/json' } });
});
await new Promise((r) => setTimeout(r, Number(args.seconds ?? 7) * 1000));
console.log(JSON.stringify({ case: 'otel-metrics', posts, metricNames: [...metrics.keys()].sort(), metrics: Object.fromEntries(metrics), eventLoopMetrics: [...metrics.keys()].filter((n) => /loop|lag|delay|utiliz/i.test(n)), gcDurationPoints: gc.slice(-5) }));
ac.abort();
