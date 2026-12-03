function check(name, f, ...args) {
  %PrepareFunctionForOptimization(f); f(...args); f(...args);
  %OptimizeFunctionOnNextCall(f); f(...args);
  console.log(`${name}: TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);
}
check('try/catch', function (o) { try { return o.a + 1; } catch (e) { return 0; } }, { a: 1 });
check('arguments passed to slice', function () { return Array.prototype.slice.call(arguments); }, 1, 2);
check('arguments[0] written (sloppy)', function (a) { arguments[0] = 2; return a; }, 1);
check('direct eval', function (x) { return eval('x + 1'); }, 1);
check('with', function (o) { with (o) { return a + 1; } }, { a: 1 });
check('for...in over an array', function (a) { let s = 0; for (const k in a) s += a[k]; return s; }, [1, 2, 3]);
check('forEach with a closure', function (a) { let s = 0; a.forEach((v) => { s += v; }); return s; }, [1, 2, 3]);
check('Proxy get', function (p) { return p.a; }, new Proxy({ a: 1 }, { get: (t, k) => t[k] }));
