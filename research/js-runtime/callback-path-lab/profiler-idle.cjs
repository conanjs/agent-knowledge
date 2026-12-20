// What the CPU profiler records while the loop sleeps in poll, versus while JavaScript is busy.
// Run: node --cpu-prof --cpu-prof-dir=<dir> profiler-idle.cjs ; then node read-profile.cjs <dir>
setTimeout(() => {                                   // 1) 500 ms with nothing to do: the loop sleeps in poll
  const t = Date.now(); let x = 0;
  while (Date.now() - t < 300) x += Math.sqrt(x + 1); // 2) 300 ms of busy JavaScript
  console.log('done', x > 0);
}, 500);
