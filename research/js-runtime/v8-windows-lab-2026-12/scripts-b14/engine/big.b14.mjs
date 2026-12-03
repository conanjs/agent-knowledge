const make = (k) => new Function('i', 'let s = 0;\n' + Array.from({ length: k }, (_, j) => `s = (s + i * ${j}) | 0;`).join('\n') + '\nreturn s;');
for (const k of [1000, 2900, 3000, 6000]) {
  const f = make(k), g = make(k);
  %PrepareFunctionForOptimization(f); f(1); f(2); %OptimizeFunctionOnNextCall(f); f(3);
  %PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeMaglevOnNextCall(g); g(3);
  console.log(`${k} statements: TurboFan=${!!(%GetOptimizationStatus(f) & 32)} Maglev=${!!(%GetOptimizationStatus(g) & 16)}`);
}
