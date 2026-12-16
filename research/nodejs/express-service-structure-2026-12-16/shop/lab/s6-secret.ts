// S6: which printing paths show a secret, for three ways of holding it.
import { format, inspect } from 'node:util';
import { Secret } from '../src/platform/config/secret.ts';

const VALUE = 'sk_live_51Hx';
class ToStringOnly {
  value: string;
  constructor(value: string) {
    this.value = value;
  }
  toString() {
    return '[REDACTED]';
  }
}
const holders: [string, unknown][] = [
  ['a plain string', VALUE],
  ['a class that overrides toString only', new ToStringOnly(VALUE)],
  ['Secret (platform/config/secret.ts)', new Secret(VALUE)],
];
const paths: [string, (v: any) => string][] = [
  ['template literal `${v}`', (v) => `${v}`],
  ['String(v)', (v) => String(v)],
  ["'' + v", (v) => '' + v],
  ['JSON.stringify({ key: v })', (v) => JSON.stringify({ key: v })],
  ['util.inspect({ key: v })', (v) => inspect({ key: v })],
  ["util.format('%s', v)", (v) => format('%s', v)],
  ["util.format('%o', v)", (v) => format('%o', v)],
  ['console.log(v) (what it writes)', (v) => format(v)],
  ['new Error(`bad key ${v}`).message', (v) => new Error(`bad key ${v}`).message],
  ['structuredClone -> JSON', (v) => { try { return JSON.stringify(structuredClone(v)); } catch (e) { return `throws ${(e as Error).name}`; } }],
];
for (const [name, holder] of holders) {
  const leaks = paths.filter(([, print]) => print(holder).includes(VALUE));
  console.log(`${name}: shown on ${leaks.length} of ${paths.length} paths`);
  for (const [label, print] of paths) console.log(`  ${print(holder).includes(VALUE) ? 'SHOWN ' : 'hidden'}  ${label.padEnd(36)} ${print(holder).replace(/\s+/g, ' ')}`);
}
console.log(`\nreveal() is the one way to the value: ${new Secret(VALUE).reveal() === VALUE}`);
