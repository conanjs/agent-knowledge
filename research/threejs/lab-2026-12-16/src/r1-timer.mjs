// R1 lab candidate: Timer and Clock deltas across a hidden tab (2 s, real time).
// A fake document stands in for the browser's (hidden flag + visibilitychange listener);
// timestamps come from performance.now(), the clock requestAnimationFrame uses in a browser.
import * as THREE from 'three';
console.log(`three r${THREE.REVISION}, node ${process.version}`);
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function fakeDocument() {
  const listeners = [];
  return { hidden: false, addEventListener: (t, f) => listeners.push(f), removeEventListener() {}, fire() { listeners.forEach((f) => f()); } };
}
function runTimer(connect) {
  const doc = fakeDocument(); globalThis.document = doc;
  const timer = new THREE.Timer(); if (connect) timer.connect(doc);
  const out = [];
  timer.update(performance.now());
  for (let i = 0; i < 2; i++) { sleep(16); timer.update(performance.now()); out.push(timer.getDelta().toFixed(3)); }
  doc.hidden = true; doc.fire(); sleep(2000); doc.hidden = false; doc.fire();
  sleep(16); timer.update(performance.now()); out.push(timer.getDelta().toFixed(3));
  return out.join(' ');
}
console.log('Timer without connect(document): deltas (s) =', runTimer(false));
console.log('Timer with connect(document):    deltas (s) =', runTimer(true));
const origWarn = console.warn; console.warn = (...a) => console.log('  [warn]', ...a);
const clock = new THREE.Clock(); console.warn = origWarn;
const c = [];
clock.getDelta();
for (let i = 0; i < 2; i++) { sleep(16); c.push(clock.getDelta().toFixed(3)); }
sleep(2000); sleep(16); c.push(clock.getDelta().toFixed(3));
console.log('Clock (no visibility handling):  deltas (s) =', c.join(' '));
