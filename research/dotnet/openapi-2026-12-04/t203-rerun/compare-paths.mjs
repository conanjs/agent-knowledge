// T-203, 2026-12-04: lists the paths and methods of each OpenAPI JSON file given, and whether the lists are equal.
// Usage: node compare-paths.mjs <file> [<file> ...]
import { readFileSync } from 'node:fs';
const lists = process.argv.slice(2).map(f => {
  const doc = JSON.parse(readFileSync(f, 'utf8'));
  const ops = Object.entries(doc.paths).map(([p, item]) => `${p} [${Object.keys(item).join(',')}]`);
  console.log(`${f}: openapi ${doc.openapi}; ${ops.length} paths: ${ops.join('; ')}`);
  return ops.join('\n');
});
console.log(`all path lists equal (same order): ${lists.every(l => l === lists[0])}`);
