try { require('./a.mjs'); console.log('loaded'); }
catch (e) { console.log('caught:', e.code, '|', e.message.split('\n')[0]); }
