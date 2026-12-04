let r; try { r = 'OK ' + require('fs').readFileSync('secret/secret.txt', 'utf8').trim(); } catch (e) { r = e.code; }
console.log('forked child: permission object', typeof process.permission, '| execArgv=' + JSON.stringify(process.execArgv), '| read secret:', r);
