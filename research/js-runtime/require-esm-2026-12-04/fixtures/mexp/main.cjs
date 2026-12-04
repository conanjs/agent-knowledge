const util = require('node:util');
for (const f of ['./plain.mjs', './static.mjs']) {
  const v = require(f);
  const { distance } = require(f);
  console.log(`${f}: require() returns ${util.inspect(v)} | typeof distance = ${typeof distance} | new v(1).x = ${new v(1).x}`);
}
