// Reactivity probes: computed laziness and caching, watcher flush timing, nextTick, destructuring a reactive object.
import { ref, reactive, computed, watch, watchEffect, nextTick, toRefs, isReactive, toRaw, version } from 'vue';
const log = (...a) => console.log(...a);
log('vue', version);

// 1. computed is lazy and cached
let runs = 0;
const n = ref(1);
const double = computed(() => { runs++; return n.value * 2; });
log('computed: getter runs before any read =', runs);
double.value; double.value;
log('computed: after two reads =', runs);
n.value = 2;
log('computed: after a write, before a read =', runs);
double.value;
log('computed: after a read =', runs);
n.value = 3; n.value = 2; // changes and comes back
double.value;
log('computed: dep changed then restored, after a read =', runs);

// 2. watcher flush timing outside a component: pre, post, sync
const s = ref(0);
const order = [];
watch(s, () => order.push('pre'));
watch(s, () => order.push('post'), { flush: 'post' });
watch(s, () => order.push('sync'), { flush: 'sync' });
s.value = 1; order.push('after-write');
s.value = 2; order.push('after-second-write');
await nextTick(); order.push('after-nextTick');
log('flush order:', order.join(' > '));

// 3. a pre watcher fires once for two writes in one tick
let calls = 0;
const c = ref(0);
watch(c, () => calls++);
c.value++; c.value++;
await nextTick();
log('pre watcher calls after two writes in one tick =', calls);

// 4. destructuring a reactive object loses reactivity; toRefs keeps it
const state = reactive({ count: 0 });
let { count } = state;
const { count: countRef } = toRefs(state);
state.count = 5;
log('destructured =', count, '| toRefs =', countRef.value);

// 5. proxy identity
const raw = {};
const proxy = reactive(raw);
log('reactive(raw) === raw:', proxy === raw, '| reactive(raw) === reactive(raw):', reactive(raw) === proxy, '| toRaw(proxy) === raw:', toRaw(proxy) === raw, '| isReactive:', isReactive(proxy));

// 6. ref unwrapping in a reactive array does not happen
const arr = reactive([ref(1)]);
const obj = reactive({ r: ref(1) });
log('ref in reactive array unwrapped:', typeof arr[0] === 'number', '| ref in reactive object unwrapped:', typeof obj.r === 'number');

// 7. watchEffect cleanup with onWatcherCleanup (3.5)
const { onWatcherCleanup } = await import('vue');
const id = ref(1);
const ev = [];
const stop = watchEffect(() => { const v = id.value; ev.push('run ' + v); onWatcherCleanup(() => ev.push('cleanup ' + v)); });
id.value = 2; await nextTick(); stop();
log('onWatcherCleanup events:', ev.join(', '));
