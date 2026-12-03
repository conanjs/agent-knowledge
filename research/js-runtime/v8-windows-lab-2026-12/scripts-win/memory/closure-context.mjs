console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const usedMiB = () => { globalThis.gc(); return process.memoryUsage().heapUsed / 2 ** 20; };

// Case A: one closure uses `big`; a second closure in the same scope uses nothing.
function sharedContext() {
  const big = new Array(1_000_000).fill(0);      // about 8 MB on the heap
  const useBig = () => big.length;               // makes `big` a context variable
  useBig();
  return () => 'tiny';                          // long-lived, never touches `big`
}
// Case B: no closure in the scope uses `big`.
function noCapture() {
  const big = new Array(1_000_000).fill(0);
  big.length;                                    // used only on the stack
  return () => 'tiny';
}
// Case C: like A, but `big` is set to null before returning.
function nulledOut() {
  let big = new Array(1_000_000).fill(0);
  const useBig = () => big.length;
  useBig();
  big = null;
  return () => 'tiny';
}

for (const [name, make] of [['A shared context', sharedContext], ['B no capture', noCapture], ['C captured, then null', nulledOut]]) {
  const before = usedMiB();
  const kept = [];
  for (let i = 0; i < 10; i++) kept.push(make());   // keep 10 of the tiny closures
  const after = usedMiB();
  console.log(`${name.padEnd(22)} retained by 10 tiny closures: ${(after - before).toFixed(1)} MiB`);
  kept.length = 0;
}
