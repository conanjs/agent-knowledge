// Does Math.max(...arr) / arr.push(...other) work at these sizes, with the default stack size?
const tryIt = (n, f) => { try { f(new Array(n).fill(1)); return 'ok'; } catch (e) { return e.constructor.name + ': ' + e.message; } };
for (const n of [10_000, 100_000, 120_000, 200_000, 1_000_000]) {
  console.log(String(n).padStart(9), '| Math.max(...arr):', tryIt(n, (a) => Math.max(...a)), '| [].push(...arr):', tryIt(n, (a) => [].push(...a)));
}
console.log('reduce over 10,000,000:', new Array(10_000_000).fill(1).reduce((m, x) => Math.max(m, x), -Infinity));
