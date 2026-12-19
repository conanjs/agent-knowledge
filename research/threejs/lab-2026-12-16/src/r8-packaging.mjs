// R8 lab candidates (run with 2>&1 to keep Node deprecation warnings): version ranges on three (npm's bundled node-semver, path given as argv[2]), one module
// for the two addon paths, and the one-copy warning when the ESM and CJS builds both load in one process.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.window = {};                                   // the core's one-copy check only runs where window exists
const warnings = []; const ow = console.warn; console.warn = (...m) => { warnings.push(m.join(' ')); };
const esm = await import('three');                         // build/three.module.js
const a = await import('three/addons/controls/OrbitControls.js');
const b = await import('three/examples/jsm/controls/OrbitControls.js');
const afterEsm = [...warnings];
const cjs = require('three');                              // build/three.cjs: a second copy of the core
const afterCjs = warnings.length;
const src = await import('three/src/Three.js');                 // the source tree: another copy of the core
console.warn = ow;
const semver = require(process.argv[2]);
console.log(`node ${process.version}, node-semver ${require(process.argv[2] + '/package.json').version}, three ${esm.REVISION}`);
for (const range of ['^0.187.0', '~0.187.0', '^0.x'])
  console.log(`${range}: admits 0.187.1 = ${semver.satisfies('0.187.1', range)}, admits 0.188.0 = ${semver.satisfies('0.188.0', range)}`);
console.log('three/addons and three/examples/jsm give the same OrbitControls class:', a.OrbitControls === b.OrbitControls);
console.log('warnings after the ESM build and both addon paths:', JSON.stringify(afterEsm));
console.log('after also requiring the CJS build: same Vector3 class =', esm.Vector3 === cjs.Vector3, '; warnings =', JSON.stringify(warnings.slice(afterEsm.length, afterCjs)));
console.log('after also importing three/src/Three.js: same Vector3 class =', esm.Vector3 === src.Vector3, '; warnings =', JSON.stringify(warnings.slice(afterCjs)));
