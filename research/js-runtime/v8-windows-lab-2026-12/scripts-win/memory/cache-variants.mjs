import vm from 'node:vm';
const mk = (v) => `function f(){ return ${v}; } globalThis.r = f();`;
const a = mk(111), b = mk(222);
// cache made after running (function f compiled) vs before
const s1 = new vm.Script(a); s1.runInThisContext();
const after = s1.createCachedData();
const before = new vm.Script(a).createCachedData();
for (const [label, c] of [['after-run cache', after], ['before-run cache', before]]) {
  globalThis.r = 0;
  const s = new vm.Script(b, { cachedData: c }); s.runInThisContext();
  console.log(label, 'rejected=', s.cachedDataRejected, 'r=', globalThis.r);
}
// same length, different filename; different position
const long = 'x'.repeat(100000);
const a2 = `var pad="${long}"; globalThis.r=1;`, b2 = `var pad="${long}"; globalThis.r=2;`;
const c2 = new vm.Script(a2).createCachedData();
globalThis.r=0; const s2 = new vm.Script(b2, {cachedData:c2}); s2.runInThisContext(); console.log('100KB script, same length edit: rejected=', s2.cachedDataRejected, 'r=', globalThis.r);
// different length by 1
const b3 = b2 + ' ';
const s3 = new vm.Script(b3, {cachedData:c2}); console.log('+1 char: rejected=', s3.cachedDataRejected);
// compileFunction? 
