// Can CommonJS require() the ESM-only pinia 4.1.0 on Node.js 24 (require(esm))?
try { const p = require('pinia'); console.log('require(pinia) ok; keys include defineStore:', typeof p.defineStore); }
catch (e) { console.log('require(pinia) failed:', e.code, e.message.split('\n')[0]); }
console.log('pinia package.json type =', require('pinia/package.json').type ?? '(none)', '| exports["."] =', JSON.stringify(require('pinia/package.json').exports['.']));
