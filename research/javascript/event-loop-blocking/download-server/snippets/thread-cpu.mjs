// thread-cpu.mjs <url>: which OS thread did the work of one download? (Linux: CPU time per thread from /proc)
// Runs unchanged in Node.js, Bun and Deno (deno run -A). Trimmed from download-server/client.mjs.
import fs from 'node:fs';
import process from 'node:process';

function threadCpuMs() {
  const out = {};
  for (const tid of fs.readdirSync('/proc/self/task')) {
    const st = fs.readFileSync(`/proc/self/task/${tid}/stat`, 'utf8');
    const name = tid === String(process.pid) ? 'main JS thread' : st.slice(st.indexOf('(') + 1, st.lastIndexOf(')'));
    const f = st.slice(st.lastIndexOf(')') + 2).split(' ');
    out[name] = (out[name] ?? 0) + (Number(f[11]) + Number(f[12])) * 10; // utime + stime, in 10 ms ticks
  }
  return out;
}

const before = threadCpuMs();
const ab = await (await fetch(process.argv[2])).arrayBuffer();
const after = threadCpuMs();
const delta = Object.entries(after).map(([k, v]) => [k, v - (before[k] ?? 0)]).filter(([, v]) => v > 0);
console.log(ab.byteLength, Object.fromEntries(delta));
