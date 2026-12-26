const fs = require('node:fs'); const path = require('node:path');
const dir = process.argv[2]; const file = fs.readdirSync(dir).find((f) => f.endsWith('.cpuprofile'));
const p = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
const name = new Map(p.nodes.map((n) => [n.id, n.callFrame.functionName || '(anonymous)']));
const ms = {};
p.samples.forEach((id, i) => { const n = name.get(id); ms[n] = (ms[n] || 0) + p.timeDeltas[i] / 1000; });
const rows = Object.entries(ms).sort((a, b) => b[1] - a[1]).slice(0, 5);
console.log(`samples: ${p.samples.length}, total ${((p.endTime - p.startTime) / 1000).toFixed(0)} ms`);
for (const [n, t] of rows) console.log(`  ${n.padEnd(14)} ${t.toFixed(0)} ms`);
