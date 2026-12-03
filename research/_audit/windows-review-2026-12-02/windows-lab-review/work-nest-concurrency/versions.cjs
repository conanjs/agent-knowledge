const fs = require('fs');
for (const p of ['@nestjs/core','@nestjs/common','@nestjs/platform-express','@nestjs/platform-fastify','@nestjs/typeorm','@nestjs/schedule','@nestjs/locks','@nestjs/idempotency','@nestjs/outbox','nestjs-cls','async-mutex','pg','typescript','typeorm','express','fastify']) {
  try { console.log(p, JSON.parse(fs.readFileSync('/lab/node_modules/'+p+'/package.json','utf8')).version); } catch (e) { console.log(p, 'ERR', e.message); }
}
console.log('node', process.version);
