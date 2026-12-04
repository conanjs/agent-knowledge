// Run: node --allow-natives-syntax tiers.mjs
// Bit names of %GetOptimizationStatus, in bit order 0..23 (V8 13.6, src/runtime/runtime.h).
const BITS = ['IsFunction','NeverOptimize','AlwaysOptimize','MaybeDeopted','Optimized','Maglevved',
  'TurboFanned','Interpreted','MarkedForOptimization','MarkedForConcurrentOptimization',
  'OptimizingConcurrently','IsExecuting','TopmostFrameIsTurboFanned','LiteMode',
  'MarkedForDeoptimization','Baseline','TopmostFrameIsInterpreted','TopmostFrameIsBaseline',
  'IsLazy','TopmostFrameIsMaglev','OptimizeOnNextCallOptimizesToMaglev',
  'OptimizeMaglevOptimizesToTurbofan','MarkedForMaglevOptimization','MarkedForConcurrentMaglevOptimization'];
const decode = (s) => BITS.filter((_, i) => s & (1 << i)).join('|');
const show = (label, f) => { const s = %GetOptimizationStatus(f); console.log(`${label.padEnd(34)} ${String(s).padStart(6)} ${decode(s)}`); };

function add(a, b) { return a + b; }
show('never called', add);
add(1, 2);
show('called once (Ignition)', add);
%CompileBaseline(add);
show('after %CompileBaseline', add);
%PrepareFunctionForOptimization(add);
add(1, 2); add(3, 4);
%OptimizeMaglevOnNextCall(add);
show('marked for Maglev, not yet called', add);
add(5, 6);
show('after Maglev', add);
%OptimizeFunctionOnNextCall(add);
show('marked for TurboFan, not yet called', add);
add(7, 8);
show('after TurboFan', add);
add('x', 'y');                       // a string: this TurboFan code only handles numbers
show('after add("x", "y")', add);
add(9, 10);
show('one more call', add);

function selfCheck() { show('inside selfCheck (on the stack)', selfCheck); }
selfCheck();
function never(a) { return a; }
%NeverOptimizeFunction(never);
never(1);
show('after %NeverOptimizeFunction', never);
