// Which integers are stored as small integers (Smi) in this build?
const tests = [
  ['2**30 - 1', 2 ** 30 - 1], ['2**30', 2 ** 30], ['2**31 - 1', 2 ** 31 - 1], ['2**31', 2 ** 31],
  ['-(2**30)', -(2 ** 30)], ['-(2**30) - 1', -(2 ** 30) - 1], ['-(2**31)', -(2 ** 31)], ['-(2**31) - 1', -(2 ** 31) - 1],
];
const where = typeof Deno !== 'undefined' ? `deno ${Deno.version.deno} v8 ${Deno.version.v8} ${Deno.build.os} ${Deno.build.arch}`
  : `node ${process.version} v8 ${process.versions.v8} ${process.platform} ${process.arch} pointer_compression=${process.config.variables.v8_enable_pointer_compression}`;
console.log(where);
for (const [label, v] of tests) console.log(label.padEnd(14), String(v).padStart(12), 'IsSmi =', %IsSmi(v));
