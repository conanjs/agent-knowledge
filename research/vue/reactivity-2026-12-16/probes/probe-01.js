const targetMap = new WeakMap();
let activeEffect = null;
function track(t, k) {
  if (!activeEffect) return;
  let m = targetMap.get(t); if (!m) targetMap.set(t, (m = new Map()));
  let s = m.get(k); if (!s) m.set(k, (s = new Set()));
  s.add(activeEffect);
}
const queue = new Set(); let pending = false;
function trigger(t, k) {
  const s = targetMap.get(t)?.get(k); if (!s) return;
  for (const e of s) queue.add(e);
  if (!pending) {
    pending = true;
    queueMicrotask(() => { pending = false; const jobs = [...queue]; queue.clear(); jobs.forEach((j) => j()); });
  }
}
function reactive(o) {
  return new Proxy(o, {
    get(t, k, r) { track(t, k); return Reflect.get(t, k, r); },
    set(t, k, v, r) { const ok = Reflect.set(t, k, v, r); trigger(t, k); return ok; },
  });
}
function watchEffect(fn) { const e = () => { activeEffect = e; try { fn(); } finally { activeEffect = null; } }; e(); }

const state = reactive({ count: 0 });
let runs = 0;
watchEffect(() => { runs++; console.log(`render count=${state.count}`); });
state.count++; state.count++; state.count++;
console.log(`sync: runs=${runs}`);
setTimeout(() => console.log(`after flush: runs=${runs}`));
