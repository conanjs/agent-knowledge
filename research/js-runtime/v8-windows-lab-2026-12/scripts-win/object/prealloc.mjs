// Build an array of N small integers: push onto [] against new Array(N) filled by index.
const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1];
function viaPush(n) { const a = []; for (let i = 0; i < n; i++) a.push(i); return a; }
function viaNewArray(n) { const a = new Array(n); for (let i = 0; i < n; i++) a[i] = i; return a; }
function viaFill(n) { const a = new Array(n).fill(0); for (let i = 0; i < n; i++) a[i] = i; return a; }
function time(f, n) { for (let i = 0; i < 10; i++) f(n); const runs = []; for (let r = 0; r < 9; r++) { const t = process.hrtime.bigint(); f(n); runs.push(Number(process.hrtime.bigint() - t)); } return (median(runs) / 1e6).toFixed(2); }
for (const n of [1_000, 100_000, 1_000_000]) console.log(`n = ${String(n).padStart(9)}: push ${time(viaPush, n)} ms, new Array(n) ${time(viaNewArray, n)} ms, new Array(n).fill(0) ${time(viaFill, n)} ms (median of 9)`);
