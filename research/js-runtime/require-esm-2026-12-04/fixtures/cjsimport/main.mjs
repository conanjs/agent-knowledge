import util from 'node:util';
import * as d from './detectable.cjs';
console.log('import * from detectable.cjs:', util.inspect(d));
import * as o from './opaque.cjs';
console.log('import * from opaque.cjs:', util.inspect(o));
try { await import('./named-from-opaque.mjs'); } catch (e) { console.log('named import from opaque.cjs:', e.name, '|', e.message); }
