const mib = () => (process.memoryUsage().heapUsed / 2 ** 20).toFixed(1);
function run(label, n, oldKey) {
  const wm = new WeakMap(); const h = { key: null };
  (function add() { h.key = {}; wm.set(h.key, new Array(n).fill(0)); })();
  globalThis.gc();
  if (oldKey) globalThis.gc();      // oldKey: promote twice
  const alive = mib();
  h.key = null;
  globalThis.gc({ type: 'minor' }); const afterMinor = mib();
  globalThis.gc(); const afterFull = mib();
  console.log(label.padEnd(36), 'alive', alive, 'minor', afterMinor, 'full', afterFull);
}
run('old key (2 GCs), 500k value', 500_000, true);
run('old key, 4M value', 4_000_000, true);
run('young-ish key (1 full gc only)', 2_000_000, false);
// fully young: no gc before drop
(function(){
 const wm = new WeakMap(); const h={key:null};
 (function add(){ h.key={}; wm.set(h.key,new Array(2_000_000).fill(0)); })();
 const alive = mib(); h.key=null; globalThis.gc({type:'minor'}); console.log('never-collected young key: alive', alive, 'after minor', mib()); globalThis.gc(); console.log(' after full', mib());
})();
