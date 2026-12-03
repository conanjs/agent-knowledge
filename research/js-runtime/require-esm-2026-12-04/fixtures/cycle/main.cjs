try { console.log(JSON.stringify(require('./a.mjs'))); }
catch (e) { console.log('caught:', e.code, '|', e.message.split('\n')[0]); }
