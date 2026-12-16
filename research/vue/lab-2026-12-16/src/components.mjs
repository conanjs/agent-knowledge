// Component probes (vue 3.5.47 in jsdom, dev build): attrs in update hooks, inject without a provider,
// Teleport defer, onActivated vs onMounted under KeepAlive.
import { installDom } from './dom.mjs';
installDom('<!DOCTYPE html><div id="app"></div><div id="early"></div>');
const V = await import('vue');
const { createApp, h, ref, nextTick, useAttrs, onBeforeUpdate, onUpdated, inject, Teleport, KeepAlive, onMounted, onActivated, onDeactivated, version } = V;
console.log('vue', version);
const warns = []; const ow = console.warn; console.warn = (...a) => warns.push(a.map(String).join(' ').split('\n')[0]);

// 1. Which update hook sees the new fallthrough attribute?
{
  const seen = [];
  const Child = { inheritAttrs: false, setup() { const attrs = useAttrs();
    onBeforeUpdate(() => seen.push('beforeUpdate attrs=' + attrs['data-x'] + ' dom=' + document.querySelector('#c').dataset.x));
    onUpdated(() => seen.push('updated attrs=' + attrs['data-x'] + ' dom=' + document.querySelector('#c').dataset.x));
    return () => h('span', { id: 'c', 'data-x': attrs['data-x'] }); } };
  const x = ref('1');
  const app = createApp({ setup: () => () => h(Child, { 'data-x': x.value }) }); app.mount('#app');
  x.value = '2'; await nextTick();
  console.log('1 attrs:', seen.join(' | ')); app.unmount();
}
// 2. inject() with no provider
{
  let got = 'unset';
  warns.length = 0;
  const app = createApp({ setup() { got = inject('missing-key'); return () => h('i'); } }); app.mount('#app');
  console.log('2 inject without provider returns:', got, '| warning:', JSON.stringify(warns)); app.unmount();
}
// 3. Teleport defer: target rendered later in the same template
{
  warns.length = 0;
  const app = createApp({ setup: () => () => h('div', [
    h(Teleport, { to: '#late' }, [h('b', 'no-defer')]),
    h(Teleport, { to: '#late', defer: true }, [h('b', 'with-defer')]),
    h('div', { id: 'late' })]) });
  app.mount('#app');
  console.log('3 teleport: #late holds =', document.querySelector('#late').innerHTML, '| warnings:', JSON.stringify(warns)); app.unmount();
}
// 4. onMounted vs onActivated on first mount, then deactivate and reactivate
{
  const ev = [];
  const Inner = { name: 'Inner', setup() { onMounted(() => ev.push('mounted')); onActivated(() => ev.push('activated')); onDeactivated(() => ev.push('deactivated')); return () => h('p', 'inner'); } };
  const Other = { name: 'Other', setup: () => () => h('p', 'other') };
  const show = ref(true);
  const app = createApp({ setup: () => () => h(KeepAlive, null, [show.value ? h(Inner) : h(Other)]) }); app.mount('#app');
  await nextTick(); ev.push('|toggle off|'); show.value = false; await nextTick(); ev.push('|toggle on|'); show.value = true; await nextTick();
  console.log('4 keep-alive:', ev.join(' ')); app.unmount();
}
console.warn = ow;
