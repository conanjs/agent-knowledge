console.log('process.features.require_module =', process.features.require_module);
try { console.log('require(x.mjs):', JSON.stringify(require('./x.mjs'))); }
catch (e) { console.log('require(x.mjs) threw', e.code, '|', e.message.split('\n')[0]); }
