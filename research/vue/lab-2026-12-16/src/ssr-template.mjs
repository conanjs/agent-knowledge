// Hydration with compiled templates (vue 3.5.47 full build compiles `template` at runtime): bound :class / :data-v,
// a static class, and v-html with identical content (is the server's inner <p> node kept?).
import { installDom } from './dom.mjs';
const { createSSRApp, version } = await import('vue');
const { renderToString } = await import('vue/server-renderer');
console.log('vue', version, '| NODE_ENV =', process.env.NODE_ENV ?? '(unset)');
const ow = console.warn, oe = console.error;
async function run(label, template, serverData, clientData) {
  const make = (data) => createSSRApp({ data: () => ({ ...data }), template });
  const html = await renderToString(make(serverData));
  installDom(`<!DOCTYPE html><div id="app">${html}</div>`);
  const innerBefore = document.querySelector('#app p');
  const w = [], e = [];
  console.warn = (...a) => w.push(a.map(String).join(' ').split('\n')[0]);
  console.error = (...a) => e.push(a.map(String).join(' ').split('\n')[0]);
  make(clientData).mount('#app');
  console.warn = ow; console.error = oe;
  console.log(`${label}\n  server: ${html}\n  client DOM: ${document.querySelector('#app').innerHTML}\n  inner <p> node kept: ${innerBefore === document.querySelector('#app p')}\n  warnings (${w.length}): ${JSON.stringify(w)}\n  errors (${e.length}): ${JSON.stringify(e)}`);
}
await run('1 bound :class and :data-v differ', '<div :class="c" :data-v="c">x</div>', { c: 'srv' }, { c: 'cli' });
await run('2 bound :value on input differs', '<input :value="c">', { c: 'srv' }, { c: 'cli' });
await run('3 identical v-html', '<div v-html="h"></div>', { h: '<p>same</p>' }, { h: '<p>same</p>' });
await run('4 different v-html', '<div v-html="h"></div>', { h: '<p>server</p>' }, { h: '<p>client</p>' });
