const usedMiB = () => { globalThis.gc(); return process.memoryUsage().heapUsed / 2 ** 20; };
function mk(n, order) {
  const big = new Array(n).fill(0);
  let tiny, useBig;
  if (order === 'tiny-first') { tiny = () => 'tiny'; useBig = () => big.length; }
  else { useBig = () => big.length; tiny = () => 'tiny'; }
  useBig();
  return tiny;
}
// variant: the sibling that uses big is created inside a nested block / only on a branch never taken
function mkBranch(n) {
  const big = new Array(n).fill(0);
  const tiny = () => 'tiny';
  if (n < 0) { globalThis.f = () => big.length; }   // never runs, but big is still a context variable
  return tiny;
}
// variant: eval in scope
function mkEval(n) {
  const big = new Array(n).fill(0);
  const tiny = () => 'tiny';
  return tiny;
}
for (const [label, f, n, c] of [
  ['A 250k x20 tiny-first', (n)=>mk(n,'tiny-first'), 250_000, 20],
  ['A 250k x20 used-first', (n)=>mk(n,'used-first'), 250_000, 20],
  ['A 4M x2 used-first', (n)=>mk(n,'used-first'), 4_000_000, 2],
  ['branch never taken 1M x10', mkBranch, 1_000_000, 10],
  ['no sibling at all 1M x10', mkEval, 1_000_000, 10]]) {
  const b = usedMiB(); const kept = [];
  for (let i = 0; i < c; i++) kept.push(f(n));
  const a = usedMiB();
  console.log(label.padEnd(30), (a - b).toFixed(1), 'MiB', 'array size MiB each ~', (n*8/2**20).toFixed(1));
  kept.length = 0;
}
