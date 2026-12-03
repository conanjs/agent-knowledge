// optstatus.js
const bits = (f) => { const s = %GetOptimizationStatus(f); const on = []; for (let i = 0; i < 31; i++) if (s & (1 << i)) on.push(i); return `${s} bits [${on.join(',')}]`; };
function lazy(a, b) { return a + b; }  function interp(a, b) { return a + b; }  function never(a, b) { return a + b; }
function tf(a, b) { return a + b; }    function mg(a, b) { return a + b; }      function de(a, b) { return a + b; }
console.log('never called (lazy)           ', bits(lazy));
interp(1, 2); console.log('called once (interpreted)     ', bits(interp));
%NeverOptimizeFunction(never); never(1, 2); console.log('NeverOptimizeFunction         ', bits(never));
%PrepareFunctionForOptimization(tf); tf(1, 2); tf(3, 4); %OptimizeFunctionOnNextCall(tf); tf(5, 6); console.log('OptimizeFunctionOnNextCall    ', bits(tf));
%PrepareFunctionForOptimization(mg); mg(1, 2); mg(3, 4); %OptimizeMaglevOnNextCall(mg); mg(5, 6); console.log('OptimizeMaglevOnNextCall      ', bits(mg));
%PrepareFunctionForOptimization(de); de(1, 2); de(3, 4); %OptimizeFunctionOnNextCall(de); de(5, 6); de('x', {}); console.log('Turbofan, then called with a string (deopt)', bits(de));
