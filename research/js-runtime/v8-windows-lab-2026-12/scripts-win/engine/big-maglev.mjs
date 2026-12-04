// big-maglev.mjs <k>: Maglev forced alone on one function of k statements
const k = Number(process.argv[2]);
const g = new Function('i', 'let s = 0;\n' + Array.from({ length: k }, (_, j) => `s = (s + i * ${j}) | 0;`).join('\n') + '\nreturn s;');
%PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeMaglevOnNextCall(g); g(3);
console.log(`${k} statements, Maglev forced alone: status ${%GetOptimizationStatus(g)}`);
