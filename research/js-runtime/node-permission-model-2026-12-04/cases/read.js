// Reads each path given on the command line and prints the outcome per path.
const fs = require('node:fs');
for (const p of process.argv.slice(2)) {
  try {
    const text = fs.readFileSync(p, 'utf8').trim();
    console.log(`read ${p}: OK "${text}"`);
  } catch (err) {
    console.log(`read ${p}: ${err.code} permission=${err.permission} resource=${err.resource}`);
  }
}
if (process.permission) {
  for (const p of process.argv.slice(2)) console.log(`has fs.read ${p}: ${process.permission.has('fs.read', p)}`);
}
console.log('end of script reached');
