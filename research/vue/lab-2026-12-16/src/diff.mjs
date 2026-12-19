// Keyed vs unkeyed list update in vue 3.5.47 (jsdom): which <li> DOM nodes are kept, and how many DOM moves/inserts/removes happen.
import { installDom } from './dom.mjs';
installDom();
const { createApp, h, ref, nextTick, renderSlot, version } = await import('vue');
console.log('vue', version);
const ops = { insert: 0, remove: 0 };
const ib = Node.prototype.insertBefore; Node.prototype.insertBefore = function (n, r) { if (this.tagName === 'UL') ops.insert++; return ib.call(this, n, r); };
const rc = Node.prototype.removeChild; Node.prototype.removeChild = function (n) { if (this.tagName === 'UL') ops.remove++; return rc.call(this, n); };
async function run(keyed) {
  const list = ref(['a', 'b', 'c', 'd', 'e']);
  const app = createApp({ setup: () => () => h('ul', list.value.map((x) => h('li', keyed ? { key: x } : null, x))) });
  app.mount('#app');
  const before = Object.fromEntries([...document.querySelectorAll('li')].map((n) => [n.textContent, n]));
  ops.insert = ops.remove = 0;
  list.value = ['a', 'c', 'b', 'e'];
  await nextTick();
  const after = [...document.querySelectorAll('li')];
  console.log(`${keyed ? 'keyed' : 'unkeyed'}: DOM = ${after.map((n) => n.textContent).join(' ')} | same node kept for: ${after.filter((n) => before[n.textContent] === n).map((n) => n.textContent).join(' ') || 'none'} | insertBefore on <ul> = ${ops.insert}, removeChild on <ul> = ${ops.remove}`);
  app.unmount();
}
await run(true); await run(false);
// patchFlag of a hand-written slot rendered through renderSlot
let flag;
const Child = { setup(_, { slots }) { return () => { const v = renderSlot(slots, 'default'); flag = v.patchFlag; return v; }; } };
const app = createApp({ setup: () => () => h(Child, null, { default: () => [h('i', 'x')] }) }); app.mount('#app');
console.log('renderSlot with a hand-written slot: patchFlag =', flag);
