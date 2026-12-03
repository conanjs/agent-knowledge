const N = 100_000;
function trial(name, schedule) {
  return new Promise((resolve) => {
    let n = 0;
    let timerSawN = -1;
    setTimeout(() => { timerSawN = n; }, 0);
    const step = () => {
      if (++n < N) schedule(step);
      else setTimeout(() => resolve(`${name}: all ${N} steps ran before the 0 ms timer: ${timerSawN === N}`), 20);
    };
    schedule(step);
  });
}
console.log(await trial('process.nextTick', (f) => process.nextTick(f)));
console.log(await trial('queueMicrotask  ', (f) => queueMicrotask(f)));
console.log(await trial('setImmediate    ', (f) => setImmediate(f)));
