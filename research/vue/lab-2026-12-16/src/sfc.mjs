// SFC compiler probes (@vue/compiler-sfc 3.5.47): watch on a destructured prop, inferred name of an empty <script setup>.
import { parse, compileScript } from '@vue/compiler-sfc';
const warns = []; const ow = console.warn; console.warn = (...a) => warns.push(a.map(String).join(' ').split('\n')[0]);
function compile(src, filename) {
  const { descriptor } = parse(src, { filename });
  try { return compileScript(descriptor, { id: 'x' }).content; } catch (e) { return 'ERROR: ' + e.message.split('\n')[0]; }
}
const a = compile(`<script setup>\nimport { watch } from 'vue'\nconst { foo } = defineProps(['foo'])\nwatch(foo, () => {})\n</script>`, 'Foo.vue');
console.log('1 watch(destructuredProp):', a.startsWith('ERROR') ? a : 'compiled', '| warnings:', JSON.stringify(warns));
const b = compile(`<script setup>\n</script>\n<template><p>x</p></template>`, 'EmptySetup.vue');
console.log('2 empty <script setup> has __name:', /__name/.test(b));
const c = compile(`<script setup>\nconst n = 1\n</script>\n<template><p>{{ n }}</p></template>`, 'NonEmpty.vue');
console.log('3 non-empty <script setup> __name:', (c.match(/__name: '([^']+)'/) || [])[1]);
console.warn = ow;
