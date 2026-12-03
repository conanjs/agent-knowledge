// status-bits.mjs: raw status after a forced TurboFan and a forced Maglev compile
const f = function (x) { return x + 1; }, g = function (x) { return x + 2; };
%PrepareFunctionForOptimization(f); f(1); f(2); %OptimizeFunctionOnNextCall(f); f(3);
%PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeMaglevOnNextCall(g); g(3);
const bits = (v) => [...Array(20).keys()].filter((b) => v & (1 << b)).map((b) => 1 << b).join('+');
console.log(`TurboFan-forced: ${%GetOptimizationStatus(f)} = ${bits(%GetOptimizationStatus(f))} | Maglev-forced: ${%GetOptimizationStatus(g)} = ${bits(%GetOptimizationStatus(g))}`);
