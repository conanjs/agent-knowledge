// T-203: an ES module consumer that imports both packages of the lab's dual fixture statically.
import { state as dualState } from 'dual-two';
import { state as esmOnlyState } from 'esm-only';
console.log(`node ${process.version} | static import: dual-two -> ${dualState.flavour} file | esm-only -> ${esmOnlyState.flavour} file`);
