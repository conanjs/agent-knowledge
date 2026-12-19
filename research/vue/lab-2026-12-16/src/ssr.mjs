// SSR and hydration probes (vue 3.5.47 in jsdom). Run once as is (development build) and once with NODE_ENV=production.
import { installDom } from './dom.mjs';
const { createSSRApp, h, ref, useId, version } = await import('vue');
const { renderToString } = await import('vue/server-renderer');
console.log('vue', version, '| NODE_ENV =', process.env.NODE_ENV ?? '(unset)');
const out = []; const ow = console.warn, oe = console.error;
async function hydrate(label, make) {
  const html = await renderToString(createSSRApp(make(true)));
  installDom(`<!DOCTYPE html><div id="app">${html}</div>`);
  const keep = document.querySelector('#app').firstElementChild;
  const w = [], e = [];
  console.warn = (...a) => w.push(a.map(String).join(' ').split('\n')[0]);
  console.error = (...a) => e.push(a.map(String).join(' ').split('\n')[0]);
  createSSRApp(make(false)).mount('#app');
  console.warn = ow; console.error = oe;
  const root = document.querySelector('#app').firstElementChild;
  console.log(`${label}\n  server: ${html}\n  client DOM: ${document.querySelector('#app').innerHTML}\n  same root node kept: ${root === keep}\n  warnings (${w.length}): ${JSON.stringify(w)}\n  errors (${e.length}): ${JSON.stringify(e)}`);
}
const C = (fn) => (server) => ({ setup: () => () => fn(server) });
// 1. bound :class and bound attr differ; a static-looking attr differs only on the server via a non-bound path is not possible, so compare bound class/attr
await hydrate('1 bound class and attr differ', C((s) => h('div', { class: s ? 'srv' : 'cli', 'data-v': s ? 'srv' : 'cli' }, 'x')));
// 2. data-allow-mismatch="children" on a grandparent, text mismatch on a grandchild
await hydrate('2 allow-mismatch children on grandparent', C((s) => h('div', { 'data-allow-mismatch': 'children' }, [h('section', [h('p', s ? 'server' : 'client')])])));
// 2b. the same on the direct parent
await hydrate('2b allow-mismatch children on parent', C((s) => h('div', [h('section', { 'data-allow-mismatch': 'children' }, [h('p', s ? 'server' : 'client')])])));
// 3. comma list text,class
await hydrate('3 allow-mismatch="text,class"', C((s) => h('p', { 'data-allow-mismatch': 'text,class', class: s ? 'a' : 'b' }, s ? 'server' : 'client')));
// 4. several mismatches: how often is the summary error logged
await hydrate('4 three text mismatches', C((s) => h('div', [h('p', s ? 's1' : 'c1'), h('p', s ? 's2' : 'c2'), h('p', s ? 's3' : 'c3')])));
// 5. useId on both sides
const Ids = (s) => ({ setup() { const a = useId(), b = useId(); return () => h('div', [h('label', { for: a }, a), h('input', { id: a }), h('span', b)]); } });
await hydrate('5 useId', (s) => Ids(s));
// 6. identical v-html content
await hydrate('6 identical innerHTML', C(() => h('div', { innerHTML: '<p>same</p>' })));
