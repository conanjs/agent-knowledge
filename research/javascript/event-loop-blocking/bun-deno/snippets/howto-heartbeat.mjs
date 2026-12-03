let last = performance.now();
const probe = setInterval(() => { const gap = performance.now() - last; last += gap; if (gap >= 20) console.log(`event loop blocked for ~${Math.round(gap)} ms`); }, 1);
// --- demo below this line (not part of the how-to snippet): a 100 ms busy-wait at 200 ms, stop at 500 ms
setTimeout(() => { const end = performance.now() + 100; while (performance.now() < end); }, 200);
setTimeout(() => clearInterval(probe), 500);
