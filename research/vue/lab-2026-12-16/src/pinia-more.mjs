// Pinia 4.1.0 probes: useStore() before app.use(pinia); $subscribe flush vs a direct mutation after $patch; getter returning a function.
import { createApp, version, nextTick } from 'vue';
import { createPinia, defineStore, setActivePinia } from 'pinia';
console.log('vue', version);
const useS = defineStore('s', { state: () => ({ n: 0, items: [1, 2, 3] }), getters: { byIndex: (s) => { counter.calls++; return (i) => s.items[i]; } } });
const counter = { calls: 0 };
try { useS(); console.log('1 useStore before pinia: no error'); } catch (e) { console.log('1 useStore before pinia threw:', e.message.split('\n')[0]); }
const pinia = createPinia(); createApp({}).use(pinia); setActivePinia(pinia);
const s = useS();
const seen = { default: [], sync: [] };
s.$subscribe((m) => seen.default.push(m.type), {});
s.$subscribe((m) => seen.sync.push(m.type), { flush: 'sync' });
s.$patch({ n: 1 }); s.n = 2;
await nextTick();
console.log('2 after $patch then direct mutation: default flush saw', JSON.stringify(seen.default), '| sync flush saw', JSON.stringify(seen.sync));
s.byIndex(0); s.byIndex(1); s.byIndex(2);
console.log('3 getter returning a function: getter body ran', counter.calls, 'time(s) for 3 calls');
