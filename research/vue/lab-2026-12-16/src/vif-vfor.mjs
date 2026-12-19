// v-if and v-for on the same element, where the condition uses the item (vue 3.5.47 full build, template compiled at runtime, jsdom).
import { installDom } from './dom.mjs';
installDom();
const { createApp, version } = await import('vue');
console.log('vue', version);
const warns = []; const ow = console.warn; console.warn = (...a) => warns.push(a.map(String).join(' ').split('\n')[0]);
const app = createApp({ data: () => ({ l: [{ ok: true, n: 1 }, { ok: false, n: 2 }] }), template: '<ul><li v-for="i in l" v-if="i.ok">{{ i.n }}</li></ul>' });
app.config.errorHandler = (e, _i, info) => console.log('errorHandler:', e.constructor.name, e.message, '| info:', info);
try { app.mount('#app'); } catch (e) { console.log('mount threw:', e.constructor.name, e.message); }
console.warn = ow;
console.log('DOM:', document.querySelector('#app').innerHTML, '| warnings:', JSON.stringify(warns));
