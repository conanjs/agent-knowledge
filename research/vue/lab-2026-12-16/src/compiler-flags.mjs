// Patch flags @vue/compiler-dom 3.5.47 emits for single bindings, and the static-string threshold.
import { compile } from '@vue/compiler-dom';
const cases = {
  'sole dynamic text child': '<div><p>{{ a }}</p></div>',
  'text plus element sibling': '<div><p>{{ a }}<b>x</b></p></div>',
  ':class': '<div><p :class="c">x</p></div>',
  ':style': '<div><p :style="s">x</p></div>',
  ':id (prop)': '<div><p :id="i">x</p></div>',
  ':key on element': '<div><p :key="k">x</p></div>',
  'object v-bind': '<div><p v-bind="o">x</p></div>',
  '@click only': '<div><button @click="f">x</button></div>',
  'v-for single root': '<ul><li v-for="i in l" :key="i">{{ i }}</li></ul>',
  'v-for template multi-root': '<ul><template v-for="i in l" :key="i"><li>{{ i }}</li><li>x</li></template></ul>',
};
for (const [label, tpl] of Object.entries(cases)) {
  const code = compile(tpl, { hoistStatic: true, mode: 'module' }).code;
  const flags = [...code.matchAll(/(-?\d+) \/\* ([A-Z_, ]+) \*\//g)].map((m) => `${m[1]} ${m[2]}`);
  console.log(`${label}: ${flags.join(' ; ') || '(no flag)'}`);
}
for (const n of [3, 4, 5, 10, 20, 21]) {
  const tpl = `<div><span>{{ x }}</span>${'<p class="s">static</p>'.repeat(n)}</div>`;
  const code = compile(tpl, { hoistStatic: true, mode: 'module' }).code;
  console.log(`${n} consecutive static <p>: createStaticVNode used = ${/createStaticVNode/.test(code)}, CACHED nodes = ${(code.match(/CACHED/g) || []).length}`);
}
