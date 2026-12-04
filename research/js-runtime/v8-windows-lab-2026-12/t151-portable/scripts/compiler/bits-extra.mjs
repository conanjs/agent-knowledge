// Run: node --allow-natives-syntax bits-extra.mjs   (re-runs itself; shows the status bits that tiers.mjs did not reach)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const BITS = ['IsFunction','NeverOptimize','AlwaysOptimize','MaybeDeopted','Optimized','Maglevved',
  'TurboFanned','Interpreted','MarkedForOptimization','MarkedForConcurrentOptimization',
  'OptimizingConcurrently','IsExecuting','TopmostFrameIsTurboFanned','LiteMode',
  'MarkedForDeoptimization','Baseline','TopmostFrameIsInterpreted','TopmostFrameIsBaseline',
  'IsLazy','TopmostFrameIsMaglev','OptimizeOnNextCallOptimizesToMaglev',
  'OptimizeMaglevOptimizesToTurbofan','MarkedForMaglevOptimization','MarkedForConcurrentMaglevOptimization'];
const decode = (s) => BITS.filter((_, i) => s & (1 << i)).join('|');
const line = (label, s) => `${label.padEnd(46)} ${String(s).padStart(8)} ${decode(s)}`;
if (process.argv[2] === 'child') {
  const out = [];
  const st = (f) => %GetOptimizationStatus(f);
  function f(a) { return a + 1; }
  out.push(line('fresh function, not called', st(f)));
  if (process.argv[3] !== 'default') {
    %PrepareFunctionForOptimization(f); f(1); f(2);
    %OptimizeFunctionOnNextCall(f, 'concurrent');
    out.push(line('after a concurrent optimization request', st(f)));
  } else {
    %PrepareFunctionForOptimization(f); f(1); f(2);
    %OptimizeFunctionOnNextCall(f, 'concurrent');
    out.push(line('concurrent TurboFan request, not yet called', st(f)));
    f(3);
    out.push(line('first call: background compile running', st(f)));
    while (!(st(f) & 64)) ;
    out.push(line('background compile finished', st(f)));
    // the frame bits: a function reads its own status while it runs
    let seen;
    const probe = (name, prep) => {
      const g = function (a) { seen = st(g); return a + 1; };
      prep(g); g(3);
      out.push(line(`running inside ${name} code`, seen));
    };
    probe('TurboFan', (g) => { %PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeFunctionOnNextCall(g); });
    probe('Maglev', (g) => { %PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeMaglevOnNextCall(g); });
    probe('Sparkplug', (g) => { g(1); %CompileBaseline(g); });
    function h(a) { return a + 1; }
    %PrepareFunctionForOptimization(h); h(1); h(2); %OptimizeFunctionOnNextCall(h); h(3);
    %DeoptimizeFunction(h);
    out.push(line('after %DeoptimizeFunction, not yet called', st(h)));
  }
  console.log(out.join('\n'));
} else {
  for (const flags of [[], ['--always-turbofan'], ['--deopt-every-n-times=100'], ['--lite-mode'], ['--jitless'],
    ['--optimize-on-next-call-optimizes-to-maglev'], ['--optimize-maglev-optimizes-to-turbofan']]) {
    console.log(`--- flags: ${flags.join(' ') || '(none)'}`);
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', ...flags, fileURLToPath(import.meta.url), 'child', flags.length ? 'flag' : 'default'], { encoding: 'utf8' });
    console.log(r.stdout.trimEnd() || r.stderr.split(/\r?\n/)[0]);
  }
}
