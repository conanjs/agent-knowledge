// Vapor compiler probe (3.6.0-rc.19, release candidate): what the same template compiles to.
import { compile } from '@vue/compiler-vapor';
const tpl = `<div class="static">
  <p>Hello</p>
  <p :class="cls">{{ msg }}</p>
  <span v-if="ok">yes</span>
</div>`;
const { code } = compile(tpl, { mode: 'module', prefixIdentifiers: true });
console.log(code);
