// Compares every package that package-lock.json lists with the version installed under node_modules.
// Prints one line per mismatch or missing package, then the totals.
const fs = require('fs');
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
let ok = 0, bad = 0, missing = 0, optionalMissing = 0;
for (const [path, meta] of Object.entries(lock.packages)) {
  if (path === '') continue;
  const file = `${path}/package.json`;
  if (!fs.existsSync(file)) {
    if (meta.optional) { optionalMissing++; continue; }
    missing++; console.log(`missing ${path} (lock ${meta.version})`); continue;
  }
  const v = JSON.parse(fs.readFileSync(file, 'utf8')).version;
  if (v === meta.version) ok++; else { bad++; console.log(`mismatch ${path}: lock ${meta.version}, installed ${v}`); }
}
console.log(`lockfileVersion ${lock.lockfileVersion} | lock entries ${Object.keys(lock.packages).length - 1} | match ${ok} | mismatch ${bad} | missing ${missing} | optional not installed ${optionalMissing}`);
