// The main thread is busy inside a JavaScript callback (a timer callback that computes for 3 s).
console.log('pid', process.pid);
setTimeout(function busyTimerCallback() { const t = Date.now(); let x = 0; while (Date.now() - t < 3000) x += Math.sqrt(x + 1); }, 300);
