// Prints how many files one require() pulls in: node count-loaded.cjs <dist folder> <file under it, without .js>
const path = require('node:path');
const dist = path.resolve(process.argv[2]);
require(require.resolve('reflect-metadata', { paths: [dist] })); // decorators need it; loaded first, so it is not counted
const before = new Set(Object.keys(require.cache));
require(path.join(dist, process.argv[3]));
const loaded = Object.keys(require.cache).filter((f) => !before.has(f));
const own = loaded.filter((f) => f.startsWith(dist));
const packages = new Set();
for (const file of loaded) {
  const m = /node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?((?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(file);
  if (m) packages.add(m[1].replace('\\', '/'));
}
const watch = ['@nestjs/common', '@nestjs/core', '@nestjs/websockets', '@nestjs/typeorm', 'typeorm', 'class-validator', 'ws', 'zod'];
console.log(`require('${process.argv[3]}'): ${loaded.length} files, of them ${own.length} of the service, ${packages.size} packages; ` + watch.map((n) => `${n}=${packages.has(n) ? 'yes' : 'no'}`).join(' '));
if (process.argv[4] === '--own') for (const f of own) console.log('    ' + path.relative(dist, f).replace(/\\/g, '/'));
