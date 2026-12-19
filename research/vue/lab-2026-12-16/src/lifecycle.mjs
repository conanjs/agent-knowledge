// Lifecycle order of a parent and two children: mount, update, unmount (vue 3.5.47 in jsdom).
import { installDom } from './dom.mjs';
installDom();
const { createApp, h, ref, nextTick, onBeforeMount, onMounted, onBeforeUpdate, onUpdated, onBeforeUnmount, onUnmounted, version } = await import('vue');
console.log('vue', version);
const ev = [];
const hooks = (name) => {
  ev.push(`${name}:setup`);
  onBeforeMount(() => ev.push(`${name}:beforeMount`)); onMounted(() => ev.push(`${name}:mounted`));
  onBeforeUpdate(() => ev.push(`${name}:beforeUpdate`)); onUpdated(() => ev.push(`${name}:updated`));
  onBeforeUnmount(() => ev.push(`${name}:beforeUnmount`)); onUnmounted(() => ev.push(`${name}:unmounted`));
};
const Child = { props: ['n', 'name'], setup(p) { hooks(p.name); return () => h('span', p.n); } };
const tick = ref(0);
const app = createApp({ setup() { hooks('Parent'); return () => h('div', [h(Child, { n: tick.value, name: 'ChildA' }), h(Child, { n: 0, name: 'ChildB' })]); } });
app.mount('#app'); console.log('mount:', ev.join(' > ')); ev.length = 0;
tick.value++; await nextTick(); console.log('update (prop of ChildA):', ev.join(' > ')); ev.length = 0;
app.unmount(); console.log('unmount:', ev.join(' > '));
