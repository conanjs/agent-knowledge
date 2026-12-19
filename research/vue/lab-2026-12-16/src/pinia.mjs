// Pinia probe: destructuring a store vs storeToRefs.
import { createPinia, defineStore, storeToRefs, setActivePinia } from 'pinia';
import { createApp, version } from 'vue';
console.log('vue', version);
const pinia = createPinia();
createApp({}).use(pinia);
setActivePinia(pinia);
const useCounter = defineStore('counter', { state: () => ({ count: 0 }), getters: { double: (s) => s.count * 2 }, actions: { inc() { this.count++; } } });
const store = useCounter();
const { count, double, inc } = store;
const refs = storeToRefs(store);
inc(); store.inc();
console.log('plain destructure count =', count, '| storeToRefs count =', refs.count.value, '| double =', refs.double.value, '| store.count =', store.count);
console.log('storeToRefs keys:', Object.keys(refs).join(','));
