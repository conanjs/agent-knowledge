function inc(a) { return a + 1; }
%PrepareFunctionForOptimization(inc);
inc(1); inc(2);
%OptimizeFunctionOnNextCall(inc); inc(3);
const r = inc(2 ** 30 - 1);
console.log('result', r, 'IsSmi(result)', %IsSmi(r), 'status', %GetOptimizationStatus(inc));
