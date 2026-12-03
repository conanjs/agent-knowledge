const util = require('node:util');
const p = require('./point.mjs');
console.log('require(point.mjs):', util.inspect(p));
console.log('  keys:', JSON.stringify(Object.keys(p)), '| prototype:', Object.getPrototypeOf(p), '| frozen-like (isSealed):', Object.isSealed(p));
console.log('  typeof p:', typeof p, '| p.default === Point class:', typeof p.default, '| p.__esModule:', p.__esModule);
const n = require('./named-only.mjs');
console.log('require(named-only.mjs):', util.inspect(n), '| __esModule in n:', '__esModule' in n);
console.log('require(own-esmodule.mjs):', util.inspect(require('./own-esmodule.mjs')));
import('./point.mjs').then((viaImport) => {
  console.log('import() namespace:', util.inspect(viaImport));
  console.log('same object as require():', viaImport === p, '| same default class:', viaImport.default === p.default);
});
