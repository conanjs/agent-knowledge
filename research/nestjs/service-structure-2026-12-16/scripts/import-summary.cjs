// Reads dependency-cruiser's JSON from stdin and prints, per top-level folder of src/, the folders it imports.
let text = '';
process.stdin.on('data', (c) => (text += c)).on('end', () => {
  const isRoot = (g) => /^src\/[^/]+\.ts$/.test(g);
  const group = (p) => {
    const m = /^src\/(areas\/[^/]+|platform|kernel|queries|migrations)\//.exec(p);
    if (m) return m[1];
    return isRoot(p) ? p : null;
  };
  const edges = new Map();
  const dependents = new Map();
  for (const mod of JSON.parse(text).modules) {
    const from = group(mod.source);
    if (!from || /\.spec\.ts$/.test(mod.source)) continue;
    for (const dep of mod.dependencies) {
      const to = group(dep.resolved);
      if (!to || to === from) continue;
      if (!edges.has(from)) edges.set(from, new Set());
      edges.get(from).add(to);
      if (!dependents.has(to)) dependents.set(to, new Set());
      dependents.get(to).add(mod.source);
    }
  }
  for (const from of [...edges.keys()].sort()) console.log(`${from.padEnd(26)} -> ${[...edges.get(from)].sort().join(', ')}`);
  for (const g of ['kernel', 'platform']) console.log(`files outside ${g}/ that import it: ${dependents.get(g)?.size ?? 0}`);
});
