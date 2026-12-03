// Which numbers are small integers (Smi) in this build?
const cases = [['0', 0], ['-0', -0], ['2**30', 2 ** 30], ['2**31 - 1', 2 ** 31 - 1], ['2**31', 2 ** 31],
  ['-(2**31)', -(2 ** 31)], ['-(2**31) - 1', -(2 ** 31) - 1], ['1.5', 1.5], ['NaN', NaN], ['3.0', 3.0], ['2**53', 2 ** 53]];
for (const [label, v] of cases) console.log(label.padEnd(22), 'Smi:', %IsSmi(v));
const c = process.config.variables;
console.log('pointer compression:', c.v8_enable_pointer_compression, '| 31-bit Smis on 64-bit:', c.v8_enable_31bit_smis_on_64bit_arch);
