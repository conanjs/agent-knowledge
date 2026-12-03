// The same graph, once import() has finished evaluating it.
import('./a.mjs').then(() => {
  try { const ns = require('./a.mjs'); console.log('require after import() finished:', JSON.stringify(Object.keys(ns))); }
  catch (e) { console.log('require after import():', e.code); }
});
