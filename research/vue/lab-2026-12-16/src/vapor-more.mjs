// @vue/compiler-vapor 3.6.0-rc.19: v-for with multi-root items, v-memo, @click.delegate and plain @click.
import { compile } from '@vue/compiler-vapor';
const warns = []; const ow = console.warn; console.warn = (...a) => warns.push(a.map(String).join(' ').split('\n')[0]);
const show = (label, tpl) => { let code; try { code = compile(tpl, { mode: 'module', prefixIdentifiers: true, onWarn: (w) => warns.push('onWarn: ' + w.message), onError: (e) => warns.push('onError: ' + e.message) }).code; } catch (e) { code = 'THROWN: ' + e.message; }
  console.log(`--- ${label}\n${code.split('\n').join('\n')}`); };
show('v-for single root', '<ul><li v-for="i in l" :key="i">{{ i }}</li></ul>');
show('v-for multi-root', '<ul><template v-for="i in l" :key="i"><li>{{ i }}</li><li>x</li></template></ul>');
show('v-memo', '<div v-memo="[a]">{{ a }}</div>');
show('@click', '<button @click="f">x</button>');
show('@click.delegate', '<button @click.delegate="f">x</button>');
console.warn = ow;
console.log('warnings/errors:', JSON.stringify(warns));
