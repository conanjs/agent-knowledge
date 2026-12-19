// Compiler probes: the render function Vue 3.5 generates for a sample template (patch flags, cached static nodes, blocks).
import { compile } from '@vue/compiler-dom';
const tpl = `<div class="static">
  <p>Hello</p>
  <p :class="cls">{{ msg }}</p>
  <ul><li v-for="i in items" :key="i.id">{{ i.name }}</li></ul>
  <span v-if="ok">yes</span>
</div>`;
const { code } = compile(tpl, { hoistStatic: true, mode: 'module' });
console.log(code);
