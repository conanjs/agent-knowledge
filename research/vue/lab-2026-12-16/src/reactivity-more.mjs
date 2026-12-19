// Reactivity probes, run against vue 3.5.47 (`node src/reactivity-more.mjs vue`) and 3.6.0-rc.19 (`... vue36`), jsdom for components.
import { installDom } from './dom.mjs';
installDom();
const pkg = process.argv[2] ?? 'vue';
const V = await import(pkg);
const { ref, reactive, computed, watch, watchEffect, nextTick, shallowRef, triggerRef, effectScope, onWatcherCleanup, createApp, h, onBeforeUpdate } = V;
console.log(pkg, V.version);
const warns = []; const ow = console.warn; console.warn = (...a) => warns.push(a.map(String).join(' ').split('\n')[0]);
// 1. computed recomputing to the same value does not re-run a dependent effect
{ const n = ref(1); const parity = computed(() => n.value % 2); let runs = 0; watchEffect(() => { parity.value; runs++; }, { flush: 'sync' });
  n.value = 3; console.log('1 effect runs after n 1 -> 3 (parity unchanged):', runs, '(1 = only the first run)'); }
// 2. watch(reactiveObj): deep unset vs deep: false
{ const o = reactive({ nested: { x: 1 } }); let a = 0, b = 0;
  watch(o, () => a++, { flush: 'sync' }); watch(o, () => b++, { flush: 'sync', deep: false });
  o.nested.x = 2; console.log('2 nested change: deep unset fired', a, '| deep:false fired', b); }
// 3. pre/post/sync watchers vs parent and child component updates in one tick
{ const s = ref(0); const order = [];
  const Child = { props: ['v'], setup(p) { onBeforeUpdate(() => order.push('child update')); return () => h('i', p.v); } };
  const app = createApp({ setup() { onBeforeUpdate(() => order.push('parent update')); return () => h('div', [h(Child, { v: s.value })]); } }); app.mount('#app');
  watch(s, () => order.push('pre watcher')); watch(s, () => order.push('post watcher'), { flush: 'post' }); watch(s, () => order.push('sync watcher'), { flush: 'sync' });
  s.value = 1; await nextTick(); console.log('3 order:', order.join(' > ')); app.unmount(); }
// 4. triggerRef on a shallowRef passed as a prop: does the child update?
{ const list = shallowRef([1]); let childRenders = 0;
  const Child = { props: ['items'], setup(p) { return () => { childRenders++; return h('i', p.items.length); }; } };
  const app = createApp({ setup: () => () => h(Child, { items: list.value }) }); app.mount('#app');
  list.value.push(2); triggerRef(list); await nextTick();
  console.log('4 triggerRef: child renders =', childRenders, '| DOM =', document.querySelector('#app').innerHTML); app.unmount(); }
// 5. watch(() => [o.a, o.b]) vs watch([() => o.a, () => o.b]) when an unrelated dep of the getter changes
{ const o = reactive({ a: 1, b: 2 }); const tick = ref(0); let g = 0, arr = 0;
  watch(() => { tick.value; return [o.a, o.b]; }, () => g++, { flush: 'sync' });
  watch([() => { tick.value; return o.a; }, () => o.b], () => arr++, { flush: 'sync' });
  tick.value++; console.log('5 getter returning a new array fired', g, '| array of getters fired', arr); }
// 6. 'x' in proxy and proxy.hasOwnProperty('y') tracked; Object.defineProperty on the proxy for a key read with 'z' in o
{ const o = reactive({}); let runs = 0;
  watchEffect(() => { 'x' in o; o.hasOwnProperty('y'); 'z' in o; runs++; }, { flush: 'sync' });
  o.x = 1; const afterIn = runs; o.y = 1; const afterOwn = runs; Object.defineProperty(o, 'z', { value: 1, enumerable: true, configurable: true }); 
  console.log('6 runs: start 1, after set x =', afterIn, ', after set y =', afterOwn, ', after defineProperty z =', runs); }
// 7. onWatcherCleanup after an await
{ warns.length = 0; const id = ref(1);
  const stop = watch(id, async () => { await Promise.resolve(); try { onWatcherCleanup(() => {}); } catch (e) { warns.push('threw: ' + e.message); } });
  id.value = 2; await nextTick(); await new Promise((r) => setTimeout(r, 10)); stop();
  console.log('7 onWatcherCleanup after await:', JSON.stringify(warns)); }
// 8. effectScope stops watchers
{ const n = ref(0); let runs = 0; const scope = effectScope(); scope.run(() => { watch(n, () => runs++, { flush: 'sync' }); computed(() => n.value).value; });
  n.value++; scope.stop(); n.value++; console.log('8 effectScope: watcher runs before/after stop =', runs, '(expect 1)'); }
console.warn = ow;
