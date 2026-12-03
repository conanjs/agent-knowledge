const mib = () => (process.memoryUsage().heapUsed / 2 ** 20).toFixed(1);
const wm = new WeakMap(); const keys = [];
(function add(){ for (let i=0;i<2000;i++){ const k={}; keys.push(k); wm.set(k,new Array(1000).fill(0)); } })();
globalThis.gc(); globalThis.gc();
console.log('old keys alive', mib()); keys.length=0;
globalThis.gc({type:'minor'}); console.log('after minor', mib()); globalThis.gc(); console.log('after full', mib());
// young keys, small values
const wm2 = new WeakMap(); let k2=[];
(function add(){ for (let i=0;i<2000;i++){ const k={}; k2.push(k); wm2.set(k,new Array(1000).fill(0)); } })();
console.log('young keys alive', mib()); k2.length=0;
globalThis.gc({type:'minor'}); console.log('after minor', mib()); globalThis.gc(); console.log('after full', mib());
