// natives.js: calls each native of §1.2 once (a native that does not exist is a SyntaxError for the whole page), then prints the heap limit.
const calls = {
  IsSmi: () => %IsSmi(1), HaveSameMap: () => %HaveSameMap({ a: 1 }, { a: 2 }), HasFastProperties: () => %HasFastProperties({ a: 1 }),
  HasSmiElements: () => %HasSmiElements([1, 2, 3]), HasDoubleElements: () => %HasDoubleElements([1.5]),
  HasObjectElements: () => %HasObjectElements(['x']), HasHoleyElements: () => %HasHoleyElements([1, , 3]),
  HasDictionaryElements: () => %HasDictionaryElements([1, 2, 3]), HasFixedFloat64Elements: () => %HasFixedFloat64Elements(new Float64Array(2)),
  StringIsFlat: () => %StringIsFlat('ab'), FlattenString: () => %FlattenString('a' + 'b'.repeat(20)).length,
  IsInternalizedString: () => %IsInternalizedString('ab'), DebugPrint: () => %DebugPrint(1),
  NeverOptimizeFunction: () => %NeverOptimizeFunction(function f() {}),
  OptimizeFunctionOnNextCall: () => { function g() {} %PrepareFunctionForOptimization(g); g(); %OptimizeFunctionOnNextCall(g); g(); },
  OptimizeMaglevOnNextCall: () => { function h() {} %PrepareFunctionForOptimization(h); h(); %OptimizeMaglevOnNextCall(h); h(); },
};
let threw = 0; for (const [k, f] of Object.entries(calls)) { try { console.log('%' + k, f()); } catch (e) { threw++; console.log('%' + k, 'THREW', e.message); } }
console.log('natives that threw:', threw, 'of', Object.keys(calls).length);
console.log('performance.memory.jsHeapSizeLimit MiB:', performance.memory.jsHeapSizeLimit / 2 ** 20);
console.log('gc is', typeof gc);
