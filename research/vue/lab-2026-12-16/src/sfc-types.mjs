// @vue/compiler-sfc 3.5.47: what type-based defineProps compiles to (dev vs prod), imported types with and without
// a registered TypeScript, conditional types.
import { parse, compileScript, registerTS } from '@vue/compiler-sfc';
import fs from 'node:fs'; import path from 'node:path';
const dir = path.resolve('ts-fixtures'); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'types.ts'), 'export interface Props { foo: string; bar?: number }\n');
const fsOpt = { fileExists: (f) => fs.existsSync(f), readFile: (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : undefined) };
function props(src, opts = {}) {
  const { descriptor } = parse(src, { filename: path.join(dir, 'Comp.vue') });
  try { const c = compileScript(descriptor, { id: 'x', fs: fsOpt, ...opts }).content; const m = c.match(/props: ([\s\S]*?),\n  setup/); return m ? m[1].replace(/\s+/g, ' ') : c.slice(0, 200); }
  catch (e) { return 'ERROR: ' + e.message.split('\n')[0]; }
}
const inline = `<script setup lang="ts">\ndefineProps<{ foo: string; bar?: number; cb: () => void; b: boolean }>()\n</script>`;
console.log('1 inline type, isProd false:', props(inline, { isProd: false }));
console.log('1 inline type, isProd true :', props(inline, { isProd: true }));
const imported = `<script setup lang="ts">\nimport type { Props } from './types'\ndefineProps<Props>()\n</script>`;
console.log('2 imported type, no registerTS:', props(imported));
registerTS(() => import('typescript').then((m) => m.default));
const ts = (await import('typescript')).default; registerTS(() => ts);
console.log('2 imported type, registerTS(typescript 6.0.3):', props(imported));
console.log('3 conditional type on one prop:', props(`<script setup lang="ts">\ntype C<T> = T extends string ? string : number\ndefineProps<{ a: C<string> }>()\n</script>`));
console.log('3 conditional type for the whole props:', props(`<script setup lang="ts">\ntype C<T> = T extends string ? { a: string } : { b: number }\ndefineProps<C<string>>()\n</script>`));
