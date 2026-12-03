// culprit-lib.mjs: the known culprit and an innocent function, shared by culprit-target.mjs and watchdog.mjs.
/** Holds the calling thread for `ms` with real arithmetic, so a profile credits this function's own (self) time. */
export function slowCulprit(ms) {
  let x = 0; const end = performance.now() + ms;
  while (performance.now() < end) for (let i = 0; i < 1000; i++) x = (x * 31 + i) % 1000003;
  return x;
}
/** Cheap work that should not show up as the culprit. */
export function innocentWork(ms) { let y = 0; const end = performance.now() + ms; while (performance.now() < end) y += Math.sqrt(y + 1); return y; }
/** Wall-clock milliseconds with sub-millisecond precision, comparable across threads (each thread has its own timeOrigin). */
export const wallNow = () => performance.timeOrigin + performance.now();
